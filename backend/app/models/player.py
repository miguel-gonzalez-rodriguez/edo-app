from sqlalchemy import String, Date, Float, ForeignKey, Integer, Text, CheckConstraint, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base
from typing import List, Optional
import datetime


class Player(Base):
    __tablename__ = "players"
    __table_args__ = (UniqueConstraint("team_id", "number", name="uq_player_number_per_team"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    number: Mapped[int] = mapped_column(Integer)
    position: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    birthdate: Mapped[Optional[datetime.date]] = mapped_column(Date, nullable=True)
    photo_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    is_active: Mapped[bool] = mapped_column(default=True)
    team_id: Mapped[int] = mapped_column(ForeignKey("teams.id", ondelete="CASCADE"))

    dni: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    phone: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    address: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    father_name: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    father_phone: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    father_email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    mother_name: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    mother_phone: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    mother_email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

    team: Mapped["Team"] = relationship(back_populates="players")
    measurements: Mapped[List["PlayerMeasurement"]] = relationship(
        back_populates="player", cascade="all, delete-orphan"
    )
    evaluations: Mapped[List["PlayerEvaluation"]] = relationship(
        back_populates="player", cascade="all, delete-orphan"
    )
    team_history: Mapped[List["PlayerTeamHistory"]] = relationship(
        back_populates="player", cascade="all, delete-orphan",
        order_by="PlayerTeamHistory.start_date",
    )


class PlayerMeasurement(Base):
    __tablename__ = "player_measurements"

    id: Mapped[int] = mapped_column(primary_key=True)
    player_id: Mapped[int] = mapped_column(ForeignKey("players.id", ondelete="CASCADE"))
    date: Mapped[datetime.date] = mapped_column(Date)
    height_cm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    wingspan_cm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    weight_kg: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    shoe_size: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    created_by_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    player: Mapped["Player"] = relationship(back_populates="measurements")


class PlayerEvaluation(Base):
    __tablename__ = "player_evaluations"
    __table_args__ = (
        CheckConstraint("score >= 1 AND score <= 5", name="ck_player_evaluation_score_range"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    player_id: Mapped[int] = mapped_column(ForeignKey("players.id", ondelete="CASCADE"))
    date: Mapped[datetime.date] = mapped_column(Date)
    score: Mapped[int] = mapped_column(Integer)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_by_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    player: Mapped["Player"] = relationship(back_populates="evaluations")


class PlayerTeamHistory(Base):
    __tablename__ = "player_team_history"

    id: Mapped[int] = mapped_column(primary_key=True)
    player_id: Mapped[int] = mapped_column(ForeignKey("players.id", ondelete="CASCADE"))
    team_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("teams.id", ondelete="SET NULL"), nullable=True
    )
    start_date: Mapped[datetime.date] = mapped_column(Date)
    created_by_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    player: Mapped["Player"] = relationship(back_populates="team_history")
