from datetime import datetime
from typing import Literal
from urllib.parse import urlparse

from pydantic import BaseModel, Field, field_validator

from app.core.enums import EventCategory, EventType

AvailabilityStatus = Literal["open", "closed"]
AdminEventStatusFilter = Literal["pending", "published", "rejected", "all"]


def _validate_http_url(value: str, field_label: str) -> str:
    cleaned = value.strip()
    if any(ch.isspace() or ord(ch) < 32 for ch in cleaned):
        raise ValueError(f"{field_label} tidak boleh mengandung spasi atau karakter kontrol.")
    parsed = urlparse(cleaned)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ValueError(f"{field_label} harus berupa URL valid (http:// atau https://).")
    return cleaned


def _validate_stripped_min_length(value: str, min_len: int, field_label: str) -> str:
    cleaned = value.strip()
    if len(cleaned) < min_len:
        raise ValueError(f"{field_label} minimal {min_len} karakter.")
    return cleaned


class EventCreateRequest(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    category: EventCategory
    type: EventType
    description: str = Field(min_length=10, max_length=10000)
    registration_url: str = Field(min_length=8, max_length=500)
    poster_url: str | None = Field(default=None, max_length=500)
    quota: int | None = Field(default=None, ge=1)
    deadline: datetime
    start_date: datetime | None = None
    end_date: datetime | None = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        return _validate_stripped_min_length(value, 3, "Judul event")

    @field_validator("description")
    @classmethod
    def validate_description(cls, value: str) -> str:
        return _validate_stripped_min_length(value, 10, "Deskripsi event")

    @field_validator("registration_url")
    @classmethod
    def validate_registration_url(cls, value: str) -> str:
        return _validate_http_url(value, "URL pendaftaran")

    @field_validator("poster_url")
    @classmethod
    def validate_poster_url(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        return _validate_http_url(value, "URL poster")


class EventUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    category: EventCategory | None = None
    type: EventType | None = None
    description: str | None = Field(default=None, min_length=10, max_length=10000)
    registration_url: str | None = Field(default=None, min_length=8, max_length=500)
    poster_url: str | None = Field(default=None, max_length=500)
    quota: int | None = Field(default=None, ge=1)
    deadline: datetime | None = None
    start_date: datetime | None = None
    end_date: datetime | None = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return _validate_stripped_min_length(value, 3, "Judul event")

    @field_validator("description")
    @classmethod
    def validate_description(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return _validate_stripped_min_length(value, 10, "Deskripsi event")

    @field_validator("registration_url")
    @classmethod
    def validate_registration_url(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return _validate_http_url(value, "URL pendaftaran")

    @field_validator("poster_url")
    @classmethod
    def validate_poster_url(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        return _validate_http_url(value, "URL poster")


class EventModerationRequest(BaseModel):
    status: Literal["published", "rejected"]


class EventResponse(BaseModel):
    id: int
    organizer_id: int
    organizer_name: str
    title: str
    category: str
    type: str
    description: str
    registration_url: str
    poster_url: str | None
    quota: int | None
    deadline: datetime
    start_date: datetime | None
    end_date: datetime | None
    status: str
    availability: AvailabilityStatus
    created_at: datetime
    updated_at: datetime


class EventListResponse(BaseModel):
    items: list[EventResponse]
    total: int
    page: int
    limit: int
    total_pages: int
