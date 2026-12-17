import hashlib
import json
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.utils import utcnow
from app.db.models import AuditLog

GENESIS_HASH = "0" * 64


def _canonical_payload(
    actor_user_id: int | None,
    action: str,
    resource_type: str | None,
    resource_id: str | None,
    purpose: str | None,
    details: dict[str, Any] | None,
    timestamp_iso: str,
) -> str:
    payload = {
        "actor_user_id": actor_user_id,
        "action": action,
        "resource_type": resource_type,
        "resource_id": None if resource_id is None else str(resource_id),
        "purpose": purpose,
        "details": details or {},
        "timestamp": timestamp_iso,
    }
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str)


def _compute_hash(previous_hash: str, payload: str) -> str:
    return hashlib.sha256((previous_hash + payload).encode("utf-8")).hexdigest()


def log_event(
    db: Session,
    *,
    actor_user_id: int | None,
    action: str,
    resource_type: str | None = None,
    resource_id: int | str | None = None,
    purpose: str | None = None,
    details: dict[str, Any] | None = None,
) -> AuditLog:
    """Append one hash-chained audit event. Details must never contain private health values."""
    last = db.scalars(select(AuditLog).order_by(AuditLog.id.desc()).limit(1)).first()
    previous_hash = last.event_hash if last else GENESIS_HASH
    ts = utcnow()
    payload = _canonical_payload(
        actor_user_id,
        action,
        resource_type,
        None if resource_id is None else str(resource_id),
        purpose,
        details,
        ts.isoformat(),
    )
    event_hash = _compute_hash(previous_hash, payload)
    row = AuditLog(
        actor_user_id=actor_user_id,
        action=action,
        resource_type=resource_type,
        resource_id=None if resource_id is None else str(resource_id),
        purpose=purpose,
        details=json.dumps(details or {}, sort_keys=True, separators=(",", ":"), default=str),
        previous_hash=previous_hash,
        event_hash=event_hash,
        timestamp=ts,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def verify_chain(db: Session) -> dict[str, Any]:
    """Recompute the full hash chain and report the first broken event, if any."""
    rows = db.scalars(select(AuditLog).order_by(AuditLog.id.asc())).all()
    previous_hash = GENESIS_HASH
    for row in rows:
        if row.previous_hash != previous_hash:
            return {
                "valid": False,
                "total_events": len(rows),
                "first_invalid_id": row.id,
                "message": "Previous hash link does not match the preceding event",
            }
        try:
            details = json.loads(row.details) if row.details else {}
        except json.JSONDecodeError:
            return {
                "valid": False,
                "total_events": len(rows),
                "first_invalid_id": row.id,
                "message": "Event details are not valid JSON",
            }
        payload = _canonical_payload(
            row.actor_user_id,
            row.action,
            row.resource_type,
            row.resource_id,
            row.purpose,
            details,
            row.timestamp.isoformat(),
        )
        expected = _compute_hash(row.previous_hash, payload)
        if expected != row.event_hash:
            return {
                "valid": False,
                "total_events": len(rows),
                "first_invalid_id": row.id,
                "message": "Event hash does not match the event content",
            }
        previous_hash = row.event_hash
    return {
        "valid": True,
        "total_events": len(rows),
        "first_invalid_id": None,
        "message": "Audit chain is intact",
    }
