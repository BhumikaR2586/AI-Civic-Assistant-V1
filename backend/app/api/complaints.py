from fastapi import APIRouter, Depends, Header, Query, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.base import get_db
from app.db.models import Department
from app.errors import AppError
from app.schemas.complaints import (
    AnalyzeRequest,
    AnalyzeResponse,
    ComplaintCreateRequest,
    ComplaintOut,
    DepartmentOut,
    DraftRequest,
    DraftResponse,
    NearbyComplaintOut,
    NearbyComplaintsResponse,
)
from app.services.complaint_store import (
    create_complaint,
    find_nearby_open_complaints,
    load_complaint_by_ref,
    serialize_complaint,
    upvote_complaint,
)

router = APIRouter(prefix="/complaints", tags=["complaints"])


@router.get("/departments", response_model=list[DepartmentOut])
def list_departments(db: Session = Depends(get_db)) -> list[DepartmentOut]:
    depts = db.execute(select(Department).order_by(Department.name.asc())).scalars().all()
    return [DepartmentOut(id=d.id, name=d.name, description=d.description) for d in depts]


@router.get("/nearby", response_model=NearbyComplaintsResponse)
def nearby_complaints(
    lat: float = Query(..., ge=-90.0, le=90.0),
    lng: float = Query(..., ge=-180.0, le=180.0),
    topic_id: str | None = None,
    radius_m: float = Query(default=200.0, ge=25.0, le=2000.0),
    db: Session = Depends(get_db),
) -> NearbyComplaintsResponse:
    matches = find_nearby_open_complaints(
        db, latitude=lat, longitude=lng, radius_m=radius_m, topic_id=topic_id
    )
    return NearbyComplaintsResponse(
        complaints=[
            NearbyComplaintOut(
                id=c.id,
                reference_no=c.reference_no,
                topic_id=c.topic_id,
                department_name=c.department.name if c.department else c.department_id,
                title=c.title,
                location_text=c.location_text,
                status=c.status,  # type: ignore[arg-type]
                priority=c.priority,  # type: ignore[arg-type]
                upvotes=c.upvotes,
                distance_m=dist,
                created_at=c.created_at,
            )
            for c, dist in matches
        ]
    )


@router.post("/analyze", response_model=AnalyzeResponse)
async def analyze(body: AnalyzeRequest, request: Request) -> AnalyzeResponse:
    return await request.app.state.complaint_service.analyze(body)


@router.post("/draft", response_model=DraftResponse)
async def draft(body: DraftRequest, request: Request) -> DraftResponse:
    return await request.app.state.complaint_service.draft(body)


@router.post("", response_model=ComplaintOut, status_code=201)
def submit_complaint(
    body: ComplaintCreateRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> ComplaintOut:
    complaint = create_complaint(db, request.app.state.topics, body)
    return serialize_complaint(complaint)


@router.post("/{complaint_id}/upvote", response_model=ComplaintOut)
def support_complaint(
    complaint_id: int,
    request: Request,
    x_support_client: str | None = Header(default=None, alias="X-Support-Client", max_length=64),
    db: Session = Depends(get_db),
) -> ComplaintOut:
    client_key = (x_support_client or "").strip()
    if client_key:
        voter_key = f"client:{client_key}"
    else:
        client_host = request.client.host if request.client else "unknown"
        voter_key = f"ip:{client_host}"
    complaint = upvote_complaint(db, complaint_id, voter_key)
    return serialize_complaint(complaint, mask_citizen=True)


@router.get("/track/{reference_no}", response_model=ComplaintOut)
def track_complaint(
    reference_no: str,
    db: Session = Depends(get_db),
) -> ComplaintOut:
    complaint = load_complaint_by_ref(db, reference_no)
    return serialize_complaint(complaint, mask_citizen=True)