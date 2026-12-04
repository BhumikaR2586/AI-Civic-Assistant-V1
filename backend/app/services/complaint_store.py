from datetime import datetime, timezone
import secrets

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.db.models import Complaint, ComplaintUpdate, ComplaintUpvote, Department, User
from app.domain.geo import complaint_age_hours, haversine_meters, is_sla_overdue
from app.domain.mumbai_wards import detect_ward
from app.domain.topics import TopicRegistry
from app.errors import AppError
from app.schemas.complaints import (
    ComplaintCreateRequest,
    ComplaintMapPin,
    ComplaintOut,
    ComplaintUpdateOut,
)


def serialize_complaint(c: Complaint, *, mask_citizen: bool = False) -> ComplaintOut:
    return ComplaintOut(
        id=c.id,
        reference_no=c.reference_no,
        topic_id=c.topic_id,
        department_id=c.department_id,
        department_name=c.department.name if c.department else c.department_id,
        title=c.title,
        description=c.description,
        location_text=c.location_text,
        landmark=c.landmark,
        ward=c.ward,
        latitude=c.latitude,
        longitude=c.longitude,
        status=c.status,  # type: ignore[arg-type]
        priority=c.priority,  # type: ignore[arg-type]
        upvotes=c.upvotes,
        age_hours=complaint_age_hours(c.created_at),
        sla_overdue=is_sla_overdue(c.status, c.priority, c.created_at),
        language=c.language,  # type: ignore[arg-type]
        assigned_officer_id=c.assigned_officer_id,
        assigned_officer_name=c.assigned_officer.full_name if c.assigned_officer else None,
        linked_to_complaint_id=c.linked_to_complaint_id,
        linked_to_reference_no=c.master_complaint.reference_no if c.master_complaint else None,
        predicted_topic_id=c.predicted_topic_id,
        prediction_confidence=c.prediction_confidence,
        needs_review=bool(c.needs_review),
        is_demo=c.is_demo,
        created_at=c.created_at,
        updated_at=c.updated_at,
        resolved_at=c.resolved_at,
        updates=[
            ComplaintUpdateOut(
                id=u.id,
                actor_name="Citizen" if (mask_citizen and u.actor_role == "citizen") else u.actor_name,
                actor_role=u.actor_role,
                old_status=u.old_status,
                new_status=u.new_status,
                note=u.note,
                created_at=u.created_at,
            )
            for u in c.updates
        ],
    )


def serialize_pin(c: Complaint) -> ComplaintMapPin | None:
    if c.latitude is None or c.longitude is None:
        return None
    return ComplaintMapPin(
        id=c.id,
        reference_no=c.reference_no,
        title=c.title,
        topic_id=c.topic_id,
        department_id=c.department_id,
        department_name=c.department.name if c.department else c.department_id,
        status=c.status,  # type: ignore[arg-type]
        priority=c.priority,  # type: ignore[arg-type]
        upvotes=c.upvotes,
        sla_overdue=is_sla_overdue(c.status, c.priority, c.created_at),
        location_text=c.location_text,
        ward=c.ward,
        latitude=c.latitude,
        longitude=c.longitude,
        created_at=c.created_at,
    )


_REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def _generate_reference(db: Session) -> str:
    """Generate a non-sequential complaint tracking reference."""
    year = datetime.now(timezone.utc).year
    for _ in range(16):
        token = "".join(secrets.choice(_REF_ALPHABET) for _ in range(6))
        ref = f"MCA-{year}-{token}"
        exists = db.scalar(select(Complaint.id).where(Complaint.reference_no == ref))
        if exists is None:
            return ref
    raise AppError("reference_generation_failed", "Could not allocate a unique reference ID.", 500)


