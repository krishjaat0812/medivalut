from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.utils import utcnow
from app.db.models import (
    ConsentRequest,
    DoctorProfile,
    EmergencyAccessLog,
    HealthRecord,
    PatientProfile,
    User,
)

# Deterministic allowed values. No LLM is used for any security decision.
ALLOWED_PURPOSES = {
    "treatment",
    "second_opinion",
    "research",
    "insurance",
    "care_coordination",
    "emergency",
}
ALLOWED_ACTIONS = {"view_metadata", "download_record", "selective_disclosure"}

_REASONS = {
    "PATIENT_OWNER": "Patient is accessing their own data",
    "ADMIN_ACCESS": "Admin metadata access",
    "CONSENT_GRANTED": "Active consent covers this request",
    "EMERGENCY_ACCESS_ACTIVE": "Active break-glass emergency access covers this request",
    "INVALID_PURPOSE": "The requested purpose is not allowed",
    "INVALID_ACTION": "The requested action is not supported",
    "PATIENT_NOT_FOUND": "Patient does not exist",
    "ROLE_NOT_ALLOWED": "This role cannot perform the requested action",
    "PATIENT_ISOLATION": "Patient may only access their own records",
    "DOCTOR_PROFILE_MISSING": "Doctor identity is not verified (no doctor profile)",
    "RECORD_NOT_FOUND": "Record does not exist for this patient",
    "NO_CONSENT": "No consent exists from this patient for this doctor",
    "CONSENT_NOT_APPROVED": "Consent is pending or was denied",
    "CONSENT_REVOKED": "Consent was revoked",
    "CONSENT_EXPIRED": "Consent has expired, or the consent request expired",
    "CATEGORY_NOT_PERMITTED": "Consent does not cover this data category",
    "RECORD_NOT_PERMITTED": "Consent does not cover this record",
    "ACTION_NOT_PERMITTED": "Consent does not permit this action",
    "PURPOSE_NOT_PERMITTED": "Consent was not granted for this purpose",
    "EMERGENCY_ACCESS_REQUIRED": "Emergency purpose requires an active break-glass request",
    "ADMIN_ACTION_FORBIDDEN": "Admin cannot download files or request selective disclosure",
}


def _decision(
    allow: bool,
    reason_code: str,
    *,
    consent_id: int | None = None,
    emergency: bool = False,
    matched_category: str | None = None,
    reason_override: str | None = None,
) -> dict[str, Any]:
    return {
        "allow": allow,
        "decision": "allow" if allow else "deny",
        "reason_code": reason_code,
        "reason": reason_override or _REASONS.get(reason_code, reason_code),
        "consent_id": consent_id,
        "emergency": emergency,
        "matched_category": matched_category,
    }


def _permission_matches(perm, action: str, record_id: int | None, category: str | None) -> tuple[bool, str | None]:
    """Return (matches, failure_reason_code)."""
    if perm.record_id is not None and record_id is not None and perm.record_id != record_id:
        return False, "RECORD_NOT_PERMITTED"
    if perm.record_id is not None and record_id is None:
        return False, "RECORD_NOT_PERMITTED"
    if perm.category is not None and category is not None and perm.category != category:
        return False, "CATEGORY_NOT_PERMITTED"
    if action == "download_record" and not perm.can_download:
        return False, "ACTION_NOT_PERMITTED"
    if action in ("view_metadata", "selective_disclosure") and not perm.can_view_metadata:
        return False, "ACTION_NOT_PERMITTED"
    return True, None


