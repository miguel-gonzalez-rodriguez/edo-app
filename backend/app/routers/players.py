import os
import uuid
import datetime
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app.models.player import Player, PlayerMeasurement, PlayerEvaluation, PlayerTeamHistory
from app.models.team import Team
from app.models.user import User, UserRole
from app.schemas.player import (
    PlayerCreate, PlayerRead, PlayerUpdate,
    PlayerMeasurementCreate, PlayerMeasurementRead, PlayerMeasurementUpdate,
    PlayerEvaluationCreate, PlayerEvaluationRead, PlayerEvaluationUpdate,
)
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


def _get_player_or_404(team_id: int, player_id: int, db: Session) -> Player:
    player = db.get(Player, player_id)
    if not player or player.team_id != team_id:
        raise HTTPException(status_code=404, detail="Jugador no encontrado")
    return player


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
    history = PlayerTeamHistory(
        player_id=player.id, team_id=team_id,
        start_date=datetime.date.today(), created_by_id=current_user.id,
    )
    db.add(history)
    db.commit()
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
    player = _get_player_or_404(team_id, player_id, db)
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
    player = _get_player_or_404(team_id, player_id, db)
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
    player = _get_player_or_404(team_id, player_id, db)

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


@router.get("/{player_id}/measurements", response_model=List[PlayerMeasurementRead])
def list_measurements(
    team_id: int,
    player_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    player = _get_player_or_404(team_id, player_id, db)
    return (
        db.query(PlayerMeasurement)
        .filter(PlayerMeasurement.player_id == player.id)
        .order_by(PlayerMeasurement.date.desc())
        .all()
    )


@router.post("/{player_id}/measurements", response_model=PlayerMeasurementRead, status_code=201)
def create_measurement(
    team_id: int,
    player_id: int,
    data: PlayerMeasurementCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    player = _get_player_or_404(team_id, player_id, db)
    measurement = PlayerMeasurement(
        player_id=player.id,
        date=data.date or datetime.date.today(),
        height_cm=data.height_cm,
        wingspan_cm=data.wingspan_cm,
        weight_kg=data.weight_kg,
        shoe_size=data.shoe_size,
        created_by_id=current_user.id,
    )
    db.add(measurement)
    db.commit()
    db.refresh(measurement)
    return measurement


@router.put("/{player_id}/measurements/{measurement_id}", response_model=PlayerMeasurementRead)
def update_measurement(
    team_id: int,
    player_id: int,
    measurement_id: int,
    data: PlayerMeasurementUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    player = _get_player_or_404(team_id, player_id, db)
    measurement = db.get(PlayerMeasurement, measurement_id)
    if not measurement or measurement.player_id != player.id:
        raise HTTPException(status_code=404, detail="Medición no encontrada")
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(measurement, field, value)
    db.commit()
    db.refresh(measurement)
    return measurement


@router.delete("/{player_id}/measurements/{measurement_id}", status_code=204)
def delete_measurement(
    team_id: int,
    player_id: int,
    measurement_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    player = _get_player_or_404(team_id, player_id, db)
    measurement = db.get(PlayerMeasurement, measurement_id)
    if not measurement or measurement.player_id != player.id:
        raise HTTPException(status_code=404, detail="Medición no encontrada")
    db.delete(measurement)
    db.commit()


@router.get("/{player_id}/evaluations", response_model=List[PlayerEvaluationRead])
def list_evaluations(
    team_id: int,
    player_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    player = _get_player_or_404(team_id, player_id, db)
    return (
        db.query(PlayerEvaluation)
        .filter(PlayerEvaluation.player_id == player.id)
        .order_by(PlayerEvaluation.date.desc())
        .all()
    )


@router.post("/{player_id}/evaluations", response_model=PlayerEvaluationRead, status_code=201)
def create_evaluation(
    team_id: int,
    player_id: int,
    data: PlayerEvaluationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    player = _get_player_or_404(team_id, player_id, db)
    evaluation = PlayerEvaluation(
        player_id=player.id,
        date=data.date or datetime.date.today(),
        score=data.score,
        notes=data.notes,
        created_by_id=current_user.id,
    )
    db.add(evaluation)
    db.commit()
    db.refresh(evaluation)
    return evaluation


@router.put("/{player_id}/evaluations/{evaluation_id}", response_model=PlayerEvaluationRead)
def update_evaluation(
    team_id: int,
    player_id: int,
    evaluation_id: int,
    data: PlayerEvaluationUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    player = _get_player_or_404(team_id, player_id, db)
    evaluation = db.get(PlayerEvaluation, evaluation_id)
    if not evaluation or evaluation.player_id != player.id:
        raise HTTPException(status_code=404, detail="Evaluación no encontrada")
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(evaluation, field, value)
    db.commit()
    db.refresh(evaluation)
    return evaluation


@router.delete("/{player_id}/evaluations/{evaluation_id}", status_code=204)
def delete_evaluation(
    team_id: int,
    player_id: int,
    evaluation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    player = _get_player_or_404(team_id, player_id, db)
    evaluation = db.get(PlayerEvaluation, evaluation_id)
    if not evaluation or evaluation.player_id != player.id:
        raise HTTPException(status_code=404, detail="Evaluación no encontrada")
    db.delete(evaluation)
    db.commit()