def create_complaint(
    db: Session,
    topics: TopicRegistry,
    req: ComplaintCreateRequest,
    *,
    is_demo: bool = False,
    predicted_topic_id: str | None = None,
    prediction_confidence: float | None = None,
    needs_review: bool = False,
) -> Complaint:
    topic = topics.get(req.category_id)
    if topic is None or not topic.complaint_enabled:
        raise AppError("unknown_category", "Unknown complaint category.", 422)

    dept = db.get(Department, topic.id)
    if dept is None:
        dept = Department(
            id=topic.id,
            name=topic.name,
            names=topic.names,
            description=topic.description,
        )
        db.add(dept)
        db.flush()

    ward = req.ward or detect_ward(req.location_text, req.latitude, req.longitude)
    title = (req.title or "").strip() or f"{topic.name} at {req.location_text}"

    complaint = Complaint(
        reference_no=_generate_reference(db),
        topic_id=topic.id,
        department_id=dept.id,
        title=title[:240],
        description=req.description,
        location_text=req.location_text,
        landmark=req.landmark,
        ward=ward,
        latitude=req.latitude,
        longitude=req.longitude,
        status="submitted",
        priority=req.priority,
        language=req.language,
        citizen_name=req.citizen_name,
        citizen_contact=req.citizen_contact,
        predicted_topic_id=predicted_topic_id,
        prediction_confidence=prediction_confidence,
        needs_review=needs_review,
        is_demo=is_demo,
    )
    db.add(complaint)
    db.flush()

    db.add(
        ComplaintUpdate(
            complaint_id=complaint.id,
            actor_name=req.citizen_name or "Citizen",
            actor_role="citizen",
            old_status=None,
            new_status="submitted",
            note=f"Complaint logged and routed to {dept.name} department.",
        )
    )
    db.commit()
    return load_complaint_by_id(db, complaint.id)


def load_complaint_by_id(db: Session, complaint_id: int) -> Complaint:
    stmt = (
        select(Complaint)
        .options(
            joinedload(Complaint.department),
            joinedload(Complaint.assigned_officer),
            joinedload(Complaint.master_complaint),
            joinedload(Complaint.updates),
        )
        .where(Complaint.id == complaint_id)
        .execution_options(populate_existing=True)
    )
    complaint = db.execute(stmt).unique().scalar_one_or_none()
    if complaint is None:
        raise AppError("not_found", "Complaint not found.", 404)
    return complaint


def load_complaint_by_ref(db: Session, reference_no: str) -> Complaint:
    stmt = (
        select(Complaint)
        .options(
            joinedload(Complaint.department),
            joinedload(Complaint.assigned_officer),
            joinedload(Complaint.master_complaint),
            joinedload(Complaint.updates),
        )
        .where(Complaint.reference_no == reference_no.strip().upper())
        .execution_options(populate_existing=True)
    )
    complaint = db.execute(stmt).unique().scalar_one_or_none()
    if complaint is None:
        raise AppError("not_found", "Complaint reference number not found.", 404)
    return complaint


def find_nearby_open_complaints(
    db: Session,
    *,
    latitude: float,
    longitude: float,
    radius_m: float = 200.0,
    topic_id: str | None = None,
) -> list[tuple[Complaint, int]]:
    stmt = (
        select(Complaint)
        .options(joinedload(Complaint.department))
        .where(
            Complaint.status.in_(["submitted", "assigned", "in_progress"]),
            Complaint.latitude.is_not(None),
            Complaint.longitude.is_not(None),
            Complaint.linked_to_complaint_id.is_(None),
        )
    )
    if topic_id:
        stmt = stmt.where(Complaint.topic_id == topic_id)
    rows = db.execute(stmt).scalars().all()
    matches: list[tuple[Complaint, int]] = []
    for c in rows:
        dist = haversine_meters(latitude, longitude, c.latitude, c.longitude)  # type: ignore[arg-type]
        if dist <= radius_m:
            matches.append((c, round(dist)))
    matches.sort(key=lambda pair: pair[1])
    return matches[:10]


def upvote_complaint(db: Session, complaint_id: int, voter_key: str) -> Complaint:
    """Record one support vote per voter key in the database and auto-escalate at 5 upvotes."""
    c = load_complaint_by_id(db, complaint_id)
    if c.status in ("resolved", "rejected"):
        raise AppError("already_closed", "Cannot upvote a resolved or rejected complaint.", 422)
    existing = db.scalar(
        select(ComplaintUpvote.id).where(
            ComplaintUpvote.complaint_id == complaint_id,
            ComplaintUpvote.voter_key == voter_key,
        )
    )
    if existing is not None:
        raise AppError("already_supported", "You have already supported this complaint.", 409)
    db.add(ComplaintUpvote(complaint_id=complaint_id, voter_key=voter_key))
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise AppError("already_supported", "You have already supported this complaint.", 409) from exc
    c.upvotes += 1
    if c.upvotes >= 5 and c.priority != "high":
        old_priority = c.priority
        c.priority = "high"
        db.add(
            ComplaintUpdate(
                complaint_id=c.id,
                actor_name="Civic Assistant",
                actor_role="system",
                old_status=c.status,
                new_status=c.status,
                note=f"Priority auto-escalated from {old_priority} to high after reaching {c.upvotes} citizen supports.",
            )
        )
    db.commit()
    return load_complaint_by_id(db, c.id)