def evaluate_access(
    db: Session,
    actor: User,
    *,
    patient_id: int,
    purpose: str,
    action: str,
    record_id: int | None = None,
    category: str | None = None,
) -> dict[str, Any]:
    purpose = (purpose or "").strip().lower()
    action = (action or "").strip().lower()

    if action not in ALLOWED_ACTIONS:
        return _decision(False, "INVALID_ACTION")
    if purpose not in ALLOWED_PURPOSES:
        return _decision(False, "INVALID_PURPOSE")

    patient = db.get(User, patient_id)
    if patient is None or patient.role != "patient" or not patient.is_active:
        return _decision(False, "PATIENT_NOT_FOUND")

    now = utcnow()

    # Patient owner path
    if actor.role == "patient":
        if actor.id != patient_id:
            return _decision(False, "PATIENT_ISOLATION")
        if action == "selective_disclosure":
            return _decision(False, "ROLE_NOT_ALLOWED")
        return _decision(True, "PATIENT_OWNER")

    # Admin path (metadata only)
    if actor.role == "admin":
        if action == "view_metadata":
            return _decision(True, "ADMIN_ACCESS")
        return _decision(False, "ADMIN_ACTION_FORBIDDEN")

    if actor.role != "doctor" or not actor.is_active:
        return _decision(False, "ROLE_NOT_ALLOWED")

    # Doctor identity check
    doctor_profile = db.scalars(select(DoctorProfile).where(DoctorProfile.user_id == actor.id)).first()
    if doctor_profile is None or not doctor_profile.license_number:
        return _decision(False, "DOCTOR_PROFILE_MISSING")

    effective_category = (category or "").strip().lower() or None

    # Resolve record when a record_id is given
    if record_id is not None:
        record = db.get(HealthRecord, record_id)
        if record is None or record.is_deleted or record.patient_id != patient_id:
            return _decision(False, "RECORD_NOT_FOUND")
        effective_category = record.category
    elif effective_category is None:
        effective_category = "general"

    # Emergency (break-glass) path: explicit purpose only
    active_emergency = db.scalars(
        select(EmergencyAccessLog)
        .where(
            EmergencyAccessLog.doctor_id == actor.id,
            EmergencyAccessLog.patient_id == patient_id,
            EmergencyAccessLog.status == "active",
            EmergencyAccessLog.expires_at > now,
        )
        .order_by(EmergencyAccessLog.id.desc())
    ).all()

    def _emergency_allows() -> EmergencyAccessLog | None:
        if action == "selective_disclosure":
            return None
        for em in active_emergency:
            scope = {s.strip().lower() for s in em.scope.split(",") if s.strip()}
            if effective_category in scope:
                return em
        return None

    if purpose == "emergency":
        em = _emergency_allows()
        if em is not None:
            return _decision(
                True,
                "EMERGENCY_ACCESS_ACTIVE",
                emergency=True,
                matched_category=effective_category,
                reason_override=f"Active break-glass emergency access (log #{em.id}) covers this request",
            )
        return _decision(False, "EMERGENCY_ACCESS_REQUIRED")

    # Normal consent path
    consents = db.scalars(
        select(ConsentRequest).where(
            ConsentRequest.patient_id == patient_id,
            ConsentRequest.doctor_id == actor.id,
        )
    ).all()

    active_match = None
    denial_hint: str | None = None
    denial_priority = 0

    def _consider(reason_code: str, priority: int) -> None:
        nonlocal denial_hint, denial_priority
        if priority > denial_priority:
            denial_hint = reason_code
            denial_priority = priority

    for consent in consents:
        if consent.status != "approved":
            if consent.status in ("pending", "denied"):
                _consider("CONSENT_NOT_APPROVED", 1)
            elif consent.status == "revoked":
                _consider("CONSENT_REVOKED", 1)
            continue
        if consent.expires_at is None or consent.expires_at <= now:
            _consider("CONSENT_EXPIRED", 2)
            continue
        if (consent.purpose or "").strip().lower() != purpose:
            _consider("PURPOSE_NOT_PERMITTED", 3)
            continue
        for perm in consent.permissions:
            ok, fail_reason = _permission_matches(perm, action, record_id, effective_category)
            if ok:
                active_match = consent
                break
            scope_matches = (perm.record_id is None or perm.record_id == record_id) and (
                perm.category is None or perm.category == effective_category
            )
            if scope_matches and fail_reason == "ACTION_NOT_PERMITTED":
                _consider(fail_reason, 4)
            else:
                _consider(fail_reason or "NO_CONSENT", 3)
        if active_match is not None:
            break

    if active_match is not None:
        return _decision(True, "CONSENT_GRANTED", consent_id=active_match.id, matched_category=effective_category)

    # No consent. Break-glass is only honored with the explicit "emergency" purpose.
    return _decision(False, denial_hint or "NO_CONSENT", matched_category=effective_category)


def patient_exists(db: Session, patient_id: int) -> bool:
    patient = db.get(User, patient_id)
    return patient is not None and patient.role == "patient"


def ensure_patient_profile(db: Session, user_id: int) -> PatientProfile | None:
    return db.scalars(select(PatientProfile).where(PatientProfile.user_id == user_id)).first()
