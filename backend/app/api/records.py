from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.db.models import HealthRecord, User
from app.deps import get_current_user, require_roles
from app.schemas.record import RecordDeleteOut, RecordOut
from app.services import audit_service, policy_service, record_service

router = APIRouter(prefix="/records", tags=["records"])


def _deny(decision: dict) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail=f"{decision['reason_code']}: {decision['reason']}",
    )


@router.post("/upload", response_model=RecordOut, status_code=status.HTTP_201_CREATED)
async def upload_record(
    file: UploadFile = File(...),
    title: str = Form(...),
    category: str = Form("general"),
    description: str | None = Form(None),
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
):
    if not title or not title.strip() or len(title.strip()) > 200:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Title must be 1-200 characters")
    if description is not None and len(description) > 2000:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Description is too long")
    record = await record_service.create_record(
        db, current_user, file=file, title=title, category=category, description=description
    )
    return record


@router.get("", response_model=list[RecordOut])
def list_records(
    patient_id: int | None = Query(default=None, gt=0),
    purpose: str = Query(default="treatment"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role == "patient":
        rows = db.scalars(
            select(HealthRecord)
            .where(HealthRecord.patient_id == current_user.id, HealthRecord.is_deleted.is_(False))
            .order_by(HealthRecord.created_at.desc())
        ).all()
        return list(rows)

    if current_user.role == "admin":
        query = select(HealthRecord).where(HealthRecord.is_deleted.is_(False))
        if patient_id is not None:
            query = query.where(HealthRecord.patient_id == patient_id)
        rows = db.scalars(query.order_by(HealthRecord.created_at.desc())).all()
        audit_service.log_event(
            db,
            actor_user_id=current_user.id,
            action="records.list",
            resource_type="health_record",
            resource_id=patient_id,
            purpose=purpose,
            details={"role": "admin", "count": len(rows)},
        )
        return list(rows)

    # Doctor: must name the patient and needs consent for each returned record.
    if patient_id is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="patient_id query parameter is required for doctors",
        )
    patient = db.get(User, patient_id)
    if patient is None or patient.role != "patient":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found")

    rows = db.scalars(
        select(HealthRecord)
        .where(HealthRecord.patient_id == patient_id, HealthRecord.is_deleted.is_(False))
        .order_by(HealthRecord.created_at.desc())
    ).all()
    allowed: list[HealthRecord] = []
    first_denial: dict | None = None
    used_emergency = False
    for record in rows:
        decision = policy_service.evaluate_access(
            db,
            current_user,
            patient_id=patient_id,
            purpose=purpose,
            action="view_metadata",
            record_id=record.id,
        )
        if decision["allow"]:
            allowed.append(record)
            used_emergency = used_emergency or bool(decision["emergency"])
        elif first_denial is None:
            first_denial = decision
    if not allowed and first_denial is not None:
        raise _deny(first_denial)

    audit_service.log_event(
        db,
        actor_user_id=current_user.id,
        action="records.list",
        resource_type="health_record",
        resource_id=patient_id,
        purpose=purpose,
        details={"count": len(allowed), "emergency": used_emergency},
    )
    return allowed


@router.get("/{record_id}", response_model=RecordOut)
def get_record_metadata(
    record_id: int,
    purpose: str = Query(default="treatment"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = db.get(HealthRecord, record_id)
    if record is None or record.is_deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Record not found")

    if current_user.role == "patient":
        if record.patient_id != current_user.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not own this record")
    elif current_user.role == "admin":
        pass
    else:
        decision = policy_service.evaluate_access(
            db,
            current_user,
            patient_id=record.patient_id,
            purpose=purpose,
            action="view_metadata",
            record_id=record.id,
        )
        if not decision["allow"]:
            raise _deny(decision)
        audit_service.log_event(
            db,
            actor_user_id=current_user.id,
            action="record.view",
            resource_type="health_record",
            resource_id=record.id,
            purpose=purpose,
            details={
                "patient_id": record.patient_id,
                "category": record.category,
                "emergency": decision["emergency"],
                "consent_id": decision["consent_id"],
            },
        )
    return record


@router.get("/{record_id}/download")
def download_record(
    record_id: int,
    purpose: str = Query(default="treatment"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = db.get(HealthRecord, record_id)
    if record is None or record.is_deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Record not found")

    emergency = False
    if current_user.role == "patient":
        if record.patient_id != current_user.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not own this record")
    elif current_user.role == "doctor":
        decision = policy_service.evaluate_access(
            db,
            current_user,
            patient_id=record.patient_id,
            purpose=purpose,
            action="download_record",
            record_id=record.id,
        )
        if not decision["allow"]:
            raise _deny(decision)
        emergency = bool(decision["emergency"])
        audit_service.log_event(
            db,
            actor_user_id=current_user.id,
            action="record.download",
            resource_type="health_record",
            resource_id=record.id,
            purpose=purpose,
            details={
                "patient_id": record.patient_id,
                "category": record.category,
                "emergency": emergency,
                "consent_id": decision["consent_id"],
            },
        )
    else:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Downloads are not allowed for this role")

    plaintext = record_service.read_decrypted(record)
    safe_name = record.original_filename.replace('"', "").replace("\n", "").replace("\r", "")
    return Response(
        content=plaintext,
        media_type=record.content_type,
        headers={
            "Content-Disposition": f'attachment; filename="{safe_name}"',
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store",
        },
    )


@router.delete("/{record_id}", response_model=RecordDeleteOut)
def delete_record(
    record_id: int,
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
):
    record_service.deactivate_record(db, current_user, record_id)
    return RecordDeleteOut(message="Record deactivated", record_id=record_id)
