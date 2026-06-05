import datetime
from typing import Optional, List

from pydantic import BaseModel

from app.models.match import EventType, ShotType, ShotZone


class MatchCreate(BaseModel):
    opponent: str
    date: datetime.date
    location: Optional[str] = None
    notes: Optional[str] = None


class MatchUpdate(BaseModel):
    opponent: Optional[str] = None
    date: Optional[datetime.date] = None
    location: Optional[str] = None
    score_us: Optional[int] = None
    score_them: Optional[int] = None
    notes: Optional[str] = None


class MatchRead(BaseModel):
    id: int
    team_id: int
    opponent: str
    date: datetime.date
    location: Optional[str] = None
    score_us: Optional[int] = None
    score_them: Optional[int] = None
    notes: Optional[str] = None

    model_config = {"from_attributes": True}


class ShotAttemptCreate(BaseModel):
    player_id: int
    shot_type: ShotType
    zone: Optional[ShotZone] = None
    made: bool = False
    quarter: Optional[int] = None


class ShotAttemptRead(BaseModel):
    id: int
    player_id: int
    shot_type: ShotType
    zone: Optional[ShotZone] = None
    made: bool
    quarter: Optional[int] = None

    model_config = {"from_attributes": True}


class MatchEventCreate(BaseModel):
    player_id: int
    event_type: EventType
    quarter: Optional[int] = None


class MatchEventRead(BaseModel):
    id: int
    player_id: int
    event_type: EventType
    quarter: Optional[int] = None

    model_config = {"from_attributes": True}


class PlayerStats(BaseModel):
    player_id: int
    player_name: str
    points: int = 0
    fg_made: int = 0
    fg_attempted: int = 0
    three_made: int = 0
    three_attempted: int = 0
    ft_made: int = 0
    ft_attempted: int = 0
    rebounds: int = 0
    assists: int = 0
    steals: int = 0
    turnovers: int = 0
    blocks: int = 0
    fouls: int = 0


class MatchDetailRead(MatchRead):
    stats: List[PlayerStats] = []
    shot_attempts: List[ShotAttemptRead] = []
    events: List[MatchEventRead] = []
