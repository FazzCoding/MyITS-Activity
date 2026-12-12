from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_role
from app.core.enums import UserRole
from app.models.user import User
from app.schemas.event_schema import AdminEventStatusFilter, EventModerationRequest, EventResponse
from app.services.event_service import EventService

router = APIRouter(prefix="/api/admin", tags=["Admin"])


@router.get("/events", response_model=list[EventResponse])
def list_admin_events(
    status: AdminEventStatusFilter = Query(default="pending"),
    _current_user: User = Depends(require_role(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> list[EventResponse]:
    return EventService(db).list_admin_events(status)


@router.patch("/events/{event_id}/status", response_model=EventResponse)
def moderate_event(
    event_id: int,
    payload: EventModerationRequest,
    _current_user: User = Depends(require_role(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> EventResponse:
    return EventService(db).moderate_event(event_id, payload)
