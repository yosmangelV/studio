"""Students with guardians: minors, optional email, normalization and error mapping.

Supabase is replaced by an in-memory fake, so no database or network is needed.
"""
from datetime import date
from collections.abc import Callable, Iterator
from types import SimpleNamespace
from typing import Any

import pytest
from fastapi.testclient import TestClient
from postgrest.exceptions import APIError

from app.auth import get_current_user
from app.main import app
from app.students import rules, service
import logging

TODAY = date(2027, 1, 15)
ADMIN = {"sub": "admin-uuid", "app_metadata": {"permissions": ["admin"]}}

ADULT = {
    "full_name": "Alumno Ficticio",
    "birth_date": "1990-05-01",
    "enrollment_date": "2024-01-15",
    "level": "beginner",
}
MINOR = {**ADULT, "full_name": "Alumna Ficticia", "birth_date": "2013-06-20"}
GUARDIAN = {
    "guardian_name": "Tutora Ficticia",
    "guardian_phone": "+34600000002",
    "guardian_email": "tutora@example.com",
}


def stored(**overrides: Any) -> dict:
    """A row as Supabase returns it."""
    row = {
        "id": "s1",
        "full_name": "Alumno Ficticio",
        "email": "alumno@example.com",
        "phone": None,
        "birth_date": "1990-05-01",
        "enrollment_date": "2024-01-15",
        "level": "beginner",
        "is_active": True,
        "weight": None,
        "guardian_name": None,
        "guardian_phone": None,
        "guardian_email": None,
        "auth_user_id": None,
        "created_at": "2027-01-01T00:00:00+00:00",
        "updated_at": "2027-01-01T00:00:00+00:00",
    }
    row.update(overrides)
    return row


def pg_error(code: str) -> APIError:
    return APIError({"code": code, "message": "boom", "details": None, "hint": None})


class FakeQuery:
    def __init__(self, db: "FakeSupabase", op: str):
        self.db, self.op, self.payload = db, op, None
        self.calls: list[tuple] = []

    def __getattr__(self, name: str) -> Callable[..., "FakeQuery"]:
        def record(*args: Any, **kwargs: Any) -> "FakeQuery":
            self.calls.append((name, args, kwargs))
            return self
        return record

    def execute(self) -> SimpleNamespace:
        self.db.queries.append(self)
        if self.db.error and self.op in self.db.error_ops:
            raise self.db.error
        if self.op == "select_one":
            return SimpleNamespace(data=self.db.row)
        if self.op == "select_many":
            return SimpleNamespace(data=self.db.rows, count=len(self.db.rows))
        if self.op == "insert":
            return SimpleNamespace(data=[stored(**self.payload)])
        if self.op == "update":
            if not self.db.update_matches:
                return SimpleNamespace(data=[])
            return SimpleNamespace(data=[{**(self.db.row or {}), **self.payload}])
        return SimpleNamespace(data=[self.db.row] if self.db.row else [])


class FakeTable:
    def __init__(self, db: "FakeSupabase"):
        self.db = db

    def select(self, *args: Any, **kwargs: Any) -> FakeQuery:
        q = FakeQuery(self.db, "select_many")
        # `maybe_single()` turns the select into a single-row read.
        def maybe_single() -> FakeQuery:
            q.op = "select_one"
            return q
        q.maybe_single = maybe_single
        return q

    def insert(self, payload: dict) -> FakeQuery:
        q = FakeQuery(self.db, "insert")
        q.payload = payload
        return q

    def update(self, payload: dict) -> FakeQuery:
        q = FakeQuery(self.db, "update")
        q.payload = payload
        return q

    def delete(self) -> FakeQuery:
        return FakeQuery(self.db, "delete")


class FakeAdmin:
    def __init__(self) -> None:
        self.created: list[dict] = []
        self.deleted: list[str] = []
        self.updated: list[str] = []
        self.fail_create = False
        self.fail_update = False
        self.fail_delete = False

    def create_user(self, attrs: dict) -> SimpleNamespace:
        if self.fail_create:
            raise RuntimeError(f"already registered: {attrs['email']}")
        self.created.append(attrs)
        return SimpleNamespace(user=SimpleNamespace(id="auth-1"))

    def delete_user(self, user_id: str) -> None:
        if self.fail_delete:
            raise RuntimeError("secret@example.com")
        self.deleted.append(user_id)

    def update_user_by_id(self, user_id: str, attrs: dict) -> None:
        if self.fail_update:
            raise RuntimeError("boom")
        self.updated.append(user_id)

    def list_users(self) -> list:
        return []


