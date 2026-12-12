from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.enums import EventStatus
from app.models.bookmark import Bookmark
from app.models.event import Event


class BookmarkRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_by_user_and_event(self, user_id: int, event_id: int) -> Bookmark | None:
        stmt = select(Bookmark).where(
            Bookmark.user_id == user_id,
            Bookmark.event_id == event_id,
        )
        return self.db.execute(stmt).scalar_one_or_none()

    def list_by_user(self, user_id: int) -> list[Bookmark]:
        stmt = (
            select(Bookmark)
            .join(Bookmark.event)
            .options(joinedload(Bookmark.event).joinedload(Event.organizer))
            .where(
                Bookmark.user_id == user_id,
                Event.status == EventStatus.PUBLISHED.value,
            )
            .order_by(Bookmark.created_at.desc(), Bookmark.id.desc())
        )
        return list(self.db.execute(stmt).scalars().all())

    def create(self, bookmark: Bookmark) -> Bookmark:
        self.db.add(bookmark)
        self.db.commit()
        self.db.refresh(bookmark)
        return bookmark

    def delete(self, bookmark: Bookmark) -> None:
        self.db.delete(bookmark)
        self.db.commit()
