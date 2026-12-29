from datetime import date, timedelta
from typing import Any, Callable, Optional
from postgrest.exceptions import APIError
from app.database import supabase
from app.payments import clock
from app.payments.schemas import PaymentCreate

TABLE = "payments"
STUDENTS_TABLE = "students"

# Day of the month by which the monthly fee is expected; from the next day it is overdue.
MONTHLY_FEE_DUE_DAY = 5


class PaymentAlreadyExistsError(Exception):
    pass


class StudentNotFoundError(Exception):
    pass


def create_payment(payload: PaymentCreate, created_by: str) -> dict:
    student = supabase.table(STUDENTS_TABLE).select("id").eq("id", payload.student_id).maybe_single().execute()
    if not student.data:
        raise StudentNotFoundError()

    data = payload.model_dump(mode="json")
    data["created_by"] = created_by

    try:
        response = supabase.table(TABLE).insert(data).execute()
        return response.data[0]
    except APIError as e:
        if "23505" in str(e):
            raise PaymentAlreadyExistsError()
        raise


def get_payments(
    type: Optional[str] = None,
    period: Optional[str] = None,
    student_id: Optional[str] = None,
    payment_method: Optional[str] = None,
    limit: int = 20,
    offset: int = 0,
) -> dict:
    query = supabase.table(TABLE).select("*", count="exact")

    if type:
        query = query.eq("type", type)
    if student_id:
        query = query.eq("student_id", student_id)
    if payment_method:
        query = query.eq("payment_method", payment_method)
    if period:
        year, month = period.split("-")
        query = query.eq("period_year", int(year)).eq("period_month", int(month))

    response = query.order("paid_at", desc=True).order("id").range(offset, offset + limit - 1).execute()
    return {"data": response.data, "total": response.count, "limit": limit, "offset": offset}


def get_payment_by_id(payment_id: str) -> dict | None:
    response = supabase.table(TABLE).select("*").eq("id", payment_id).maybe_single().execute()
    return response.data


def delete_payment(payment_id: str) -> bool:
    response = supabase.table(TABLE).delete().eq("id", payment_id).execute()
    return len(response.data) > 0


def get_student_payments(student_id: str, limit: int = 20, offset: int = 0) -> dict | None:
    student = supabase.table(STUDENTS_TABLE).select("id").eq("id", student_id).maybe_single().execute()
    if not student.data:
        return None

    response = (
        supabase.table(TABLE)
        .select("*", count="exact")
        .eq("student_id", student_id)
        .order("paid_at", desc=True)
        .order("id")
        .range(offset, offset + limit - 1)
        .execute()
    )
    return {"data": response.data, "total": response.count, "limit": limit, "offset": offset}


PAGE_SIZE = 1000
MAX_PAGES = 100


def _fetch_all(build_query: Callable[[], Any], page_size: int = PAGE_SIZE) -> list[dict]:
    """Read every row of a query with keyset pagination.

    `build_query` must select `id` and order by `id`. Each page is a fresh builder (postgrest
    builders are mutable) filtered with `id > last_id`, so rows inserted or deleted between pages
    cannot be skipped or duplicated. The server may cap rows below `page_size`, so paging only
    stops on an empty page. One extra request beyond MAX_PAGES confirms the end before failing.
    """
    rows: list[dict] = []
    last_id = None
    for _ in range(MAX_PAGES + 1):
        query = build_query()
        if last_id is not None:
            query = query.gt("id", last_id)
        page = query.limit(page_size).execute().data
        if not page:
            return rows
        rows.extend(page)
        last_id = page[-1]["id"]
    raise RuntimeError("Pagination safety limit reached")


def _fetch_active_students() -> list[dict]:
    return _fetch_all(
        lambda: supabase.table(STUDENTS_TABLE)
        .select("id, full_name, enrollment_date")
        .eq("is_active", True)
        .order("id")
    )


def _fetch_month_payments(year: int, month: int) -> list[dict]:
    return _fetch_all(
        lambda: supabase.table(TABLE)
        .select("id, student_id, paid_at, amount, payment_method")
        .eq("type", "monthly_fee")
        .eq("period_year", year)
        .eq("period_month", month)
        .order("id")
    )


def _fetch_prior_fee_periods(year: int, month: int) -> list[dict]:
    """Monthly fees for periods before the queried one (one query, not one per student)."""
    return _fetch_all(
        lambda: supabase.table(TABLE)
        .select("id, student_id, period_year, period_month")
        .eq("type", "monthly_fee")
        .or_(f"period_year.lt.{year},and(period_year.eq.{year},period_month.lt.{month})")
        .order("id")
    )


def _month_index(year: int, month: int) -> int:
    return year * 12 + month


def _last_day_of_month(year: int, month: int) -> date:
    next_year, next_month = (year + 1, 1) if month == 12 else (year, month + 1)
    return date(next_year, next_month, 1) - timedelta(days=1)


