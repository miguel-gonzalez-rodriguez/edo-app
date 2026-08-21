from typing import List
import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user, require_admin
from app.models.player import Player, PlayerTeamHistory
from app.models.team import Team
from app.models.training import PlayerTrainingAttendance
from app.models.user import User, UserRole
from app.schemas.player import (
    PlayerAttendanceSummary, PlayerCreateWithTeam, PlayerRead, PlayerSearchResult,
    PlayerTeamHistoryRead, PlayerTransferRequest,
)

router = APIRouter(prefix="/players", tags=["players"])


def _check_player_access(player: Player, current_user: User, db: Session) -> None:
    if current_user.role == UserRole.admin:
        return
    team = db.get(Team, player.team_id)
    if not team or team not in current_user.coached_teams:
        raise HTTPException(status_code=403)


@router.get("/search", response_model=List[PlayerSearchResult])
def search_players(
    q: str = "",
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not q:
        return []
    results = (
        db.query(Player)
        .join(Team, Player.team_id == Team.id)
        .filter(
            Player.is_active == True,
            Team.is_active == True,
            Player.name.ilike(f"%{q}%"),
        )
        .order_by(Player.name)
        .limit(20)
        .all()
    )
    return [
        PlayerSearchResult(
            id=p.id, name=p.name, number=p.number,
            team_id=p.team_id, team_name=p.team.name,
        )
        for p in results
    ]


@router.get("/all", response_model=List[PlayerSearchResult])
def list_all_players(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    results = (
        db.query(Player)
        .join(Team, Player.team_id == Team.id)
        .filter(Player.is_active == True, Team.is_active == True)
        .order_by(Player.name)
        .all()
    )
    return [
        PlayerSearchResult(
            id=p.id, name=p.name, number=p.number,
            team_id=p.team_id, team_name=p.team.name,
        )
        for p in results
    ]


@router.get("/{player_id}/attendance-summary", response_model=PlayerAttendanceSummary)
def get_attendance_summary(
    player_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    player = db.get(Player, player_id)
    if not player:
        raise HTTPException(status_code=404, detail="Jugador no encontrado")
    _check_player_access(player, current_user, db)
    records = (
        db.query(PlayerTrainingAttendance)
        .filter(PlayerTrainingAttendance.player_id == player_id)
        .all()
    )
    total = len(records)
    attended = sum(1 for r in records if r.present)
    return PlayerAttendanceSummary(attended=attended, total=total)


@router.post("/{player_id}/transfer", response_model=PlayerRead)
def transfer_player(
    player_id: int,
    data: PlayerTransferRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    player = db.get(Player, player_id)
    if not player or not player.is_active:
        raise HTTPException(status_code=404, detail="Jugador no encontrado")
    team = db.get(Team, data.team_id)
    if not team or not team.is_active:
        raise HTTPException(status_code=404, detail="Equipo no encontrado")

    transfer_date = data.date or datetime.date.today()
    last_history = (
        db.query(PlayerTeamHistory)
        .filter(PlayerTeamHistory.player_id == player_id)
        .order_by(PlayerTeamHistory.start_date.desc())
        .first()
    )
    if last_history and transfer_date < last_history.start_date:
        raise HTTPException(
            status_code=422, detail="La fecha no puede ser anterior al último traslado"
        )

    if last_history is None:
        # First-ever transfer for this player: there are no real history rows yet,
        # so the origin team (the one they're being transferred FROM) has never
        # been recorded. Synthesize an origin row now, using the transfer date
        # itself (no earlier date is knowable) so that the read-time end_date
        # computation in get_team_history lines it up correctly with the new
        # destination row.
        db.add(PlayerTeamHistory(
            player_id=player_id, team_id=player.team_id,
            start_date=transfer_date, created_by_id=current_user.id,
        ))

    player.team_id = team.id
    db.add(PlayerTeamHistory(
        player_id=player_id, team_id=team.id,
        start_date=transfer_date, created_by_id=current_user.id,
    ))
    db.commit()
    db.refresh(player)
    return player


@router.get("/{player_id}/team-history", response_model=List[PlayerTeamHistoryRead])
def get_team_history(
    player_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    player = db.get(Player, player_id)
    if not player:
        raise HTTPException(status_code=404, detail="Jugador no encontrado")
    _check_player_access(player, current_user, db)

    history = (
        db.query(PlayerTeamHistory)
        .filter(PlayerTeamHistory.player_id == player_id)
        .order_by(PlayerTeamHistory.start_date, PlayerTeamHistory.id)
        .all()
    )

    if not history:
        current_team = db.get(Team, player.team_id)
        return [PlayerTeamHistoryRead(
            id=0, team_id=player.team_id,
            team_name=current_team.name if current_team else None,
            start_date=None, end_date=None,
        )]

    result = []
    for i, h in enumerate(history):
        end_date = history[i + 1].start_date if i + 1 < len(history) else None
        team = db.get(Team, h.team_id) if h.team_id else None
        result.append(PlayerTeamHistoryRead(
            id=h.id, team_id=h.team_id,
            team_name=team.name if team else None,
            start_date=h.start_date, end_date=end_date,
        ))
    result.reverse()
    return result


@router.post("", response_model=PlayerRead, status_code=201)
def create_player_with_team(
    data: PlayerCreateWithTeam,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    team = db.get(Team, data.team_id)
    if not team or not team.is_active:
        raise HTTPException(status_code=404, detail="Equipo no encontrado")
    if current_user.role != UserRole.admin and team not in current_user.coached_teams:
        raise HTTPException(status_code=403)

    payload = data.model_dump(exclude={"team_id"})
    player = Player(**payload, team_id=data.team_id)
    db.add(player)
    db.commit()
    db.refresh(player)
    db.add(PlayerTeamHistory(
        player_id=player.id, team_id=data.team_id,
        start_date=datetime.date.today(), created_by_id=current_user.id,
    ))
    db.commit()
    db.refresh(player)
    return player
