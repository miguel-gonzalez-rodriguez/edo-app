from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from typing import Optional
from app.database import get_db
from app.models.club import Club
from app.models.user import User
from app.schemas.club import ClubRead, ClubUpdate
from app.deps import get_current_user, require_admin

router = APIRouter(prefix="/clubs", tags=["clubs"])


@router.get("/me", response_model=Optional[ClubRead])
def get_club(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return db.query(Club).first()


@router.put("/me", response_model=ClubRead)
def update_club(
    data: ClubUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    club = db.query(Club).first()
    if not club:
        club = Club(name=data.name or "Club")
        db.add(club)
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(club, field, value)
    db.commit()
    db.refresh(club)
    return club
