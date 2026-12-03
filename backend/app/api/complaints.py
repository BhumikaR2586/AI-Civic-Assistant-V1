from fastapi import APIRouter, Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.base import get_db
from app.db.models import Department
from app.schemas.complaints import (
    AnalyzeRequest,
    AnalyzeResponse,
    ComplaintCreateRequest,
    ComplaintOut,
    DepartmentOut,
    DraftRequest,
    DraftResponse,
)
from app.services.complaint_store import (
    create_complaint,
    load_complaint_by_ref,
    serialize_complaint,
)

router = APIRouter(prefix="/complaints", tags=["complaints"])


@router.get("/departments", response_model=list[DepartmentOut])
def list_departments(db: Session = Depends(get_db)) -> list[DepartmentOut]:
    depts = db.execute(select(Department).order_by(Department.name.asc())).scalars().all()
    return [DepartmentOut(id=d.id, name=d.name, description=d.description) for d in depts]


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


@router.get("/track/{reference_no}", response_model=ComplaintOut)
def track_complaint(
    reference_no: str,
    db: Session = Depends(get_db),
) -> ComplaintOut:
    complaint = load_complaint_by_ref(db, reference_no)
    return serialize_complaint(complaint)