from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.enums import UserRole
from app.core.security import create_access_token, hash_password, verify_password
from app.models.user import User
from app.repositories.user_repository import UserRepository
from app.schemas.auth_schema import AuthResponse, LoginRequest, RegisterRequest, UserResponse


class AuthService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.user_repo = UserRepository(db)

    def register(self, payload: RegisterRequest) -> AuthResponse:
        normalized_email = payload.email.strip().lower()
        if self.user_repo.get_by_email(normalized_email) is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "code": "EMAIL_ALREADY_EXISTS",
                    "message": "Email sudah terdaftar.",
                },
            )

        department = payload.department.strip() if payload.department else None
        new_user = User(
            name=payload.name.strip(),
            email=normalized_email,
            password_hash=hash_password(payload.password),
            role=UserRole.STUDENT.value,
            department=department or None,
        )

        try:
            created_user = self.user_repo.create(new_user)
        except IntegrityError as exc:
            self.db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "code": "EMAIL_ALREADY_EXISTS",
                    "message": "Email sudah terdaftar.",
                },
            ) from exc

        token = create_access_token(user_id=created_user.id, role=created_user.role)
        return AuthResponse(
            access_token=token,
            user=UserResponse.model_validate(created_user),
        )

    def login(self, payload: LoginRequest) -> AuthResponse:
        normalized_email = payload.email.strip().lower()
        user = self.user_repo.get_by_email(normalized_email)
        if user is None or not verify_password(payload.password, user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={
                    "code": "INVALID_CREDENTIALS",
                    "message": "Email atau password salah.",
                },
            )

        token = create_access_token(user_id=user.id, role=user.role)
        return AuthResponse(
            access_token=token,
            user=UserResponse.model_validate(user),
        )
