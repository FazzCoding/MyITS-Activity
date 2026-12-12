from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.bookmark import Bookmark
from app.models.user import User
from app.repositories.bookmark_repository import BookmarkRepository
from app.repositories.event_repository import EventRepository
from app.schemas.bookmark_schema import BookmarkedEventResponse, BookmarkResponse
from app.services.event_service import compute_availability, ensure_utc


class BookmarkService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.bookmark_repo = BookmarkRepository(db)
        self.event_repo = EventRepository(db)

    def list_my_bookmarks(self, student: User) -> list[BookmarkedEventResponse]:
        now = datetime.now(timezone.utc)
        bookmarks = self.bookmark_repo.list_by_user(student.id)
        return [
            BookmarkedEventResponse(
                id=bm.id,
                event_id=bm.event_id,
                bookmarked_at=ensure_utc(bm.created_at),
                event_title=bm.event.title,
                event_category=bm.event.category,
                event_type=bm.event.type,
                organizer_name=bm.event.organizer.name if bm.event.organizer else "",
                registration_url=bm.event.registration_url,
                quota=bm.event.quota,
                event_deadline=ensure_utc(bm.event.deadline),
                event_start_date=ensure_utc(bm.event.start_date) if bm.event.start_date else None,
                availability=compute_availability(bm.event.deadline, now),
            )
            for bm in bookmarks
        ]

    def add_bookmark(self, event_id: int, student: User) -> BookmarkResponse:
        event = self.event_repo.get_published_by_id(event_id)
        if event is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={
                    "code": "EVENT_NOT_FOUND",
                    "message": "Event tidak ditemukan.",
                },
            )

        if self.bookmark_repo.get_by_user_and_event(student.id, event_id) is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "code": "ALREADY_BOOKMARKED",
                    "message": "Event ini sudah ada di daftar tersimpan Anda.",
                },
            )

        bookmark = Bookmark(user_id=student.id, event_id=event_id)
        try:
            created = self.bookmark_repo.create(bookmark)
        except IntegrityError as exc:
            self.db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "code": "ALREADY_BOOKMARKED",
                    "message": "Event ini sudah ada di daftar tersimpan Anda.",
                },
            ) from exc

        return BookmarkResponse(
            id=created.id,
            event_id=created.event_id,
            bookmarked_at=ensure_utc(created.created_at),
        )

    def remove_bookmark(self, event_id: int, student: User) -> None:
        bookmark = self.bookmark_repo.get_by_user_and_event(student.id, event_id)
        if bookmark is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={
                    "code": "BOOKMARK_NOT_FOUND",
                    "message": "Event tidak ditemukan di daftar tersimpan Anda.",
                },
            )
        self.bookmark_repo.delete(bookmark)
