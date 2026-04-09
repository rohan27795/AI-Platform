"""User billing: subscription summary, payment history, downloadable invoice (HTML)."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from fastapi.responses import HTMLResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import CurrentUser
from app.core.exceptions import NotFoundError
from app.dependencies import get_db
from app.schemas.billing import (
    PaymentItemResponse,
    PaymentListResponse,
    SubscriptionResponse,
)
from app.services.billing_service import (
    build_invoice_html,
    get_subscription_view,
    get_user_payment,
    list_user_payments,
)

router = APIRouter(prefix="/billing", tags=["billing"])


@router.get(
    "/subscription",
    response_model=SubscriptionResponse,
    summary="Current subscription plan for the signed-in user",
)
async def get_my_subscription(
    current_user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> SubscriptionResponse:
    data = await get_subscription_view(db, current_user.id)
    return SubscriptionResponse.model_validate(data)


@router.get(
    "/payments",
    response_model=PaymentListResponse,
    summary="Past payments for the signed-in user",
)
async def list_my_payments(
    current_user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
) -> PaymentListResponse:
    rows, total = await list_user_payments(db, current_user.id, skip=skip, limit=limit)
    return PaymentListResponse(
        items=[PaymentItemResponse.model_validate(r) for r in rows],
        total=total,
    )


@router.get(
    "/payments/{payment_id}/invoice",
    response_class=HTMLResponse,
    summary="Download invoice as HTML (print / save as PDF from browser)",
)
async def download_invoice(
    payment_id: uuid.UUID,
    current_user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> HTMLResponse:
    pay = await get_user_payment(db, current_user.id, payment_id)
    if pay is None:
        raise NotFoundError("Payment", str(payment_id))
    html = build_invoice_html(
        invoice_number=pay.invoice_number,
        paid_at=pay.paid_at,
        amount_cents=pay.amount_cents,
        currency=pay.currency,
        description=pay.description,
        customer_email=current_user.email,
    )
    filename = f"invoice-{pay.invoice_number}.html"
    return HTMLResponse(
        content=html,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
