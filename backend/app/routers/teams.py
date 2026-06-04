from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app.models.team import Team
from app.models.user import User, UserRole
from app.schemas.team import TeamCreate, TeamRead, TeamUpdate
from app.deps import get_current_user, require_admin

router = APIRouter(prefix="/teams", tags=["teams"])


def _get_team_or_404(team_id: int, db: Session) -> Team:
    team = db.get(Team, team_id)
    if not team:
        raise HTTPException(status_code=404, detail="Equipo no encontrado")
    return team


@router.get("", response_model=List[TeamRead])
def list_teams(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    if current_user.role == UserRole.admin:
        return db.query(Team).filter(Team.is_active == True).all()
    return current_user.coached_teams


@router.post("", response_model=TeamRead, status_code=201)
def create_team(data: TeamCreate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    team = Team(**data.model_dump())
    db.add(team)
    db.commit()
    db.refresh(team)
    return team


@router.get("/{team_id}", response_model=TeamRead)
def get_team(team_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    team = _get_team_or_404(team_id, db)
    if current_user.role != UserRole.admin and team not in current_user.coached_teams:
        raise HTTPException(status_code=403)
    return team


@router.put("/{team_id}", response_model=TeamRead)
def update_team(team_id: int, data: TeamUpdate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    team = _get_team_or_404(team_id, db)
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(team, field, value)
    db.commit()
    db.refresh(team)
    return team


@router.delete("/{team_id}", status_code=204)
def delete_team(team_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    team = _get_team_or_404(team_id, db)
    db.delete(team)
    db.commit()


@router.post("/{team_id}/coaches/{user_id}", response_model=TeamRead)
def assign_coach(team_id: int, user_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    team = _get_team_or_404(team_id, db)
    coach = db.get(User, user_id)
    if not coach:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    if coach.role != UserRole.coach:
        raise HTTPException(status_code=400, detail="El usuario no tiene rol de entrenador")
    if coach not in team.coaches:
        team.coaches.append(coach)
        db.commit()
        db.refresh(team)
    return team


@router.delete("/{team_id}/coaches/{user_id}", response_model=TeamRead)
def remove_coach(team_id: int, user_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    team = _get_team_or_404(team_id, db)
    coach = db.get(User, user_id)
    if not coach:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    if coach in team.coaches:
        team.coaches.remove(coach)
        db.commit()
        db.refresh(team)
    return team
