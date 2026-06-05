# Plan 3 — Módulo de Partidos: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Añadir registro de estadísticas de partido (tiros con zona, rebotes, asistencias, etc.) con grabación en vivo y post-partido, incluyendo historial de resultados.

**Architecture:** Backend FastAPI con tres nuevas tablas (matches, match_events, shot_attempts); router con validación de zona por tipo de tiro; frontend con un ZonePicker SVG sobre imagen real de pista y un flujo guiado paso a paso para el registro en vivo.

**Tech Stack:** FastAPI + SQLAlchemy 2.x + Alembic (backend) · React 18 + TypeScript + Tailwind CSS + Vitest + React Testing Library (frontend)

**Spec:** `docs/superpowers/specs/2026-06-05-plan3-matches-design.md`

---

## File Map

| Acción | Fichero |
|--------|---------|
| Crear | `backend/app/models/match.py` |
| Modificar | `backend/app/models/__init__.py` |
| Crear | `backend/alembic/versions/c3d5e7f9a1b3_matches.py` |
| Crear | `backend/app/schemas/match.py` |
| Crear | `backend/app/routers/matches.py` |
| Modificar | `backend/app/main.py` |
| Crear | `backend/tests/test_matches.py` |
| Crear | `frontend/src/api/matches.ts` |
| Crear | `frontend/src/components/ZonePicker.tsx` |
| Crear | `frontend/src/components/ZonePicker.test.tsx` |
| Crear | `frontend/src/pages/MatchesPage.tsx` |
| Crear | `frontend/src/pages/NewMatchPage.tsx` |
| Crear | `frontend/src/pages/MatchDetailPage.tsx` |
| Crear | `frontend/src/pages/LiveMatchPage.tsx` |
| Modificar | `frontend/src/App.tsx` |
| Modificar | `frontend/src/components/BottomNav.tsx` |
| Copiar | `media_pista.jpg` → `frontend/public/media_pista.jpg` |

---

## Task 1: Backend — Modelos

**Files:**
- Create: `backend/app/models/match.py`
- Modify: `backend/app/models/__init__.py`

- [ ] **Step 1: Crear `backend/app/models/match.py`**

```python
import datetime
import enum
from typing import Optional, List

import sqlalchemy as sa
from sqlalchemy import Integer, String, Text, Date, Boolean, ForeignKey, Index
from sqlalchemy import Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.sql import func

from app.database import Base


class EventType(str, enum.Enum):
    rebound  = "rebound"
    assist   = "assist"
    steal    = "steal"
    turnover = "turnover"
    block    = "block"
    foul     = "foul"


class ShotType(str, enum.Enum):
    two_point   = "two_point"
    three_point = "three_point"
    free_throw  = "free_throw"


class ShotZone(str, enum.Enum):
    paint_left    = "paint_left"
    paint_center  = "paint_center"
    paint_right   = "paint_right"
    mid_left      = "mid_left"
    mid_center    = "mid_center"
    mid_right     = "mid_right"
    three_left    = "three_left"
    three_center  = "three_center"
    three_right   = "three_right"
    corner_left   = "corner_left"
    corner_right  = "corner_right"


class Match(Base):
    __tablename__ = "matches"

    id: Mapped[int] = mapped_column(primary_key=True)
    team_id: Mapped[int] = mapped_column(ForeignKey("teams.id", ondelete="CASCADE"))
    opponent: Mapped[str] = mapped_column(String(120))
    date: Mapped[datetime.date] = mapped_column(Date)
    location: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    score_us: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    score_them: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    team: Mapped["Team"] = relationship(viewonly=True)
    events: Mapped[List["MatchEvent"]] = relationship(
        back_populates="match", cascade="all, delete-orphan"
    )
    shot_attempts: Mapped[List["ShotAttempt"]] = relationship(
        back_populates="match", cascade="all, delete-orphan"
    )


class MatchEvent(Base):
    __tablename__ = "match_events"
    __table_args__ = (
        Index("ix_match_events_match_player", "match_id", "player_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    match_id: Mapped[int] = mapped_column(ForeignKey("matches.id", ondelete="CASCADE"))
    player_id: Mapped[int] = mapped_column(ForeignKey("players.id", ondelete="CASCADE"))
    event_type: Mapped[EventType] = mapped_column(
        SAEnum(EventType, native_enum=False)
    )
    quarter: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime.datetime] = mapped_column(server_default=func.now())

    match: Mapped["Match"] = relationship(back_populates="events")
    player: Mapped["Player"] = relationship(viewonly=True)


class ShotAttempt(Base):
    __tablename__ = "shot_attempts"
    __table_args__ = (
        Index("ix_shot_attempts_match_player", "match_id", "player_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    match_id: Mapped[int] = mapped_column(ForeignKey("matches.id", ondelete="CASCADE"))
    player_id: Mapped[int] = mapped_column(ForeignKey("players.id", ondelete="CASCADE"))
    shot_type: Mapped[ShotType] = mapped_column(
        SAEnum(ShotType, native_enum=False)
    )
    zone: Mapped[Optional[ShotZone]] = mapped_column(
        SAEnum(ShotZone, native_enum=False), nullable=True
    )
    made: Mapped[bool] = mapped_column(Boolean, server_default=sa.text("false"))
    quarter: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime.datetime] = mapped_column(server_default=func.now())

    match: Mapped["Match"] = relationship(back_populates="shot_attempts")
    player: Mapped["Player"] = relationship(viewonly=True)
```

- [ ] **Step 2: Añadir imports en `backend/app/models/__init__.py`**

Añadir al final del fichero (después de las líneas de training):

```python
from app.models.match import (                        # noqa: F401
    Match, MatchEvent, ShotAttempt,
    EventType, ShotType, ShotZone)
```

- [ ] **Step 3: Verificar que los modelos cargan sin error**

```bash
cd backend && python -c "from app.models import Match, MatchEvent, ShotAttempt; print('OK')"
```

Resultado esperado: `OK`

- [ ] **Step 4: Commit**

```bash
git add backend/app/models/match.py backend/app/models/__init__.py
git commit -m "feat: add Match, MatchEvent, ShotAttempt models"
```

---

## Task 2: Backend — Migración Alembic

**Files:**
- Create: `backend/alembic/versions/c3d5e7f9a1b3_matches.py`

- [ ] **Step 1: Crear el fichero de migración**

