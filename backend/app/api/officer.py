from collections import Counter, defaultdict
import csv
import io
import statistics
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import StreamingResponse
import numpy as np
from sklearn.cluster import DBSCAN
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.auth import get_current_officer
from app.db.base import get_db
from app.db.models import Complaint, ComplaintCorrection, ComplaintUpdate, Department, User
from app.domain.geo import is_sla_overdue
from app.domain.source_checker import SourceCheckItem, check_catalog_urls
from app.errors import AppError
from app.schemas.complaints import (
    ComplaintCorrectionOut,
    ComplaintListResponse,
    ComplaintMapResponse,
    ComplaintOut,
    ComplaintPriority,
    ComplaintStatus,
    DeptResolutionOut,
    HotspotClusterOut,
    LinkDuplicateRequest,
    OfficerAnalyticsResponse,
    OfficerStatsResponse,
    OfficerSummaryOut,
    OfficerUpdateRequest,
    WardCountOut,
)
from app.services.complaint_store import (
    load_complaint_by_id,
    serialize_complaint,
    serialize_pin,
)

router = APIRouter(prefix="/officer", tags=["officer"])


def _scoped_dept(officer: User, requested_dept: str | None) -> str | None:
    if officer.role == "admin":
        return requested_dept
    return officer.department_id


def _assert_can_access(officer: User, complaint: Complaint) -> None:
    if officer.role != "admin" and complaint.department_id != officer.department_id:
        raise AppError("forbidden", "This complaint belongs to another department.", 403)


@router.get("/stats", response_model=OfficerStatsResponse)
def officer_stats(
    department_id: str | None = None,
    officer: User = Depends(get_current_officer),
    db: Session = Depends(get_db),
) -> OfficerStatsResponse:
    dept_id = _scoped_dept(officer, department_id)
    dept_name = None
    if dept_id:
        dept = db.get(Department, dept_id)
        dept_name = dept.name if dept else dept_id

    stmt = select(Complaint.status, func.count(Complaint.id))
    if dept_id:
        stmt = stmt.where(Complaint.department_id == dept_id)
    stmt = stmt.group_by(Complaint.status)
    counts = dict(db.execute(stmt).all())

    hp_stmt = select(func.count(Complaint.id)).where(
        Complaint.priority == "high",
        Complaint.status.notin_(["resolved", "rejected"]),
    )
    if dept_id:
        hp_stmt = hp_stmt.where(Complaint.department_id == dept_id)
    high_priority = db.execute(hp_stmt).scalar_one()

    open_stmt = select(Complaint.status, Complaint.priority, Complaint.created_at).where(
        Complaint.status.in_(["submitted", "assigned", "in_progress"])
    )
    if dept_id:
        open_stmt = open_stmt.where(Complaint.department_id == dept_id)
    open_rows = db.execute(open_stmt).all()
    overdue_sla = sum(1 for st, pr, cr in open_rows if is_sla_overdue(st, pr, cr))

    nr_stmt = select(func.count(Complaint.id)).where(
        Complaint.needs_review.is_(True),
        Complaint.status.notin_(["resolved", "rejected"]),
    )
    if dept_id:
        nr_stmt = nr_stmt.where(Complaint.department_id == dept_id)
    needs_review_count = db.execute(nr_stmt).scalar_one()

    total = sum(counts.values())
    return OfficerStatsResponse(
        department_id=dept_id,
        department_name=dept_name,
        total=total,
        submitted=counts.get("submitted", 0),
        assigned=counts.get("assigned", 0),
        in_progress=counts.get("in_progress", 0),
        resolved=counts.get("resolved", 0),
        rejected=counts.get("rejected", 0),
        high_priority=high_priority,
        overdue_sla=overdue_sla,
        needs_review=needs_review_count,
    )


@router.get("/officers", response_model=list[OfficerSummaryOut])
def department_officers(
    department_id: str | None = None,
    officer: User = Depends(get_current_officer),
    db: Session = Depends(get_db),
) -> list[OfficerSummaryOut]:
    dept_id = _scoped_dept(officer, department_id)
    stmt = select(User).where(User.is_active.is_(True), User.role == "officer")
    if dept_id:
        stmt = stmt.where(User.department_id == dept_id)
    users = db.execute(stmt.order_by(User.full_name.asc())).scalars().all()
    return [
        OfficerSummaryOut(id=u.id, full_name=u.full_name, email=u.email, ward=u.ward)
        for u in users
    ]


