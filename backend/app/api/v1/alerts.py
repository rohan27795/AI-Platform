"""
Alerts API — real-time moderation alerts from live streams.

GET   /alerts           list recent undismissed alerts for the current user
PATCH /alerts/{id}/dismiss   dismiss a single alert
POST  /alerts/dismiss-all    dismiss all alerts for the current user
"""

import uuid
from typing import Annotated

import structlog
from fastapi import APIRouter, Depends, Query
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import CurrentUser
from app.core.exceptions import NotFoundError
from app.dependencies import get_db
from app.models.alert import Alert
from app.schemas.alerts import AlertListResponse, AlertResponse

router = APIRouter(prefix="/alerts", tags=["alerts"])
logger = structlog.get_logger(__name__)


@router.get(
    "",
    response_model=AlertListResponse,
    summary="List recent alerts for the current user",
)
async def list_alerts(
    current_user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    dismissed: bool = Query(False, description="Include dismissed alerts"),
    limit: int = Query(50, ge=1, le=200),
) -> AlertListResponse:
    q = select(Alert)
    if current_user.tenant_id:
        q = q.where(Alert.tenant_id == current_user.tenant_id)
    if not dismissed:
        q = q.where(Alert.is_dismissed.is_(False))
    q = q.order_by(Alert.created_at.desc()).limit(limit)

    result = await db.execute(q)
    alerts = result.scalars().all()
    return AlertListResponse(
        items=[AlertResponse.model_validate(a) for a in alerts],
        total=len(alerts),
    )


@router.patch(
    "/{alert_id}/dismiss",
    response_model=AlertResponse,
    summary="Dismiss a single alert",
)
async def dismiss_alert(
    alert_id: uuid.UUID,
    current_user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> AlertResponse:
    result = await db.execute(select(Alert).where(Alert.id == alert_id))
    alert = result.scalar_one_or_none()
    if not alert:
        raise NotFoundError("Alert", str(alert_id))

    alert.is_dismissed = True
    await db.flush()
    logger.info("alert_dismissed", alert_id=str(alert_id), user_id=str(current_user.id))
    return AlertResponse.model_validate(alert)


@router.post(
    "/dismiss-all",
    summary="Dismiss all undismissed alerts for the current user",
)
async def dismiss_all_alerts(
    current_user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    q = update(Alert).where(Alert.is_dismissed.is_(False))
    if current_user.tenant_id:
        q = q.where(Alert.tenant_id == current_user.tenant_id)
    q = q.values(is_dismissed=True)

    result = await db.execute(q)
    logger.info("all_alerts_dismissed", user_id=str(current_user.id), count=result.rowcount)
    return {"dismissed": result.rowcount}