def get_summary(period: str) -> dict:
    year, month = map(int, period.split("-"))
    today = clock.today_madrid()
    queried = _month_index(year, month)
    current = _month_index(today.year, today.month)
    # The queried month is due once it is past, or it is the current one after the due day.
    queried_is_due = queried < current or (queried == current and today.day > MONTHLY_FEE_DUE_DAY)
    month_end = _last_day_of_month(year, month)
    prev_end = date(year, month, 1) - timedelta(days=1)

    students = _fetch_active_students()
    paid_map = {p["student_id"]: p for p in _fetch_month_payments(year, month)}

    last_paid: dict[str, int] = {}
    active_ids = {student["id"] for student in students}
    for row in _fetch_prior_fee_periods(year, month):
        if row["student_id"] not in active_ids:
            continue
        idx = _month_index(row["period_year"], row["period_month"])
        sid = row["student_id"]
        if idx > last_paid.get(sid, 0):
            last_paid[sid] = idx

    paid, pending, overdue, at_risk = [], [], [], []

    for student in students:
        sid = student["id"]
        name = student["full_name"]
        enrolled = date.fromisoformat(student["enrollment_date"])

        if enrolled > month_end:
            continue

        if sid in paid_map:
            p = paid_map[sid]
            paid.append({
                "payment_id": p["id"],
                "student_id": sid,
                "student_name": name,
                "paid_at": p["paid_at"],
                "amount": p["amount"],
                "payment_method": p["payment_method"],
            })
            continue

        enrolled_this_month = (enrolled.year, enrolled.month) == (year, month)
        grace_after_enrollment = enrolled_this_month and enrolled.day > MONTHLY_FEE_DUE_DAY
        entry = {"student_id": sid, "student_name": name}
        if not queried_is_due or grace_after_enrollment:
            pending.append(entry)
        else:
            overdue.append(entry)

        # Months already due count; a late enrollment month is never due, so counting starts
        # after the later of the last payment and the month before the first due month.
        last_due = queried if queried_is_due and not grace_after_enrollment else queried - 1
        first_due = _month_index(enrolled.year, enrolled.month) + (enrolled.day > MONTHLY_FEE_DUE_DAY)
        last = last_paid.get(sid)
        if queried <= current and last is not None and enrolled <= prev_end:
            months_unpaid = last_due - max(last, first_due - 1)
            if months_unpaid >= 2:
                at_risk.append({**entry, "months_unpaid": months_unpaid})

    def by_name(item: dict):
        return item["student_name"].casefold()

    paid.sort(key=by_name)
    pending.sort(key=by_name)
    overdue.sort(key=by_name)
    at_risk.sort(key=by_name)
    total = round(sum(float(p["amount"]) for p in paid), 2)

    return {
        "period": period,
        "total_amount": total,
        "paid": paid,
        "pending": pending,
        "overdue": overdue,
        "at_risk_of_inactivity": at_risk,
    }


def get_analytics(period: str, type: Optional[str] = None) -> dict:
    year, month = map(int, period.split("-"))
    start = f"{year:04d}-{month:02d}-01"
    end_year, end_month = (year + 1, 1) if month == 12 else (year, month + 1)
    end = f"{end_year:04d}-{end_month:02d}-01"

    # monthly_fee uses period_year/period_month to avoid UTC timezone drift on paid_at
    # material has no period fields so it uses paid_at
    if type == "monthly_fee":
        payments = (
            supabase.table(TABLE)
            .select("payment_method, amount")
            .eq("type", "monthly_fee")
            .eq("period_year", year)
            .eq("period_month", month)
            .execute()
            .data
        )
    elif type == "material":
        payments = (
            supabase.table(TABLE)
            .select("payment_method, amount")
            .eq("type", "material")
            .gte("paid_at", start)
            .lt("paid_at", end)
            .execute()
            .data
        )
    else:
        monthly = (
            supabase.table(TABLE)
            .select("payment_method, amount")
            .eq("type", "monthly_fee")
            .eq("period_year", year)
            .eq("period_month", month)
            .execute()
            .data
        )
        material = (
            supabase.table(TABLE)
            .select("payment_method, amount")
            .eq("type", "material")
            .gte("paid_at", start)
            .lt("paid_at", end)
            .execute()
            .data
        )
        payments = monthly + material
    by_method = {m: {"count": 0, "amount": 0.0} for m in ("cash", "transfer", "bizum")}
    total = 0.0

    for p in payments:
        m = p["payment_method"]
        a = float(p["amount"])
        by_method[m]["count"] += 1
        by_method[m]["amount"] += a
        total += a

    return {
        "period": period,
        "total_amount": round(total, 2),
        "total_payments": len(payments),
        "by_method": by_method,
    }
