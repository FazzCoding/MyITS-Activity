from datetime import datetime
import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.core.enums import EventCategory, TeamPostStatus

TeamStatusFilter = Literal["open", "closed", "all"]


def normalize_whatsapp_digits(raw_contact: str) -> str:
    digits = re.sub(r"\D", "", raw_contact)
    if digits.startswith("0"):
        digits = f"62{digits[1:]}"
    elif digits.startswith("8"):
        digits = f"62{digits}"
    return digits


class TeamPostCreateRequest(BaseModel):
    event_id: int | None = Field(default=None, ge=1)
    competition_name: str = Field(min_length=3, max_length=200)
    category: EventCategory
    roles_needed: str = Field(min_length=2, max_length=255)
    slots_needed: int = Field(ge=1, le=50)
    description: str = Field(min_length=10, max_length=2000)
    whatsapp_contact: str = Field(min_length=9, max_length=30)

    @field_validator("competition_name")
    @classmethod
    def validate_competition_name(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 3:
            raise ValueError("Nama lomba minimal 3 karakter.")
        return cleaned

    @field_validator("roles_needed")
    @classmethod
    def validate_roles_needed(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Posisi yang dicari minimal 2 karakter.")
        return cleaned

    @field_validator("description")
    @classmethod
    def validate_description(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 10:
            raise ValueError("Deskripsi minimal 10 karakter.")
        return cleaned

    @field_validator("whatsapp_contact")
    @classmethod
    def validate_whatsapp_contact(cls, value: str) -> str:
        digits = normalize_whatsapp_digits(value)
        if len(digits) < 9 or len(digits) > 16:
            raise ValueError("Nomor WhatsApp harus terdiri dari 9 hingga 16 digit yang valid.")
        return value.strip()


class TeamPostStatusUpdateRequest(BaseModel):
    status: TeamPostStatus


class TeamPostResponse(BaseModel):
    id: int
    creator_id: int
    creator_name: str
    creator_department: str | None
    event_id: int | None
    event_title: str | None
    competition_name: str
    category: str
    roles_needed: str
    slots_needed: int
    description: str
    whatsapp_contact: str
    whatsapp_url: str
    status: str
    created_at: datetime
    updated_at: datetime
