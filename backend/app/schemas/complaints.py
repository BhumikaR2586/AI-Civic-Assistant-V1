from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.common import Channel, Language, RequestModel

ComplaintStatus = Literal["submitted", "assigned", "in_progress", "resolved", "rejected"]
ComplaintPriority = Literal["low", "medium", "high"]


class AnalyzeRequest(RequestModel):
    description: str = Field(min_length=1, max_length=2000)
    location: str | None = Field(default=None, max_length=300)
    language: Language | None = None


class ExtractedFields(BaseModel):
    description: str
    location: str | None = None
    landmark: str | None = None
    suggested_priority: ComplaintPriority = "medium"


class FollowUpQuestion(BaseModel):
    field: Literal["description", "location"]
    question: str


class AnalyzeResponse(BaseModel):
    category_id: str | None
    category_name: str | None
    confidence: float
    classification_source: Literal["trained_model", "gemini", "rule_based"] | None = None
    explanation_terms: list[str] = Field(default_factory=list)
    extracted: ExtractedFields
    missing_fields: list[str]
    follow_up_questions: list[FollowUpQuestion]
    ready_to_draft: bool
    language: Language
    is_mock: bool


class DraftRequest(RequestModel):
    category_id: str = Field(min_length=1, max_length=64)
    description: str = Field(min_length=1, max_length=2000)
    location: str = Field(min_length=1, max_length=300)
    landmark: str | None = Field(default=None, max_length=200)
    language: Language | None = None


class Draft(BaseModel):
    title: str
    body: str
    fields: dict[str, str]


class DraftResponse(BaseModel):
    draft: Draft
    channel: Channel | None
    other_channels: list[Channel] = Field(default_factory=list)
    next_steps: list[str]
    disclaimer: str
    language: Language
    is_mock: bool = False


class ComplaintCreateRequest(RequestModel):
    category_id: str = Field(min_length=1, max_length=64)
    title: str | None = Field(default=None, max_length=240)
    description: str = Field(min_length=5, max_length=2000)
    location_text: str = Field(min_length=2, max_length=300)
    landmark: str | None = Field(default=None, max_length=200)
    ward: str | None = Field(default=None, max_length=64)
    latitude: float | None = Field(default=None, ge=-90.0, le=90.0)
    longitude: float | None = Field(default=None, ge=-180.0, le=180.0)
    priority: ComplaintPriority = "medium"
    language: Language = "en"
    citizen_name: str | None = Field(default=None, max_length=120)
    citizen_contact: str | None = Field(default=None, max_length=120)


class ComplaintUpdateOut(BaseModel):
    id: int
    actor_name: str
    actor_role: str
    old_status: str | None
    new_status: str
    note: str
    created_at: datetime


class ComplaintOut(BaseModel):
    id: int
    reference_no: str
    topic_id: str
    department_id: str
    department_name: str
    title: str
    description: str
    location_text: str
    landmark: str | None = None
    ward: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    status: ComplaintStatus
    priority: ComplaintPriority
    upvotes: int = 0
    age_hours: float = 0.0
    sla_overdue: bool = False
    language: Language
    assigned_officer_id: int | None = None
    assigned_officer_name: str | None = None
    linked_to_complaint_id: int | None = None
    linked_to_reference_no: str | None = None
    predicted_topic_id: str | None = None
    prediction_confidence: float | None = None
    needs_review: bool = False
    is_demo: bool = False
    created_at: datetime
    updated_at: datetime
    resolved_at: datetime | None = None
    updates: list[ComplaintUpdateOut] = Field(default_factory=list)


class ComplaintListResponse(BaseModel):
    complaints: list[ComplaintOut]
    total: int


class ComplaintMapPin(BaseModel):
    id: int
    reference_no: str
    title: str
    topic_id: str
    department_id: str
    department_name: str
    status: ComplaintStatus
    priority: ComplaintPriority
    upvotes: int = 0
    sla_overdue: bool = False
    location_text: str
    ward: str | None = None
    latitude: float
    longitude: float
    created_at: datetime


class ComplaintMapResponse(BaseModel):
    pins: list[ComplaintMapPin]
    total: int


class OfficerUpdateRequest(RequestModel):
    status: ComplaintStatus | None = None
    priority: ComplaintPriority | None = None
    assigned_officer_id: int | None = None
    department_id: str | None = Field(default=None, max_length=64)
    note: str | None = Field(default=None, max_length=1000)


class LinkDuplicateRequest(RequestModel):
    master_complaint_id: int = Field(..., ge=1)


class ComplaintCorrectionOut(BaseModel):
    id: int
    complaint_id: int
    original_department_id: str
    corrected_department_id: str
    corrected_by_user_id: int | None = None
    corrected_by_name: str
    text_snapshot: str
    language: str
    created_at: datetime


class WardCountOut(BaseModel):
    ward: str
    count: int


class DeptResolutionOut(BaseModel):
    department_id: str
    department_name: str
    resolved_count: int
    avg_hours: float | None = None
    median_hours: float | None = None


class HotspotClusterOut(BaseModel):
    cluster_id: int
    count: int
    center_lat: float
    center_lng: float
    top_ward: str | None = None
    dominant_department: str


class OfficerAnalyticsResponse(BaseModel):
    department_id: str | None = None
    total_complaints: int
    includes_demo_data: bool
    linked_duplicates_count: int
    needs_review_count: int
    corrections_count: int
    status_breakdown: dict[str, int]
    ward_counts: list[WardCountOut]
    department_resolution: list[DeptResolutionOut]
    hotspots: list[HotspotClusterOut] = Field(default_factory=list)


class OfficerStatsResponse(BaseModel):
    department_id: str | None = None
    department_name: str | None = None
    total: int
    submitted: int
    assigned: int
    in_progress: int
    resolved: int
    rejected: int
    high_priority: int
    overdue_sla: int = 0
    needs_review: int = 0


class NearbyComplaintOut(BaseModel):
    id: int
    reference_no: str
    topic_id: str
    department_name: str
    title: str
    location_text: str
    status: ComplaintStatus
    priority: ComplaintPriority
    upvotes: int
    distance_m: int
    similarity_score: float | None = None
    created_at: datetime


class NearbyComplaintsResponse(BaseModel):
    complaints: list[NearbyComplaintOut]


class OfficerSummaryOut(BaseModel):
    id: int
    full_name: str
    email: str
    ward: str | None = None


class DepartmentOut(BaseModel):
    id: str
    name: str
    description: str
