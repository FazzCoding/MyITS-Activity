from datetime import datetime, timezone
import math

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.enums import EventCategory, EventStatus, EventType
from app.models.event import Event
from app.models.user import User
from app.repositories.event_repository import EventRepository
from app.schemas.event_schema import (
    AdminEventStatusFilter,
    AvailabilityStatus,
    EventCreateRequest,
    EventListResponse,
    EventModerationRequest,
    EventResponse,
    EventUpdateRequest,
)


def ensure_utc(dt: datetime) -> datetime:
    # SQLite returns naive timestamps even for timezone=True columns.
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def compute_availability(deadline: datetime, now: datetime) -> AvailabilityStatus:
    return "open" if ensure_utc(deadline) >= now else "closed"


def _to_event_response(event: Event, now: datetime) -> EventResponse:
    return EventResponse(
        id=event.id,
        organizer_id=event.organizer_id,
        organizer_name=event.organizer.name if event.organizer else "",
        title=event.title,
        category=event.category,
        type=event.type,
        description=event.description,
        registration_url=event.registration_url,
        poster_url=event.poster_url,
        quota=event.quota,
        deadline=ensure_utc(event.deadline),
        start_date=ensure_utc(event.start_date) if event.start_date else None,
        end_date=ensure_utc(event.end_date) if event.end_date else None,
        status=event.status,
        availability=compute_availability(event.deadline, now),
        created_at=ensure_utc(event.created_at),
        updated_at=ensure_utc(event.updated_at),
    )


def _validate_date_range(start_date: datetime | None, end_date: datetime | None) -> None:
    if start_date is not None and end_date is not None:
        if ensure_utc(end_date) < ensure_utc(start_date):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail={
                    "code": "INVALID_DATE_RANGE",
                    "message": "Tanggal selesai tidak boleh lebih awal dari tanggal mulai.",
                },
            )


class EventService:
    def __init__(self, db: Session) -> None:
        self.event_repo = EventRepository(db)

    def _get_owned_event(self, event_id: int, organizer: User) -> Event:
        event = self.event_repo.get_by_id(event_id)
        if event is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={
                    "code": "EVENT_NOT_FOUND",
                    "message": "Event tidak ditemukan.",
                },
            )
        if event.organizer_id != organizer.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "code": "FORBIDDEN",
                    "message": "Anda tidak memiliki izin untuk mengelola event ini.",
                },
            )
        return event

    def list_public_events(
        self,
        *,
        q: str | None = None,
        category: EventCategory | None = None,
        event_type: EventType | None = None,
        availability: AvailabilityStatus | None = None,
        page: int = 1,
        limit: int = 10,
    ) -> EventListResponse:
        now = datetime.now(timezone.utc)
        events, total = self.event_repo.list_published(
            q=q,
            category=category,
            event_type=event_type,
            availability=availability,
            page=page,
            limit=limit,
            now=now,
        )
        total_pages = math.ceil(total / limit) if total > 0 else 0
        return EventListResponse(
            items=[_to_event_response(event, now) for event in events],
            total=total,
            page=page,
            limit=limit,
            total_pages=total_pages,
        )

    def get_public_event(self, event_id: int) -> EventResponse:
        event = self.event_repo.get_published_by_id(event_id)
        if event is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={
                    "code": "EVENT_NOT_FOUND",
                    "message": "Event tidak ditemukan.",
                },
            )
        return _to_event_response(event, datetime.now(timezone.utc))

    def list_organizer_events(self, organizer: User) -> list[EventResponse]:
        now = datetime.now(timezone.utc)
        events = self.event_repo.list_by_organizer(organizer.id)
        return [_to_event_response(event, now) for event in events]

    def create_organizer_event(self, organizer: User, payload: EventCreateRequest) -> EventResponse:
        _validate_date_range(payload.start_date, payload.end_date)

        event = Event(
            organizer_id=organizer.id,
            title=payload.title.strip(),
            category=payload.category.value,
            type=payload.type.value,
            description=payload.description.strip(),
            registration_url=payload.registration_url,
            poster_url=payload.poster_url,
            quota=payload.quota,
            deadline=ensure_utc(payload.deadline),
            start_date=ensure_utc(payload.start_date) if payload.start_date else None,
            end_date=ensure_utc(payload.end_date) if payload.end_date else None,
            status=EventStatus.PENDING.value,
        )
        created = self.event_repo.create(event)
        return _to_event_response(created, datetime.now(timezone.utc))

    def update_organizer_event(
        self,
        event_id: int,
        organizer: User,
        payload: EventUpdateRequest,
    ) -> EventResponse:
        event = self._get_owned_event(event_id, organizer)
        updates = payload.model_dump(exclude_unset=True)

        if "registration_url" in updates and not updates["registration_url"]:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail={
                    "code": "VALIDATION_ERROR",
                    "message": "URL pendaftaran wajib diisi.",
                },
            )

        new_start = updates.get("start_date", event.start_date)
        new_end = updates.get("end_date", event.end_date)
        _validate_date_range(new_start, new_end)

        if "title" in updates and updates["title"] is not None:
            event.title = updates["title"].strip()
        if "category" in updates and updates["category"] is not None:
            event.category = updates["category"].value
        if "type" in updates and updates["type"] is not None:
            event.type = updates["type"].value
        if "description" in updates and updates["description"] is not None:
            event.description = updates["description"].strip()
        if "registration_url" in updates and updates["registration_url"] is not None:
            event.registration_url = updates["registration_url"]
        if "poster_url" in updates:
            event.poster_url = updates["poster_url"]
        if "quota" in updates:
            event.quota = updates["quota"]
        if "deadline" in updates and updates["deadline"] is not None:
            event.deadline = ensure_utc(updates["deadline"])
        if "start_date" in updates:
            event.start_date = ensure_utc(updates["start_date"]) if updates["start_date"] else None
        if "end_date" in updates:
            event.end_date = ensure_utc(updates["end_date"]) if updates["end_date"] else None

        updated = self.event_repo.save(event)
        return _to_event_response(updated, datetime.now(timezone.utc))

    def delete_organizer_event(self, event_id: int, organizer: User) -> None:
        event = self._get_owned_event(event_id, organizer)
        self.event_repo.delete(event)

    def list_admin_events(self, status_filter: AdminEventStatusFilter = "pending") -> list[EventResponse]:
        now = datetime.now(timezone.utc)
        events = self.event_repo.list_for_admin(status_filter)
        return [_to_event_response(event, now) for event in events]

    def moderate_event(self, event_id: int, payload: EventModerationRequest) -> EventResponse:
        event = self.event_repo.get_by_id(event_id)
        if event is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={
                    "code": "EVENT_NOT_FOUND",
                    "message": "Event tidak ditemukan.",
                },
            )
        event.status = payload.status
        updated = self.event_repo.save(event)
        return _to_event_response(updated, datetime.now(timezone.utc))
