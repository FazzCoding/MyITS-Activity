from collections.abc import Callable

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.enums import UserRole
from app.core.security import decode_access_token
from app.models.user import User
from app.repositories.user_repository import UserRepository

bearer_scheme = HTTPBearer(auto_error=False)


def _unauthorized(message: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail={"code": "UNAUTHORIZED", "message": message},
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise _unauthorized("Token autentikasi diperlukan.")

    try:
        payload = decode_access_token(credentials.credentials)
    except jwt.ExpiredSignatureError as exc:
        raise _unauthorized("Token autentikasi sudah kedaluwarsa.") from exc
    except jwt.InvalidTokenError as exc:
        raise _unauthorized("Token autentikasi tidak valid.") from exc

    raw_user_id = payload.get("sub")
    if raw_user_id is None:
        raise _unauthorized("Payload token tidak valid.")

    try:
        user_id = int(raw_user_id)
    except (TypeError, ValueError) as exc:
        raise _unauthorized("Payload token tidak valid.") from exc

    user = UserRepository(db).get_by_id(user_id)
    if user is None:
        raise _unauthorized("Pengguna tidak ditemukan.")

    return user


def require_role(*allowed_roles: UserRole | str) -> Callable[..., User]:
    normalized_roles = {
        role.value if isinstance(role, UserRole) else role
        for role in allowed_roles
    }

    def _check_role(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in normalized_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "code": "FORBIDDEN",
                    "message": "Anda tidak memiliki izin untuk mengakses resource ini.",
                },
            )
        return current_user

    return _check_role
