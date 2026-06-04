from pydantic import BaseModel
from typing import Optional


class ClubUpdate(BaseModel):
    name: Optional[str] = None
    logo_url: Optional[str] = None
    active_season: Optional[str] = None


class ClubRead(BaseModel):
    id: int
    name: str
    logo_url: Optional[str] = None
    active_season: Optional[str] = None

    model_config = {"from_attributes": True}
