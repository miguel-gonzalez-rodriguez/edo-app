from collections import defaultdict
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models.match import (
    EventType, Match, MatchEvent, ShotAttempt, ShotType, ShotZone,
)
from app.models.player import Player
from app.models.team import Team
from app.models.user import User, UserRole
from app.schemas.match import (
    MatchCreate, MatchDetailRead, MatchEventCreate, MatchEventRead,
    MatchRead, MatchUpdate, PlayerStats, ShotAttemptCreate, ShotAttemptRead,
)

router = APIRouter(prefix="/teams/{team_id}/matches", tags=["matches"])

_PAINT_ZONES = {ShotZone.paint_left, ShotZone.paint_center, ShotZone.paint_right}
_MID_ZONES   = {ShotZone.mid_left, ShotZone.mid_center, ShotZone.mid_right}
_THREE_ZONES = {
    ShotZone.three_left, ShotZone.three_center, ShotZone.three_right,
    ShotZone.corner_left, ShotZone.corner_right,
}


def _check_team_access(team_id: int, current_user: User, db: Session) -> Team:
    team = db.get(Team, team_id)
    if not team:
        raise HTTPException(status_code=404, detail="Equipo no encontrado")
    if current_user.role != UserRole.admin and team not in current_user.coached_teams:
        raise HTTPException(status_code=403)
    return team


def _get_match_or_404(match_id: int, team_id: int, db: Session) -> Match:
    m = db.get(Match, match_id)
    if not m or m.team_id != team_id:
        raise HTTPException(status_code=404, detail="Partido no encontrado")
    return m


def _validate_zone(shot_type: ShotType, zone: Optional[ShotZone]) -> None:
    if shot_type == ShotType.free_throw:
        if zone is not None:
            raise HTTPException(status_code=422, detail="TL no lleva zona")
    elif shot_type == ShotType.two_point:
        if zone not in (_PAINT_ZONES | _MID_ZONES):
            raise HTTPException(
                status_code=422, detail="T2 requiere zona de pintura o media distancia"
            )
    elif shot_type == ShotType.three_point:
        if zone not in _THREE_ZONES:
            raise HTTPException(
                status_code=422, detail="T3 requiere zona de triple o esquina"
            )


def _compute_stats(match: Match) -> List[PlayerStats]:
    data: dict = defaultdict(lambda: {
        "player_id": 0, "player_name": "",
        "points": 0,
        "fg_made": 0, "fg_attempted": 0,
        "three_made": 0, "three_attempted": 0,
        "ft_made": 0, "ft_attempted": 0,
        "rebounds": 0, "assists": 0,
        "steals": 0, "turnovers": 0,
        "blocks": 0, "fouls": 0,
    })

    for shot in match.shot_attempts:
        s = data[shot.player_id]
        s["player_id"] = shot.player_id
        s["player_name"] = shot.player.name if shot.player else ""
        if shot.shot_type == ShotType.two_point:
            s["fg_attempted"] += 1
            if shot.made:
                s["fg_made"] += 1
                s["points"] += 2
        elif shot.shot_type == ShotType.three_point:
            s["fg_attempted"] += 1
            s["three_attempted"] += 1
            if shot.made:
                s["fg_made"] += 1
                s["three_made"] += 1
                s["points"] += 3
        elif shot.shot_type == ShotType.free_throw:
            s["ft_attempted"] += 1
            if shot.made:
                s["ft_made"] += 1
                s["points"] += 1

    event_map = {
        EventType.rebound: "rebounds",
        EventType.assist: "assists",
        EventType.steal: "steals",
        EventType.turnover: "turnovers",
        EventType.block: "blocks",
        EventType.foul: "fouls",
    }
    for event in match.events:
        s = data[event.player_id]
        s["player_id"] = event.player_id
        s["player_name"] = event.player.name if event.player else ""
        s[event_map[event.event_type]] += 1

    return [PlayerStats(**v) for v in data.values()]


# ── CRUD partidos ──────────────────────────────────────────────────────────────

@router.get("", response_model=List[MatchRead])
def list_matches(
    team_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    return (
        db.query(Match)
        .filter(Match.team_id == team_id)
        .order_by(Match.date.desc())
        .all()
    )


@router.post("", response_model=MatchRead, status_code=201)
def create_match(
    team_id: int,
    data: MatchCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    match = Match(team_id=team_id, **data.model_dump())
    db.add(match)
    db.commit()
    db.refresh(match)
    return match


@router.get("/{match_id}", response_model=MatchDetailRead)
def get_match(
    team_id: int,
    match_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    match = _get_match_or_404(match_id, team_id, db)
    return MatchDetailRead(
        id=match.id,
        team_id=match.team_id,
        opponent=match.opponent,
        date=match.date,
        location=match.location,
        score_us=match.score_us,
        score_them=match.score_them,
        notes=match.notes,
        stats=_compute_stats(match),
        shot_attempts=match.shot_attempts,
        events=match.events,
    )


@router.patch("/{match_id}", response_model=MatchRead)
def update_match(
    team_id: int,
    match_id: int,
    data: MatchUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    match = _get_match_or_404(match_id, team_id, db)
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(match, field, value)
    db.commit()
    db.refresh(match)
    return match


@router.delete("/{match_id}", status_code=204)
def delete_match(
    team_id: int,
    match_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    match = _get_match_or_404(match_id, team_id, db)
    db.delete(match)
    db.commit()


# ── Tiros ──────────────────────────────────────────────────────────────────────

@router.post("/{match_id}/shots", response_model=ShotAttemptRead, status_code=201)
def record_shot(
    team_id: int,
    match_id: int,
    data: ShotAttemptCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    _get_match_or_404(match_id, team_id, db)
    _validate_zone(data.shot_type, data.zone)
    shot = ShotAttempt(match_id=match_id, **data.model_dump())
    db.add(shot)
    db.commit()
    db.refresh(shot)
    return shot


@router.delete("/{match_id}/shots/{shot_id}", status_code=204)
def delete_shot(
    team_id: int,
    match_id: int,
    shot_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    shot = db.get(ShotAttempt, shot_id)
    if not shot or shot.match_id != match_id:
        raise HTTPException(status_code=404)
    db.delete(shot)
    db.commit()


# ── Eventos no-tiro ────────────────────────────────────────────────────────────

@router.post("/{match_id}/events", response_model=MatchEventRead, status_code=201)
def record_event(
    team_id: int,
    match_id: int,
    data: MatchEventCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    _get_match_or_404(match_id, team_id, db)
    event = MatchEvent(match_id=match_id, **data.model_dump())
    db.add(event)
    db.commit()
    db.refresh(event)
    return event


@router.delete("/{match_id}/events/{event_id}", status_code=204)
def delete_event(
    team_id: int,
    match_id: int,
    event_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    event = db.get(MatchEvent, event_id)
    if not event or event.match_id != match_id:
        raise HTTPException(status_code=404)
    db.delete(event)
    db.commit()
