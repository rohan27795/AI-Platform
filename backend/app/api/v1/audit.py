"""
Audit API — admin-only access and agent audit trails.

GET /audit/access   paginated access audit log (login/logout events)
GET /audit/agent    paginated AI moderation audit (violations per video)
"""

from typing import Annotated

import structlog
from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import AdminUser
from app.dependencies import get_db
from app.models.audit import AccessAuditLog
from app.models.moderation import ModerationResult
from app.models.video import Video
from app.schemas.audit import (
    AccessAuditListResponse,
    AccessAuditLogResponse,
    AgentAuditEntry,
    AgentAuditListResponse,
    ViolationDetail,
)

router = APIRouter(prefix="/audit", tags=["audit"])
logger = structlog.get_logger(__name__)


@router.get(
    "/access",
    response_model=AccessAuditListResponse,
    summary="List access audit log entries (admin only)",
)
async def list_access_audit(
    current_user: AdminUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    action: str | None = Query(None, description="Filter by action: login | logout"),
    status: str | None = Query(None, description="Filter by status: success | failure"),
    email: str | None = Query(None, description="Filter by email (partial match)"),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
) -> AccessAuditListResponse:
    q = select(AccessAuditLog)
    if action:
        q = q.where(AccessAuditLog.action == action)
    if status:
        q = q.where(AccessAuditLog.status == status)
    if email:
        q = q.where(AccessAuditLog.email.ilike(f"%{email}%"))

    count_q = select(func.count()).select_from(q.subquery())
    total_result = await db.execute(count_q)
    total = total_result.scalar_one()

    q = q.order_by(AccessAuditLog.created_at.desc())
    q = q.offset((page - 1) * page_size).limit(page_size)

    result = await db.execute(q)
    rows = result.scalars().all()

    return AccessAuditListResponse(
        items=[AccessAuditLogResponse.model_validate(r) for r in rows],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get(
    "/agent",
    response_model=AgentAuditListResponse,
    summary="List AI agent audit entries per video (admin only)",
)
async def list_agent_audit(
    current_user: AdminUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
) -> AgentAuditListResponse:
    q = (
        select(ModerationResult, Video.title.label("video_title"))
        .join(Video, Video.id == ModerationResult.video_id, isouter=True)
        .order_by(ModerationResult.created_at.desc())
    )

    count_q = select(func.count()).select_from(
        select(ModerationResult).subquery()
    )
    total_result = await db.execute(count_q)
    total = total_result.scalar_one()

    q = q.offset((page - 1) * page_size).limit(page_size)
    result = await db.execute(q)
    rows = result.all()

    items: list[AgentAuditEntry] = []
    for row in rows:
        mr: ModerationResult = row[0]
        video_title: str | None = row[1]

        raw_violations = mr.violations or []
        violations = [
            ViolationDetail(
                category=v.get("category"),
                confidence=v.get("confidence"),
                frame_ids=v.get("frame_ids"),
                timestamp_ms=v.get("timestamp_ms"),
                rule=v.get("rule"),
                agent=v.get("agent"),
                description=v.get("description"),
            )
            for v in raw_violations
            if isinstance(v, dict)
        ]

        items.append(
            AgentAuditEntry(
                id=mr.id,
                video_id=mr.video_id,
                video_title=video_title,
                status=mr.status.value if hasattr(mr.status, "value") else str(mr.status),
                overall_confidence=mr.overall_confidence,
                ai_model=mr.ai_model,
                processing_time_ms=mr.processing_time_ms,
                violations=violations,
                summary=mr.summary,
                created_at=mr.created_at,
            )
        )

    return AgentAuditListResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
    )