@router.get("/complaints", response_model=ComplaintListResponse)
def list_department_complaints(
    status: ComplaintStatus | None = None,
    priority: ComplaintPriority | None = None,
    ward: str | None = None,
    department_id: str | None = None,
    overdue_only: bool = False,
    needs_review: bool = False,
    q: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=100, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    officer: User = Depends(get_current_officer),
    db: Session = Depends(get_db),
) -> ComplaintListResponse:
    dept_id = _scoped_dept(officer, department_id)
    stmt = select(Complaint).options(
        joinedload(Complaint.department),
        joinedload(Complaint.assigned_officer),
        joinedload(Complaint.master_complaint),
        joinedload(Complaint.updates),
    )
    if dept_id:
        stmt = stmt.where(Complaint.department_id == dept_id)
    if status:
        stmt = stmt.where(Complaint.status == status)
    if priority:
        stmt = stmt.where(Complaint.priority == priority)
    if ward:
        stmt = stmt.where(Complaint.ward.ilike(f"%{ward.strip()}%"))
    if needs_review:
        stmt = stmt.where(Complaint.needs_review.is_(True))
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                Complaint.reference_no.ilike(pattern),
                Complaint.title.ilike(pattern),
                Complaint.description.ilike(pattern),
                Complaint.location_text.ilike(pattern),
            )
        )

    rows = (
        db.execute(stmt.order_by(Complaint.upvotes.desc(), Complaint.created_at.desc()))
        .unique()
        .scalars()
        .all()
    )
    if overdue_only:
        rows = [c for c in rows if is_sla_overdue(c.status, c.priority, c.created_at)]
    total = len(rows)
    sliced = rows[offset : offset + limit]

    return ComplaintListResponse(
        complaints=[serialize_complaint(c) for c in sliced],
        total=total,
    )


@router.get("/complaints/export.csv")
def export_department_complaints_csv(
    status: ComplaintStatus | None = None,
    priority: ComplaintPriority | None = None,
    department_id: str | None = None,
    overdue_only: bool = False,
    needs_review: bool = False,
    q: str | None = Query(default=None, max_length=120),
    officer: User = Depends(get_current_officer),
    db: Session = Depends(get_db),
):
    listing = list_department_complaints(
        status=status,
        priority=priority,
        department_id=department_id,
        overdue_only=overdue_only,
        q=q,
        limit=200,
        offset=0,
        officer=officer,
        db=db,
    )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "Reference No",
            "Department",
            "Title",
            "Status",
            "Priority",
            "Upvotes",
            "SLA Overdue",
            "Age (Hours)",
            "Ward",
            "Location",
            "Latitude",
            "Longitude",
            "Assigned Officer",
            "Created At",
        ]
    )
    for c in listing.complaints:
        writer.writerow(
            [
                c.reference_no,
                c.department_name,
                c.title,
                c.status,
                c.priority,
                c.upvotes,
                "Yes" if c.sla_overdue else "No",
                c.age_hours,
                c.ward or "",
                c.location_text,
                c.latitude if c.latitude is not None else "",
                c.longitude if c.longitude is not None else "",
                c.assigned_officer_name or "",
                c.created_at.isoformat(),
            ]
        )
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="department_complaints.csv"'},
    )


@router.get("/complaints/map", response_model=ComplaintMapResponse)
def department_map_pins(
    status: ComplaintStatus | None = None,
    priority: ComplaintPriority | None = None,
    department_id: str | None = None,
    overdue_only: bool = False,
    officer: User = Depends(get_current_officer),
    db: Session = Depends(get_db),
) -> ComplaintMapResponse:
    dept_id = _scoped_dept(officer, department_id)
    stmt = (
        select(Complaint)
        .options(joinedload(Complaint.department))
        .where(Complaint.latitude.is_not(None), Complaint.longitude.is_not(None))
    )
    if dept_id:
        stmt = stmt.where(Complaint.department_id == dept_id)
    if status:
        stmt = stmt.where(Complaint.status == status)
    if priority:
        stmt = stmt.where(Complaint.priority == priority)

    rows = db.execute(stmt.order_by(Complaint.created_at.desc())).scalars().all()
    if overdue_only:
        rows = [c for c in rows if is_sla_overdue(c.status, c.priority, c.created_at)]
    pins = [p for c in rows if (p := serialize_pin(c)) is not None]
    return ComplaintMapResponse(pins=pins, total=len(pins))


