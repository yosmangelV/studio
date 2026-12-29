from datetime import date
from enum import Enum
from typing import Optional

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator

from app.students import rules
from app.students.rules import clean_email, clean_text


class StudentLevel(str, Enum):
    beginner = "beginner"
    intermediate = "intermediate"
    advanced = "advanced"


class _Normalized(BaseModel):
    """Normalizes like the `students_normalize()` trigger, so validation sees what will be stored."""

    @field_validator("full_name", "phone", "guardian_name", "guardian_phone", mode="before", check_fields=False)
    @classmethod
    def _trim(cls, value: object) -> object:
        return clean_text(value)

    @field_validator("email", "guardian_email", mode="before", check_fields=False)
    @classmethod
    def _trim_lower(cls, value: object) -> object:
        return clean_email(value)

    @field_validator("birth_date", mode="after", check_fields=False)
    @classmethod
    def _believable_birth_date(cls, value: date | None) -> date | None:
        if value is not None and not rules.birth_date_in_range(value, rules.today_local()):
            raise ValueError(f"birth_date must be between {rules.MIN_BIRTH_YEAR}-01-01 and today")
        return value


class StudentBase(_Normalized):
    full_name: str = Field(..., min_length=2, max_length=100)
    email: Optional[EmailStr] = None
    phone: Optional[str] = Field(None, max_length=20)
    birth_date: date
    enrollment_date: date
    level: StudentLevel
    is_active: bool = True
    weight: Optional[float] = Field(None, gt=0)
    guardian_name: Optional[str] = Field(None, min_length=2, max_length=100)
    guardian_phone: Optional[str] = Field(None, max_length=20)
    guardian_email: Optional[EmailStr] = None


class SystemAccessCreate(BaseModel):
    permissions: list[str]


class StudentCreate(StudentBase):
    system_access: Optional[SystemAccessCreate] = None


REQUIRED_ON_UPDATE = ("full_name", "birth_date", "enrollment_date", "level", "is_active")


class StudentUpdate(_Normalized):
    """PATCH body. A field that is not sent is left alone; an explicit null clears optional fields."""

    full_name: Optional[str] = Field(None, min_length=2, max_length=100)
    email: Optional[EmailStr] = None
    phone: Optional[str] = Field(None, max_length=20)
    birth_date: Optional[date] = None
    enrollment_date: Optional[date] = None
    level: Optional[StudentLevel] = None
    is_active: Optional[bool] = None
    weight: Optional[float] = Field(None, gt=0)
    guardian_name: Optional[str] = Field(None, min_length=2, max_length=100)
    guardian_phone: Optional[str] = Field(None, max_length=20)
    guardian_email: Optional[EmailStr] = None
    system_access: Optional[SystemAccessCreate] = None

    @model_validator(mode="after")
    def _required_fields_cannot_be_null(self) -> "StudentUpdate":
        for name in REQUIRED_ON_UPDATE:
            if name in self.model_fields_set and getattr(self, name) is None:
                raise ValueError(f"{name} cannot be null")
        return self


class StudentResponse(BaseModel):
    # `email` is a plain str: an old row that fails today's validation must not turn the list into a 500.
    id: str
    full_name: str
    email: Optional[str] = None
    phone: Optional[str] = None
    birth_date: date
    enrollment_date: date
    level: StudentLevel
    is_active: bool
    weight: Optional[float] = None
    guardian_name: Optional[str] = None
    guardian_phone: Optional[str] = None
    guardian_email: Optional[str] = None
    auth_user_id: Optional[str] = None
    permissions: list[str] = []
    created_at: str
    updated_at: str


class PaginatedStudents(BaseModel):
    data: list[StudentResponse]
    total: int
    limit: int
    offset: int
    pages: int