```python
"""matches schema

Revision ID: c3d5e7f9a1b3
Revises: b2e4f6a8c0d2
Create Date: 2026-06-05 12:00:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


revision: str = 'c3d5e7f9a1b3'
down_revision: Union[str, None] = 'b2e4f6a8c0d2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'matches',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('team_id', sa.Integer(), nullable=False),
        sa.Column('opponent', sa.String(length=120), nullable=False),
        sa.Column('date', sa.Date(), nullable=False),
        sa.Column('location', sa.String(length=200), nullable=True),
        sa.Column('score_us', sa.Integer(), nullable=True),
        sa.Column('score_them', sa.Integer(), nullable=True),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(['team_id'], ['teams.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )

    op.create_table(
        'match_events',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('match_id', sa.Integer(), nullable=False),
        sa.Column('player_id', sa.Integer(), nullable=False),
        sa.Column('event_type', sa.Enum(
            'rebound', 'assist', 'steal', 'turnover', 'block', 'foul',
            name='eventtype', native_enum=False,
        ), nullable=False),
        sa.Column('quarter', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(), server_default=sa.text('CURRENT_TIMESTAMP')),
        sa.ForeignKeyConstraint(['match_id'], ['matches.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['player_id'], ['players.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_match_events_match_player', 'match_events', ['match_id', 'player_id'])

    op.create_table(
        'shot_attempts',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('match_id', sa.Integer(), nullable=False),
        sa.Column('player_id', sa.Integer(), nullable=False),
        sa.Column('shot_type', sa.Enum(
            'two_point', 'three_point', 'free_throw',
            name='shottype', native_enum=False,
        ), nullable=False),
        sa.Column('zone', sa.Enum(
            'paint_left', 'paint_center', 'paint_right',
            'mid_left', 'mid_center', 'mid_right',
            'three_left', 'three_center', 'three_right',
            'corner_left', 'corner_right',
            name='shotzone', native_enum=False,
        ), nullable=True),
        sa.Column('made', sa.Boolean(), server_default=sa.text('false'), nullable=False),
        sa.Column('quarter', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(), server_default=sa.text('CURRENT_TIMESTAMP')),
        sa.ForeignKeyConstraint(['match_id'], ['matches.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['player_id'], ['players.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_shot_attempts_match_player', 'shot_attempts', ['match_id', 'player_id'])


def downgrade() -> None:
    op.drop_index('ix_shot_attempts_match_player', table_name='shot_attempts')
    op.drop_table('shot_attempts')
    op.drop_index('ix_match_events_match_player', table_name='match_events')
    op.drop_table('match_events')
    op.drop_table('matches')
```

- [ ] **Step 2: Aplicar migración**

```bash
cd backend && alembic upgrade head
```

Resultado esperado: `Running upgrade b2e4f6a8c0d2 -> c3d5e7f9a1b3, matches schema`

- [ ] **Step 3: Commit**

```bash
git add backend/alembic/versions/c3d5e7f9a1b3_matches.py
git commit -m "feat: add matches migration (Match, MatchEvent, ShotAttempt)"
```

---

## Task 3: Backend — Schemas

**Files:**
- Create: `backend/app/schemas/match.py`

- [ ] **Step 1: Crear `backend/app/schemas/match.py`**

```python
import datetime
from collections import defaultdict
from typing import Optional, List

from pydantic import BaseModel

from app.models.match import EventType, ShotType, ShotZone


class MatchCreate(BaseModel):
    opponent: str
    date: datetime.date
    location: Optional[str] = None
    notes: Optional[str] = None


class MatchUpdate(BaseModel):
    opponent: Optional[str] = None
    date: Optional[datetime.date] = None
    location: Optional[str] = None
    score_us: Optional[int] = None
    score_them: Optional[int] = None
    notes: Optional[str] = None


class MatchRead(BaseModel):
    id: int
    team_id: int
    opponent: str
    date: datetime.date
    location: Optional[str] = None
    score_us: Optional[int] = None
    score_them: Optional[int] = None
    notes: Optional[str] = None

    model_config = {"from_attributes": True}


class ShotAttemptCreate(BaseModel):
    player_id: int
    shot_type: ShotType
    zone: Optional[ShotZone] = None
    made: bool = False
    quarter: Optional[int] = None


class ShotAttemptRead(BaseModel):
    id: int
    player_id: int
    shot_type: ShotType
    zone: Optional[ShotZone] = None
    made: bool
    quarter: Optional[int] = None

    model_config = {"from_attributes": True}


class MatchEventCreate(BaseModel):
    player_id: int
    event_type: EventType
    quarter: Optional[int] = None


class MatchEventRead(BaseModel):
    id: int
    player_id: int
    event_type: EventType
    quarter: Optional[int] = None

    model_config = {"from_attributes": True}


class PlayerStats(BaseModel):
    player_id: int
    player_name: str
    points: int = 0
    fg_made: int = 0
    fg_attempted: int = 0
    three_made: int = 0
    three_attempted: int = 0
    ft_made: int = 0
    ft_attempted: int = 0
    rebounds: int = 0
    assists: int = 0
    steals: int = 0
    turnovers: int = 0
    blocks: int = 0
    fouls: int = 0


class MatchDetailRead(MatchRead):
    stats: List[PlayerStats] = []
    shot_attempts: List[ShotAttemptRead] = []
    events: List[MatchEventRead] = []
```

- [ ] **Step 2: Commit**

```bash
git add backend/app/schemas/match.py
git commit -m "feat: add match schemas"
```

---

## Task 4: Backend — Router (TDD)

**Files:**
- Create: `backend/tests/test_matches.py`
- Create: `backend/app/routers/matches.py`
- Modify: `backend/app/main.py`

- [ ] **Step 1: Escribir los tests en `backend/tests/test_matches.py`**

