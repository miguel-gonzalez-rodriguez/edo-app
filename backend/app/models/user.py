from sqlalchemy import String, Enum as SAEnum, Table, Column, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base
import enum

class UserRole(str, enum.Enum):
    admin = "admin"
    coach = "coach"

# Tabla asociativa entrenador ↔ equipo
coach_team = Table(
    "coach_team",
    Base.metadata,
    Column("user_id", ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    Column("team_id", ForeignKey("teams.id", ondelete="CASCADE"), primary_key=True),
)

class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    name: Mapped[str] = mapped_column(String(100))
    role: Mapped[UserRole] = mapped_column(SAEnum(UserRole, native_enum=False), default=UserRole.coach)
    is_active: Mapped[bool] = mapped_column(default=True)

    coached_teams: Mapped[list["Team"]] = relationship(
        secondary=coach_team, back_populates="coaches"
    )
