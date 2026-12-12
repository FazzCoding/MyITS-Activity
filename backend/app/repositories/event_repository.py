from datetime import datetime

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.enums import EventCategory, EventStatus, EventType
from app.models.event import Event
from app.schemas.event_schema import AdminEventStatusFilter, AvailabilityStatus


class EventRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_by_id(self, event_id: int) -> Event | None:
        stmt = select(Event).options(joinedload(Event.organizer)).where(Event.id == event_id)
        return self.db.execute(stmt).scalar_one_or_none()

    def get_published_by_id(self, event_id: int) -> Event | None:
        stmt = (
            select(Event)
            .options(joinedload(Event.organizer))
            .where(Event.id == event_id, Event.status == EventStatus.PUBLISHED.value)
        )
        return self.db.execute(stmt).scalar_one_or_none()

    def list_published(
        self,
        *,
        q: str | None = None,
        category: EventCategory | None = None,
        event_type: EventType | None = None,
        availability: AvailabilityStatus | None = None,
        page: int = 1,
        limit: int = 10,
        now: datetime,
    ) -> tuple[list[Event], int]:
        filters = [Event.status == EventStatus.PUBLISHED.value]

        if q and q.strip():
            escaped_q = q.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            pattern = f"%{escaped_q}%"
            filters.append(
                or_(
                    Event.title.ilike(pattern, escape="\\"),
                    Event.description.ilike(pattern, escape="\\"),
                )
            )

        if category is not None:
            filters.append(Event.category == category.value)

        if event_type is not None:
            filters.append(Event.type == event_type.value)

        if availability == "open":
            filters.append(Event.deadline >= now)
        elif availability == "closed":
            filters.append(Event.deadline < now)

        count_stmt = select(func.count(Event.id)).where(*filters)
        total = self.db.execute(count_stmt).scalar_one()

        offset = (page - 1) * limit
        items_stmt = (
            select(Event)
            .options(joinedload(Event.organizer))
            .where(*filters)
            .order_by(Event.deadline.asc(), Event.id.desc())
            .offset(offset)
            .limit(limit)
        )
        items = list(self.db.execute(items_stmt).scalars().all())
        return items, total

    def list_by_organizer(self, organizer_id: int) -> list[Event]:
        stmt = (
            select(Event)
            .options(joinedload(Event.organizer))
            .where(Event.organizer_id == organizer_id)
            .order_by(Event.created_at.desc(), Event.id.desc())
        )
        return list(self.db.execute(stmt).scalars().all())

    def list_for_admin(self, status_filter: AdminEventStatusFilter = "pending") -> list[Event]:
        stmt = select(Event).options(joinedload(Event.organizer))
        if status_filter != "all":
            stmt = stmt.where(Event.status == status_filter)
        stmt = stmt.order_by(Event.created_at.desc(), Event.id.desc())
        return list(self.db.execute(stmt).scalars().all())

    def create(self, event: Event) -> Event:
        self.db.add(event)
        self.db.commit()
        self.db.refresh(event)
        return self.get_by_id(event.id) or event

    def save(self, event: Event) -> Event:
        self.db.commit()
        self.db.refresh(event)
        return self.get_by_id(event.id) or event

    def delete(self, event: Event) -> None:
        self.db.delete(event)
        self.db.commit()
