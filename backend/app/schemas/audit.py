import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict


class AccessAuditLogResponse(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID | None
    email: str
    username: str | None
    action: str
    status: str
    failure_reason: str | None
    ip_address: str | None
    user_agent: str | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AccessAuditListResponse(BaseModel):
    items: list[AccessAuditLogResponse]
    total: int
    page: int
    page_size: int


class ViolationDetail(BaseModel):
    category: str | None
    confidence: float | None
    frame_ids: list[int] | None
    timestamp_ms: int | None
    rule: str | None
    agent: str | None
    description: str | None


class AgentAuditEntry(BaseModel):
    id: uuid.UUID
    video_id: uuid.UUID
    video_title: str | None
    status: str
    overall_confidence: float | None
    ai_model: str | None
    processing_time_ms: int | None
    violations: list[ViolationDetail]
    summary: str | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AgentAuditListResponse(BaseModel):
    items: list[AgentAuditEntry]
    total: int
    page: int
    page_size: int
