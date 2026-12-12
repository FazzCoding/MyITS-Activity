from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.enums import EventCategory
from app.models.team_post import TeamPost
from app.schemas.team_post_schema import TeamStatusFilter


class TeamPostRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_by_id(self, team_id: int) -> TeamPost | None:
        stmt = (
            select(TeamPost)
            .options(joinedload(TeamPost.creator), joinedload(TeamPost.event))
            .where(TeamPost.id == team_id)
        )
        return self.db.execute(stmt).scalar_one_or_none()

    def list_posts(
        self,
        *,
        q: str | None = None,
        category: EventCategory | None = None,
        status_filter: TeamStatusFilter = "open",
    ) -> list[TeamPost]:
        filters = []

        if status_filter != "all":
            filters.append(TeamPost.status == status_filter)

        if category is not None:
            filters.append(TeamPost.category == category.value)

        if q and q.strip():
            escaped_q = q.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            pattern = f"%{escaped_q}%"
            filters.append(
                or_(
                    TeamPost.competition_name.ilike(pattern, escape="\\"),
                    TeamPost.roles_needed.ilike(pattern, escape="\\"),
                    TeamPost.description.ilike(pattern, escape="\\"),
                )
            )

        stmt = (
            select(TeamPost)
            .options(joinedload(TeamPost.creator), joinedload(TeamPost.event))
            .where(*filters)
            .order_by(TeamPost.created_at.desc(), TeamPost.id.desc())
        )
        return list(self.db.execute(stmt).scalars().all())

    def create(self, post: TeamPost) -> TeamPost:
        self.db.add(post)
        self.db.commit()
        self.db.refresh(post)
        return self.get_by_id(post.id) or post

    def save(self, post: TeamPost) -> TeamPost:
        self.db.commit()
        self.db.refresh(post)
        return self.get_by_id(post.id) or post

    def delete(self, post: TeamPost) -> None:
        self.db.delete(post)
        self.db.commit()
