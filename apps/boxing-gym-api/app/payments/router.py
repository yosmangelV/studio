from typing import Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query, status
from app.auth import require_admin
from app.payments.schemas import (
    PaymentCreate,
    PaymentResponse,
    PaginatedPayments,
    PaymentSummaryResponse,
    PaymentAnalyticsResponse,
    Period,
)
from app.payments import clock, service
from app.payments.service import PaymentAlreadyExistsError, StudentNotFoundError

router = APIRouter(dependencies=[Depends(require_admin)])
students_router = APIRouter(dependencies=[Depends(require_admin)])


@router.post("/", response_model=PaymentResponse, status_code=status.HTTP_201_CREATED)
def create_payment(payload: PaymentCreate, user: dict = Depends(require_admin)):
    try:
        return service.create_payment(payload, created_by=user["sub"])
    except StudentNotFoundError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found")
    except PaymentAlreadyExistsError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Payment already registered for this student and period")


@router.get("/summary", response_model=PaymentSummaryResponse)
def get_summary(period: Optional[Period] = None):
    if not period:
        period = clock.current_period()
    return service.get_summary(period)


@router.get("/analytics", response_model=PaymentAnalyticsResponse)
def get_analytics(
    period: Optional[Period] = None,
    type: Optional[str] = Query(None, pattern=r"^(monthly_fee|material)$"),
):
    if not period:
        period = clock.current_period()
    return service.get_analytics(period, type)


@router.get("/", response_model=PaginatedPayments)
def list_payments(
    type: Optional[str] = Query(None, pattern=r"^(monthly_fee|material)$"),
    period: Optional[Period] = None,
    student_id: Optional[UUID] = None,
    payment_method: Optional[str] = Query(None, pattern=r"^(cash|transfer|bizum)$"),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    return service.get_payments(
        type, period, str(student_id) if student_id else None, payment_method, limit, offset
    )


@router.get("/{payment_id}", response_model=PaymentResponse)
def get_payment(payment_id: UUID):
    payment = service.get_payment_by_id(str(payment_id))
    if not payment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment not found")
    return payment


@router.delete("/{payment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_payment(payment_id: UUID):
    deleted = service.delete_payment(str(payment_id))
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment not found")


@students_router.get("/{student_id}/payments", response_model=PaginatedPayments)
def get_student_payments(
    student_id: UUID,
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    result = service.get_student_payments(str(student_id), limit, offset)
    if result is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found")
    return result
