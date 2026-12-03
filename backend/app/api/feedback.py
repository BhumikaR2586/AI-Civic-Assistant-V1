from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.base import get_db
from app.db.models import FeedbackEntry
from app.schemas.feedback import FeedbackRequest, FeedbackResponse

router = APIRouter(tags=["feedback"])


@router.post("/feedback", response_model=FeedbackResponse, status_code=202)
def feedback(body: FeedbackRequest, db: Session = Depends(get_db)) -> FeedbackResponse:
    db.add(
        FeedbackEntry(
            rating=body.rating,
            request_id=body.request_id,
            comment=body.comment,
        )
    )
    db.commit()
    return FeedbackResponse(ok=True)