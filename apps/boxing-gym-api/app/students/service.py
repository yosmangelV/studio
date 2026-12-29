import logging
import math
import secrets
import string
from datetime import date
from postgrest.exceptions import APIError
from app.database import supabase
from app.students import rules
from app.students.schemas import StudentCreate, StudentUpdate

logger = logging.getLogger(__name__)

TABLE = "students"

# Stable detail strings: the panel translates them.
GUARDIAN_REQUIRED = "Guardian name, phone and email are required for students under 18"
NO_EMAIL_FOR_ACCESS = "Student has no email; add one before granting system access"
INVALID_STUDENT = "Invalid student data"
EMAIL_TAKEN = "Email already registered"
EMAIL_HAS_ACCOUNT = "Student has system access; email cannot be removed"
EMAIL_CHANGE_HAS_ACCOUNT = "Student has system access; email cannot be changed"
STUDENT_CHANGED = "Student changed during the request; reload and try again"
AUTH_CREATE_FAILED = "Could not create system user"
AUTH_UPDATE_FAILED = "Could not update system user"
HAS_PAYMENTS = "Student has payments; deactivate instead"

PG_CHECK_VIOLATION = "23514"
PG_NOT_NULL_VIOLATION = "23502"
PG_UNIQUE_VIOLATION = "23505"
PG_FOREIGN_KEY_VIOLATION = "23503"

GUARDIAN_FIELDS = ("guardian_name", "guardian_phone", "guardian_email")
# Columns the list search looks at (guardian ones find siblings).
SEARCH_FIELDS = ("full_name", "email", "guardian_name", "guardian_email")


class StudentError(Exception):
    """A domain error with the HTTP status and stable detail the router returns."""

    status_code = 400
    detail = ""

    def __init__(self, detail: str | None = None):
        if detail is not None:
            self.detail = detail
        super().__init__(self.detail)


class GuardianRequiredError(StudentError):
    status_code = 422
    detail = GUARDIAN_REQUIRED


class NoEmailForAccessError(StudentError):
    status_code = 422
    detail = NO_EMAIL_FOR_ACCESS


class InvalidStudentError(StudentError):
    status_code = 422
    detail = INVALID_STUDENT


class EmailAlreadyExistsError(StudentError):
    status_code = 409
    detail = EMAIL_TAKEN


class EmailHasAccountError(StudentError):
    status_code = 409
    detail = EMAIL_HAS_ACCOUNT


class EmailChangeHasAccountError(StudentError):
    status_code = 409
    detail = EMAIL_CHANGE_HAS_ACCOUNT


class StudentChangedError(StudentError):
    status_code = 409
    detail = STUDENT_CHANGED


class StudentHasPaymentsError(StudentError):
    status_code = 409
    detail = HAS_PAYMENTS


class AuthUserCreationError(StudentError):
    # Stable detail: the Supabase message can include the email, so it is never returned or logged.
    status_code = 400
    detail = AUTH_CREATE_FAILED


class AuthUserUpdateError(StudentError):
    status_code = 502
    detail = AUTH_UPDATE_FAILED


def _translate_write_error(error: APIError) -> None:
    """Raise the domain error for a known Postgres code; otherwise return so the caller re-raises."""
    code = error.code
    if code == PG_UNIQUE_VIOLATION:
        raise EmailAlreadyExistsError() from error
    # 23502: an old row with a blank full_name is normalized to NULL by the trigger.
    if code in (PG_CHECK_VIOLATION, PG_NOT_NULL_VIOLATION):
        raise InvalidStudentError() from error


def _random_password() -> str:
    alphabet = string.ascii_letters + string.digits + "!@#$%"
    return "".join(secrets.choice(alphabet) for _ in range(16))


def _create_auth_user(email: str, permissions: list[str]) -> str:
    try:
        result = supabase.auth.admin.create_user({
            "email": email,
            "password": _random_password(),
            "app_metadata": {"permissions": permissions},
            "email_confirm": True,
        })
        return str(result.user.id)
    except Exception as e:
        logger.warning("Supabase Auth create_user failed: %s", type(e).__name__)
        raise AuthUserCreationError() from e


def _delete_auth_user_quietly(auth_user_id: str) -> None:
    try:
        supabase.auth.admin.delete_user(auth_user_id)
    except Exception as e:
        logger.warning("Could not delete orphan auth user %s: %s", auth_user_id, type(e).__name__)


def _ensure_guardian_if_minor(
    birth_date: date, guardian_values: tuple[str | None, str | None, str | None]
) -> None:
    """Same rule as the `students_normalize()` trigger, evaluated today in the gym's timezone."""
    if rules.is_minor(birth_date, rules.today_local()) and rules.guardian_incomplete(*guardian_values):
        raise GuardianRequiredError()


def _build_permissions_map(auth_user_ids: list[str]) -> dict[str, list[str]]:
    if not auth_user_ids:
        return {}
    all_users = supabase.auth.admin.list_users()
    ids_set = set(auth_user_ids)
    return {
        str(u.id): (u.app_metadata or {}).get("permissions", [])
        for u in all_users
        if str(u.id) in ids_set
    }


def _attach_permissions(student: dict) -> dict:
    auth_id = student.get("auth_user_id")
    if auth_id:
        perms_map = _build_permissions_map([auth_id])
        student["permissions"] = perms_map.get(auth_id, [])
    else:
        student["permissions"] = []
    return student


