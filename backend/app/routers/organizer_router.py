from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_role
from app.core.enums import UserRole
from app.models.user import User
from app.schemas.event_schema import EventCreateRequest, EventResponse, EventUpdateRequest
from app.services.event_service import EventService

router = APIRouter(prefix="/api/organizer", tags=["Organizer"])


@router.get("/events", response_model=list[EventResponse])
def list_organizer_events(
    current_user: User = Depends(require_role(UserRole.ORGANIZER)),
    db: Session = Depends(get_db),
) -> list[EventResponse]:
    return EventService(db).list_organizer_events(current_user)


@router.post("/events", response_model=EventResponse, status_code=status.HTTP_201_CREATED)
def create_event(
    payload: EventCreateRequest,
    current_user: User = Depends(require_role(UserRole.ORGANIZER)),
    db: Session = Depends(get_db),
) -> EventResponse:
    return EventService(db).create_organizer_event(current_user, payload)


@router.put("/events/{event_id}", response_model=EventResponse)
def update_event(
    event_id: int,
    payload: EventUpdateRequest,
    current_user: User = Depends(require_role(UserRole.ORGANIZER)),
    db: Session = Depends(get_db),
) -> EventResponse:
    return EventService(db).update_organizer_event(event_id, current_user, payload)


@router.delete("/events/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_event(
    event_id: int,
    current_user: User = Depends(require_role(UserRole.ORGANIZER)),
    db: Session = Depends(get_db),
) -> Response:
    EventService(db).delete_organizer_event(event_id, current_user)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
