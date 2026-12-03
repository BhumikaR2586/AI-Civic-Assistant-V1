from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.db.models import Complaint, ComplaintUpdate, Department, User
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


def serialize_complaint(c: Complaint) -> ComplaintOut:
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
        is_demo=c.is_demo,
        created_at=c.created_at,
        updated_at=c.updated_at,
        resolved_at=c.resolved_at,
        updates=[
            ComplaintUpdateOut(
                id=u.id,
                actor_name=u.actor_name,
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


def _generate_reference(db: Session, complaint_id: int) -> str:
    year = datetime.now(timezone.utc).year
    return f"MCA-{year}-{complaint_id:04d}"


def create_complaint(
    db: Session,
    topics: TopicRegistry,
    req: ComplaintCreateRequest,
    *,
    is_demo: bool = False,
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
        reference_no="PENDING",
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
        is_demo=is_demo,
    )
    db.add(complaint)
    db.flush()
    complaint.reference_no = _generate_reference(db, complaint.id)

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


def upvote_complaint(db: Session, complaint_id: int) -> Complaint:
    c = load_complaint_by_id(db, complaint_id)
    if c.status in ("resolved", "rejected"):
        raise AppError("already_closed", "Cannot upvote a resolved or rejected complaint.", 422)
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
