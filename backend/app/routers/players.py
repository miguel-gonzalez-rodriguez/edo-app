import os
import uuid
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app.models.player import Player
from app.models.team import Team
from app.models.user import User, UserRole
from app.schemas.player import PlayerCreate, PlayerRead, PlayerUpdate
from app.deps import get_current_user

router = APIRouter(prefix="/teams/{team_id}/players", tags=["players"])

ALLOWED_PHOTO_TYPES = {"image/jpeg", "image/png", "image/webp"}


def _check_team_access(team_id: int, current_user: User, db: Session) -> Team:
    team = db.get(Team, team_id)
    if not team:
        raise HTTPException(status_code=404, detail="Equipo no encontrado")
    if current_user.role != UserRole.admin and team not in current_user.coached_teams:
        raise HTTPException(status_code=403)
    return team


@router.get("", response_model=List[PlayerRead])
def list_players(
    team_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    return db.query(Player).filter(Player.team_id == team_id, Player.is_active == True).all()


@router.post("", response_model=PlayerRead, status_code=201)
def create_player(
    team_id: int,
    data: PlayerCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    player = Player(**data.model_dump(), team_id=team_id)
    db.add(player)
    db.commit()
    db.refresh(player)
    return player


@router.put("/{player_id}", response_model=PlayerRead)
def update_player(
    team_id: int,
    player_id: int,
    data: PlayerUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    player = db.get(Player, player_id)
    if not player or player.team_id != team_id:
        raise HTTPException(status_code=404)
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(player, field, value)
    db.commit()
    db.refresh(player)
    return player


@router.delete("/{player_id}", status_code=204)
def delete_player(
    team_id: int,
    player_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    player = db.get(Player, player_id)
    if not player or player.team_id != team_id:
        raise HTTPException(status_code=404)
    db.delete(player)
    db.commit()


CONTENT_TYPE_TO_EXT = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}


@router.post("/{player_id}/photo", response_model=PlayerRead)
def upload_photo(
    team_id: int,
    player_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    if file.content_type not in ALLOWED_PHOTO_TYPES:
        raise HTTPException(status_code=400, detail="Formato de imagen no válido")
    player = db.get(Player, player_id)
    if not player or player.team_id != team_id:
        raise HTTPException(status_code=404)

    ext = CONTENT_TYPE_TO_EXT[file.content_type]
    filename = f"{uuid.uuid4()}.{ext}"
    upload_dir = os.environ.get("UPLOAD_DIR", "./uploads")
    filepath = os.path.join(upload_dir, filename)

    with open(filepath, "wb") as f:
        f.write(file.file.read())

    player.photo_url = f"/uploads/{filename}"
    db.commit()
    db.refresh(player)
    return player