```python
import datetime
import pytest

from app.models.team import Team, TeamGender
from app.models.player import Player
from app.models.match import Match


@pytest.fixture
def team(db):
    t = Team(
        name="Cadete Masc",
        category="cadete",
        gender=TeamGender.masculino,
        season="2024-25",
    )
    db.add(t)
    db.commit()
    db.refresh(t)
    return t


@pytest.fixture
def players(db, team):
    p1 = Player(name="García", number=4, team_id=team.id)
    p2 = Player(name="López", number=7, team_id=team.id)
    db.add_all([p1, p2])
    db.commit()
    db.refresh(p1)
    db.refresh(p2)
    return [p1, p2]


@pytest.fixture
def match(db, team):
    m = Match(
        team_id=team.id,
        opponent="CB Rivales",
        date=datetime.date(2026, 6, 5),
    )
    db.add(m)
    db.commit()
    db.refresh(m)
    return m


# ── CRUD partidos ──────────────────────────────────────────────────────────────

def test_list_matches(client, admin_token, match, team):
    resp = client.get(
        f"/teams/{team.id}/matches",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert len(resp.json()) == 1
    assert resp.json()[0]["opponent"] == "CB Rivales"


def test_create_match(client, admin_token, team):
    resp = client.post(
        f"/teams/{team.id}/matches",
        json={"opponent": "CB Ejemplo", "date": "2026-06-10"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["opponent"] == "CB Ejemplo"
    assert resp.json()["date"] == "2026-06-10"


def test_get_match_detail(client, admin_token, match, team):
    resp = client.get(
        f"/teams/{team.id}/matches/{match.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["id"] == match.id
    assert "stats" in resp.json()
    assert "shot_attempts" in resp.json()
    assert "events" in resp.json()


def test_update_match_score(client, admin_token, match, team):
    resp = client.patch(
        f"/teams/{team.id}/matches/{match.id}",
        json={"score_us": 72, "score_them": 68},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["score_us"] == 72
    assert resp.json()["score_them"] == 68


def test_delete_match(client, admin_token, match, team, db):
    match_id = match.id
    resp = client.delete(
        f"/teams/{team.id}/matches/{match_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 204
    db.expire_all()
    assert db.get(Match, match_id) is None


# ── Tiros: regla de zona ───────────────────────────────────────────────────────

def test_record_shot_t2_paint(client, admin_token, match, team, players):
    resp = client.post(
        f"/teams/{team.id}/matches/{match.id}/shots",
        json={
            "player_id": players[0].id,
            "shot_type": "two_point",
            "zone": "paint_center",
            "made": True,
            "quarter": 1,
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["made"] is True
    assert resp.json()["zone"] == "paint_center"


def test_record_shot_t3_wing(client, admin_token, match, team, players):
    resp = client.post(
        f"/teams/{team.id}/matches/{match.id}/shots",
        json={
            "player_id": players[0].id,
            "shot_type": "three_point",
            "zone": "three_left",
            "made": False,
            "quarter": 2,
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["zone"] == "three_left"


def test_record_shot_t3_corner(client, admin_token, match, team, players):
    resp = client.post(
        f"/teams/{team.id}/matches/{match.id}/shots",
        json={
            "player_id": players[0].id,
            "shot_type": "three_point",
            "zone": "corner_left",
            "made": True,
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201


def test_record_free_throw_no_zone(client, admin_token, match, team, players):
    resp = client.post(
        f"/teams/{team.id}/matches/{match.id}/shots",
        json={
            "player_id": players[0].id,
            "shot_type": "free_throw",
            "made": True,
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["zone"] is None


def test_t2_with_triple_zone_rejected(client, admin_token, match, team, players):
    resp = client.post(
        f"/teams/{team.id}/matches/{match.id}/shots",
        json={
            "player_id": players[0].id,
            "shot_type": "two_point",
            "zone": "three_center",
            "made": True,
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 422


def test_t3_with_paint_zone_rejected(client, admin_token, match, team, players):
    resp = client.post(
        f"/teams/{team.id}/matches/{match.id}/shots",
        json={
            "player_id": players[0].id,
            "shot_type": "three_point",
            "zone": "paint_left",
            "made": False,
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 422


def test_free_throw_with_zone_rejected(client, admin_token, match, team, players):
    resp = client.post(
        f"/teams/{team.id}/matches/{match.id}/shots",
        json={
            "player_id": players[0].id,
            "shot_type": "free_throw",
            "zone": "paint_center",
            "made": True,
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 422


def test_delete_shot(client, admin_token, match, team, players, db):
    from app.models.match import ShotAttempt, ShotType, ShotZone
    shot = ShotAttempt(
        match_id=match.id,
        player_id=players[0].id,
        shot_type=ShotType.two_point,
        zone=ShotZone.mid_left,
        made=False,
    )
    db.add(shot)
    db.commit()
    db.refresh(shot)
    resp = client.delete(
        f"/teams/{team.id}/matches/{match.id}/shots/{shot.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 204


# ── Eventos no-tiro ────────────────────────────────────────────────────────────

def test_record_event_rebound(client, admin_token, match, team, players):
    resp = client.post(
        f"/teams/{team.id}/matches/{match.id}/events",
        json={"player_id": players[0].id, "event_type": "rebound", "quarter": 3},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["event_type"] == "rebound"


def test_delete_event(client, admin_token, match, team, players, db):
    from app.models.match import MatchEvent, EventType
    ev = MatchEvent(
        match_id=match.id,
        player_id=players[0].id,
        event_type=EventType.assist,
    )
    db.add(ev)
    db.commit()
    db.refresh(ev)
    resp = client.delete(
        f"/teams/{team.id}/matches/{match.id}/events/{ev.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 204


# ── Stats agregadas ────────────────────────────────────────────────────────────

def test_match_stats_calculation(client, admin_token, match, team, players, db):
    from app.models.match import ShotAttempt, ShotType, ShotZone, MatchEvent, EventType

    # Jugador 0: T2 anotado (2 pts), T3 anotado (3 pts), TL anotado (1 pt), rebote
    shots = [
        ShotAttempt(match_id=match.id, player_id=players[0].id,
                    shot_type=ShotType.two_point, zone=ShotZone.paint_center, made=True),
        ShotAttempt(match_id=match.id, player_id=players[0].id,
                    shot_type=ShotType.three_point, zone=ShotZone.three_left, made=True),
        ShotAttempt(match_id=match.id, player_id=players[0].id,
                    shot_type=ShotType.free_throw, made=True),
    ]
    event = MatchEvent(
        match_id=match.id, player_id=players[0].id, event_type=EventType.rebound
    )
    db.add_all(shots + [event])
    db.commit()

    resp = client.get(
        f"/teams/{team.id}/matches/{match.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    stats = resp.json()["stats"]
    player_stats = next(s for s in stats if s["player_id"] == players[0].id)
    assert player_stats["points"] == 6   # 2 + 3 + 1
    assert player_stats["fg_made"] == 2
    assert player_stats["fg_attempted"] == 2
    assert player_stats["three_made"] == 1
    assert player_stats["ft_made"] == 1
    assert player_stats["rebounds"] == 1
```

- [ ] **Step 2: Ejecutar tests — deben fallar (router no existe)**

```bash
cd backend && pytest tests/test_matches.py -v 2>&1 | head -30
```

Resultado esperado: varios `ERROR` o `FAILED` con `ImportError` o 404.

- [ ] **Step 3: Crear `backend/app/routers/matches.py`**

```python
from collections import defaultdict
from typing import List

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


def _validate_zone(shot_type: ShotType, zone: ShotZone | None) -> None:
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
```

- [ ] **Step 4: Registrar el router en `backend/app/main.py`**

Añadir la línea de import y `include_router`:

```python
# En el bloque de imports:
from app.routers import auth, clubs, teams, players, concepts, exercises, training, matches

# Al final del fichero (después de training.router):
app.include_router(matches.router)
```

- [ ] **Step 5: Ejecutar todos los tests de matches — deben pasar**

```bash
cd backend && pytest tests/test_matches.py -v
```

Resultado esperado: `17 passed` (o más).

- [ ] **Step 6: Ejecutar la suite completa para detectar regresiones**

```bash
cd backend && pytest -v
```

Resultado esperado: todos los tests anteriores siguen pasando.

- [ ] **Step 7: Commit**

```bash
git add backend/tests/test_matches.py backend/app/routers/matches.py backend/app/main.py
git commit -m "feat: add matches router with shot zone validation and stats aggregation"
```

---

## Task 5: Frontend — API client

**Files:**
- Create: `frontend/src/api/matches.ts`
- Copy: `media_pista.jpg` → `frontend/public/media_pista.jpg`

- [ ] **Step 1: Copiar imagen de la pista al directorio público**

```bash
cp media_pista.jpg frontend/public/media_pista.jpg
```

- [ ] **Step 2: Crear `frontend/src/api/matches.ts`**