class FakeSupabase:
    def __init__(self) -> None:
        self.update_matches = True
        self.row: dict | None = None
        self.rows: list[dict] = []
        self.error: APIError | None = None
        self.error_ops: tuple[str, ...] = ()
        self.queries: list[FakeQuery] = []
        self.admin = FakeAdmin()
        self.auth = SimpleNamespace(admin=self.admin)

    def table(self, _name: str) -> FakeTable:
        return FakeTable(self)

    def fail(self, code: str, *ops: str) -> None:
        self.error, self.error_ops = pg_error(code), ops

    def writes(self, op: str) -> list[FakeQuery]:
        return [q for q in self.queries if q.op == op]


@pytest.fixture
def db(monkeypatch: pytest.MonkeyPatch) -> FakeSupabase:
    fake = FakeSupabase()
    monkeypatch.setattr(service, "supabase", fake)
    monkeypatch.setattr(rules, "today_local", lambda: TODAY)
    return fake


@pytest.fixture
def client(db: FakeSupabase) -> Iterator[TestClient]:
    app.dependency_overrides[get_current_user] = lambda: ADMIN
    yield TestClient(app)
    app.dependency_overrides.clear()


# --- is_minor -------------------------------------------------------------------------------

def test_leap_day_birthday_turns_18_on_feb_28_like_postgres():
    born = date(2008, 2, 29)
    assert rules.is_minor(born, date(2026, 2, 27)) is True
    assert rules.is_minor(born, date(2026, 2, 28)) is False


def test_regular_birthday_boundary():
    born = date(2009, 1, 15)
    assert rules.is_minor(born, date(2027, 1, 14)) is True
    assert rules.is_minor(born, date(2027, 1, 15)) is False


# --- POST -----------------------------------------------------------------------------------

def test_minor_without_guardian_is_422(client, db):
    r = client.post("/students/", json=MINOR)
    assert r.status_code == 422
    assert r.json()["detail"] == service.GUARDIAN_REQUIRED
    assert db.writes("insert") == []


@pytest.mark.parametrize("missing", list(GUARDIAN))
def test_minor_with_incomplete_guardian_is_422(client, missing):
    body = {**MINOR, **GUARDIAN, missing: "   "}
    assert client.post("/students/", json=body).status_code == 422


def test_minor_with_guardian_and_no_email_is_201(client, db):
    r = client.post("/students/", json={**MINOR, **GUARDIAN})
    assert r.status_code == 201
    body = r.json()
    assert body["email"] is None
    assert body["guardian_email"] == "tutora@example.com"
    assert db.writes("insert")[0].payload["email"] is None


def test_adult_without_email_or_guardian_is_201(client):
    r = client.post("/students/", json=ADULT)
    assert r.status_code == 201
    assert r.json()["email"] is None


def test_blank_email_is_stored_as_null(client, db):
    assert client.post("/students/", json={**ADULT, "email": "   "}).status_code == 201
    assert db.writes("insert")[0].payload["email"] is None


def test_emails_are_trimmed_and_lowercased(client, db):
    body = {**MINOR, **GUARDIAN, "email": " Foo@Example.COM ", "guardian_email": " TUTORA@Example.com "}
    assert client.post("/students/", json=body).status_code == 201
    payload = db.writes("insert")[0].payload
    assert payload["email"] == "foo@example.com"
    assert payload["guardian_email"] == "tutora@example.com"


def test_text_fields_are_trimmed(client, db):
    client.post("/students/", json={**ADULT, "full_name": "  Alumno Ficticio  ", "phone": " +34600000001 "})
    payload = db.writes("insert")[0].payload
    assert payload["full_name"] == "Alumno Ficticio"
    assert payload["phone"] == "+34600000001"


def test_system_access_without_email_is_422_and_never_calls_auth(client, db):
    r = client.post("/students/", json={**ADULT, "system_access": {"permissions": ["student"]}})
    assert r.status_code == 422
    assert r.json()["detail"] == service.NO_EMAIL_FOR_ACCESS
    assert db.admin.created == []
    assert db.writes("insert") == []


