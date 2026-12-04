from fastapi import APIRouter, Depends, Header, Query, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.base import get_db
from app.db.models import Department
from app.domain.matching import best_topic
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
    request: Request,
    lat: float = Query(..., ge=-90.0, le=90.0),
    lng: float = Query(..., ge=-180.0, le=180.0),
    topic_id: str | None = None,
    q: str | None = Query(default=None, max_length=500),
    radius_m: float = Query(default=200.0, ge=25.0, le=2000.0),
    db: Session = Depends(get_db),
) -> NearbyComplaintsResponse:
    matches = find_nearby_open_complaints(
        db, latitude=lat, longitude=lng, radius_m=radius_m, topic_id=topic_id
    )
    dup_detector = getattr(request.app.state, "duplicate_detector", None)
    trained_clf = getattr(request.app.state, "trained_classifier", None)
    q_text = (q or "").strip()

    query_topic = topic_id
    if not query_topic and q_text:
        if trained_clf is not None and trained_clf.is_available:
            pred = trained_clf.predict(q_text)
            if pred is not None and pred.confidence >= trained_clf.confidence_threshold:
                query_topic = pred.category_id
        if not query_topic:
            tp, _ = best_topic(request.app.state.topics.all(), q_text, complaint_only=True)
            if tp is not None:
                query_topic = tp.id

    scored: list[tuple] = []
    for c, dist in matches:
        sim: float | None = None
        if q_text and dup_detector is not None and dup_detector.is_available:
            sim = dup_detector.score_pair(
                q_text,
                query_topic,
                f"{c.title} {c.description}",
                c.topic_id,
                float(dist),
            )
        scored.append((c, dist, sim))

    if q_text and any(s is not None for _, _, s in scored):
        scored.sort(key=lambda item: (-(item[2] if item[2] is not None else -1.0), item[1]))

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
                similarity_score=sim,
                created_at=c.created_at,
            )
            for c, dist, sim in scored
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
    predicted_topic_id: str | None = None
    prediction_confidence: float | None = None
    needs_review = False
    trained_clf = getattr(request.app.state, "trained_classifier", None)
    if trained_clf is not None and trained_clf.is_available:
        pred = trained_clf.predict(body.description)
        if pred is not None:
            predicted_topic_id = pred.category_id
            prediction_confidence = pred.confidence
            needs_review = pred.confidence < trained_clf.confidence_threshold
        else:
            needs_review = True

    complaint = create_complaint(
        db,
        request.app.state.topics,
        body,
        predicted_topic_id=predicted_topic_id,
        prediction_confidence=prediction_confidence,
        needs_review=needs_review,
    )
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