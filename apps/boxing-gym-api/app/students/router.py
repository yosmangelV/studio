from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from app.auth import require_admin, require_instructor
from app.students.schemas import StudentCreate, StudentUpdate, StudentResponse, PaginatedStudents
from app.students import service
from app.students.service import StudentError

# Reads: instructors and admins (require_instructor also admits admins).
# Writes: admins only: they carry system_access.permissions, so a non-admin writer
# could grant admin to anyone, themselves included.
router = APIRouter(dependencies=[Depends(require_instructor)])
admin_only = [Depends(require_admin)]

SEARCH_MAX_LENGTH = 100
SEARCH_PATTERN = r'^[^,()"\'\\\x00-\x1f\x7f]*$'


def _http(error: StudentError) -> HTTPException:
    return HTTPException(status_code=error.status_code, detail=error.detail)


@router.get("/", response_model=PaginatedStudents)
def list_students(
    # Characters with meaning in a PostgREST filter (comma, parentheses, quotes, backslash) and
    # control characters are rejected: the term is interpolated into an `or` filter.
    search: Optional[str] = Query(None, max_length=SEARCH_MAX_LENGTH, pattern=SEARCH_PATTERN),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    return service.get_all_students(search=search, limit=limit, offset=offset)


@router.post("/", response_model=StudentResponse, status_code=status.HTTP_201_CREATED, dependencies=admin_only)
def create_student(payload: StudentCreate):
    try:
        return service.create_student(payload)
    except StudentError as e:
        raise _http(e) from e


@router.get("/{student_id}", response_model=StudentResponse)
def get_student(student_id: str):
    student = service.get_student_by_id(student_id)
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found")
    return student


@router.patch("/{student_id}", response_model=StudentResponse, dependencies=admin_only)
def update_student(student_id: str, payload: StudentUpdate):
    try:
        student = service.update_student(student_id, payload)
    except StudentError as e:
        raise _http(e) from e
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found")
    return student


@router.delete("/{student_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=admin_only)
def delete_student(student_id: str):
    try:
        deleted = service.delete_student(student_id)
    except StudentError as e:
        raise _http(e) from e
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found")