def test_check_violation_on_insert_is_422_and_removes_the_new_auth_user(client, db):
    db.fail("23514", "insert")
    body = {**ADULT, "email": "a@example.com", "system_access": {"permissions": ["student"]}}
    r = client.post("/students/", json=body)
    assert r.status_code == 422
    assert r.json()["detail"] == service.INVALID_STUDENT
    assert db.admin.deleted == ["auth-1"]


def test_duplicate_email_on_insert_is_409(client, db):
    db.fail("23505", "insert")
    r = client.post("/students/", json={**ADULT, "email": "a@example.com"})
    assert r.status_code == 409
    assert r.json()["detail"] == service.EMAIL_TAKEN


def test_unknown_database_error_is_not_swallowed(db):
    db.fail("XX000", "insert")
    with pytest.raises(APIError):
        service.create_student(service.StudentCreate(**ADULT))


def test_invalid_email_and_long_guardian_name_are_422(client):
    assert client.post("/students/", json={**ADULT, "email": "nope"}).status_code == 422
    assert client.post("/students/", json={**MINOR, **GUARDIAN, "guardian_name": "x" * 101}).status_code == 422


def test_birthday_on_feb_29_is_adult_on_feb_28_2026(client, db, monkeypatch):
    monkeypatch.setattr(rules, "today_local", lambda: date(2026, 2, 28))
    body = {**ADULT, "birth_date": "2008-02-29"}
    assert client.post("/students/", json=body).status_code == 201
    monkeypatch.setattr(rules, "today_local", lambda: date(2026, 2, 27))
    assert client.post("/students/", json=body).status_code == 422


# --- PATCH ----------------------------------------------------------------------------------

def test_patch_explicit_null_clears_optional_fields(client, db):
    db.row = stored(phone="+34600000001", weight=70.0)
    r = client.patch("/students/s1", json={"phone": None, "weight": None})
    assert r.status_code == 200
    assert db.writes("update")[0].payload == {"phone": None, "weight": None}


def test_patch_leaves_unsent_fields_alone(client, db):
    db.row = stored()
    client.patch("/students/s1", json={"level": "advanced"})
    assert db.writes("update")[0].payload == {"level": "advanced"}


@pytest.mark.parametrize("field", ["full_name", "birth_date", "enrollment_date", "level", "is_active"])
def test_patch_null_on_required_field_is_422(client, db, field):
    db.row = stored()
    assert client.patch("/students/s1", json={field: None}).status_code == 422
    assert db.writes("update") == []


def test_patch_updates_enrollment_date(client, db):
    db.row = stored()
    r = client.patch("/students/s1", json={"enrollment_date": "2023-09-01"})
    assert r.status_code == 200
    assert db.writes("update")[0].payload == {"enrollment_date": "2023-09-01"}


def test_patch_minor_cannot_clear_a_guardian_field(client, db):
    db.row = stored(birth_date="2013-06-20", **GUARDIAN)
    r = client.patch("/students/s1", json={"guardian_phone": None})
    assert r.status_code == 422
    assert r.json()["detail"] == service.GUARDIAN_REQUIRED
    assert db.writes("update") == []


def test_patch_old_minor_row_without_guardian_needs_the_guardian(client, db):
    db.row = stored(birth_date="2013-06-20")
    assert client.patch("/students/s1", json={"is_active": False}).status_code == 422
    assert client.patch("/students/s1", json={"is_active": False, **GUARDIAN}).status_code == 200


def test_patch_making_a_student_a_minor_requires_the_guardian(client, db):
    db.row = stored()
    assert client.patch("/students/s1", json={"birth_date": "2013-06-20"}).status_code == 422


def test_patch_adult_can_clear_the_guardian(client, db):
    db.row = stored(**GUARDIAN)
    r = client.patch("/students/s1", json={"guardian_name": None, "guardian_phone": None, "guardian_email": None})
    assert r.status_code == 200


def test_patch_adult_without_guardian_is_ok(client, db):
    db.row = stored()
    assert client.patch("/students/s1", json={"phone": "+34600000009"}).status_code == 200


