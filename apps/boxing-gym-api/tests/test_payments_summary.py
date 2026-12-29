"""Monthly payments summary, with the Supabase reads and the clock mocked."""
from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from app.auth import get_current_user
from app.main import app
from app.payments import clock, service
from app.payments.service import PaymentAlreadyExistsError

ADMIN = {"sub": "admin-uuid", "app_metadata": {"permissions": ["admin"]}}
UUID_A = "11111111-1111-4111-8111-111111111111"


def student(sid: str, name: str, enrolled: str = "2024-01-01") -> dict:
    return {"id": sid, "full_name": name, "enrollment_date": enrolled}


def fee(sid: str, year: int, month: int) -> dict:
    return {"student_id": sid, "period_year": year, "period_month": month}


def month_payment(pid: str, sid: str, amount: float = 30.0, method: str = "cash") -> dict:
    return {"id": pid, "student_id": sid, "paid_at": "2027-01-03T10:00:00+00:00",
            "amount": amount, "payment_method": method}


class World:
    """Mutable fixture data served by the mocked reads."""

    def __init__(self):
        self.today = date(2027, 1, 20)
        self.students: list[dict] = []
        self.month_payments: list[dict] = []
        self.prior: list[dict] = []
        self.prior_calls = 0


@pytest.fixture
def world(monkeypatch):
    w = World()
    monkeypatch.setattr(clock, "today_madrid", lambda: w.today)
    monkeypatch.setattr(service, "_fetch_active_students", lambda: w.students)
    monkeypatch.setattr(service, "_fetch_month_payments", lambda y, m: w.month_payments)

    def prior(y, m):
        w.prior_calls += 1
        return w.prior

    monkeypatch.setattr(service, "_fetch_prior_fee_periods", prior)
    return w


@pytest.fixture
def client():
    app.dependency_overrides[get_current_user] = lambda: ADMIN
    yield TestClient(app)
    app.dependency_overrides.clear()


def names(items: list[dict]) -> list[str]:
    return [i["student_name"] for i in items]


def test_paid_pending_overdue_by_due_day(world):
    world.students = [student("a", "Ana"), student("b", "Beto"), student("c", "Cleo")]
    world.month_payments = [month_payment("p1", "a")]

    world.today = date(2027, 1, 5)
    result = service.get_summary("2027-01")
    assert names(result["paid"]) == ["Ana"]
    assert names(result["pending"]) == ["Beto", "Cleo"]
    assert result["overdue"] == []

    world.today = date(2027, 1, 6)
    result = service.get_summary("2027-01")
    assert result["pending"] == []
    assert names(result["overdue"]) == ["Beto", "Cleo"]


def test_madrid_date_is_used_not_utc(monkeypatch):
    class FrozenDatetime(datetime):
        @classmethod
        def now(cls, tz=None):
            return datetime(2026, 12, 31, 23, 30, tzinfo=timezone.utc).astimezone(tz)

    monkeypatch.setattr(clock, "datetime", FrozenDatetime)
    assert clock.today_madrid() == date(2027, 1, 1)
    assert clock.current_period() == "2027-01"
    assert clock.GYM_TIMEZONE == ZoneInfo("Europe/Madrid")


def test_default_period_uses_madrid_month(world, client, monkeypatch):
    world.today = date(2027, 1, 1)
    seen = []
    monkeypatch.setattr(service, "get_summary", lambda p: seen.append(p) or
                        {"period": p, "total_amount": 0, "paid": [], "pending": [],
                         "overdue": [], "at_risk_of_inactivity": []})
    assert client.get("/payments/summary").status_code == 200
    assert seen == ["2027-01"]


def test_past_month_without_payment_is_overdue(world):
    world.students = [student("a", "Ana")]
    result = service.get_summary("2026-12")
    assert names(result["overdue"]) == ["Ana"]


def test_future_month_is_pending_not_overdue(world):
    world.students = [student("a", "Ana")]
    world.prior = [fee("a", 2026, 10)]
    result = service.get_summary("2027-03")
    assert names(result["pending"]) == ["Ana"]
    assert result["overdue"] == []
    assert result["at_risk_of_inactivity"] == []


