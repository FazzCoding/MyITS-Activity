from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.enums import EventCategory, EventType
from app.schemas.event_schema import AvailabilityStatus, EventListResponse, EventResponse
from app.services.event_service import EventService

router = APIRouter(prefix="/api/events", tags=["Events"])


@router.get("", response_model=EventListResponse)
def list_events(
    q: str | None = Query(default=None),
    category: EventCategory | None = Query(default=None),
    event_type: EventType | None = Query(default=None, alias="type"),
    availability: AvailabilityStatus | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=50),
    db: Session = Depends(get_db),
) -> EventListResponse:
    return EventService(db).list_public_events(
        q=q,
        category=category,
        event_type=event_type,
        availability=availability,
        page=page,
        limit=limit,
    )


@router.get("/{event_id}", response_model=EventResponse)
def get_event_detail(event_id: int, db: Session = Depends(get_db)) -> EventResponse:
    return EventService(db).get_public_event(event_id)
