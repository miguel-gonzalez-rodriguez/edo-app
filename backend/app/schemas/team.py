from pydantic import BaseModel
from typing import Optional, List
from app.models.team import TeamGender
from app.schemas.user import UserRead


class TeamCreate(BaseModel):
    name: str
    category: str
    gender: TeamGender
    season: str


class TeamUpdate(BaseModel):
    name: Optional[str] = None
    category: Optional[str] = None
    gender: Optional[TeamGender] = None
    season: Optional[str] = None
    is_active: Optional[bool] = None


class TeamRead(BaseModel):
    id: int
    name: str
    category: str
    gender: TeamGender
    season: str
    is_active: bool
    coaches: List[UserRead] = []

    model_config = {"from_attributes": True}