def test_student_without_history_is_not_at_risk(world):
    world.students = [student("a", "Ana")]
    result = service.get_summary("2027-01")
    assert names(result["overdue"]) == ["Ana"]
    assert result["at_risk_of_inactivity"] == []


def test_last_payment_in_october_queried_in_january_is_at_risk_for_three_months(world):
    world.students = [student("a", "Ana")]
    world.prior = [fee("a", 2026, 9), fee("a", 2026, 10)]
    result = service.get_summary("2027-01")
    assert result["at_risk_of_inactivity"] == [
        {"student_id": "a", "student_name": "Ana", "months_unpaid": 3}
    ]


def test_paid_previous_month_is_not_at_risk(world):
    world.students = [student("a", "Ana")]
    world.prior = [fee("a", 2026, 12)]
    assert service.get_summary("2027-01")["at_risk_of_inactivity"] == []


def test_student_enrolled_after_previous_month_end_is_not_at_risk(world):
    world.students = [student("a", "Ana", enrolled="2027-01-02")]
    world.prior = [fee("a", 2026, 9)]
    assert service.get_summary("2027-01")["at_risk_of_inactivity"] == []


def test_paid_student_is_never_at_risk(world):
    world.students = [student("a", "Ana")]
    world.month_payments = [month_payment("p1", "a")]
    world.prior = [fee("a", 2026, 9)]
    assert service.get_summary("2027-01")["at_risk_of_inactivity"] == []


def test_at_risk_uses_a_single_extra_query(world):
    world.students = [student(str(i), f"S{i}") for i in range(30)]
    world.prior = [fee(str(i), 2026, 9) for i in range(30)]
    result = service.get_summary("2027-01")
    assert len(result["at_risk_of_inactivity"]) == 30
    assert world.prior_calls == 1


def test_prior_payments_of_inactive_students_are_ignored(world):
    world.students = [student("a", "Ana")]
    world.prior = [fee("gone", 2026, 9)]
    assert service.get_summary("2027-01")["at_risk_of_inactivity"] == []


def test_later_enrollment_is_excluded_from_every_list(world):
    world.students = [student("a", "Ana", enrolled="2027-02-01"), student("b", "Beto")]
    world.month_payments = [month_payment("p1", "a")]
    result = service.get_summary("2027-01")
    assert names(result["paid"] + result["pending"] + result["overdue"]) == ["Beto"]


def test_enrollment_after_due_day_is_pending_all_month(world):
    world.students = [student("a", "Ana", enrolled="2027-01-10"), student("b", "Beto")]
    world.today = date(2027, 1, 28)
    result = service.get_summary("2027-01")
    assert names(result["pending"]) == ["Ana"]
    assert names(result["overdue"]) == ["Beto"]


def test_enrollment_before_due_day_follows_normal_rules(world):
    world.students = [student("a", "Ana", enrolled="2027-01-04")]
    world.today = date(2027, 1, 28)
    assert names(service.get_summary("2027-01")["overdue"]) == ["Ana"]


def test_inactive_students_are_not_listed(world):
    # the read already filters is_active, so only active rows can ever reach the summary
    world.students = [student("a", "Ana")]
    world.month_payments = [month_payment("p9", "inactive")]
    result = service.get_summary("2027-01")
    assert result["paid"] == []
    assert names(result["overdue"]) == ["Ana"]


def test_active_students_query_filters_is_active(monkeypatch):
    calls = []

    class Q:
        def __getattr__(self, name):
            def method(*args, **kwargs):
                calls.append((name, args))
                return self
            return method

    q = Q()
    monkeypatch.setattr(service, "_fetch_all", lambda build: build() and [])
    monkeypatch.setattr(service.supabase, "table", lambda _t: q)
    service._fetch_active_students()
    assert ("eq", ("is_active", True)) in calls


