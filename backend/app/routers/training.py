from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models.exercise import Exercise
from app.models.player import Player
from app.models.team import Team
from app.models.training import PlayerTrainingAttendance, SessionExercise, TrainingSession
from app.models.user import User, UserRole
from app.schemas.training import (
    AddExerciseToSession,
    AttendanceBatch,
    AttendanceRead,
    ReorderExercises,
    TrainingSessionCreate,
    TrainingSessionRead,
    TrainingSessionUpdate,
)

router = APIRouter(prefix="/teams/{team_id}/sessions", tags=["training"])


def _check_team_access(team_id: int, current_user: User, db: Session) -> Team:
    team = db.get(Team, team_id)
    if not team:
        raise HTTPException(status_code=404, detail="Equipo no encontrado")
    if current_user.role != UserRole.admin and team not in current_user.coached_teams:
        raise HTTPException(status_code=403)
    return team


def _get_session_or_404(session_id: int, team_id: int, db: Session) -> TrainingSession:
    s = db.get(TrainingSession, session_id)
    if not s or s.team_id != team_id:
        raise HTTPException(status_code=404, detail="Sesión no encontrada")
    return s


@router.get("", response_model=List[TrainingSessionRead])
def list_sessions(
    team_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    return (
        db.query(TrainingSession)
        .filter(TrainingSession.team_id == team_id)
        .order_by(TrainingSession.date.desc())
        .all()
    )


@router.post("", response_model=TrainingSessionRead, status_code=201)
def create_session(
    team_id: int,
    data: TrainingSessionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    session = TrainingSession(team_id=team_id, **data.model_dump())
    db.add(session)
    db.commit()
    db.refresh(session)
    return session


@router.get("/{session_id}", response_model=TrainingSessionRead)
def get_session(
    team_id: int,
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    return _get_session_or_404(session_id, team_id, db)


@router.put("/{session_id}", response_model=TrainingSessionRead)
def update_session(
    team_id: int,
    session_id: int,
    data: TrainingSessionUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    session = _get_session_or_404(session_id, team_id, db)
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(session, field, value)
    db.commit()
    db.refresh(session)
    return session


@router.delete("/{session_id}", status_code=204)
def delete_session(
    team_id: int,
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    session = _get_session_or_404(session_id, team_id, db)
    db.delete(session)
    db.commit()


@router.post("/{session_id}/exercises", response_model=TrainingSessionRead)
def add_exercise(
    team_id: int,
    session_id: int,
    data: AddExerciseToSession,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    session = _get_session_or_404(session_id, team_id, db)
    exercise = db.get(Exercise, data.exercise_id)
    if not exercise:
        raise HTTPException(status_code=404, detail="Ejercicio no encontrado")
    next_order = len(session.exercises)
    se = SessionExercise(
        session_id=session_id,
        exercise_id=data.exercise_id,
        order=next_order,
        notes=data.notes,
    )
    db.add(se)
    db.commit()
    db.refresh(session)
    return session


@router.delete("/{session_id}/exercises/{se_id}", response_model=TrainingSessionRead)
def remove_exercise(
    team_id: int,
    session_id: int,
    se_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    session = _get_session_or_404(session_id, team_id, db)
    se = db.get(SessionExercise, se_id)
    if not se or se.session_id != session_id:
        raise HTTPException(status_code=404)
    db.delete(se)
    db.commit()
    db.refresh(session)
    return session


@router.patch("/{session_id}/exercises/reorder", response_model=TrainingSessionRead)
def reorder_exercises(
    team_id: int,
    session_id: int,
    data: ReorderExercises,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    session = _get_session_or_404(session_id, team_id, db)
    se_map = {se.id: se for se in session.exercises}
    for new_order, se_id in enumerate(data.order):
        if se_id in se_map:
            se_map[se_id].order = new_order
    db.commit()
    db.refresh(session)
    return session


@router.get("/{session_id}/attendance", response_model=List[AttendanceRead])
def get_attendance(
    team_id: int,
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    session = _get_session_or_404(session_id, team_id, db)
    players = (
        db.query(Player)
        .filter(Player.team_id == team_id, Player.is_active == True)
        .all()
    )
    existing = {a.player_id: a for a in session.attendance}
    to_add = []
    for player in players:
        if player.id not in existing:
            record = PlayerTrainingAttendance(
                session_id=session_id, player_id=player.id, present=False
            )
            db.add(record)
            to_add.append(record)
    if to_add:
        db.commit()
        db.refresh(session)
    return session.attendance


@router.put("/{session_id}/attendance", response_model=List[AttendanceRead])
def save_attendance(
    team_id: int,
    session_id: int,
    data: AttendanceBatch,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    session = _get_session_or_404(session_id, team_id, db)
    existing = {a.player_id: a for a in session.attendance}
    for record in data.records:
        if record.player_id in existing:
            existing[record.player_id].present = record.present
            if record.notes is not None:
                existing[record.player_id].notes = record.notes
        else:
            a = PlayerTrainingAttendance(
                session_id=session_id,
                player_id=record.player_id,
                present=record.present,
                notes=record.notes,
            )
            db.add(a)
    db.commit()
    db.refresh(session)
    return session.attendance


@router.post("/{session_id}/attendance/{player_id}", response_model=List[AttendanceRead])
def add_guest_attendance(
    team_id: int,
    session_id: int,
    player_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    session = _get_session_or_404(session_id, team_id, db)
    player = db.get(Player, player_id)
    if not player or not player.is_active:
        raise HTTPException(status_code=404, detail="Jugador no encontrado")
    existing = next((a for a in session.attendance if a.player_id == player_id), None)
    if not existing:
        record = PlayerTrainingAttendance(session_id=session_id, player_id=player_id, present=False)
        db.add(record)
        db.commit()
        db.refresh(session)
    return session.attendance


@router.delete("/{session_id}/attendance/{player_id}", status_code=204)
def remove_attendance(
    team_id: int,
    session_id: int,
    player_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    session = _get_session_or_404(session_id, team_id, db)
    record = next((a for a in session.attendance if a.player_id == player_id), None)
    if not record:
        raise HTTPException(status_code=404, detail="Registro de asistencia no encontrado")
    db.delete(record)
    db.commit()