@router.get("/complaints/{complaint_id}", response_model=ComplaintOut)
def get_department_complaint(
    complaint_id: int,
    officer: User = Depends(get_current_officer),
    db: Session = Depends(get_db),
) -> ComplaintOut:
    complaint = load_complaint_by_id(db, complaint_id)
    _assert_can_access(officer, complaint)
    return serialize_complaint(complaint)


@router.patch("/complaints/{complaint_id}", response_model=ComplaintOut)
def update_department_complaint(
    complaint_id: int,
    body: OfficerUpdateRequest,
    request: Request,
    officer: User = Depends(get_current_officer),
    db: Session = Depends(get_db),
) -> ComplaintOut:
    complaint = load_complaint_by_id(db, complaint_id)
    _assert_can_access(officer, complaint)

    old_status = complaint.status
    changes: list[str] = []

    if body.department_id is not None and body.department_id != complaint.department_id:
        topic = request.app.state.topics.get(body.department_id)
        target_dept = db.get(Department, body.department_id)
        if target_dept is None and (topic is None or not topic.complaint_enabled):
            raise AppError("unknown_category", "Target department not found.", 422)
        if target_dept is None and topic is not None:
            target_dept = Department(
                id=topic.id,
                name=topic.name,
                names=topic.names,
                description=topic.description,
            )
            db.add(target_dept)
            db.flush()

        old_dept = complaint.department_id
        orig_pred = complaint.predicted_topic_id or old_dept
        complaint.department_id = body.department_id
        complaint.topic_id = body.department_id
        if complaint.assigned_officer_id and body.assigned_officer_id is None:
            complaint.assigned_officer_id = None
        db.add(
            ComplaintCorrection(
                complaint_id=complaint.id,
                original_department_id=orig_pred,
                corrected_department_id=body.department_id,
                corrected_by_user_id=officer.id,
                corrected_by_name=officer.full_name,
                text_snapshot=complaint.description,
                language=complaint.language,
            )
        )
        changes.append(f"Reassigned department from {old_dept} to {body.department_id}")

    if body.status is not None and body.status != complaint.status:
        complaint.status = body.status
        if body.status == "resolved":
            complaint.resolved_at = datetime.now(timezone.utc)
        elif old_status == "resolved":
            complaint.resolved_at = None
        changes.append(f"Status changed from {old_status} to {body.status}")

    if body.priority is not None and body.priority != complaint.priority:
        changes.append(f"Priority changed from {complaint.priority} to {body.priority}")
        complaint.priority = body.priority

    if body.assigned_officer_id is not None:
        assignee = db.get(User, body.assigned_officer_id)
        if assignee is None or not assignee.is_active:
            raise AppError("invalid_assignee", "Selected officer account was not found.", 422)
        if assignee.role == "officer" and assignee.department_id != complaint.department_id:
            raise AppError("invalid_assignee", "Officer belongs to a different department.", 422)
        if complaint.assigned_officer_id != assignee.id:
            complaint.assigned_officer_id = assignee.id
            changes.append(f"Assigned to {assignee.full_name}")

    note_text = (body.note or "").strip()
    if not changes and not note_text:
        raise AppError("no_changes", "Provide a status, priority, department, assignee, or note to update.", 422)

    complaint.needs_review = False
    combined_note = note_text or "; ".join(changes)
    if note_text and changes:
        combined_note = f"{'; '.join(changes)}. {note_text}"

    complaint.updated_at = datetime.now(timezone.utc)
    db.add(
        ComplaintUpdate(
            complaint_id=complaint.id,
            actor_name=officer.full_name,
            actor_role=officer.role,
            actor_user_id=officer.id,
            old_status=old_status,
            new_status=complaint.status,
            note=combined_note,
        )
    )
    db.commit()
    return serialize_complaint(load_complaint_by_id(db, complaint.id))