def test_total_amount_payment_fields_and_order(world):
    world.students = [student("a", "zoe"), student("b", "Álvaro"), student("c", "ana"), student("d", "Beto")]
    world.month_payments = [
        month_payment("p1", "a", 30.10, "bizum"),
        month_payment("p2", "c", 40.205, "transfer"),
        month_payment("p3", "d", 20.0, "cash"),
    ]
    result = service.get_summary("2027-01")
    assert names(result["paid"]) == ["ana", "Beto", "zoe"]
    assert result["total_amount"] == round(30.10 + 40.205 + 20.0, 2)
    first = result["paid"][0]
    assert first["payment_id"] == "p2" and first["payment_method"] == "transfer"
    assert names(result["overdue"]) == ["Álvaro"]


def test_summary_endpoint_exposes_new_fields(world, client):
    world.students = [student("a", "Ana")]
    world.month_payments = [month_payment("p1", "a", 25.0, "bizum")]
    body = client.get("/payments/summary?period=2027-01").json()
    assert body["total_amount"] == 25.0
    assert body["paid"][0]["payment_id"] == "p1"
    assert body["paid"][0]["payment_method"] == "bizum"


def test_duplicate_monthly_fee_is_409(client, monkeypatch):
    def duplicate(*_a, **_k):
        raise PaymentAlreadyExistsError()

    monkeypatch.setattr(service, "create_payment", duplicate)
    body = {"student_id": UUID_A, "type": "monthly_fee", "period_year": 2027,
            "period_month": 1, "amount": 30, "payment_method": "cash"}
    assert client.post("/payments/", json=body).status_code == 409


def test_invalid_student_uuid_is_422(client):
    body = {"student_id": "not-a-uuid", "type": "monthly_fee", "period_year": 2027,
            "period_month": 1, "amount": 30, "payment_method": "cash"}
    assert client.post("/payments/", json=body).status_code == 422
    assert client.get("/students/not-a-uuid/payments").status_code == 422
    assert client.get("/payments/?student_id=not-a-uuid").status_code == 422
    assert client.delete("/payments/not-a-uuid").status_code == 422


def test_payment_lists_are_ordered_for_stable_pagination(monkeypatch):
    calls = []

    class Result:
        data = []
        count = 0

    class Q:
        def __getattr__(self, name):
            def method(*args, **kwargs):
                calls.append((name, args, tuple(kwargs.items())))
                return self
            return method

        def execute(self):
            return Result()

    monkeypatch.setattr(service.supabase, "table", lambda _t: Q())
    service.get_payments()
    expected = [("order", ("paid_at",), (("desc", True),)), ("order", ("id",), ())]
    assert [c for c in calls if c[0] == "order"] == expected

    calls.clear()

    # student lookup uses maybe_single().execute(); give it a row
    class Found:
        data = {"id": UUID_A}
        count = 0

    class Q2(Q):
        def execute(self):
            return Found() if any(c[0] == "maybe_single" for c in calls) else Result()

    monkeypatch.setattr(service.supabase, "table", lambda _t: Q2())
    service.get_student_payments(UUID_A)
    assert [c for c in calls if c[0] == "order"] == expected


def test_first_days_of_month_only_count_months_already_due(world):
    world.students = [student("a", "Ana"), student("b", "Beto")]
    world.prior = [fee("a", 2026, 10), fee("b", 2026, 11)]
    world.today = date(2027, 1, 1)
    result = service.get_summary("2027-01")
    # January is not due yet: Ana owes Nov and Dec (2), Beto only Dec (1)
    assert result["at_risk_of_inactivity"] == [
        {"student_id": "a", "student_name": "Ana", "months_unpaid": 2}
    ]
    world.today = date(2027, 1, 6)
    result = service.get_summary("2027-01")
    assert {r["student_name"]: r["months_unpaid"] for r in result["at_risk_of_inactivity"]} == {
        "Ana": 3, "Beto": 2}


def test_past_month_counts_every_month_up_to_it(world):
    world.students = [student("a", "Ana")]
    world.prior = [fee("a", 2026, 8)]
    result = service.get_summary("2026-11")
    assert result["at_risk_of_inactivity"][0]["months_unpaid"] == 3