```typescript
import { api } from './client'

export type ShotZone =
  | 'paint_left' | 'paint_center' | 'paint_right'
  | 'mid_left' | 'mid_center' | 'mid_right'
  | 'three_left' | 'three_center' | 'three_right'
  | 'corner_left' | 'corner_right'

export type ShotType = 'two_point' | 'three_point' | 'free_throw'

export type EventType =
  | 'rebound' | 'assist' | 'steal' | 'turnover' | 'block' | 'foul'

export interface Match {
  id: number
  team_id: number
  opponent: string
  date: string
  location: string | null
  score_us: number | null
  score_them: number | null
  notes: string | null
}

export interface ShotAttempt {
  id: number
  player_id: number
  shot_type: ShotType
  zone: ShotZone | null
  made: boolean
  quarter: number | null
}

export interface MatchEvent {
  id: number
  player_id: number
  event_type: EventType
  quarter: number | null
}

export interface PlayerStats {
  player_id: number
  player_name: string
  points: number
  fg_made: number
  fg_attempted: number
  three_made: number
  three_attempted: number
  ft_made: number
  ft_attempted: number
  rebounds: number
  assists: number
  steals: number
  turnovers: number
  blocks: number
  fouls: number
}

export interface MatchDetail extends Match {
  stats: PlayerStats[]
  shot_attempts: ShotAttempt[]
  events: MatchEvent[]
}

export const getMatches = (teamId: number) =>
  api.get<Match[]>(`/teams/${teamId}/matches`)

export const createMatch = (
  teamId: number,
  data: { opponent: string; date: string; location?: string; notes?: string }
) => api.post<Match>(`/teams/${teamId}/matches`, data)

export const getMatch = (teamId: number, matchId: number) =>
  api.get<MatchDetail>(`/teams/${teamId}/matches/${matchId}`)

export const updateMatch = (
  teamId: number,
  matchId: number,
  data: Partial<Pick<Match, 'opponent' | 'date' | 'location' | 'score_us' | 'score_them' | 'notes'>>
) => api.patch<Match>(`/teams/${teamId}/matches/${matchId}`, data)

export const deleteMatch = (teamId: number, matchId: number) =>
  api.delete<void>(`/teams/${teamId}/matches/${matchId}`)

export const recordShot = (
  teamId: number,
  matchId: number,
  data: { player_id: number; shot_type: ShotType; zone?: ShotZone; made: boolean; quarter?: number }
) => api.post<ShotAttempt>(`/teams/${teamId}/matches/${matchId}/shots`, data)

export const deleteShot = (teamId: number, matchId: number, shotId: number) =>
  api.delete<void>(`/teams/${teamId}/matches/${matchId}/shots/${shotId}`)

export const recordEvent = (
  teamId: number,
  matchId: number,
  data: { player_id: number; event_type: EventType; quarter?: number }
) => api.post<MatchEvent>(`/teams/${teamId}/matches/${matchId}/events`, data)

export const deleteEvent = (teamId: number, matchId: number, eventId: number) =>
  api.delete<void>(`/teams/${teamId}/matches/${matchId}/events/${eventId}`)
```

- [ ] **Step 3: Commit**

```bash
git add frontend/public/media_pista.jpg frontend/src/api/matches.ts
git commit -m "feat: add matches API client"
```

---

## Task 6: Frontend — Componente ZonePicker

**Files:**
- Create: `frontend/src/components/ZonePicker.tsx`
- Create: `frontend/src/components/ZonePicker.test.tsx`

- [ ] **Step 1: Crear `frontend/src/components/ZonePicker.tsx`**

```tsx
import type { ShotZone, ShotType } from '../api/matches'

interface Props {
  shotType: ShotType
  selected: ShotZone | null
  onSelect: (zone: ShotZone) => void
}

const ZONES_FOR_SHOT_TYPE: Record<ShotType, ShotZone[]> = {
  two_point: [
    'paint_left', 'paint_center', 'paint_right',
    'mid_left', 'mid_center', 'mid_right',
  ],
  three_point: [
    'three_left', 'three_center', 'three_right',
    'corner_left', 'corner_right',
  ],
  free_throw: [],
}

const ZONE_FILL: Record<ShotZone, string> = {
  paint_left: '#ec4899', paint_center: '#be185d', paint_right: '#ec4899',
  mid_left: '#f59e0b', mid_center: '#d97706', mid_right: '#f59e0b',
  three_left: '#3b82f6', three_center: '#2563eb', three_right: '#3b82f6',
  corner_left: '#7c3aed', corner_right: '#7c3aed',
}

// viewBox="0 0 775 665" · canasta (390,60) · arco radio=319
const ZONE_PATH: Record<ShotZone, string> = {
  paint_left:   'M 275,15 L 352,15 L 352,295 L 275,295 Z',
  paint_center: 'M 352,15 L 428,15 L 428,295 L 352,295 Z',
  paint_right:  'M 428,15 L 505,15 L 505,295 L 428,295 Z',
  mid_left:     'M 78,15 L 275,15 L 275,358 A 319,319 0 0,1 78,126 Z',
  mid_center:   'M 275,295 L 505,295 L 505,358 A 319,319 0 0,1 275,358 Z',
  mid_right:    'M 697,15 L 505,15 L 505,358 A 319,319 0 0,0 697,126 Z',
  three_left:   'M 15,126 L 78,126 A 319,319 0 0,0 275,358 L 275,640 L 15,640 Z',
  three_center: 'M 275,358 A 319,319 0 0,1 505,358 L 505,640 L 275,640 Z',
  three_right:  'M 762,126 L 697,126 A 319,319 0 0,1 505,358 L 505,640 L 762,640 Z',
  corner_left:  'M 15,15 L 78,15 L 78,126 L 15,126 Z',
  corner_right: 'M 697,15 L 762,15 L 762,126 L 697,126 Z',
}

const ZONE_LABEL: Record<ShotZone, { text: string; x: number; y: number }> = {
  paint_left:   { text: 'Pin Izq', x: 313, y: 155 },
  paint_center: { text: 'Pin Cen', x: 390, y: 155 },
  paint_right:  { text: 'Pin Der', x: 467, y: 155 },
  mid_left:     { text: 'Mid Izq', x: 165, y: 200 },
  mid_center:   { text: 'Mid Cen', x: 390, y: 335 },
  mid_right:    { text: 'Mid Der', x: 610, y: 200 },
  three_left:   { text: '3 Ala Izq', x: 55,  y: 430 },
  three_center: { text: 'T. Centro', x: 390, y: 500 },
  three_right:  { text: '3 Ala Der', x: 720, y: 430 },
  corner_left:  { text: 'Esq Izq', x: 46,  y: 70 },
  corner_right: { text: 'Esq Der', x: 729, y: 70 },
}

export function ZonePicker({ shotType, selected, onSelect }: Props) {
  const activeZones = ZONES_FOR_SHOT_TYPE[shotType]

  if (activeZones.length === 0) return null

  return (
    <div className="relative w-full max-w-sm mx-auto">
      <img
        src="/media_pista.jpg"
        alt="Media pista"
        className="w-full block rounded-lg border border-slate-300"
      />
      <svg
        className="absolute inset-0 w-full h-full"
        viewBox="0 0 775 665"
        preserveAspectRatio="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {activeZones.map((zone) => {
          const isSelected = zone === selected
          return (
            <g key={zone}>
              <path
                data-testid={`zone-${zone}`}
                d={ZONE_PATH[zone]}
                fill={ZONE_FILL[zone]}
                opacity={isSelected ? 0.8 : 0.35}
                stroke="white"
                strokeWidth={isSelected ? 3 : 1.5}
                className="cursor-pointer transition-opacity hover:opacity-70"
                onClick={() => onSelect(zone)}
              />
              <text
                x={ZONE_LABEL[zone].x}
                y={ZONE_LABEL[zone].y}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize="11"
                fontWeight="700"
                fill="white"
                stroke="rgba(0,0,0,0.6)"
                strokeWidth="3"
                paintOrder="stroke"
                style={{ pointerEvents: 'none' }}
              >
                {ZONE_LABEL[zone].text}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
```

