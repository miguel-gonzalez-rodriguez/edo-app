import datetime
import enum
from typing import Optional, List

import sqlalchemy as sa
from sqlalchemy import Integer, String, Text, Date, Boolean, ForeignKey, Index
from sqlalchemy import Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.sql import func

from app.database import Base


class EventType(str, enum.Enum):
    rebound  = "rebound"
    assist   = "assist"
    steal    = "steal"
    turnover = "turnover"
    block    = "block"
    foul     = "foul"


class ShotType(str, enum.Enum):
    two_point   = "two_point"
    three_point = "three_point"
    free_throw  = "free_throw"


class ShotZone(str, enum.Enum):
    paint_left    = "paint_left"
    paint_center  = "paint_center"
    paint_right   = "paint_right"
    mid_left      = "mid_left"
    mid_center    = "mid_center"
    mid_right     = "mid_right"
    three_left    = "three_left"
    three_center  = "three_center"
    three_right   = "three_right"
    corner_left   = "corner_left"
    corner_right  = "corner_right"


class Match(Base):
    __tablename__ = "matches"

    id: Mapped[int] = mapped_column(primary_key=True)
    team_id: Mapped[int] = mapped_column(ForeignKey("teams.id", ondelete="CASCADE"))
    opponent: Mapped[str] = mapped_column(String(120))
    date: Mapped[datetime.date] = mapped_column(Date)
    location: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    score_us: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    score_them: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    team: Mapped["Team"] = relationship(viewonly=True)
    events: Mapped[List["MatchEvent"]] = relationship(
        back_populates="match", cascade="all, delete-orphan"
    )
    shot_attempts: Mapped[List["ShotAttempt"]] = relationship(
        back_populates="match", cascade="all, delete-orphan"
    )


class MatchEvent(Base):
    __tablename__ = "match_events"
    __table_args__ = (
        Index("ix_match_events_match_player", "match_id", "player_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    match_id: Mapped[int] = mapped_column(ForeignKey("matches.id", ondelete="CASCADE"))
    player_id: Mapped[int] = mapped_column(ForeignKey("players.id", ondelete="CASCADE"))
    event_type: Mapped[EventType] = mapped_column(
        SAEnum(EventType, native_enum=False)
    )
    quarter: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime.datetime] = mapped_column(server_default=func.now())

    match: Mapped["Match"] = relationship(back_populates="events")
    player: Mapped["Player"] = relationship(viewonly=True)


class ShotAttempt(Base):
    __tablename__ = "shot_attempts"
    __table_args__ = (
        Index("ix_shot_attempts_match_player", "match_id", "player_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    match_id: Mapped[int] = mapped_column(ForeignKey("matches.id", ondelete="CASCADE"))
    player_id: Mapped[int] = mapped_column(ForeignKey("players.id", ondelete="CASCADE"))
    shot_type: Mapped[ShotType] = mapped_column(
        SAEnum(ShotType, native_enum=False)
    )
    zone: Mapped[Optional[ShotZone]] = mapped_column(
        SAEnum(ShotZone, native_enum=False), nullable=True
    )
    made: Mapped[bool] = mapped_column(Boolean, server_default=sa.text("false"))
    quarter: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime.datetime] = mapped_column(server_default=func.now())

    match: Mapped["Match"] = relationship(back_populates="shot_attempts")
    player: Mapped["Player"] = relationship(viewonly=True)