@router.get("/corrections", response_model=list[ComplaintCorrectionOut])
def list_department_corrections(
    department_id: str | None = None,
    limit: int = Query(default=100, ge=1, le=500),
    officer: User = Depends(get_current_officer),
    db: Session = Depends(get_db),
) -> list[ComplaintCorrectionOut]:
    """List officer department reassignments (restricted to authenticated officers/admins)."""
    dept_id = _scoped_dept(officer, department_id)
    stmt = select(ComplaintCorrection).order_by(ComplaintCorrection.created_at.desc()).limit(limit)
    if dept_id:
        stmt = stmt.where(
            or_(
                ComplaintCorrection.original_department_id == dept_id,
                ComplaintCorrection.corrected_department_id == dept_id,
            )
        )
    rows = db.execute(stmt).scalars().all()
    return [
        ComplaintCorrectionOut(
            id=r.id,
            complaint_id=r.complaint_id,
            original_department_id=r.original_department_id,
            corrected_department_id=r.corrected_department_id,
            corrected_by_user_id=r.corrected_by_user_id,
            corrected_by_name=r.corrected_by_name,
            text_snapshot=r.text_snapshot,
            language=r.language,
            created_at=r.created_at,
        )
        for r in rows
    ]


@router.post("/complaints/{complaint_id}/link-duplicate", response_model=ComplaintOut)
def link_complaint_as_duplicate(
    complaint_id: int,
    body: LinkDuplicateRequest,
    officer: User = Depends(get_current_officer),
    db: Session = Depends(get_db),
) -> ComplaintOut:
    complaint = load_complaint_by_id(db, complaint_id)
    _assert_can_access(officer, complaint)

    if body.master_complaint_id == complaint.id:
        raise AppError("invalid_duplicate_link", "Cannot link a complaint to itself.", 422)

    master = load_complaint_by_id(db, body.master_complaint_id)
    if officer.role != "admin" and master.department_id != officer.department_id:
        raise AppError("forbidden", "Master complaint belongs to another department.", 403)
    if master.linked_to_complaint_id is not None:
        raise AppError(
            "master_is_duplicate",
            "Selected master complaint is already linked as a duplicate of another complaint.",
            422,
        )

    complaint.linked_to_complaint_id = master.id
    complaint.updated_at = datetime.now(timezone.utc)
    db.add(
        ComplaintUpdate(
            complaint_id=complaint.id,
            actor_name=officer.full_name,
            actor_role=officer.role,
            actor_user_id=officer.id,
            old_status=complaint.status,
            new_status=complaint.status,
            note=f"Linked as duplicate of master complaint {master.reference_no}.",
        )
    )
    db.commit()
    return serialize_complaint(load_complaint_by_id(db, complaint.id))


@router.delete("/complaints/{complaint_id}/link-duplicate", response_model=ComplaintOut)
def unlink_complaint_duplicate(
    complaint_id: int,
    officer: User = Depends(get_current_officer),
    db: Session = Depends(get_db),
) -> ComplaintOut:
    complaint = load_complaint_by_id(db, complaint_id)
    _assert_can_access(officer, complaint)
    if complaint.linked_to_complaint_id is None:
        return serialize_complaint(complaint)

    prev_ref = complaint.master_complaint.reference_no if complaint.master_complaint else str(complaint.linked_to_complaint_id)
    complaint.linked_to_complaint_id = None
    complaint.updated_at = datetime.now(timezone.utc)
    db.add(
        ComplaintUpdate(
            complaint_id=complaint.id,
            actor_name=officer.full_name,
            actor_role=officer.role,
            actor_user_id=officer.id,
            old_status=complaint.status,
            new_status=complaint.status,
            note=f"Unlinked duplicate association from {prev_ref}.",
        )
    )
    db.commit()
    return serialize_complaint(load_complaint_by_id(db, complaint.id))