- [ ] **Step 2: Escribir los tests en `frontend/src/components/ZonePicker.test.tsx`**

```tsx
import { render, screen, fireEvent } from '@testing-library/react'
import { ZonePicker } from './ZonePicker'
import type { ShotZone } from '../api/matches'

describe('ZonePicker', () => {
  it('renders 6 zones for two_point', () => {
    render(<ZonePicker shotType="two_point" selected={null} onSelect={() => {}} />)
    expect(screen.getByTestId('zone-paint_left')).toBeInTheDocument()
    expect(screen.getByTestId('zone-paint_center')).toBeInTheDocument()
    expect(screen.getByTestId('zone-paint_right')).toBeInTheDocument()
    expect(screen.getByTestId('zone-mid_left')).toBeInTheDocument()
    expect(screen.getByTestId('zone-mid_center')).toBeInTheDocument()
    expect(screen.getByTestId('zone-mid_right')).toBeInTheDocument()
    expect(screen.queryByTestId('zone-three_center')).not.toBeInTheDocument()
    expect(screen.queryByTestId('zone-corner_left')).not.toBeInTheDocument()
  })

  it('renders 5 zones for three_point', () => {
    render(<ZonePicker shotType="three_point" selected={null} onSelect={() => {}} />)
    expect(screen.getByTestId('zone-three_left')).toBeInTheDocument()
    expect(screen.getByTestId('zone-three_center')).toBeInTheDocument()
    expect(screen.getByTestId('zone-three_right')).toBeInTheDocument()
    expect(screen.getByTestId('zone-corner_left')).toBeInTheDocument()
    expect(screen.getByTestId('zone-corner_right')).toBeInTheDocument()
    expect(screen.queryByTestId('zone-paint_center')).not.toBeInTheDocument()
  })

  it('renders nothing for free_throw', () => {
    const { container } = render(
      <ZonePicker shotType="free_throw" selected={null} onSelect={() => {}} />
    )
    expect(container.firstChild).toBeNull()
  })

  it('calls onSelect with correct zone when clicked', () => {
    const onSelect = vi.fn()
    render(<ZonePicker shotType="two_point" selected={null} onSelect={onSelect} />)
    fireEvent.click(screen.getByTestId('zone-paint_center'))
    expect(onSelect).toHaveBeenCalledWith('paint_center' as ShotZone)
  })

  it('applies higher opacity to selected zone', () => {
    render(
      <ZonePicker shotType="two_point" selected="paint_left" onSelect={() => {}} />
    )
    const selectedPath = screen.getByTestId('zone-paint_left')
    expect(selectedPath).toHaveAttribute('opacity', '0.8')
    const unselectedPath = screen.getByTestId('zone-paint_center')
    expect(unselectedPath).toHaveAttribute('opacity', '0.35')
  })
})
```

- [ ] **Step 3: Ejecutar tests del componente**

```bash
cd frontend && npx vitest run src/components/ZonePicker.test.tsx
```

Resultado esperado: `5 passed`.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/ZonePicker.tsx frontend/src/components/ZonePicker.test.tsx
git commit -m "feat: add ZonePicker component with 11 zones and tests"
```

---

## Task 7: Frontend — MatchesPage (lista)

**Files:**
- Create: `frontend/src/pages/MatchesPage.tsx`

- [ ] **Step 1: Crear `frontend/src/pages/MatchesPage.tsx`**

```tsx
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getMatches, deleteMatch } from '../api/matches'
import type { Match } from '../api/matches'
import { useAuthStore } from '../store/auth'