def test_patch_turning_18_with_own_email(client, db, monkeypatch):
    monkeypatch.setattr(rules, "today_local", lambda: date(2031, 6, 20))
    db.row = stored(email=None, birth_date="2013-06-20", **GUARDIAN)
    r = client.patch("/students/s1", json={"email": "Propio@Example.com", "guardian_name": None,
                                            "guardian_phone": None, "guardian_email": None})
    assert r.status_code == 200
    assert db.writes("update")[0].payload["email"] == "propio@example.com"


def test_patch_system_access_without_email_is_422_and_never_calls_auth(client, db):
    db.row = stored(email=None)
    r = client.patch("/students/s1", json={"system_access": {"permissions": ["student"]}})
    assert r.status_code == 422
    assert r.json()["detail"] == service.NO_EMAIL_FOR_ACCESS
    assert db.admin.created == []


def test_patch_system_access_uses_the_email_sent_in_the_same_request(client, db):
    db.row = stored(email=None)
    r = client.patch("/students/s1", json={"email": "New@Example.com", "system_access": {"permissions": ["student"]}})
    assert r.status_code == 200
    assert db.admin.created[0]["email"] == "new@example.com"


def test_patch_minor_without_guardian_never_creates_the_auth_user(client, db):
    db.row = stored(email="m@example.com", birth_date="2013-06-20")
    r = client.patch("/students/s1", json={"system_access": {"permissions": ["student"]}})
    assert r.status_code == 422
    assert db.admin.created == []


def test_patch_clearing_email_of_a_student_with_account_is_409(client, db):
    db.row = stored(auth_user_id="auth-9")
    r = client.patch("/students/s1", json={"email": None})
    assert r.status_code == 409
    assert r.json()["detail"] == service.EMAIL_HAS_ACCOUNT
    assert db.writes("update") == []


def test_patch_clearing_email_without_account_is_ok(client, db):
    db.row = stored()
    assert client.patch("/students/s1", json={"email": None}).status_code == 200


def test_patch_duplicate_email_is_409(client, db):
    db.row = stored()
    db.fail("23505", "update")
    r = client.patch("/students/s1", json={"email": "taken@example.com"})
    assert r.status_code == 409
    assert r.json()["detail"] == service.EMAIL_TAKEN


def test_patch_check_violation_is_422(client, db):
    db.row = stored()
    db.fail("23514", "update")
    r = client.patch("/students/s1", json={"phone": "+34600000009"})
    assert r.status_code == 422
    assert r.json()["detail"] == service.INVALID_STUDENT


def test_patch_unknown_student_is_404(client, db):
    db.row = None
    assert client.patch("/students/nope", json={"phone": "+34600000009"}).status_code == 404


# --- DELETE ---------------------------------------------------------------------------------

def test_delete_student_with_payments_is_409(client, db):
    db.row = stored()
    db.fail("23503", "delete")
    r = client.delete("/students/s1")
    assert r.status_code == 409
    assert r.json()["detail"] == service.HAS_PAYMENTS


def test_delete_ok_and_not_found(client, db):
    db.row = stored()
    assert client.delete("/students/s1").status_code == 204
    db.row = None
    assert client.delete("/students/s1").status_code == 404


# --- GET list -------------------------------------------------------------------------------

def test_list_with_null_email_and_legacy_email_is_200(client, db):
    db.rows = [stored(email=None, **GUARDIAN), stored(id="s2", email="not-an-email")]
    r = client.get("/students/")
    assert r.status_code == 200
    assert [s["email"] for s in r.json()["data"]] == [None, "not-an-email"]


def test_list_has_a_stable_order(client, db):
    client.get("/students/")
    calls = [c for c in db.queries[0].calls if c[0] == "order"]
    assert [c[1][0] for c in calls] == ["full_name", "id"]


def test_search_covers_student_and_guardian_fields(client, db):
    client.get("/students/", params={"search": "ficticia"})
    (_, args, _), = [c for c in db.queries[0].calls if c[0] == "or_"]
    assert args[0] == (
        "full_name.ilike.%ficticia%,email.ilike.%ficticia%,"
        "guardian_name.ilike.%ficticia%,guardian_email.ilike.%ficticia%"
    )


def test_search_accepts_an_email_fragment(client, db):
    assert client.get("/students/", params={"search": "tutora@example.com"}).status_code == 200


