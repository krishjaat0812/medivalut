import hashlib
import os
import uuid
from pathlib import Path

from fastapi import HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.encryption import decrypt_bytes, encrypt_bytes
from app.db.models import HealthRecord, User
from app.services import audit_service

ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".webp"}
EXTENSION_TO_MIME = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
}
RECORD_CATEGORIES = {
    "general",
    "lab_report",
    "prescription",
    "imaging",
    "vitals",
    "mental_health",
    "insurance",
}


def _detect_magic(data: bytes) -> str | None:
    if data.startswith(b"%PDF-"):
        return "application/pdf"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def storage_dir() -> Path:
    path = Path(get_settings().STORAGE_DIR)
    path.mkdir(parents=True, exist_ok=True)
    return path


async def create_record(
    db: Session,
    patient: User,
    *,
    file: UploadFile,
    title: str,
    category: str,
    description: str | None = None,
) -> HealthRecord:
    settings = get_settings()
    category = category.strip().lower()
    if category not in RECORD_CATEGORIES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Invalid category. Allowed: {sorted(RECORD_CATEGORIES)}",
        )

    filename = os.path.basename(file.filename or "").strip()
    if not filename:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="File name is required")
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Unsupported file type. Allowed extensions: {sorted(ALLOWED_EXTENSIONS)}",
        )

    declared_type = (file.content_type or "").split(";")[0].strip().lower()
    if declared_type and declared_type not in settings.allowed_content_types:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Unsupported content type",
        )
    expected_type = EXTENSION_TO_MIME[ext]
    if declared_type and declared_type != expected_type:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="File extension and content type do not match",
        )

    # Read with a hard limit to reject oversized uploads.
    max_bytes = settings.max_upload_bytes
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await file.read(1024 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"File exceeds the {settings.MAX_UPLOAD_SIZE_MB} MB limit",
            )
        chunks.append(chunk)
    data = b"".join(chunks)
    if not data:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="File is empty")

    magic_type = _detect_magic(data)
    if magic_type != expected_type:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="File content does not match its extension",
        )

    encrypted = encrypt_bytes(data)
    stored_filename = f"{uuid.uuid4().hex}{ext}.enc"
    target = storage_dir() / stored_filename
    target.write_bytes(encrypted)

    record = HealthRecord(
        patient_id=patient.id,
        title=title.strip(),
        category=category,
        description=description,
        original_filename=filename,
        stored_filename=stored_filename,
        content_type=expected_type,
        size_bytes=len(data),
        sha256=hashlib.sha256(data).hexdigest(),
    )
    try:
        db.add(record)
        db.commit()
        db.refresh(record)
    except Exception:
        db.rollback()
        target.unlink(missing_ok=True)
        raise

    audit_service.log_event(
        db,
        actor_user_id=patient.id,
        action="record.upload",
        resource_type="health_record",
        resource_id=record.id,
        purpose="patient_management",
        details={"category": category, "content_type": expected_type, "size_bytes": len(data)},
    )
    return record


def read_decrypted(record: HealthRecord) -> bytes:
    path = storage_dir() / record.stored_filename
    if not path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored file is missing")
    try:
        return decrypt_bytes(path.read_bytes())
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Stored file is corrupted") from exc


def deactivate_record(db: Session, patient: User, record_id: int) -> HealthRecord:
    record = db.get(HealthRecord, record_id)
    if record is None or record.is_deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Record not found")
    if record.patient_id != patient.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not own this record")
    record.is_deleted = True
    db.commit()
    audit_service.log_event(
        db,
        actor_user_id=patient.id,
        action="record.delete",
        resource_type="health_record",
        resource_id=record.id,
        purpose="patient_management",
        details={"category": record.category},
    )
    return record