export function MatchesPage() {
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const [teamId, setTeamId] = useState<number | null>(null)
  const [matches, setMatches] = useState<Match[]>([])
  const [loading, setLoading] = useState(false)

  // Reutiliza el team selector existente en la app: cogemos el equipo del user
  // si es coach, o el primero disponible si es admin.
  // Por simplicidad usamos un selector básico de equipos.
  const [teams, setTeams] = useState<Array<{ id: number; name: string }>>([])

  useEffect(() => {
    import('../api/teams').then(({ getTeams }) =>
      getTeams().then((res) => {
        setTeams(res.data)
        if (res.data.length > 0) setTeamId(res.data[0].id)
      })
    )
  }, [])

  useEffect(() => {
    if (!teamId) return
    setLoading(true)
    getMatches(teamId)
      .then((res) => setMatches(res.data))
      .finally(() => setLoading(false))
  }, [teamId])

  const resultLabel = (m: Match) => {
    if (m.score_us === null || m.score_them === null) return '–'
    if (m.score_us > m.score_them) return 'V'
    if (m.score_us < m.score_them) return 'D'
    return 'E'
  }

  const resultColor = (m: Match) => {
    const r = resultLabel(m)
    if (r === 'V') return 'text-green-600 font-bold'
    if (r === 'D') return 'text-red-600 font-bold'
    return 'text-slate-500'
  }

  return (
    <div className="p-4 max-w-lg mx-auto">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold text-slate-800">Partidos</h1>
        {teamId && (
          <button
            onClick={() => navigate(`/matches/new?teamId=${teamId}`)}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-semibold"
          >
            + Nuevo
          </button>
        )}
      </div>

      {teams.length > 1 && (
        <select
          className="w-full border border-slate-300 rounded-lg p-2 mb-4 text-sm"
          value={teamId ?? ''}
          onChange={(e) => setTeamId(Number(e.target.value))}
        >
          {teams.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
      )}

      {loading && <p className="text-slate-500 text-sm">Cargando…</p>}

      <ul className="space-y-2">
        {matches.map((m) => (
          <li
            key={m.id}
            className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between cursor-pointer hover:bg-slate-50"
            onClick={() => navigate(`/matches/${m.id}?teamId=${teamId}`)}
          >
            <div>
              <p className="font-semibold text-slate-800">{m.opponent}</p>
              <p className="text-xs text-slate-500">{m.date}</p>
            </div>
            <div className="text-right">
              <p className={`text-lg ${resultColor(m)}`}>{resultLabel(m)}</p>
              {m.score_us !== null && (
                <p className="text-sm text-slate-600">
                  {m.score_us} – {m.score_them}
                </p>
              )}
            </div>
          </li>
        ))}
        {!loading && matches.length === 0 && (
          <p className="text-slate-500 text-sm text-center py-8">
            No hay partidos registrados
          </p>
        )}
      </ul>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/pages/MatchesPage.tsx
git commit -m "feat: add MatchesPage"
```

---

## Task 8: Frontend — NewMatchPage (formulario)

**Files:**
- Create: `frontend/src/pages/NewMatchPage.tsx`

- [ ] **Step 1: Crear `frontend/src/pages/NewMatchPage.tsx`**

```tsx
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { createMatch } from '../api/matches'

export function NewMatchPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const teamId = Number(params.get('teamId'))

  const [opponent, setOpponent] = useState('')
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [location, setLocation] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!opponent.trim()) { setError('El rival es obligatorio'); return }
    setSaving(true)
    setError('')
    try {
      const res = await createMatch(teamId, {
        opponent: opponent.trim(),
        date,
        location: location.trim() || undefined,
      })
      navigate(`/matches/${res.data.id}?teamId=${teamId}`)
    } catch {
      setError('Error al crear el partido')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="p-4 max-w-lg mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate(-1)} className="text-slate-500 text-lg">←</button>
        <h1 className="text-xl font-bold text-slate-800">Nuevo partido</h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Rival *</label>
          <input
            type="text"
            value={opponent}
            onChange={(e) => setOpponent(e.target.value)}
            placeholder="CB Ejemplo"
            className="w-full border border-slate-300 rounded-lg p-3 text-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Fecha *</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full border border-slate-300 rounded-lg p-3 text-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Sede (opcional)</label>
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Pabellón municipal"
            className="w-full border border-slate-300 rounded-lg p-3 text-sm"
          />
        </div>

        {error && <p className="text-red-600 text-sm">{error}</p>}

        <button
          type="submit"
          disabled={saving}
          className="w-full bg-blue-600 text-white py-3 rounded-xl font-semibold disabled:opacity-50"
        >
          {saving ? 'Guardando…' : 'Crear partido'}
        </button>
      </form>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/pages/NewMatchPage.tsx
git commit -m "feat: add NewMatchPage"
```

---

## Task 9: Frontend — MatchDetailPage

**Files:**
- Create: `frontend/src/pages/MatchDetailPage.tsx`

- [ ] **Step 1: Crear `frontend/src/pages/MatchDetailPage.tsx`**

```tsx
import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { getMatch, updateMatch, deleteShot, deleteEvent } from '../api/matches'
import type { MatchDetail } from '../api/matches'

const EVENT_LABELS: Record<string, string> = {
  rebound: 'Reb', assist: 'Ast', steal: 'Rob',
  turnover: 'Pér', block: 'Tap', foul: 'Fal',
}

export function MatchDetailPage() {
  const { matchId } = useParams<{ matchId: string }>()
  const [params] = useSearchParams()
  const teamId = Number(params.get('teamId'))
  const navigate = useNavigate()

  const [match, setMatch] = useState<MatchDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [editingScore, setEditingScore] = useState(false)
  const [scoreUs, setScoreUs] = useState('')
  const [scoreThem, setScoreThem] = useState('')

  const load = () =>
    getMatch(teamId, Number(matchId))
      .then((r) => {
        setMatch(r.data)
        setScoreUs(String(r.data.score_us ?? ''))
        setScoreThem(String(r.data.score_them ?? ''))
      })
      .finally(() => setLoading(false))

  useEffect(() => { load() }, [matchId])

  const saveScore = async () => {
    if (!match) return
    await updateMatch(teamId, match.id, {
      score_us: scoreUs ? Number(scoreUs) : undefined,
      score_them: scoreThem ? Number(scoreThem) : undefined,
    })
    setEditingScore(false)
    load()
  }

  const handleDeleteShot = async (shotId: number) => {
    if (!match) return
    await deleteShot(teamId, match.id, shotId)
    load()
  }

  const handleDeleteEvent = async (eventId: number) => {
    if (!match) return
    await deleteEvent(teamId, match.id, eventId)
    load()
  }

  if (loading) return <div className="p-4 text-slate-500">Cargando…</div>
  if (!match) return <div className="p-4 text-red-600">Partido no encontrado</div>

  return (
    <div className="p-4 max-w-lg mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="text-slate-500 text-lg">←</button>
        <div>
          <h1 className="text-xl font-bold text-slate-800">vs {match.opponent}</h1>
          <p className="text-sm text-slate-500">{match.date}</p>
        </div>
      </div>

      {/* Marcador */}
      <div className="bg-slate-800 text-white rounded-2xl p-4 text-center">
        {editingScore ? (
          <div className="flex items-center justify-center gap-3">
            <input
              type="number"
              value={scoreUs}
              onChange={(e) => setScoreUs(e.target.value)}
              className="w-16 text-center text-2xl font-bold bg-slate-700 rounded-lg p-2"
            />
            <span className="text-2xl">–</span>
            <input
              type="number"
              value={scoreThem}
              onChange={(e) => setScoreThem(e.target.value)}
              className="w-16 text-center text-2xl font-bold bg-slate-700 rounded-lg p-2"
            />
            <button onClick={saveScore} className="bg-green-500 text-white px-3 py-2 rounded-lg text-sm">✓</button>
          </div>
        ) : (
          <button onClick={() => setEditingScore(true)} className="w-full">
            <p className="text-4xl font-bold">
              {match.score_us ?? '–'} – {match.score_them ?? '–'}
            </p>
            <p className="text-xs text-slate-400 mt-1">Toca para editar</p>
          </button>
        )}
      </div>

      {/* Botón registro en vivo */}
      <button
        onClick={() => navigate(`/matches/${match.id}/live?teamId=${teamId}`)}
        className="w-full bg-blue-600 text-white py-3 rounded-xl font-semibold"
      >
        🏀 Registrar en vivo
      </button>

      {/* Tabla de stats */}
      {match.stats.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100">
                <th className="text-left p-2">Jugador</th>
                <th className="p-2">Pts</th>
                <th className="p-2">T2</th>
                <th className="p-2">T3</th>
                <th className="p-2">TL</th>
                <th className="p-2">Reb</th>
                <th className="p-2">Ast</th>
                <th className="p-2">Rob</th>
                <th className="p-2">Pér</th>
              </tr>
            </thead>
            <tbody>
              {match.stats.map((s) => (
                <tr key={s.player_id} className="border-t border-slate-100">
                  <td className="p-2 font-medium">{s.player_name}</td>
                  <td className="p-2 text-center font-bold">{s.points}</td>
                  <td className="p-2 text-center">{s.fg_made - s.three_made}/{s.fg_attempted - s.three_attempted}</td>
                  <td className="p-2 text-center">{s.three_made}/{s.three_attempted}</td>
                  <td className="p-2 text-center">{s.ft_made}/{s.ft_attempted}</td>
                  <td className="p-2 text-center">{s.rebounds}</td>
                  <td className="p-2 text-center">{s.assists}</td>
                  <td className="p-2 text-center">{s.steals}</td>
                  <td className="p-2 text-center">{s.turnovers}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Log de acciones recientes */}
      <div>
        <h2 className="font-semibold text-slate-700 mb-2">Últimas acciones</h2>
        <ul className="space-y-1">
          {[...match.shot_attempts].reverse().slice(0, 15).map((s) => (
            <li key={`shot-${s.id}`} className="flex items-center justify-between text-sm bg-white border border-slate-100 rounded-lg px-3 py-2">
              <span>
                #{s.player_id} · {s.shot_type === 'two_point' ? 'T2' : s.shot_type === 'three_point' ? 'T3' : 'TL'}{' '}
                {s.zone ? `(${s.zone})` : ''} {s.made ? '✓' : '✗'}
              </span>
              <button onClick={() => handleDeleteShot(s.id)} className="text-red-400 text-xs ml-2">✕</button>
            </li>
          ))}
          {[...match.events].reverse().slice(0, 10).map((e) => (
            <li key={`ev-${e.id}`} className="flex items-center justify-between text-sm bg-white border border-slate-100 rounded-lg px-3 py-2">
              <span>#{e.player_id} · {EVENT_LABELS[e.event_type] ?? e.event_type}</span>
              <button onClick={() => handleDeleteEvent(e.id)} className="text-red-400 text-xs ml-2">✕</button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/pages/MatchDetailPage.tsx
git commit -m "feat: add MatchDetailPage with score editor and stats table"
```

---

## Task 10: Frontend — LiveMatchPage (registro en vivo)

**Files:**
- Create: `frontend/src/pages/LiveMatchPage.tsx`

- [ ] **Step 1: Crear `frontend/src/pages/LiveMatchPage.tsx`**

```tsx
import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { getMatch, recordShot, recordEvent, updateMatch } from '../api/matches'
import type { MatchDetail, ShotType, ShotZone, EventType } from '../api/matches'
import { ZonePicker } from '../components/ZonePicker'
import { getPlayers } from '../api/players'
import type { Player } from '../api/players'

type Step = 'player' | 'action' | 'zone' | 'result'

const ACTION_BUTTONS: Array<{ label: string; value: string; color: string }> = [
  { label: 'T2', value: 'two_point', color: 'bg-pink-100 border-pink-400 text-pink-800' },
  { label: 'T3', value: 'three_point', color: 'bg-blue-100 border-blue-400 text-blue-800' },
  { label: 'TL', value: 'free_throw', color: 'bg-purple-100 border-purple-400 text-purple-800' },
  { label: 'Reb', value: 'rebound', color: 'bg-green-100 border-green-400 text-green-800' },
  { label: 'Ast', value: 'assist', color: 'bg-green-100 border-green-400 text-green-800' },
  { label: 'Rob', value: 'steal', color: 'bg-yellow-100 border-yellow-400 text-yellow-800' },
  { label: 'Pér', value: 'turnover', color: 'bg-red-100 border-red-400 text-red-800' },
  { label: 'Tap', value: 'block', color: 'bg-orange-100 border-orange-400 text-orange-800' },
  { label: 'Fal', value: 'foul', color: 'bg-slate-100 border-slate-400 text-slate-800' },
]

const SHOT_TYPES = new Set(['two_point', 'three_point', 'free_throw'])

export function LiveMatchPage() {
  const { matchId } = useParams<{ matchId: string }>()
  const [params] = useSearchParams()
  const teamId = Number(params.get('teamId'))
  const navigate = useNavigate()

  const [match, setMatch] = useState<MatchDetail | null>(null)
  const [players, setPlayers] = useState<Player[]>([])
  const [step, setStep] = useState<Step>('player')
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null)
  const [selectedAction, setSelectedAction] = useState<string | null>(null)
  const [selectedZone, setSelectedZone] = useState<ShotZone | null>(null)
  const [quarter, setQuarter] = useState(1)
  const [scoreUs, setScoreUs] = useState('')
  const [scoreThem, setScoreThem] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    getMatch(teamId, Number(matchId)).then((r) => {
      setMatch(r.data)
      setScoreUs(String(r.data.score_us ?? ''))
      setScoreThem(String(r.data.score_them ?? ''))
    })
    getPlayers(teamId).then((r) => setPlayers(r.data))
  }, [matchId, teamId])

  const saveScore = () => {
    if (!match) return
    updateMatch(teamId, match.id, {
      score_us: scoreUs ? Number(scoreUs) : undefined,
      score_them: scoreThem ? Number(scoreThem) : undefined,
    })
  }

  const reset = () => {
    setStep('player')
    setSelectedPlayer(null)
    setSelectedAction(null)
    setSelectedZone(null)
  }

  const handleActionSelect = async (action: string) => {
    setSelectedAction(action)
    if (!SHOT_TYPES.has(action)) {
      // Evento no-tiro: guardar directamente
      setSaving(true)
      try {
        await recordEvent(teamId, Number(matchId), {
          player_id: selectedPlayer!.id,
          event_type: action as EventType,
          quarter,
        })
      } finally {
        setSaving(false)
        reset()
      }
      return
    }
    if (action === 'free_throw') {
      setStep('result') // TL no tiene zona
    } else {
      setStep('zone')
    }
  }

  const handleZoneSelect = (zone: ShotZone) => {
    setSelectedZone(zone)
    setStep('result')
  }

  const handleResult = async (made: boolean) => {
    setSaving(true)
    try {
      await recordShot(teamId, Number(matchId), {
        player_id: selectedPlayer!.id,
        shot_type: selectedAction as ShotType,
        zone: selectedZone ?? undefined,
        made,
        quarter,
      })
    } finally {
      setSaving(false)
      reset()
    }
  }

  if (!match) return <div className="p-4 text-slate-500">Cargando…</div>

  return (
    <div className="p-4 max-w-lg mx-auto">
      {/* Header: marcador + cuarto */}
      <div className="bg-slate-800 text-white rounded-2xl p-3 mb-4 flex items-center justify-between">
        <button onClick={() => navigate(-1)} className="text-slate-400 text-sm">←</button>
        <div className="flex items-center gap-3">
          <input
            type="number"
            value={scoreUs}
            onChange={(e) => setScoreUs(e.target.value)}
            onBlur={saveScore}
            className="w-12 text-center text-xl font-bold bg-slate-700 rounded p-1"
          />
          <span className="text-slate-400">–</span>
          <input
            type="number"
            value={scoreThem}
            onChange={(e) => setScoreThem(e.target.value)}
            onBlur={saveScore}
            className="w-12 text-center text-xl font-bold bg-slate-700 rounded p-1"
          />
        </div>
        <select
          value={quarter}
          onChange={(e) => setQuarter(Number(e.target.value))}
          className="bg-slate-700 text-white text-sm rounded p-1"
        >
          <option value={1}>Q1</option>
          <option value={2}>Q2</option>
          <option value={3}>Q3</option>
          <option value={4}>Q4</option>
          <option value={5}>PT</option>
        </select>
      </div>

      {/* Breadcrumb del paso actual */}
      <div className="flex gap-2 mb-4 text-xs">
        {(['player', 'action', 'zone', 'result'] as Step[]).map((s) => (
          <span
            key={s}
            className={`px-2 py-1 rounded-full ${step === s ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'}`}
          >
            {s === 'player' ? 'Jugador' : s === 'action' ? 'Acción' : s === 'zone' ? 'Zona' : 'Resultado'}
          </span>
        ))}
      </div>

      {/* Paso 1: Seleccionar jugador */}
      {step === 'player' && (
        <div className="grid grid-cols-3 gap-2">
          {players.map((p) => (
            <button
              key={p.id}
              onClick={() => { setSelectedPlayer(p); setStep('action') }}
              className="bg-white border-2 border-slate-200 rounded-xl p-3 text-center hover:border-blue-400"
            >
              <p className="text-2xl font-bold text-slate-800">#{p.number}</p>
              <p className="text-xs text-slate-600 truncate">{p.name}</p>
            </button>
          ))}
        </div>
      )}

      {/* Paso 2: Seleccionar acción */}
      {step === 'action' && (
        <div>
          <p className="text-sm text-slate-600 mb-3">
            #{selectedPlayer?.number} {selectedPlayer?.name}
            <button onClick={reset} className="ml-2 text-slate-400 text-xs">(cambiar)</button>
          </p>
          <div className="grid grid-cols-3 gap-2">
            {ACTION_BUTTONS.map((btn) => (
              <button
                key={btn.value}
                onClick={() => handleActionSelect(btn.value)}
                disabled={saving}
                className={`border-2 rounded-xl py-3 font-bold text-sm ${btn.color} disabled:opacity-50`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Paso 3: Seleccionar zona */}
      {step === 'zone' && selectedAction && (
        <div>
          <p className="text-sm text-slate-600 mb-3">
            #{selectedPlayer?.number} · {selectedAction === 'two_point' ? 'T2' : 'T3'} — elige zona
            <button onClick={() => setStep('action')} className="ml-2 text-slate-400 text-xs">(volver)</button>
          </p>
          <ZonePicker
            shotType={selectedAction as ShotType}
            selected={selectedZone}
            onSelect={handleZoneSelect}
          />
        </div>
      )}

      {/* Paso 4: Anotado / Fallado */}
      {step === 'result' && (
        <div className="space-y-3">
          <p className="text-sm text-slate-600">
            #{selectedPlayer?.number} · {selectedAction} {selectedZone ? `(${selectedZone})` : ''}
            <button onClick={() => selectedAction !== 'free_throw' ? setStep('zone') : setStep('action')} className="ml-2 text-slate-400 text-xs">(volver)</button>
          </p>
          <button
            onClick={() => handleResult(true)}
            disabled={saving}
            className="w-full bg-green-500 text-white py-5 rounded-2xl text-2xl font-bold disabled:opacity-50"
          >
            ✓ Anotado
          </button>
          <button
            onClick={() => handleResult(false)}
            disabled={saving}
            className="w-full bg-red-500 text-white py-5 rounded-2xl text-2xl font-bold disabled:opacity-50"
          >
            ✗ Fallado
          </button>
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/pages/LiveMatchPage.tsx
git commit -m "feat: add LiveMatchPage with step-by-step recording flow"
```

---

## Task 11: Frontend — Rutas y navegación

**Files:**
- Modify: `frontend/src/App.tsx`
- Modify: `frontend/src/components/BottomNav.tsx`

- [ ] **Step 1: Añadir rutas de partidos en `frontend/src/App.tsx`**

En el bloque de imports, añadir:

```typescript
import { MatchesPage } from './pages/MatchesPage'
import { NewMatchPage } from './pages/NewMatchPage'
import { MatchDetailPage } from './pages/MatchDetailPage'
import { LiveMatchPage } from './pages/LiveMatchPage'
```

Dentro del bloque `<Routes>` (después de la ruta de attendance), añadir:

```tsx
<Route path="/matches" element={<MatchesPage />} />
<Route path="/matches/new" element={<NewMatchPage />} />
<Route path="/matches/:matchId" element={<MatchDetailPage />} />
<Route path="/matches/:matchId/live" element={<LiveMatchPage />} />
```

- [ ] **Step 2: Leer `frontend/src/components/BottomNav.tsx` para ver los items actuales**

```bash
cat frontend/src/components/BottomNav.tsx
```

- [ ] **Step 3: Añadir enlace a partidos en el BottomNav**

Localiza el array de ítems de navegación y añade la entrada de partidos. El formato exacto depende de la implementación existente, pero el patrón es:

```tsx
{ path: '/matches', label: 'Partidos', icon: '🏀' }
```

Añadir este ítem después del de entrenamiento (training).

- [ ] **Step 4: Verificar que la app arranca sin errores de compilación**

```bash
cd frontend && npm run build 2>&1 | tail -20
```

Resultado esperado: sin errores TypeScript.

- [ ] **Step 5: Ejecutar todos los tests frontend**

```bash
cd frontend && npx vitest run
```

Resultado esperado: todos los tests pasan (incluidos los de ZonePicker).

- [ ] **Step 6: Commit final**

```bash
git add frontend/src/App.tsx frontend/src/components/BottomNav.tsx
git commit -m "feat: wire matches routes and bottom nav entry"
```

---

## Self-Review

### Cobertura del spec

| Requisito | Task |
|-----------|------|
| Modelo Match | Task 1 |
| Modelo MatchEvent (6 tipos) | Task 1 |
| Modelo ShotAttempt (11 zonas) | Task 1 |
| Migración Alembic | Task 2 |
| Schemas Pydantic | Task 3 |
| CRUD partidos (GET/POST/PATCH/DELETE) | Task 4 |
| Endpoint POST shots con validación de zona | Task 4 |
| DELETE shot y DELETE event | Task 4 |
| Stats agregadas en GET detail | Task 4 |
| API client TypeScript | Task 5 |
| ZonePicker 11 zonas con filtro por tipo | Task 6 |
| ZonePicker tests | Task 6 |
| MatchesPage (lista) | Task 7 |
| NewMatchPage | Task 8 |
| MatchDetailPage (marcador + stats + log) | Task 9 |
| LiveMatchPage (flujo guiado 4 pasos) | Task 10 |
| Rutas + navegación | Task 11 |

### Consistencia de tipos

- `ShotZone`, `ShotType`, `EventType` definidos en `models/match.py` y exportados desde `schemas/match.py`; el API client TypeScript los refleja exactamente.
- `_validate_zone` usa los mismos sets `_PAINT_ZONES | _MID_ZONES` y `_THREE_ZONES` que el spec.
- `ZonePicker` consume `ShotType` y `ShotZone` importados desde `api/matches.ts` — mismo módulo que el resto del frontend.
- `ZONES_FOR_SHOT_TYPE['free_throw']` devuelve `[]` → `ZonePicker` retorna `null` → el flujo salta directamente a `result`. ✓

### Sin placeholders

Todos los steps incluyen código completo. No hay "TBD" ni "similar al Task anterior".
