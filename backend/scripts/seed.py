"""Seed synthetic demo accounts for MediVault ZK.

Run from the backend directory:
    python scripts/seed.py

All data is synthetic. Never use real patient information.
"""
import hashlib
import sys
import uuid
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy import select  # noqa: E402

from app.core.encryption import encrypt_bytes  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.db.database import SessionLocal, init_db  # noqa: E402
from app.db.models import (  # noqa: E402
    DoctorProfile,
    HealthRecord,
    PatientProfile,
    User,
)
from app.core.config import get_settings  # noqa: E402

SYNTHETIC_PDF = (
    b"%PDF-1.4\n"
    b"1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n"
    b"2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n"
    b"3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 144]/Contents 4 0 R>>endobj\n"
    b"4 0 obj<</Length 69>>stream\n"
    b"BT /F1 12 Tf 20 80 Td (Synthetic demo record - not real patient data) Tj ET\n"
    b"endstream endobj\n"
    b"xref\n0 5\n0000000000 65535 f \ntrailer<</Root 1 0 R/Size 5>>\nstartxref\n0\n%%EOF\n"
)


def _ensure_user(db, *, email: str, password: str, full_name: str, role: str) -> User:
    user = db.scalars(select(User).where(User.email == email)).first()
    if user is not None:
        return user
    user = User(
        email=email,
        hashed_password=hash_password(password),
        full_name=full_name,
        role=role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def main() -> None:
    init_db()
    settings = get_settings()
    Path(settings.STORAGE_DIR).mkdir(parents=True, exist_ok=True)
    db = SessionLocal()
    try:
        admin = _ensure_user(
            db,
            email="admin@medivault.example.com",
            password="Admin@12345",
            full_name="Demo Admin",
            role="admin",
        )
        patient = _ensure_user(
            db,
            email="patient@medivault.example.com",
            password="Patient@12345",
            full_name="Asha Synthetic Patient",
            role="patient",
        )
        doctor = _ensure_user(
            db,
            email="doctor@medivault.example.com",
            password="Doctor@12345",
            full_name="Dr. Rohan Synthetic",
            role="doctor",
        )
        doctor2 = _ensure_user(
            db,
            email="doctor2@medivault.example.com",
            password="Doctor@12345",
            full_name="Dr. Meera Synthetic",
            role="doctor",
        )

        if db.scalars(select(PatientProfile).where(PatientProfile.user_id == patient.id)).first() is None:
            db.add(
                PatientProfile(
                    user_id=patient.id,
                    date_of_birth="1990-05-14",
                    gender="female",
                    blood_group="O+",
                    phone="+91-90000-00001",
                    address="1 Synthetic Street, Demo City",
                    allergies="None known (synthetic)",
                    emergency_contact="Synthetic Contact +91-90000-00002",
                    synthetic_metric_name="synthetic_ldl_score",
                    synthetic_metric_value=42,
                )
            )

        for doc, license_no, spec in (
            (doctor, "MED-DEMO-001", "Cardiology"),
            (doctor2, "MED-DEMO-002", "General Medicine"),
        ):
            if db.scalars(select(DoctorProfile).where(DoctorProfile.user_id == doc.id)).first() is None:
                db.add(
                    DoctorProfile(
                        user_id=doc.id,
                        license_number=license_no,
                        specialization=spec,
                        hospital="Synthetic Demo Hospital",
                    )
                )
        db.commit()

        if db.scalars(select(HealthRecord).where(HealthRecord.patient_id == patient.id)).first() is None:
            stored_name = f"{uuid.uuid4().hex}.pdf.enc"
            (Path(settings.STORAGE_DIR) / stored_name).write_bytes(encrypt_bytes(SYNTHETIC_PDF))
            db.add(
                HealthRecord(
                    patient_id=patient.id,
                    title="Synthetic Lipid Panel",
                    category="lab_report",
                    description="Synthetic demo lab report. Not real patient data.",
                    original_filename="synthetic_lipid_panel.pdf",
                    stored_filename=stored_name,
                    content_type="application/pdf",
                    size_bytes=len(SYNTHETIC_PDF),
                    sha256=hashlib.sha256(SYNTHETIC_PDF).hexdigest(),
                )
            )
            db.commit()

        print("Seed complete. Synthetic demo accounts:")
        print(f"  Admin   : {admin.email} / Admin@12345")
        print(f"  Patient : {patient.email} / Patient@12345  (synthetic_metric_value=42)")
        print(f"  Doctor  : {doctor.email} / Doctor@12345  (license MED-DEMO-001)")
        print(f"  Doctor 2: {doctor2.email} / Doctor@12345  (license MED-DEMO-002)")
    finally:
        db.close()


if __name__ == "__main__":
    main()