def get_all_students(search: str | None = None, limit: int = 20, offset: int = 0) -> dict:
    query = supabase.table(TABLE).select("*", count="exact")
    term = (search or "").strip()
    if term:
        # The router rejects the characters that have meaning in a PostgREST filter
        # (comma, parentheses, quotes, backslash), so `term` cannot add or change a condition.
        query = query.or_(",".join(f"{field}.ilike.%{term}%" for field in SEARCH_FIELDS))
    # Stable order: without it two pages can overlap.
    query = query.order("full_name").order("id").range(offset, offset + limit - 1)
    response = query.execute()

    students = response.data
    total = response.count or 0

    auth_ids = [s["auth_user_id"] for s in students if s.get("auth_user_id")]
    perms_map = _build_permissions_map(auth_ids)
    for s in students:
        auth_id = s.get("auth_user_id")
        s["permissions"] = perms_map.get(auth_id, []) if auth_id else []

    return {
        "data": students,
        "total": total,
        "limit": limit,
        "offset": offset,
        "pages": math.ceil(total / limit) if limit > 0 else 0,
    }


def _fetch_row(student_id: str) -> dict | None:
    response = supabase.table(TABLE).select("*").eq("id", student_id).maybe_single().execute()
    if response is None or response.data is None:
        return None
    return response.data


def get_student_by_id(student_id: str) -> dict | None:
    row = _fetch_row(student_id)
    return _attach_permissions(row) if row else None


def create_student(payload: StudentCreate) -> dict:
    guardian = (payload.guardian_name, payload.guardian_phone, payload.guardian_email)
    _ensure_guardian_if_minor(payload.birth_date, guardian)
    if payload.system_access and not payload.email:
        raise NoEmailForAccessError()

    auth_user_id: str | None = None
    if payload.system_access:
        auth_user_id = _create_auth_user(payload.email, payload.system_access.permissions)

    student_data = payload.model_dump(mode="json", exclude={"system_access"})
    student_data["auth_user_id"] = auth_user_id

    try:
        response = supabase.table(TABLE).insert(student_data).execute()
        return response.data[0]
    except APIError as e:
        if auth_user_id:
            _delete_auth_user_quietly(auth_user_id)
        _translate_write_error(e)
        raise


def update_student(student_id: str, payload: StudentUpdate) -> dict | None:
    current = _fetch_row(student_id)
    if current is None:
        return None

    data = payload.model_dump(mode="json", exclude_unset=True, exclude={"system_access"})
    effective = {**current, **data}
    has_account = bool(current.get("auth_user_id"))

    if has_account and "email" in data:
        # Until student-accounts defines the flow, the email of an account cannot change:
        # the Auth user keeps the old one and the two would diverge.
        if data["email"] is None:
            raise EmailHasAccountError()
        if data["email"] != str(rules.clean_email(current.get("email"))):
            raise EmailChangeHasAccountError()
    if payload.system_access and not effective.get("email"):
        raise NoEmailForAccessError()

    creates_account = bool(payload.system_access) and not has_account
    if data or creates_account:
        # Every write to the row is checked by the trigger, so check before touching Auth.
        _ensure_guardian_if_minor(
            date.fromisoformat(str(effective["birth_date"])),
            tuple(effective.get(f) for f in GUARDIAN_FIELDS),
        )

    new_auth_user_id: str | None = None
    if creates_account:
        new_auth_user_id = _create_auth_user(effective["email"], payload.system_access.permissions)
        data["auth_user_id"] = new_auth_user_id

    row: dict | None = None
    if data:
        # With an existing account the row is written first: the database can reject it, Auth cannot.
        # The write is conditional on the state read above, so a concurrent change (email cleared
        # while access is granted, or the other way round) updates no row instead of diverging.
        query = supabase.table(TABLE).update(data).eq("id", student_id)
        guarded = creates_account or "email" in data
        if guarded:
            if has_account:
                query = query.eq("auth_user_id", current["auth_user_id"])
            else:
                query = query.is_("auth_user_id", "null")
            if creates_account:
                # The Auth user was created with `effective["email"]`: the stored email must not move.
                if current.get("email") is None:
                    query = query.is_("email", "null")
                else:
                    query = query.eq("email", current["email"])
        try:
            response = query.execute()
        except APIError as e:
            if new_auth_user_id:
                _delete_auth_user_quietly(new_auth_user_id)
            _translate_write_error(e)
            raise
        row = response.data[0] if response.data else None
        if row is None and guarded:
            if new_auth_user_id:
                _delete_auth_user_quietly(new_auth_user_id)
            raise StudentChangedError()

    if payload.system_access and has_account:
        try:
            supabase.auth.admin.update_user_by_id(
                current["auth_user_id"],
                {"app_metadata": {"permissions": payload.system_access.permissions}},
            )
        except Exception as e:
            logger.warning("Supabase Auth update_user_by_id failed: %s", type(e).__name__)
            raise AuthUserUpdateError() from e

    if not data:
        return get_student_by_id(student_id)
    return _attach_permissions(row) if row else None


def delete_student(student_id: str) -> bool:
    try:
        response = supabase.table(TABLE).delete().eq("id", student_id).execute()
    except APIError as e:
        if e.code == PG_FOREIGN_KEY_VIOLATION:
            raise StudentHasPaymentsError() from e
        raise
    return len(response.data) > 0
