from datetime import datetime

from pydantic import BaseModel

from app.schemas.event_schema import AvailabilityStatus


class BookmarkResponse(BaseModel):
    id: int
    event_id: int
    bookmarked_at: datetime


class BookmarkedEventResponse(BaseModel):
    id: int
    event_id: int
    bookmarked_at: datetime
    event_title: str
    event_category: str
    event_type: str
    organizer_name: str
    registration_url: str
    quota: int | None
    event_deadline: datetime
    event_start_date: datetime | None
    availability: AvailabilityStatus
