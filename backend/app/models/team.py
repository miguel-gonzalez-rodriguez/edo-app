from sqlalchemy import String, Enum as SAEnum, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base
from app.models.user import coach_team
import enum


class TeamGender(str, enum.Enum):
    masculino = "masculino"
    femenino = "femenino"


class Team(Base):
    __tablename__ = "teams"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    category: Mapped[str] = mapped_column(String(50))
    gender: Mapped[TeamGender] = mapped_column(SAEnum(TeamGender, native_enum=False))
    season: Mapped[str] = mapped_column(String(20))
    is_active: Mapped[bool] = mapped_column(default=True)

    coaches: Mapped[list["User"]] = relationship(
        secondary=coach_team, back_populates="coached_teams"
    )
    players: Mapped[list["Player"]] = relationship(
        back_populates="team", cascade="all, delete-orphan"
    )
