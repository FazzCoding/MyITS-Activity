from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.enums import EventCategory, EventStatus, TeamPostStatus
from app.models.team_post import TeamPost
from app.models.user import User
from app.repositories.event_repository import EventRepository
from app.repositories.team_post_repository import TeamPostRepository
from app.schemas.team_post_schema import (
    TeamPostCreateRequest,
    TeamPostResponse,
    TeamPostStatusUpdateRequest,
    TeamStatusFilter,
    normalize_whatsapp_digits,
)
from app.services.event_service import ensure_utc


def _build_whatsapp_url(raw_contact: str) -> str:
    return f"https://wa.me/{normalize_whatsapp_digits(raw_contact)}"


def _to_team_post_response(post: TeamPost) -> TeamPostResponse:
    is_event_public = post.event is not None and post.event.status == EventStatus.PUBLISHED.value
    return TeamPostResponse(
        id=post.id,
        creator_id=post.creator_id,
        creator_name=post.creator.name if post.creator else "",
        creator_department=post.creator.department if post.creator else None,
        event_id=post.event_id if is_event_public else None,
        event_title=post.event.title if is_event_public else None,
        competition_name=post.competition_name,
        category=post.category,
        roles_needed=post.roles_needed,
        slots_needed=post.slots_needed,
        description=post.description,
        whatsapp_contact=post.whatsapp_contact,
        whatsapp_url=_build_whatsapp_url(post.whatsapp_contact),
        status=post.status,
        created_at=ensure_utc(post.created_at),
        updated_at=ensure_utc(post.updated_at),
    )


class TeamPostService:
    def __init__(self, db: Session) -> None:
        self.team_repo = TeamPostRepository(db)
        self.event_repo = EventRepository(db)

    def _get_owned_post(self, team_id: int, student: User) -> TeamPost:
        post = self.team_repo.get_by_id(team_id)
        if post is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={
                    "code": "TEAM_POST_NOT_FOUND",
                    "message": "Postingan cari tim tidak ditemukan.",
                },
            )
        if post.creator_id != student.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "code": "FORBIDDEN",
                    "message": "Anda tidak memiliki izin untuk mengubah postingan ini.",
                },
            )
        return post

    def list_team_posts(
        self,
        *,
        q: str | None = None,
        category: EventCategory | None = None,
        status_filter: TeamStatusFilter = "open",
    ) -> list[TeamPostResponse]:
        posts = self.team_repo.list_posts(
            q=q,
            category=category,
            status_filter=status_filter,
        )
        return [_to_team_post_response(post) for post in posts]

    def create_team_post(self, student: User, payload: TeamPostCreateRequest) -> TeamPostResponse:
        if payload.event_id is not None:
            event = self.event_repo.get_published_by_id(payload.event_id)
            if event is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail={
                        "code": "EVENT_NOT_FOUND",
                        "message": "Event yang dipilih tidak ditemukan atau belum dipublikasikan.",
                    },
                )

        post = TeamPost(
            creator_id=student.id,
            event_id=payload.event_id,
            competition_name=payload.competition_name.strip(),
            category=payload.category.value,
            roles_needed=payload.roles_needed.strip(),
            slots_needed=payload.slots_needed,
            description=payload.description.strip(),
            whatsapp_contact=payload.whatsapp_contact,
            status=TeamPostStatus.OPEN.value,
        )
        created = self.team_repo.create(post)
        return _to_team_post_response(created)

    def update_team_post_status(
        self,
        team_id: int,
        student: User,
        payload: TeamPostStatusUpdateRequest,
    ) -> TeamPostResponse:
        post = self._get_owned_post(team_id, student)
        post.status = payload.status.value
        updated = self.team_repo.save(post)
        return _to_team_post_response(updated)

    def delete_team_post(self, team_id: int, student: User) -> None:
        post = self._get_owned_post(team_id, student)
        self.team_repo.delete(post)