@router.get("/analytics", response_model=OfficerAnalyticsResponse)
def officer_analytics(
    department_id: str | None = None,
    include_hotspots: bool = True,
    cluster_radius_m: float = Query(default=500.0, ge=50.0, le=5000.0),
    cluster_min_samples: int = Query(default=2, ge=2, le=20),
    officer: User = Depends(get_current_officer),
    db: Session = Depends(get_db),
) -> OfficerAnalyticsResponse:
    """Return ward counts, status breakdown, avg/median resolution hours, duplicates, and optional DBSCAN hotspots."""
    dept_id = _scoped_dept(officer, department_id)
    stmt = select(Complaint).options(joinedload(Complaint.department))
    if dept_id:
        stmt = stmt.where(Complaint.department_id == dept_id)
    rows = db.execute(stmt).unique().scalars().all()

    status_counts: Counter[str] = Counter()
    ward_counter: Counter[str] = Counter()
    dept_names: dict[str, str] = {}
    dept_res_hours: dict[str, list[float]] = defaultdict(list)

    linked_duplicates = 0
    needs_review_count = 0
    includes_demo = False

    def _to_utc(dt: datetime) -> datetime:
        return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)

    for c in rows:
        status_counts[c.status] += 1
        ward_counter[c.ward or "Unspecified"] += 1
        dname = c.department.name if c.department else c.department_id
        dept_names[c.department_id] = dname
        if c.is_demo:
            includes_demo = True
        if c.linked_to_complaint_id is not None:
            linked_duplicates += 1
        if c.needs_review and c.status not in ("resolved", "rejected"):
            needs_review_count += 1
        if c.status == "resolved" and c.resolved_at is not None:
            hrs = max(0.0, (_to_utc(c.resolved_at) - _to_utc(c.created_at)).total_seconds() / 3600.0)
            dept_res_hours[c.department_id].append(hrs)

    # Also ensure departments in scope with zero resolved still appear cleanly
    for did, dname in dept_names.items():
        dept_res_hours.setdefault(did, dept_res_hours.get(did, []))

    status_breakdown = {
        st: status_counts.get(st, 0)
        for st in ("submitted", "assigned", "in_progress", "resolved", "rejected")
    }
    ward_counts = [
        WardCountOut(ward=w, count=cnt)
        for w, cnt in ward_counter.most_common()
    ]
    department_resolution = [
        DeptResolutionOut(
            department_id=did,
            department_name=dept_names[did],
            resolved_count=len(hrs),
            avg_hours=round(sum(hrs) / len(hrs), 2) if hrs else None,
            median_hours=round(float(statistics.median(hrs)), 2) if hrs else None,
        )
        for did, hrs in sorted(dept_res_hours.items(), key=lambda item: dept_names[item[0]])
    ]

    corr_stmt = select(func.count(ComplaintCorrection.id))
    if dept_id:
        corr_stmt = corr_stmt.where(
            or_(
                ComplaintCorrection.original_department_id == dept_id,
                ComplaintCorrection.corrected_department_id == dept_id,
            )
        )
    corrections_count = int(db.execute(corr_stmt).scalar_one())

    hotspots: list[HotspotClusterOut] = []
    if include_hotspots:
        geo_rows = [c for c in rows if c.latitude is not None and c.longitude is not None]
        if len(geo_rows) >= cluster_min_samples:
            coords_rad = np.radians([[c.latitude, c.longitude] for c in geo_rows])  # type: ignore[misc]
            labels = DBSCAN(
                eps=cluster_radius_m / 6371000.0,
                min_samples=cluster_min_samples,
                metric="haversine",
            ).fit_predict(coords_rad)
            by_cluster: dict[int, list[Complaint]] = defaultdict(list)
            for c, lbl in zip(geo_rows, labels):
                if int(lbl) >= 0:
                    by_cluster[int(lbl)].append(c)
            for cid, members in sorted(by_cluster.items(), key=lambda kv: -len(kv[1])):
                lat_c = round(sum(m.latitude for m in members if m.latitude is not None) / len(members), 5)
                lng_c = round(sum(m.longitude for m in members if m.longitude is not None) / len(members), 5)
                w_top = Counter(m.ward for m in members if m.ward).most_common(1)
                d_top = Counter(m.department.name if m.department else m.department_id for m in members).most_common(1)
                hotspots.append(
                    HotspotClusterOut(
                        cluster_id=cid,
                        count=len(members),
                        center_lat=lat_c,
                        center_lng=lng_c,
                        top_ward=w_top[0][0] if w_top else None,
                        dominant_department=d_top[0][0] if d_top else "Unknown",
                    )
                )

    return OfficerAnalyticsResponse(
        department_id=dept_id,
        total_complaints=len(rows),
        includes_demo_data=includes_demo,
        linked_duplicates_count=linked_duplicates,
        needs_review_count=needs_review_count,
        corrections_count=corrections_count,
        status_breakdown=status_breakdown,
        ward_counts=ward_counts,
        department_resolution=department_resolution,
        hotspots=hotspots,
    )


@router.post("/sources/check", response_model=list[SourceCheckItem])
async def run_source_link_check(
    request: Request,
    _officer: User = Depends(get_current_officer),
) -> list[SourceCheckItem]:
    return await check_catalog_urls(
        request.app.state.service_catalog,
        request.app.state.channels,
    )