@pytest.mark.parametrize("period", ["2027-13", "2027-00", "0000-01", "2019-12", "2027-1", "abcd-ef", "9999-12", "2027-01\n", "２０２７-０１"])
def test_invalid_period_is_422(client, period):
    for path in ("/payments/summary", "/payments/analytics", "/payments/"):
        assert client.get(path, params={"period": period}).status_code == 422


class FakeBuilder:
    """Mimics postgrest keyset reads; fails on any offset and logs the id cursor of each request."""

    def __init__(self, table: list, log: list, server_cap: int):
        self.table, self.log, self.cap = table, log, server_cap
        self.after = None
        self.size = None

    def gt(self, column, value):
        assert column == "id"
        assert self.after is None, "repeated gt filter"
        self.after = value
        return self

    def range(self, *_):
        raise AssertionError("offset pagination is not allowed")

    def limit(self, size):
        self.size = size
        return self

    def execute(self):
        self.log.append(self.after)
        rows = [r for r in self.table if self.after is None or r["id"] > self.after]
        return type("R", (), {"data": rows[: min(self.size, self.cap)]})()


def test_fetch_all_pages_by_keyset_with_a_fresh_builder_per_page():
    table = [{"id": f"{i:05d}"} for i in range(1005)]
    cursors: list = []
    rows = service._fetch_all(lambda: FakeBuilder(table, cursors, 1000))
    assert len(rows) == 1005
    assert cursors == [None, "00999", "01004"]


def test_fetch_all_survives_a_server_cap_below_the_page_size():
    table = [{"id": f"{i:05d}"} for i in range(250)]
    cursors: list = []
    rows = service._fetch_all(lambda: FakeBuilder(table, cursors, 100))
    assert len(rows) == 250
    assert cursors == [None, "00099", "00199", "00249"]


def test_fetch_all_is_stable_when_rows_are_deleted_between_pages():
    table = [{"id": f"{i:05d}"} for i in range(30)]

    class Deleting(FakeBuilder):
        def execute(self):
            result = super().execute()
            if self.after is None:
                del table[0:5]  # rows already read vanish; offset paging would skip 5 rows
            return result

    rows = service._fetch_all(lambda: Deleting(table, [], 10))
    assert [r["id"] for r in rows] == [f"{i:05d}" for i in range(30)]


def test_fetch_all_has_a_safety_limit_and_one_confirming_request():
    calls = []

    class Endless:
        def gt(self, *_):
            return self

        def limit(self, *_):
            return self

        def execute(self):
            calls.append(1)
            return type("R", (), {"data": [{"id": str(len(calls))}]})()

    with pytest.raises(RuntimeError):
        service._fetch_all(lambda: Endless())
    assert len(calls) == service.MAX_PAGES + 1


def test_exactly_max_pages_of_rows_does_not_fail():
    table = [{"id": f"{i:05d}"} for i in range(service.MAX_PAGES * 10)]
    assert len(service._fetch_all(lambda: FakeBuilder(table, [], 1000), page_size=10)) == len(table)


def test_late_enrollment_month_is_not_counted_as_unpaid(world):
    world.students = [student("a", "Ana", enrolled="2026-12-10")]
    world.prior = [fee("a", 2026, 11)]
    world.today = date(2027, 1, 6)
    assert service.get_summary("2027-01")["at_risk_of_inactivity"] == []


def test_enrollment_before_due_day_counts_its_month(world):
    world.students = [student("a", "Ana", enrolled="2026-12-03")]
    world.prior = [fee("a", 2026, 10)]
    world.today = date(2027, 1, 6)
    result = service.get_summary("2027-01")
    # November predates the enrollment: only December and January are owed
    assert result["at_risk_of_inactivity"][0]["months_unpaid"] == 2


def test_payment_year_above_period_range_is_422(client):
    body = {"student_id": UUID_A, "type": "monthly_fee", "period_year": 2101,
            "period_month": 1, "amount": 30, "payment_method": "cash"}
    assert client.post("/payments/", json=body).status_code == 422
