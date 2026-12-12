from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_role
from app.core.enums import UserRole
from app.models.user import User
from app.schemas.bookmark_schema import BookmarkedEventResponse, BookmarkResponse
from app.services.bookmark_service import BookmarkService

router = APIRouter(prefix="/api", tags=["Bookmarks"])


@router.get("/bookmarks/me", response_model=list[BookmarkedEventResponse])
def list_my_bookmarks(
    current_user: User = Depends(require_role(UserRole.STUDENT)),
    db: Session = Depends(get_db),
) -> list[BookmarkedEventResponse]:
    return BookmarkService(db).list_my_bookmarks(current_user)


@router.post(
    "/events/{event_id}/bookmark",
    response_model=BookmarkResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_bookmark(
    event_id: int,
    current_user: User = Depends(require_role(UserRole.STUDENT)),
    db: Session = Depends(get_db),
) -> BookmarkResponse:
    return BookmarkService(db).add_bookmark(event_id, current_user)


@router.delete("/events/{event_id}/bookmark", status_code=status.HTTP_204_NO_CONTENT)
def remove_bookmark(
    event_id: int,
    current_user: User = Depends(require_role(UserRole.STUDENT)),
    db: Session = Depends(get_db),
) -> Response:
    BookmarkService(db).remove_bookmark(event_id, current_user)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
