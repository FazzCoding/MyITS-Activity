from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_role
from app.core.enums import EventCategory, UserRole
from app.models.user import User
from app.schemas.team_post_schema import (
    TeamPostCreateRequest,
    TeamPostResponse,
    TeamPostStatusUpdateRequest,
    TeamStatusFilter,
)
from app.services.team_post_service import TeamPostService

router = APIRouter(prefix="/api/teams", tags=["Teams"])


@router.get("", response_model=list[TeamPostResponse])
def list_team_posts(
    q: str | None = Query(default=None),
    category: EventCategory | None = Query(default=None),
    status_filter: TeamStatusFilter = Query(default="open", alias="status"),
    db: Session = Depends(get_db),
) -> list[TeamPostResponse]:
    return TeamPostService(db).list_team_posts(
        q=q,
        category=category,
        status_filter=status_filter,
    )


@router.post("", response_model=TeamPostResponse, status_code=status.HTTP_201_CREATED)
def create_team_post(
    payload: TeamPostCreateRequest,
    current_user: User = Depends(require_role(UserRole.STUDENT)),
    db: Session = Depends(get_db),
) -> TeamPostResponse:
    return TeamPostService(db).create_team_post(current_user, payload)


@router.patch("/{team_id}/status", response_model=TeamPostResponse)
def update_team_post_status(
    team_id: int,
    payload: TeamPostStatusUpdateRequest,
    current_user: User = Depends(require_role(UserRole.STUDENT)),
    db: Session = Depends(get_db),
) -> TeamPostResponse:
    return TeamPostService(db).update_team_post_status(team_id, current_user, payload)


@router.delete("/{team_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_team_post(
    team_id: int,
    current_user: User = Depends(require_role(UserRole.STUDENT)),
    db: Session = Depends(get_db),
) -> Response:
    TeamPostService(db).delete_team_post(team_id, current_user)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