@pytest.mark.parametrize("term", ["a,b", "a(b", "a)b", 'a"b', "a'b", "a\\b", "x),id.neq.0,(y", "a\nb"])
def test_search_with_filter_syntax_is_422_and_never_reaches_the_database(client, db, term):
    assert client.get("/students/", params={"search": term}).status_code == 422
    assert db.queries == []


def test_search_longer_than_100_is_422(client, db):
    assert client.get("/students/", params={"search": "a" * 101}).status_code == 422
    assert client.get("/students/", params={"search": "a" * 100}).status_code == 200


def test_blank_search_adds_no_filter(client, db):
    client.get("/students/", params={"search": "   "})
    assert [c for c in db.queries[0].calls if c[0] == "or_"] == []


# --- accounts: email lock, write order, stable errors, logging ---------------------------------

def test_patch_changing_email_of_a_student_with_account_is_409(client, db):
    db.row = stored(auth_user_id="auth-9")
    r = client.patch("/students/s1", json={"email": "other@example.com"})
    assert r.status_code == 409
    assert r.json()["detail"] == service.EMAIL_CHANGE_HAS_ACCOUNT
    assert db.writes("update") == []


def test_patch_same_email_with_other_case_for_account_holder_is_ok(client, db):
    db.row = stored(auth_user_id="auth-9", email="alumno@example.com")
    r = client.patch("/students/s1", json={"email": " ALUMNO@example.com "})
    assert r.status_code == 200


def test_permissions_update_writes_the_row_before_auth(client, db):
    db.row = stored(auth_user_id="auth-9")
    order: list[str] = []
    real_execute = FakeQuery.execute
    db.admin.update_user_by_id = lambda *_: order.append("auth")
    FakeQuery.execute = lambda self: (order.append(self.op), real_execute(self))[1]
    try:
        r = client.patch("/students/s1", json={"phone": "+34600000009", "system_access": {"permissions": ["student"]}})
    finally:
        FakeQuery.execute = real_execute
    assert r.status_code == 200
    assert order.index("update") < order.index("auth")


def test_row_rejected_means_auth_permissions_are_not_touched(client, db):
    db.row = stored(auth_user_id="auth-9")
    db.fail("23514", "update")
    r = client.patch("/students/s1", json={"phone": "x", "system_access": {"permissions": ["student"]}})
    assert r.status_code == 422
    assert db.admin.updated == []


def test_auth_update_failure_is_a_controlled_502(client, db, caplog):
    db.row = stored(auth_user_id="auth-9")
    db.admin.fail_update = True
    r = client.patch("/students/s1", json={"system_access": {"permissions": ["student"]}})
    assert r.status_code == 502
    assert r.json()["detail"] == service.AUTH_UPDATE_FAILED


def test_auth_create_failure_has_a_stable_detail_without_the_supabase_text(client, db, caplog):
    db.admin.fail_create = True
    with caplog.at_level(logging.WARNING):
        r = client.post("/students/", json={**ADULT, "email": "leak@example.com", "system_access": {"permissions": ["student"]}})
    assert r.status_code == 400
    assert r.json()["detail"] == service.AUTH_CREATE_FAILED
    assert "leak@example.com" not in caplog.text


def test_orphan_auth_user_cleanup_failure_is_logged_without_the_email(client, db, caplog):
    db.fail("23514", "insert")
    db.admin.fail_delete = True
    body = {**ADULT, "email": "leak@example.com", "system_access": {"permissions": ["student"]}}
    with caplog.at_level(logging.WARNING):
        r = client.post("/students/", json=body)
    assert r.status_code == 422
    assert "auth-1" in caplog.text
    assert "secret@example.com" not in caplog.text and "leak@example.com" not in caplog.text


def test_unexpected_database_error_is_a_generic_500_and_logs_only_code_and_route(db, caplog):
    app.dependency_overrides[get_current_user] = lambda: ADMIN
    try:
        db.fail("XX000", "insert")
        db.error = APIError({"code": "XX000", "message": "Key (email)=(leak@example.com) exists", "details": "row"})
        with caplog.at_level(logging.ERROR):
            r = TestClient(app).post("/students/", json=ADULT)
    finally:
        app.dependency_overrides.clear()
    assert r.status_code == 500
    assert r.json() == {"detail": "Internal server error"}
    assert "XX000" in caplog.text and "/students/" in caplog.text
    assert "leak@example.com" not in caplog.text and "leak@example.com" not in r.text


