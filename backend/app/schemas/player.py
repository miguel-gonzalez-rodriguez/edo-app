from pydantic import BaseModel, Field
from typing import Optional
import datetime


class PlayerCreate(BaseModel):
    name: str
    number: int
    position: Optional[str] = None
    birthdate: Optional[datetime.date] = None
    dni: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    father_name: Optional[str] = None
    father_phone: Optional[str] = None
    father_email: Optional[str] = None
    mother_name: Optional[str] = None
    mother_phone: Optional[str] = None
    mother_email: Optional[str] = None


class PlayerUpdate(BaseModel):
    name: Optional[str] = None
    number: Optional[int] = None
    position: Optional[str] = None
    birthdate: Optional[datetime.date] = None
    is_active: Optional[bool] = None
    dni: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    father_name: Optional[str] = None
    father_phone: Optional[str] = None
    father_email: Optional[str] = None
    mother_name: Optional[str] = None
    mother_phone: Optional[str] = None
    mother_email: Optional[str] = None


class PlayerRead(BaseModel):
    id: int
    name: str
    number: int
    position: Optional[str] = None
    birthdate: Optional[datetime.date] = None
    photo_url: Optional[str] = None
    is_active: bool
    team_id: int
    dni: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    father_name: Optional[str] = None
    father_phone: Optional[str] = None
    father_email: Optional[str] = None
    mother_name: Optional[str] = None
    mother_phone: Optional[str] = None
    mother_email: Optional[str] = None

    model_config = {"from_attributes": True}


class PlayerMeasurementCreate(BaseModel):
    date: Optional[datetime.date] = None
    height_cm: Optional[float] = None
    wingspan_cm: Optional[float] = None
    weight_kg: Optional[float] = None
    shoe_size: Optional[float] = None


class PlayerMeasurementUpdate(BaseModel):
    date: Optional[datetime.date] = None
    height_cm: Optional[float] = None
    wingspan_cm: Optional[float] = None
    weight_kg: Optional[float] = None
    shoe_size: Optional[float] = None


class PlayerMeasurementRead(BaseModel):
    id: int
    player_id: int
    date: datetime.date
    height_cm: Optional[float] = None
    wingspan_cm: Optional[float] = None
    weight_kg: Optional[float] = None
    shoe_size: Optional[float] = None
    created_by_id: Optional[int] = None

    model_config = {"from_attributes": True}


class PlayerSearchResult(BaseModel):
    id: int
    name: str
    number: int
    team_id: int
    team_name: str


class PlayerAttendanceSummary(BaseModel):
    attended: int
    total: int


class PlayerEvaluationCreate(BaseModel):
    date: Optional[datetime.date] = None
    score: int = Field(ge=1, le=5)
    notes: Optional[str] = None


class PlayerEvaluationUpdate(BaseModel):
    date: Optional[datetime.date] = None
    score: Optional[int] = Field(default=None, ge=1, le=5)
    notes: Optional[str] = None


class PlayerEvaluationRead(BaseModel):
    id: int
    player_id: int
    date: datetime.date
    score: int
    notes: Optional[str] = None
    created_by_id: Optional[int] = None

    model_config = {"from_attributes": True}


class PlayerTeamHistoryRead(BaseModel):
    id: int
    team_id: Optional[int] = None
    team_name: Optional[str] = None
    start_date: Optional[datetime.date] = None
    end_date: Optional[datetime.date] = None


class PlayerTransferRequest(BaseModel):
    team_id: int
    date: Optional[datetime.date] = None


class PlayerCreateWithTeam(PlayerCreate):
    team_id: int
