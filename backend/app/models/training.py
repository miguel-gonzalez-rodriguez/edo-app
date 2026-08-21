import datetime
from typing import Optional, List

from sqlalchemy import Integer, Text, Date, ForeignKey, Boolean, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class TrainingSession(Base):
    __tablename__ = "training_sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    team_id: Mapped[int] = mapped_column(ForeignKey("teams.id", ondelete="CASCADE"))
    date: Mapped[datetime.date] = mapped_column(Date)
    duration_min: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    objectives: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    team: Mapped["Team"] = relationship()
    exercises: Mapped[List["SessionExercise"]] = relationship(
        back_populates="session",
        cascade="all, delete-orphan",
        order_by="SessionExercise.order",
    )
    attendance: Mapped[List["PlayerTrainingAttendance"]] = relationship(
        back_populates="session", cascade="all, delete-orphan"
    )


class SessionExercise(Base):
    __tablename__ = "session_exercises"

    id: Mapped[int] = mapped_column(primary_key=True)
    session_id: Mapped[int] = mapped_column(ForeignKey("training_sessions.id", ondelete="CASCADE"))
    exercise_id: Mapped[int] = mapped_column(ForeignKey("exercises.id", ondelete="CASCADE"))
    order: Mapped[int] = mapped_column(Integer, default=0)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    session: Mapped["TrainingSession"] = relationship(back_populates="exercises")
    exercise: Mapped["Exercise"] = relationship()


class PlayerTrainingAttendance(Base):
    __tablename__ = "player_training_attendance"
    __table_args__ = (
        UniqueConstraint("session_id", "player_id", name="uq_attendance_session_player"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    session_id: Mapped[int] = mapped_column(ForeignKey("training_sessions.id", ondelete="CASCADE"))
    player_id: Mapped[int] = mapped_column(ForeignKey("players.id", ondelete="CASCADE"))
    present: Mapped[bool] = mapped_column(Boolean, default=False)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    session: Mapped["TrainingSession"] = relationship(back_populates="attendance")
    player: Mapped["Player"] = relationship(lazy="selectin")

    @property
    def player_name(self) -> str:
        return self.player.name

    @property
    def player_number(self) -> int:
        return self.player.number

    @property
    def player_team_id(self) -> int:
        return self.player.team_id