def test_patch_response_keeps_the_permissions_of_an_account(client, db, monkeypatch):
    db.row = stored(auth_user_id="auth-9")
    monkeypatch.setattr(service, "_build_permissions_map", lambda ids: {"auth-9": ["student"]})
    r = client.patch("/students/s1", json={"phone": "+34600000009"})
    assert r.status_code == 200
    assert r.json()["permissions"] == ["student"]


# --- birth date range -------------------------------------------------------------------------

@pytest.mark.parametrize("birth_date", ["9982-01-01", "1899-12-31", "2027-01-16"])
def test_impossible_birth_date_is_422_on_post_and_patch(client, db, birth_date):
    assert client.post("/students", json={**ADULT, "birth_date": birth_date}).status_code == 422
    db.row = stored()
    assert client.patch("/students/s1", json={"birth_date": birth_date}).status_code == 422
    assert db.writes("insert") == [] and db.writes("update") == []


def test_is_minor_never_overflows():
    assert rules.is_minor(date(9999, 12, 31), TODAY) is True


def test_birth_date_today_and_1900_are_accepted(client, db):
    assert client.post("/students", json={**MINOR, **GUARDIAN, "birth_date": "2027-01-15"}).status_code == 201
    assert client.post("/students", json={**ADULT, "birth_date": "1900-01-01"}).status_code == 201


# --- not null violation -------------------------------------------------------------------------

def test_not_null_violation_on_patch_is_422(client, db):
    db.row = stored(full_name="   ")
    db.fail("23502", "update")
    r = client.patch("/students/s1", json={"phone": "+34600000009"})
    assert r.status_code == 422
    assert r.json()["detail"] == service.INVALID_STUDENT


# --- concurrent email change and access grant -----------------------------------------------------

def _filters(query: FakeQuery) -> list[tuple]:
    return [(name, args) for name, args, _ in query.calls if name in ("eq", "is_")]


def test_clearing_email_requires_that_there_is_still_no_account(client, db):
    db.row = stored()
    assert client.patch("/students/s1", json={"email": None}).status_code == 200
    assert _filters(db.writes("update")[0]) == [("eq", ("id", "s1")), ("is_", ("auth_user_id", "null"))]


def test_clearing_email_loses_the_race_against_an_access_grant_is_409(client, db):
    db.row = stored()
    db.update_matches = False  # the account was linked after the read
    r = client.patch("/students/s1", json={"email": None})
    assert r.status_code == 409
    assert r.json()["detail"] == service.STUDENT_CHANGED


def test_granting_access_requires_no_account_and_the_email_that_was_read(client, db):
    db.row = stored()
    r = client.patch("/students/s1", json={"system_access": {"permissions": ["student"]}})
    assert r.status_code == 200
    assert _filters(db.writes("update")[0]) == [
        ("eq", ("id", "s1")),
        ("is_", ("auth_user_id", "null")),
        ("eq", ("email", "alumno@example.com")),
    ]


def test_granting_access_loses_the_race_against_an_email_change_and_removes_the_auth_user(client, db):
    db.row = stored()
    db.update_matches = False  # the email changed or was cleared after the read
    r = client.patch("/students/s1", json={"system_access": {"permissions": ["student"]}})
    assert r.status_code == 409
    assert r.json()["detail"] == service.STUDENT_CHANGED
    assert db.admin.deleted == ["auth-1"]


def test_granting_access_to_a_row_without_email_in_db_filters_email_is_null(client, db):
    db.row = stored(email=None)
    r = client.patch("/students/s1", json={"email": "new@example.com", "system_access": {"permissions": ["student"]}})
    assert r.status_code == 200
    assert ("is_", ("email", "null")) in _filters(db.writes("update")[0])


def test_unrelated_edit_has_no_extra_filters_and_missing_row_is_404(client, db):
    db.row = stored()
    client.patch("/students/s1", json={"phone": "+34600000009"})
    assert _filters(db.writes("update")[0]) == [("eq", ("id", "s1"))]
    db.update_matches = False
    assert client.patch("/students/s1", json={"phone": "+34600000008"}).status_code == 404
