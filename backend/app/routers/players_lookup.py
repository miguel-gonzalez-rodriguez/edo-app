from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models.player import Player
from app.models.team import Team
from app.models.training import PlayerTrainingAttendance
from app.models.user import User, UserRole
from app.schemas.player import PlayerAttendanceSummary, PlayerSearchResult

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
