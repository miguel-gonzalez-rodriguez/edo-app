from pydantic import BaseModel
from typing import Optional
import datetime


class PlayerCreate(BaseModel):
    name: str
    number: int
    position: Optional[str] = None
    birthdate: Optional[datetime.date] = None


class PlayerUpdate(BaseModel):
    name: Optional[str] = None
    number: Optional[int] = None
    position: Optional[str] = None
    birthdate: Optional[datetime.date] = None
    is_active: Optional[bool] = None


class PlayerRead(BaseModel):
    id: int
    name: str
    number: int
    position: Optional[str] = None
    birthdate: Optional[datetime.date] = None
    photo_url: Optional[str] = None
    is_active: bool
    team_id: int

    model_config = {"from_attributes": True}
