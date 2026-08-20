# Ficha de jugador/a (datos personales, mediciones, evaluaciones) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add personal/contact data, a dated history of physical measurements, and a dated history of technical evaluations to each player, exposed through a new tabbed "ficha" page.

**Architecture:** Extend the existing `Player` SQLAlchemy model with new nullable columns, add two new child tables (`player_measurements`, `player_evaluations`) following the same one-file-per-domain convention already used for `Match`/`MatchEvent`/`ShotAttempt` in `models/match.py`. All new endpoints live in the existing `backend/app/routers/players.py` (same convention as `matches.py` bundling matches+events+shots). On the frontend, a new `PlayerDetailPage` with tabs becomes the new destination when tapping a player from `TeamDetailPage`; the existing `PlayerFormPage` gains the personal-data fields and stays the place where "basic" data (name, dorsal, position, birthdate, photo, contact) is edited.

**Tech Stack:** FastAPI, SQLAlchemy, Alembic, pytest (backend) — React, TypeScript, Vitest, React Testing Library, react-router-dom, recharts (frontend).

## Global Constraints

- Permissions for every new endpoint: reuse the existing `_check_team_access` rule already used for players (admin always; coach only if the team is in `current_user.coached_teams`). No extra restriction for sensitive fields (per approved spec).
- Evaluation `score` is an integer in the closed range 1–5, enforced in both the Pydantic schema and a DB `CheckConstraint`.
- Measurement/evaluation records always carry a `date` (defaults to today if omitted) and are otherwise all-optional per field.
- No offline queueing for measurements/evaluations in this iteration (explicitly out of scope per spec).
- Follow existing code conventions: domain-grouped model/schema/router files (not one-file-per-entity), `model_dump(exclude_none=True)` for partial updates, `response_model` on every endpoint.
- Spec reference: `docs/superpowers/specs/2026-08-20-player-profile-design.md`.

---

### Task 1: `Player` personal-data fields (backend)

**Files:**
- Modify: `backend/app/models/player.py`
- Modify: `backend/app/schemas/player.py`
- Test: `backend/tests/test_players.py`

**Interfaces:**
- Produces: `Player` model gains 10 new nullable string columns (`dni`, `phone`, `email`, `address`, `father_name`, `father_phone`, `father_email`, `mother_name`, `mother_phone`, `mother_email`). `PlayerCreate`, `PlayerUpdate`, `PlayerRead` gain the same fields (all `Optional[str] = None`). No router changes needed — `create_player`/`update_player` already do `**data.model_dump(...)` and pass through automatically.

- [ ] **Step 1: Write the failing test**

Append to `backend/tests/test_players.py`:

```python
def test_create_player_with_personal_data(client, admin_token, team):
    resp = client.post(
        f"/teams/{team.id}/players",
        json={
            "name": "Ana Ruiz", "number": 5, "position": "escolta",
            "dni": "12345678A", "phone": "600111222", "email": "ana@example.com",
            "address": "Calle Mayor 1", "father_name": "Luis Ruiz",
            "father_phone": "600333444", "father_email": "luis@example.com",
            "mother_name": "Marta Gómez", "mother_phone": "600555666",
            "mother_email": "marta@example.com",
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    body = resp.json()
    assert body["dni"] == "12345678A"
    assert body["father_name"] == "Luis Ruiz"
    assert body["mother_email"] == "marta@example.com"


def test_update_player_personal_data(client, admin_token, player, team):
    resp = client.put(
        f"/teams/{team.id}/players/{player.id}",
        json={"phone": "699000111"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["phone"] == "699000111"
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && python -m pytest tests/test_players.py -k personal_data -v`
Expected: FAIL — `dni`/`father_name`/etc. missing from response (schema doesn't know the fields yet, or 422/500 depending on extras).

- [ ] **Step 3: Add the columns to the `Player` model**

Replace the full contents of `backend/app/models/player.py` with:

```python
from sqlalchemy import String, Date, ForeignKey, Integer, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base
from typing import Optional
import datetime


class Player(Base):
    __tablename__ = "players"
    __table_args__ = (UniqueConstraint("team_id", "number", name="uq_player_number_per_team"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    number: Mapped[int] = mapped_column(Integer)
    position: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    birthdate: Mapped[Optional[datetime.date]] = mapped_column(Date, nullable=True)
    photo_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    is_active: Mapped[bool] = mapped_column(default=True)
    team_id: Mapped[int] = mapped_column(ForeignKey("teams.id", ondelete="CASCADE"))

    dni: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    phone: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    address: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    father_name: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    father_phone: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    father_email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    mother_name: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    mother_phone: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    mother_email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

    team: Mapped["Team"] = relationship(back_populates="players")
```

- [ ] **Step 4: Add the fields to the schemas**

Replace the full contents of `backend/app/schemas/player.py` with:

```python
from pydantic import BaseModel, Field
from typing import Optional
import datetime


class PlayerCreate(BaseModel):
    name: str
    number: int
    position: Optional[str] = None
    birthdate: Optional[datetime.date] = None
    dni: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    father_name: Optional[str] = None
    father_phone: Optional[str] = None
    father_email: Optional[str] = None
    mother_name: Optional[str] = None
    mother_phone: Optional[str] = None
    mother_email: Optional[str] = None


class PlayerUpdate(BaseModel):
    name: Optional[str] = None
    number: Optional[int] = None
    position: Optional[str] = None
    birthdate: Optional[datetime.date] = None
    is_active: Optional[bool] = None
    dni: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    father_name: Optional[str] = None
    father_phone: Optional[str] = None
    father_email: Optional[str] = None
    mother_name: Optional[str] = None
    mother_phone: Optional[str] = None
    mother_email: Optional[str] = None


class PlayerRead(BaseModel):
    id: int
    name: str
    number: int
    position: Optional[str] = None
    birthdate: Optional[datetime.date] = None
    photo_url: Optional[str] = None
    is_active: bool
    team_id: int
    dni: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    father_name: Optional[str] = None
    father_phone: Optional[str] = None
    father_email: Optional[str] = None
    mother_name: Optional[str] = None
    mother_phone: Optional[str] = None
    mother_email: Optional[str] = None

    model_config = {"from_attributes": True}


class PlayerMeasurementCreate(BaseModel):
    date: Optional[datetime.date] = None
    height_cm: Optional[float] = None
    wingspan_cm: Optional[float] = None
    weight_kg: Optional[float] = None
    shoe_size: Optional[float] = None


class PlayerMeasurementUpdate(BaseModel):
    date: Optional[datetime.date] = None
    height_cm: Optional[float] = None
    wingspan_cm: Optional[float] = None
    weight_kg: Optional[float] = None
    shoe_size: Optional[float] = None


class PlayerMeasurementRead(BaseModel):
    id: int
    player_id: int
    date: datetime.date
    height_cm: Optional[float] = None
    wingspan_cm: Optional[float] = None
    weight_kg: Optional[float] = None
    shoe_size: Optional[float] = None
    created_by_id: Optional[int] = None

    model_config = {"from_attributes": True}


class PlayerEvaluationCreate(BaseModel):
    date: Optional[datetime.date] = None
    score: int = Field(ge=1, le=5)
    notes: Optional[str] = None


class PlayerEvaluationUpdate(BaseModel):
    date: Optional[datetime.date] = None
    score: Optional[int] = Field(default=None, ge=1, le=5)
    notes: Optional[str] = None


class PlayerEvaluationRead(BaseModel):
    id: int
    player_id: int
    date: datetime.date
    score: int
    notes: Optional[str] = None
    created_by_id: Optional[int] = None

    model_config = {"from_attributes": True}
```

(The measurement/evaluation schemas are added now so Task 2 and Task 3 don't have to touch this file again.)

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd backend && python -m pytest tests/test_players.py -v`
Expected: PASS (all tests in the file, including the two new ones)

- [ ] **Step 6: Commit**

```bash
git add backend/app/models/player.py backend/app/schemas/player.py backend/tests/test_players.py
git commit -m "feat: add personal/contact data fields to Player"
```

---

### Task 2: `PlayerMeasurement` model + endpoints (backend)

**Files:**
- Modify: `backend/app/models/player.py`
- Modify: `backend/app/routers/players.py`
- Test: `backend/tests/test_players.py`

**Interfaces:**
- Consumes: `PlayerMeasurementCreate`, `PlayerMeasurementUpdate`, `PlayerMeasurementRead` from Task 1's `schemas/player.py`.
- Produces: `PlayerMeasurement` model (`player.py`). Endpoints: `GET/POST /teams/{team_id}/players/{player_id}/measurements`, `PUT/DELETE /teams/{team_id}/players/{player_id}/measurements/{measurement_id}`. Also produces the shared helper `_get_player_or_404(team_id, player_id, db) -> Player`, used by Task 3 too.

- [ ] **Step 1: Write the failing tests**

Append to `backend/tests/test_players.py`:

```python
def test_create_and_list_measurements(client, admin_token, player, team):
    resp = client.post(
        f"/teams/{team.id}/players/{player.id}/measurements",
        json={"date": "2026-01-15", "height_cm": 170.5, "weight_kg": 62.0},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["height_cm"] == 170.5
    assert resp.json()["player_id"] == player.id

    resp = client.get(
        f"/teams/{team.id}/players/{player.id}/measurements",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert len(resp.json()) == 1


def test_create_measurement_defaults_date_to_today(client, admin_token, player, team):
    resp = client.post(
        f"/teams/{team.id}/players/{player.id}/measurements",
        json={"weight_kg": 60.0},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["date"] is not None


def test_update_and_delete_measurement(client, admin_token, player, team, db):
    from app.models.player import PlayerMeasurement
    resp = client.post(
        f"/teams/{team.id}/players/{player.id}/measurements",
        json={"date": "2026-01-15", "height_cm": 170.0},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    measurement_id = resp.json()["id"]

    resp = client.put(
        f"/teams/{team.id}/players/{player.id}/measurements/{measurement_id}",
        json={"height_cm": 172.0},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["height_cm"] == 172.0

    resp = client.delete(
        f"/teams/{team.id}/players/{player.id}/measurements/{measurement_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 204
    db.expire_all()
    assert db.get(PlayerMeasurement, measurement_id) is None


def test_coach_cannot_add_measurement_for_unassigned_team(client, coach_token, player, team):
    resp = client.post(
        f"/teams/{team.id}/players/{player.id}/measurements",
        json={"height_cm": 170.0},
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 403
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && python -m pytest tests/test_players.py -k measurement -v`
Expected: FAIL — 404 Not Found (route doesn't exist yet)

- [ ] **Step 3: Add `PlayerMeasurement` to the model file**

In `backend/app/models/player.py`, change the import line and add the relationship + new class. Full file becomes:

```python
from sqlalchemy import String, Date, Float, ForeignKey, Integer, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base
from typing import List, Optional
import datetime


class Player(Base):
    __tablename__ = "players"
    __table_args__ = (UniqueConstraint("team_id", "number", name="uq_player_number_per_team"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    number: Mapped[int] = mapped_column(Integer)
    position: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    birthdate: Mapped[Optional[datetime.date]] = mapped_column(Date, nullable=True)
    photo_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    is_active: Mapped[bool] = mapped_column(default=True)
    team_id: Mapped[int] = mapped_column(ForeignKey("teams.id", ondelete="CASCADE"))

    dni: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    phone: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    address: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    father_name: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    father_phone: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    father_email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    mother_name: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    mother_phone: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    mother_email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

    team: Mapped["Team"] = relationship(back_populates="players")
    measurements: Mapped[List["PlayerMeasurement"]] = relationship(
        back_populates="player", cascade="all, delete-orphan"
    )


class PlayerMeasurement(Base):
    __tablename__ = "player_measurements"

    id: Mapped[int] = mapped_column(primary_key=True)
    player_id: Mapped[int] = mapped_column(ForeignKey("players.id", ondelete="CASCADE"))
    date: Mapped[datetime.date] = mapped_column(Date)
    height_cm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    wingspan_cm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    weight_kg: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    shoe_size: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    created_by_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    player: Mapped["Player"] = relationship(back_populates="measurements")
```

(`PlayerEvaluation` is added in Task 3 — don't add it here.)

- [ ] **Step 4: Add the endpoints to the router**

In `backend/app/routers/players.py`:

1. Add `import datetime` near the top (after `import uuid`).
2. Change the model import line from:
   `from app.models.player import Player`
   to:
   `from app.models.player import Player, PlayerMeasurement`
3. Change the schema import line from:
   `from app.schemas.player import PlayerCreate, PlayerRead, PlayerUpdate`
   to:
   `from app.schemas.player import (\n    PlayerCreate, PlayerRead, PlayerUpdate,\n    PlayerMeasurementCreate, PlayerMeasurementRead, PlayerMeasurementUpdate,\n)`
4. Add this helper right after `_check_team_access`:

```python
def _get_player_or_404(team_id: int, player_id: int, db: Session) -> Player:
    player = db.get(Player, player_id)
    if not player or player.team_id != team_id:
        raise HTTPException(status_code=404, detail="Jugador no encontrado")
    return player
```

5. Simplify `update_player` and `delete_player` to reuse the helper — replace:
   `player = db.get(Player, player_id)\n    if not player or player.team_id != team_id:\n        raise HTTPException(status_code=404)`
   (both occurrences) with:
   `player = _get_player_or_404(team_id, player_id, db)`
6. Append at the end of the file (after the `upload_photo` endpoint):

```python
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
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd backend && python -m pytest tests/test_players.py -v`
Expected: PASS (all tests, including the 4 pre-existing ones — confirms the `_get_player_or_404` refactor didn't break `update_player`/`delete_player`)

- [ ] **Step 6: Commit**

```bash
git add backend/app/models/player.py backend/app/routers/players.py backend/tests/test_players.py
git commit -m "feat: add player measurement history endpoints"
```

---

### Task 3: `PlayerEvaluation` model + endpoints (backend)

**Files:**
- Modify: `backend/app/models/player.py`
- Modify: `backend/app/routers/players.py`
- Test: `backend/tests/test_players.py`

**Interfaces:**
- Consumes: `_get_player_or_404`, `_check_team_access` from Task 2. `PlayerEvaluationCreate/Update/Read` from Task 1's schema file.
- Produces: `PlayerEvaluation` model. Endpoints: `GET/POST /teams/{team_id}/players/{player_id}/evaluations`, `PUT/DELETE .../evaluations/{evaluation_id}`.

- [ ] **Step 1: Write the failing tests**

Append to `backend/tests/test_players.py`:

```python
def test_create_and_list_evaluations(client, admin_token, player, team):
    resp = client.post(
        f"/teams/{team.id}/players/{player.id}/evaluations",
        json={"date": "2026-02-01", "score": 4, "notes": "Buena progresión en el tiro"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["score"] == 4
    assert resp.json()["notes"] == "Buena progresión en el tiro"

    resp = client.get(
        f"/teams/{team.id}/players/{player.id}/evaluations",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert len(resp.json()) == 1


def test_create_evaluation_rejects_score_out_of_range(client, admin_token, player, team):
    resp = client.post(
        f"/teams/{team.id}/players/{player.id}/evaluations",
        json={"score": 6},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 422


def test_update_and_delete_evaluation(client, admin_token, player, team, db):
    from app.models.player import PlayerEvaluation
    resp = client.post(
        f"/teams/{team.id}/players/{player.id}/evaluations",
        json={"score": 3},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    evaluation_id = resp.json()["id"]

    resp = client.put(
        f"/teams/{team.id}/players/{player.id}/evaluations/{evaluation_id}",
        json={"score": 5, "notes": "Mejoró mucho"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["score"] == 5
    assert resp.json()["notes"] == "Mejoró mucho"

    resp = client.delete(
        f"/teams/{team.id}/players/{player.id}/evaluations/{evaluation_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 204
    db.expire_all()
    assert db.get(PlayerEvaluation, evaluation_id) is None
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && python -m pytest tests/test_players.py -k evaluation -v`
Expected: FAIL — 404 Not Found (route doesn't exist yet)

- [ ] **Step 3: Add `PlayerEvaluation` to the model file**

In `backend/app/models/player.py`:
1. Change the import line to add `CheckConstraint` and `Text`:
   `from sqlalchemy import String, Date, Float, ForeignKey, Integer, Text, CheckConstraint, UniqueConstraint`
2. Add an `evaluations` relationship to `Player`, right after the `measurements` relationship:

```python
    evaluations: Mapped[List["PlayerEvaluation"]] = relationship(
        back_populates="player", cascade="all, delete-orphan"
    )
```

3. Append at the end of the file:

```python
class PlayerEvaluation(Base):
    __tablename__ = "player_evaluations"
    __table_args__ = (
        CheckConstraint("score >= 1 AND score <= 5", name="ck_player_evaluation_score_range"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    player_id: Mapped[int] = mapped_column(ForeignKey("players.id", ondelete="CASCADE"))
    date: Mapped[datetime.date] = mapped_column(Date)
    score: Mapped[int] = mapped_column(Integer)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_by_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    player: Mapped["Player"] = relationship(back_populates="evaluations")
```

- [ ] **Step 4: Add the endpoints to the router**

In `backend/app/routers/players.py`:
1. Update the model import to also bring in `PlayerEvaluation`:
   `from app.models.player import Player, PlayerMeasurement, PlayerEvaluation`
2. Update the schema import to also bring in the evaluation schemas:

```python
from app.schemas.player import (
    PlayerCreate, PlayerRead, PlayerUpdate,
    PlayerMeasurementCreate, PlayerMeasurementRead, PlayerMeasurementUpdate,
    PlayerEvaluationCreate, PlayerEvaluationRead, PlayerEvaluationUpdate,
)
```

3. Append at the end of the file:

```python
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
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd backend && python -m pytest tests/ -v`
Expected: PASS — full backend suite (this confirms nothing in `test_teams.py`, `test_matches.py`, etc. broke)

- [ ] **Step 6: Commit**

```bash
git add backend/app/models/player.py backend/app/routers/players.py backend/tests/test_players.py
git commit -m "feat: add player technical evaluation history endpoints"
```

---

### Task 4: Alembic migration for the new columns and tables

**Files:**
- Create: `backend/alembic/versions/d4f6a8c0e2b4_player_profile.py`

**Interfaces:**
- Consumes: current head revision `c3d5e7f9a1b3` (from `backend/alembic/versions/c3d5e7f9a1b3_matches.py`).
- Produces: new head revision `d4f6a8c0e2b4`, bringing the schema created by `alembic upgrade head` in line with the SQLAlchemy models from Tasks 1–3 (the pytest suite uses `Base.metadata.create_all` and doesn't exercise this file, so it's verified manually in Step 2 below).

- [ ] **Step 1: Write the migration**

Create `backend/alembic/versions/d4f6a8c0e2b4_player_profile.py`:

```python
"""player profile: personal data, measurements, evaluations

Revision ID: d4f6a8c0e2b4
Revises: c3d5e7f9a1b3
Create Date: 2026-08-20 12:00:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = 'd4f6a8c0e2b4'
down_revision: Union[str, None] = 'c3d5e7f9a1b3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('players', sa.Column('dni', sa.String(length=20), nullable=True))
    op.add_column('players', sa.Column('phone', sa.String(length=30), nullable=True))
    op.add_column('players', sa.Column('email', sa.String(length=255), nullable=True))
    op.add_column('players', sa.Column('address', sa.String(length=300), nullable=True))
    op.add_column('players', sa.Column('father_name', sa.String(length=100), nullable=True))
    op.add_column('players', sa.Column('father_phone', sa.String(length=30), nullable=True))
    op.add_column('players', sa.Column('father_email', sa.String(length=255), nullable=True))
    op.add_column('players', sa.Column('mother_name', sa.String(length=100), nullable=True))
    op.add_column('players', sa.Column('mother_phone', sa.String(length=30), nullable=True))
    op.add_column('players', sa.Column('mother_email', sa.String(length=255), nullable=True))

    op.create_table(
        'player_measurements',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('player_id', sa.Integer(), nullable=False),
        sa.Column('date', sa.Date(), nullable=False),
        sa.Column('height_cm', sa.Float(), nullable=True),
        sa.Column('wingspan_cm', sa.Float(), nullable=True),
        sa.Column('weight_kg', sa.Float(), nullable=True),
        sa.Column('shoe_size', sa.Float(), nullable=True),
        sa.Column('created_by_id', sa.Integer(), nullable=True),
        sa.ForeignKeyConstraint(['player_id'], ['players.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['created_by_id'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
    )

    op.create_table(
        'player_evaluations',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('player_id', sa.Integer(), nullable=False),
        sa.Column('date', sa.Date(), nullable=False),
        sa.Column('score', sa.Integer(), nullable=False),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.Column('created_by_id', sa.Integer(), nullable=True),
        sa.CheckConstraint('score >= 1 AND score <= 5', name='ck_player_evaluation_score_range'),
        sa.ForeignKeyConstraint(['player_id'], ['players.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['created_by_id'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
    )


def downgrade() -> None:
    op.drop_table('player_evaluations')
    op.drop_table('player_measurements')
    for column in (
        'mother_email', 'mother_phone', 'mother_name',
        'father_email', 'father_phone', 'father_name',
        'address', 'email', 'phone', 'dni',
    ):
        op.drop_column('players', column)
```

- [ ] **Step 2: Verify the migration runs cleanly, both directions**

Run (from `backend/`, using a throwaway sqlite file so the real dev DB is untouched):

```bash
cd backend
rm -f /tmp/plan15_migration_check.db
DATABASE_URL="sqlite:////tmp/plan15_migration_check.db" alembic upgrade head
DATABASE_URL="sqlite:////tmp/plan15_migration_check.db" alembic downgrade -1
DATABASE_URL="sqlite:////tmp/plan15_migration_check.db" alembic upgrade head
rm -f /tmp/plan15_migration_check.db
```

Expected: all four commands exit 0, no tracebacks. The upgrade→downgrade→upgrade round trip confirms `downgrade()` is consistent with `upgrade()`.

- [ ] **Step 3: Commit**

```bash
git add backend/alembic/versions/d4f6a8c0e2b4_player_profile.py
git commit -m "feat: add migration for player profile data"
```

---

### Task 5: Frontend API client — types and calls

**Files:**
- Modify: `frontend/src/api/players.ts`

**Interfaces:**
- Consumes: backend endpoints from Tasks 1–3 (`/teams/{teamId}/players/{playerId}/measurements`, `.../evaluations`).
- Produces: `Player` interface with the 10 personal fields; `PlayerCreate` interface with the same fields (optional); `PlayerMeasurement`, `PlayerMeasurementCreate`, `PlayerEvaluation`, `PlayerEvaluationCreate` interfaces; functions `getMeasurements`, `createMeasurement`, `updateMeasurement`, `deleteMeasurement`, `getEvaluations`, `createEvaluation`, `updateEvaluation`, `deleteEvaluation` — all consumed by Tasks 7–9.

- [ ] **Step 1: Replace the contents of `frontend/src/api/players.ts`**

```typescript
import { api } from './client'

export interface Player {
  id: number
  name: string
  number: number
  position: string | null
  birthdate: string | null
  photo_url: string | null
  is_active: boolean
  team_id: number
  dni: string | null
  phone: string | null
  email: string | null
  address: string | null
  father_name: string | null
  father_phone: string | null
  father_email: string | null
  mother_name: string | null
  mother_phone: string | null
  mother_email: string | null
}

export interface PlayerCreate {
  name: string
  number: number
  position?: string
  birthdate?: string
  dni?: string
  phone?: string
  email?: string
  address?: string
  father_name?: string
  father_phone?: string
  father_email?: string
  mother_name?: string
  mother_phone?: string
  mother_email?: string
}

export const getPlayers = (teamId: number) => api.get<Player[]>(`/teams/${teamId}/players`)
export const createPlayer = (teamId: number, data: PlayerCreate) =>
  api.post<Player>(`/teams/${teamId}/players`, data)
export const updatePlayer = (teamId: number, playerId: number, data: Partial<PlayerCreate>) =>
  api.put<Player>(`/teams/${teamId}/players/${playerId}`, data)
export const deletePlayer = (teamId: number, playerId: number) =>
  api.delete<void>(`/teams/${teamId}/players/${playerId}`)

export async function uploadPhoto(teamId: number, playerId: number, file: File): Promise<Player> {
  const { useAuthStore } = await import('../store/auth')
  const token = useAuthStore.getState().token
  const form = new FormData()
  form.append('file', file)
  const resp = await fetch(`/api/teams/${teamId}/players/${playerId}/photo`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  })
  if (!resp.ok) throw new Error('Error al subir foto')
  return resp.json()
}

export interface PlayerMeasurement {
  id: number
  player_id: number
  date: string
  height_cm: number | null
  wingspan_cm: number | null
  weight_kg: number | null
  shoe_size: number | null
  created_by_id: number | null
}

export interface PlayerMeasurementInput {
  date?: string
  height_cm?: number
  wingspan_cm?: number
  weight_kg?: number
  shoe_size?: number
}

export const getMeasurements = (teamId: number, playerId: number) =>
  api.get<PlayerMeasurement[]>(`/teams/${teamId}/players/${playerId}/measurements`)
export const createMeasurement = (teamId: number, playerId: number, data: PlayerMeasurementInput) =>
  api.post<PlayerMeasurement>(`/teams/${teamId}/players/${playerId}/measurements`, data)
export const updateMeasurement = (
  teamId: number, playerId: number, measurementId: number, data: PlayerMeasurementInput
) => api.put<PlayerMeasurement>(`/teams/${teamId}/players/${playerId}/measurements/${measurementId}`, data)
export const deleteMeasurement = (teamId: number, playerId: number, measurementId: number) =>
  api.delete<void>(`/teams/${teamId}/players/${playerId}/measurements/${measurementId}`)

export interface PlayerEvaluation {
  id: number
  player_id: number
  date: string
  score: number
  notes: string | null
  created_by_id: number | null
}

export interface PlayerEvaluationInput {
  date?: string
  score: number
  notes?: string
}

export const getEvaluations = (teamId: number, playerId: number) =>
  api.get<PlayerEvaluation[]>(`/teams/${teamId}/players/${playerId}/evaluations`)
export const createEvaluation = (teamId: number, playerId: number, data: PlayerEvaluationInput) =>
  api.post<PlayerEvaluation>(`/teams/${teamId}/players/${playerId}/evaluations`, data)
export const updateEvaluation = (
  teamId: number, playerId: number, evaluationId: number, data: Partial<PlayerEvaluationInput>
) => api.put<PlayerEvaluation>(`/teams/${teamId}/players/${playerId}/evaluations/${evaluationId}`, data)
export const deleteEvaluation = (teamId: number, playerId: number, evaluationId: number) =>
  api.delete<void>(`/teams/${teamId}/players/${playerId}/evaluations/${evaluationId}`)
```

- [ ] **Step 2: Type-check**

Run: `cd frontend && npx tsc --noEmit`
Expected: no errors mentioning `api/players.ts` (there will be errors from `PlayerFormPage.tsx` and `TeamDetailPage.tsx` if they used the old shape incompatibly — there aren't any yet since the new fields are all optional additions, so this should be clean)

- [ ] **Step 3: Commit**

```bash
git add frontend/src/api/players.ts
git commit -m "feat: add measurement/evaluation API client and personal-data fields to Player type"
```

---

### Task 6: `PlayerFormPage` — personal/contact data fields

**Files:**
- Modify: `frontend/src/pages/PlayerFormPage.tsx`
- Test: `frontend/src/pages/PlayerFormPage.test.tsx`

**Interfaces:**
- Consumes: `PlayerCreate`, `Player`, `getPlayers`, `createPlayer`, `updatePlayer` from Task 5's `api/players.ts`.

- [ ] **Step 1: Write the failing test**

Append to `frontend/src/pages/PlayerFormPage.test.tsx` (new `describe` block, same file):

```typescript
describe('PlayerFormPage — datos de contacto', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(playersApi.updatePlayer).mockResolvedValue(mockPlayerWithPhoto)
    vi.mocked(playersApi.createPlayer).mockResolvedValue(mockPlayerWithPhoto)
  })

  it('precarga los datos de contacto en modo edición', async () => {
    const playerWithContact = {
      ...mockPlayerWithPhoto,
      dni: '12345678A', phone: '600111222', email: 'ana@example.com',
      address: 'Calle Mayor 1', father_name: 'Luis Ruiz', father_phone: '600333444',
      father_email: 'luis@example.com', mother_name: 'Marta Gómez',
      mother_phone: '600555666', mother_email: 'marta@example.com',
    }
    renderEdit(playerWithContact)
    await screen.findByText('Carlos García')
    expect(screen.getByDisplayValue('12345678A')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Luis Ruiz')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Marta Gómez')).toBeInTheDocument()
  })

  it('envía los datos de contacto rellenados al crear un jugador', async () => {
    renderNew()
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Nuevo Jugador' } })
    fireEvent.change(screen.getByLabelText('Dorsal'), { target: { value: '9' } })
    fireEvent.change(screen.getByLabelText('DNI'), { target: { value: '99999999R' } })
    fireEvent.change(screen.getByLabelText('Teléfono'), { target: { value: '611222333' } })
    fireEvent.click(screen.getByText('Crear jugador'))

    await waitFor(() => {
      expect(playersApi.createPlayer).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ dni: '99999999R', phone: '611222333' })
      )
    })
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/pages/PlayerFormPage.test.tsx`
Expected: FAIL — `getByLabelText('DNI')` not found (field doesn't exist yet)

- [ ] **Step 3: Add the fields to `PlayerFormPage.tsx`**

In `frontend/src/pages/PlayerFormPage.tsx`:

1. Add state for each contact field, right after the existing `birthdate` state (line 15):

```typescript
  const [dni, setDni] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [address, setAddress] = useState('')
  const [fatherName, setFatherName] = useState('')
  const [fatherPhone, setFatherPhone] = useState('')
  const [fatherEmail, setFatherEmail] = useState('')
  const [motherName, setMotherName] = useState('')
  const [motherPhone, setMotherPhone] = useState('')
  const [motherEmail, setMotherEmail] = useState('')
```

2. In the `useEffect` that pre-fills edit state (around line 21-34), add after `setPhotoUrl(p.photo_url)`:

```typescript
          setDni(p.dni ?? '')
          setPhone(p.phone ?? '')
          setEmail(p.email ?? '')
          setAddress(p.address ?? '')
          setFatherName(p.father_name ?? '')
          setFatherPhone(p.father_phone ?? '')
          setFatherEmail(p.father_email ?? '')
          setMotherName(p.mother_name ?? '')
          setMotherPhone(p.mother_phone ?? '')
          setMotherEmail(p.mother_email ?? '')
```

3. In `handleSubmit`, extend the `data` object (currently just `name`, `number`, `position`, `birthdate`) to:

```typescript
    const data: PlayerCreate = {
      name,
      number: Number(number),
      ...(position && { position }),
      ...(birthdate && { birthdate }),
      ...(dni && { dni }),
      ...(phone && { phone }),
      ...(email && { email }),
      ...(address && { address }),
      ...(fatherName && { father_name: fatherName }),
      ...(fatherPhone && { father_phone: fatherPhone }),
      ...(fatherEmail && { father_email: fatherEmail }),
      ...(motherName && { mother_name: motherName }),
      ...(motherPhone && { mother_phone: motherPhone }),
      ...(motherEmail && { mother_email: motherEmail }),
    }
```

4. Add `htmlFor`/`id` pairs to the existing "Nombre" and "Dorsal" labels/inputs so `getByLabelText` works for them too (the test above relies on it): change
   `<label className="block text-sm font-medium text-gray-700 mb-1">Nombre</label>\n          <input value={name} ...`
   to
   `<label htmlFor="player-name" className="block text-sm font-medium text-gray-700 mb-1">Nombre</label>\n          <input id="player-name" value={name} ...`
   and similarly `player-number` for "Dorsal".

5. Add a new "Datos de contacto" section in the JSX, right before the `{error && ...}` line:

```tsx
        <div className="pt-2">
          <h2 className="text-sm font-semibold text-gray-700 mb-3">Datos de contacto</h2>
          <div className="space-y-4">
            <div>
              <label htmlFor="player-dni" className="block text-sm font-medium text-gray-700 mb-1">DNI</label>
              <input id="player-dni" value={dni} onChange={(e) => setDni(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
            </div>
            <div>
              <label htmlFor="player-phone" className="block text-sm font-medium text-gray-700 mb-1">Teléfono</label>
              <input id="player-phone" value={phone} onChange={(e) => setPhone(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
            </div>
            <div>
              <label htmlFor="player-email" className="block text-sm font-medium text-gray-700 mb-1">Email</label>
              <input id="player-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
            </div>
            <div>
              <label htmlFor="player-address" className="block text-sm font-medium text-gray-700 mb-1">Dirección</label>
              <input id="player-address" value={address} onChange={(e) => setAddress(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
            </div>
            <div>
              <label htmlFor="player-father-name" className="block text-sm font-medium text-gray-700 mb-1">Nombre del padre</label>
              <input id="player-father-name" value={fatherName} onChange={(e) => setFatherName(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
            </div>
            <div>
              <label htmlFor="player-father-phone" className="block text-sm font-medium text-gray-700 mb-1">Teléfono del padre</label>
              <input id="player-father-phone" value={fatherPhone} onChange={(e) => setFatherPhone(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
            </div>
            <div>
              <label htmlFor="player-father-email" className="block text-sm font-medium text-gray-700 mb-1">Email del padre</label>
              <input id="player-father-email" type="email" value={fatherEmail} onChange={(e) => setFatherEmail(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
            </div>
            <div>
              <label htmlFor="player-mother-name" className="block text-sm font-medium text-gray-700 mb-1">Nombre de la madre</label>
              <input id="player-mother-name" value={motherName} onChange={(e) => setMotherName(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
            </div>
            <div>
              <label htmlFor="player-mother-phone" className="block text-sm font-medium text-gray-700 mb-1">Teléfono de la madre</label>
              <input id="player-mother-phone" value={motherPhone} onChange={(e) => setMotherPhone(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
            </div>
            <div>
              <label htmlFor="player-mother-email" className="block text-sm font-medium text-gray-700 mb-1">Email de la madre</label>
              <input id="player-mother-email" type="email" value={motherEmail} onChange={(e) => setMotherEmail(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
            </div>
          </div>
        </div>
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd frontend && npx vitest run src/pages/PlayerFormPage.test.tsx`
Expected: PASS — all tests in the file, including the pre-existing photo tests

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/PlayerFormPage.tsx frontend/src/pages/PlayerFormPage.test.tsx
git commit -m "feat: add contact/personal data fields to player form"
```

---

### Task 7: `PlayerMeasurementsPanel` component

**Files:**
- Create: `frontend/src/components/PlayerMeasurementsPanel.tsx`
- Test: `frontend/src/components/PlayerMeasurementsPanel.test.tsx`

**Interfaces:**
- Consumes: `PlayerMeasurement`, `getMeasurements`, `createMeasurement`, `updateMeasurement`, `deleteMeasurement` from `api/players.ts` (Task 5).
- Produces: `PlayerMeasurementsPanel({ teamId, playerId }: { teamId: number; playerId: number })` — a self-contained panel with list + add form + chart, used by `PlayerDetailPage` (Task 9).

- [ ] **Step 1: Write the failing test**

Create `frontend/src/components/PlayerMeasurementsPanel.test.tsx`:

```typescript
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { PlayerMeasurementsPanel } from './PlayerMeasurementsPanel'
import * as playersApi from '../api/players'

vi.mock('../api/players')

const measurement1 = {
  id: 1, player_id: 10, date: '2026-01-15',
  height_cm: 170, wingspan_cm: 172, weight_kg: 62, shoe_size: 42, created_by_id: 1,
}
const measurement2 = {
  id: 2, player_id: 10, date: '2026-03-01',
  height_cm: 172, wingspan_cm: null, weight_kg: 64, shoe_size: null, created_by_id: 1,
}

describe('PlayerMeasurementsPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('lista las mediciones ordenadas del backend (más reciente primero)', async () => {
    vi.mocked(playersApi.getMeasurements).mockResolvedValue([measurement2, measurement1])
    render(<PlayerMeasurementsPanel teamId={1} playerId={10} />)
    await screen.findByText('170')
    const rows = screen.getAllByTestId('measurement-row')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('2026-03-01')
  })

  it('muestra un mensaje cuando no hay mediciones', async () => {
    vi.mocked(playersApi.getMeasurements).mockResolvedValue([])
    render(<PlayerMeasurementsPanel teamId={1} playerId={10} />)
    expect(await screen.findByText('Sin mediciones registradas')).toBeInTheDocument()
  })

  it('crea una medición y refresca la lista', async () => {
    vi.mocked(playersApi.getMeasurements)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([measurement1])
    vi.mocked(playersApi.createMeasurement).mockResolvedValue(measurement1)

    render(<PlayerMeasurementsPanel teamId={1} playerId={10} />)
    await screen.findByText('Sin mediciones registradas')

    fireEvent.click(screen.getByText('+ Añadir medición'))
    fireEvent.change(screen.getByLabelText('Altura (cm)'), { target: { value: '170' } })
    fireEvent.click(screen.getByText('Guardar'))

    await waitFor(() => {
      expect(playersApi.createMeasurement).toHaveBeenCalledWith(
        1, 10, expect.objectContaining({ height_cm: 170 })
      )
    })
    expect(playersApi.getMeasurements).toHaveBeenCalledTimes(2)
  })

  it('elimina una medición', async () => {
    vi.mocked(playersApi.getMeasurements).mockResolvedValue([measurement1])
    vi.mocked(playersApi.deleteMeasurement).mockResolvedValue(undefined)

    render(<PlayerMeasurementsPanel teamId={1} playerId={10} />)
    await screen.findByText('170')
    fireEvent.click(screen.getByLabelText('Eliminar medición del 2026-01-15'))

    await waitFor(() => {
      expect(playersApi.deleteMeasurement).toHaveBeenCalledWith(1, 10, 1)
    })
  })

  it('edita una medición existente precargando sus valores', async () => {
    vi.mocked(playersApi.getMeasurements)
      .mockResolvedValueOnce([measurement1])
      .mockResolvedValueOnce([{ ...measurement1, height_cm: 175 }])
    vi.mocked(playersApi.updateMeasurement).mockResolvedValue({ ...measurement1, height_cm: 175 })

    render(<PlayerMeasurementsPanel teamId={1} playerId={10} />)
    await screen.findByText('170')

    fireEvent.click(screen.getByLabelText('Editar medición del 2026-01-15'))
    const heightInput = screen.getByLabelText('Altura (cm)') as HTMLInputElement
    expect(heightInput.value).toBe('170')
    fireEvent.change(heightInput, { target: { value: '175' } })
    fireEvent.click(screen.getByText('Guardar'))

    await waitFor(() => {
      expect(playersApi.updateMeasurement).toHaveBeenCalledWith(
        1, 10, 1, expect.objectContaining({ height_cm: 175 })
      )
    })
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/components/PlayerMeasurementsPanel.test.tsx`
Expected: FAIL — cannot find module `./PlayerMeasurementsPanel`

- [ ] **Step 3: Implement the component**

Create `frontend/src/components/PlayerMeasurementsPanel.tsx`:

```tsx
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip } from 'recharts'
import {
  getMeasurements, createMeasurement, updateMeasurement, deleteMeasurement,
  type PlayerMeasurement,
} from '../api/players'

interface Props {
  teamId: number
  playerId: number
}

function todayISO() {
  return new Date().toISOString().slice(0, 10)
}

export function PlayerMeasurementsPanel({ teamId, playerId }: Props) {
  const [measurements, setMeasurements] = useState<PlayerMeasurement[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [date, setDate] = useState(todayISO())
  const [heightCm, setHeightCm] = useState('')
  const [wingspanCm, setWingspanCm] = useState('')
  const [weightKg, setWeightKg] = useState('')
  const [shoeSize, setShoeSize] = useState('')

  const load = () => getMeasurements(teamId, playerId).then(setMeasurements).finally(() => setLoading(false))

  useEffect(() => { load() }, [teamId, playerId])

  function resetForm() {
    setDate(todayISO()); setHeightCm(''); setWingspanCm(''); setWeightKg(''); setShoeSize('')
    setEditingId(null)
    setShowForm(false)
  }

  function startEdit(m: PlayerMeasurement) {
    setDate(m.date)
    setHeightCm(m.height_cm != null ? String(m.height_cm) : '')
    setWingspanCm(m.wingspan_cm != null ? String(m.wingspan_cm) : '')
    setWeightKg(m.weight_kg != null ? String(m.weight_kg) : '')
    setShoeSize(m.shoe_size != null ? String(m.shoe_size) : '')
    setEditingId(m.id)
    setShowForm(true)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const payload = {
      date,
      ...(heightCm && { height_cm: Number(heightCm) }),
      ...(wingspanCm && { wingspan_cm: Number(wingspanCm) }),
      ...(weightKg && { weight_kg: Number(weightKg) }),
      ...(shoeSize && { shoe_size: Number(shoeSize) }),
    }
    if (editingId != null) {
      await updateMeasurement(teamId, playerId, editingId, payload)
    } else {
      await createMeasurement(teamId, playerId, payload)
    }
    resetForm()
    setLoading(true)
    await load()
  }

  async function handleDelete(id: number) {
    await deleteMeasurement(teamId, playerId, id)
    load()
  }

  const chartData = [...measurements]
    .filter(m => m.height_cm != null || m.weight_kg != null)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(m => ({ date: m.date.slice(5).replace('-', '/'), height: m.height_cm, weight: m.weight_kg }))

  if (loading) return <div className="text-slate-400 text-sm text-center py-8">Cargando…</div>

  return (
    <div className="space-y-4">
      <button
        onClick={() => (showForm ? resetForm() : setShowForm(true))}
        className="w-full bg-blue-600 text-white rounded-lg py-2.5 font-medium text-sm"
      >
        {showForm ? 'Cancelar' : '+ Añadir medición'}
      </button>

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
          <div>
            <label htmlFor="measurement-date" className="block text-sm font-medium text-gray-700 mb-1">Fecha</label>
            <input id="measurement-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label htmlFor="measurement-height" className="block text-sm font-medium text-gray-700 mb-1">Altura (cm)</label>
            <input id="measurement-height" type="number" step="0.1" value={heightCm} onChange={(e) => setHeightCm(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label htmlFor="measurement-wingspan" className="block text-sm font-medium text-gray-700 mb-1">Envergadura (cm)</label>
            <input id="measurement-wingspan" type="number" step="0.1" value={wingspanCm} onChange={(e) => setWingspanCm(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label htmlFor="measurement-weight" className="block text-sm font-medium text-gray-700 mb-1">Peso (kg)</label>
            <input id="measurement-weight" type="number" step="0.1" value={weightKg} onChange={(e) => setWeightKg(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label htmlFor="measurement-shoe" className="block text-sm font-medium text-gray-700 mb-1">Número de pie</label>
            <input id="measurement-shoe" type="number" step="0.5" value={shoeSize} onChange={(e) => setShoeSize(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <button type="submit" className="w-full bg-blue-600 text-white rounded-lg py-2 font-medium text-sm">
            Guardar
          </button>
        </form>
      )}

      {chartData.length >= 2 && (
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-xs text-gray-400 uppercase tracking-wide font-semibold mb-2">Evolución</p>
          <ResponsiveContainer width="100%" height={160}>
            <LineChart data={chartData}>
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} width={28} />
              <Tooltip />
              <Line type="monotone" dataKey="height" stroke="#2563eb" strokeWidth={2} dot={{ r: 3 }} name="Altura" />
              <Line type="monotone" dataKey="weight" stroke="#16a34a" strokeWidth={2} dot={{ r: 3 }} name="Peso" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="space-y-2">
        {measurements.map((m) => (
          <div key={m.id} data-testid="measurement-row" className="bg-white rounded-xl border border-gray-200 p-3 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-800">{m.date}</p>
              <p className="text-xs text-gray-500">
                {[
                  m.height_cm != null && `${m.height_cm} cm`,
                  m.wingspan_cm != null && `env. ${m.wingspan_cm} cm`,
                  m.weight_kg != null && `${m.weight_kg} kg`,
                  m.shoe_size != null && `pie ${m.shoe_size}`,
                ].filter(Boolean).join(' · ') || 'Sin valores'}
              </p>
            </div>
            <div className="flex gap-1">
              <button
                onClick={() => startEdit(m)}
                aria-label={`Editar medición del ${m.date}`}
                className="text-blue-500 text-xs px-2 py-1"
              >
                ✎
              </button>
              <button
                onClick={() => handleDelete(m.id)}
                aria-label={`Eliminar medición del ${m.date}`}
                className="text-red-400 text-xs px-2 py-1"
              >
                ✕
              </button>
            </div>
          </div>
        ))}
        {measurements.length === 0 && (
          <p className="text-center text-gray-400 py-6">Sin mediciones registradas</p>
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/components/PlayerMeasurementsPanel.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/PlayerMeasurementsPanel.tsx frontend/src/components/PlayerMeasurementsPanel.test.tsx
git commit -m "feat: add player measurements panel"
```

---

### Task 8: `PlayerEvaluationsPanel` component

**Files:**
- Create: `frontend/src/components/PlayerEvaluationsPanel.tsx`
- Test: `frontend/src/components/PlayerEvaluationsPanel.test.tsx`

**Interfaces:**
- Consumes: `PlayerEvaluation`, `getEvaluations`, `createEvaluation`, `updateEvaluation`, `deleteEvaluation` from `api/players.ts` (Task 5).
- Produces: `PlayerEvaluationsPanel({ teamId, playerId }: { teamId: number; playerId: number })`, used by `PlayerDetailPage` (Task 9).

- [ ] **Step 1: Write the failing test**

Create `frontend/src/components/PlayerEvaluationsPanel.test.tsx`:

```typescript
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { PlayerEvaluationsPanel } from './PlayerEvaluationsPanel'
import * as playersApi from '../api/players'

vi.mock('../api/players')

const evaluation1 = { id: 1, player_id: 10, date: '2026-02-01', score: 4, notes: 'Buena progresión', created_by_id: 1 }
const evaluation2 = { id: 2, player_id: 10, date: '2026-04-01', score: 5, notes: null, created_by_id: 1 }

describe('PlayerEvaluationsPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('lista las evaluaciones con su puntuación', async () => {
    vi.mocked(playersApi.getEvaluations).mockResolvedValue([evaluation2, evaluation1])
    render(<PlayerEvaluationsPanel teamId={1} playerId={10} />)
    await screen.findByText('Buena progresión')
    const rows = screen.getAllByTestId('evaluation-row')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('2026-04-01')
  })

  it('muestra un mensaje cuando no hay evaluaciones', async () => {
    vi.mocked(playersApi.getEvaluations).mockResolvedValue([])
    render(<PlayerEvaluationsPanel teamId={1} playerId={10} />)
    expect(await screen.findByText('Sin evaluaciones registradas')).toBeInTheDocument()
  })

  it('crea una evaluación con puntuación y notas, y refresca la lista', async () => {
    vi.mocked(playersApi.getEvaluations)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([evaluation1])
    vi.mocked(playersApi.createEvaluation).mockResolvedValue(evaluation1)

    render(<PlayerEvaluationsPanel teamId={1} playerId={10} />)
    await screen.findByText('Sin evaluaciones registradas')

    fireEvent.click(screen.getByText('+ Añadir evaluación'))
    fireEvent.click(screen.getByLabelText('Puntuación 4'))
    fireEvent.change(screen.getByLabelText('Notas'), { target: { value: 'Buena progresión' } })
    fireEvent.click(screen.getByText('Guardar'))

    await waitFor(() => {
      expect(playersApi.createEvaluation).toHaveBeenCalledWith(
        1, 10, expect.objectContaining({ score: 4, notes: 'Buena progresión' })
      )
    })
    expect(playersApi.getEvaluations).toHaveBeenCalledTimes(2)
  })

  it('elimina una evaluación', async () => {
    vi.mocked(playersApi.getEvaluations).mockResolvedValue([evaluation1])
    vi.mocked(playersApi.deleteEvaluation).mockResolvedValue(undefined)

    render(<PlayerEvaluationsPanel teamId={1} playerId={10} />)
    await screen.findByText('Buena progresión')
    fireEvent.click(screen.getByLabelText('Eliminar evaluación del 2026-02-01'))

    await waitFor(() => {
      expect(playersApi.deleteEvaluation).toHaveBeenCalledWith(1, 10, 1)
    })
  })

  it('edita una evaluación existente precargando sus valores', async () => {
    vi.mocked(playersApi.getEvaluations)
      .mockResolvedValueOnce([evaluation1])
      .mockResolvedValueOnce([{ ...evaluation1, score: 5 }])
    vi.mocked(playersApi.updateEvaluation).mockResolvedValue({ ...evaluation1, score: 5 })

    render(<PlayerEvaluationsPanel teamId={1} playerId={10} />)
    await screen.findByText('Buena progresión')

    fireEvent.click(screen.getByLabelText('Editar evaluación del 2026-02-01'))
    expect((screen.getByLabelText('Notas') as HTMLTextAreaElement).value).toBe('Buena progresión')
    fireEvent.click(screen.getByLabelText('Puntuación 5'))
    fireEvent.click(screen.getByText('Guardar'))

    await waitFor(() => {
      expect(playersApi.updateEvaluation).toHaveBeenCalledWith(
        1, 10, 1, expect.objectContaining({ score: 5 })
      )
    })
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/components/PlayerEvaluationsPanel.test.tsx`
Expected: FAIL — cannot find module `./PlayerEvaluationsPanel`

- [ ] **Step 3: Implement the component**

Create `frontend/src/components/PlayerEvaluationsPanel.tsx`:

```tsx
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  getEvaluations, createEvaluation, updateEvaluation, deleteEvaluation,
  type PlayerEvaluation,
} from '../api/players'

interface Props {
  teamId: number
  playerId: number
}

function todayISO() {
  return new Date().toISOString().slice(0, 10)
}

export function PlayerEvaluationsPanel({ teamId, playerId }: Props) {
  const [evaluations, setEvaluations] = useState<PlayerEvaluation[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [date, setDate] = useState(todayISO())
  const [score, setScore] = useState(0)
  const [notes, setNotes] = useState('')

  const load = () => getEvaluations(teamId, playerId).then(setEvaluations).finally(() => setLoading(false))

  useEffect(() => { load() }, [teamId, playerId])

  function resetForm() {
    setDate(todayISO()); setScore(0); setNotes('')
    setEditingId(null)
    setShowForm(false)
  }

  function startEdit(ev: PlayerEvaluation) {
    setDate(ev.date)
    setScore(ev.score)
    setNotes(ev.notes ?? '')
    setEditingId(ev.id)
    setShowForm(true)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (score < 1) return
    const payload = { date, score, ...(notes && { notes }) }
    if (editingId != null) {
      await updateEvaluation(teamId, playerId, editingId, payload)
    } else {
      await createEvaluation(teamId, playerId, payload)
    }
    resetForm()
    setLoading(true)
    await load()
  }

  async function handleDelete(id: number) {
    await deleteEvaluation(teamId, playerId, id)
    load()
  }

  if (loading) return <div className="text-slate-400 text-sm text-center py-8">Cargando…</div>

  return (
    <div className="space-y-4">
      <button
        onClick={() => (showForm ? resetForm() : setShowForm(true))}
        className="w-full bg-blue-600 text-white rounded-lg py-2.5 font-medium text-sm"
      >
        {showForm ? 'Cancelar' : '+ Añadir evaluación'}
      </button>

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
          <div>
            <label htmlFor="evaluation-date" className="block text-sm font-medium text-gray-700 mb-1">Fecha</label>
            <input id="evaluation-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <p className="block text-sm font-medium text-gray-700 mb-1">Puntuación</p>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  type="button"
                  key={n}
                  aria-label={`Puntuación ${n}`}
                  onClick={() => setScore(n)}
                  className={`w-9 h-9 rounded-lg text-sm font-semibold ${score >= n ? 'bg-yellow-400 text-white' : 'bg-gray-100 text-gray-500'}`}
                >
                  ★
                </button>
              ))}
            </div>
          </div>
          <div>
            <label htmlFor="evaluation-notes" className="block text-sm font-medium text-gray-700 mb-1">Notas</label>
            <textarea id="evaluation-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <button type="submit" disabled={score < 1} className="w-full bg-blue-600 text-white rounded-lg py-2 font-medium text-sm disabled:opacity-50">
            Guardar
          </button>
        </form>
      )}

      <div className="space-y-2">
        {evaluations.map((ev) => (
          <div key={ev.id} data-testid="evaluation-row" className="bg-white rounded-xl border border-gray-200 p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-800">{ev.date}</p>
                <p className="text-yellow-500 text-sm">{'★'.repeat(ev.score)}{'☆'.repeat(5 - ev.score)}</p>
              </div>
              <div className="flex gap-1">
                <button
                  onClick={() => startEdit(ev)}
                  aria-label={`Editar evaluación del ${ev.date}`}
                  className="text-blue-500 text-xs px-2 py-1"
                >
                  ✎
                </button>
                <button
                  onClick={() => handleDelete(ev.id)}
                  aria-label={`Eliminar evaluación del ${ev.date}`}
                  className="text-red-400 text-xs px-2 py-1"
                >
                  ✕
                </button>
              </div>
            </div>
            {ev.notes && <p className="text-sm text-gray-600 mt-1">{ev.notes}</p>}
          </div>
        ))}
        {evaluations.length === 0 && (
          <p className="text-center text-gray-400 py-6">Sin evaluaciones registradas</p>
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/components/PlayerEvaluationsPanel.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/PlayerEvaluationsPanel.tsx frontend/src/components/PlayerEvaluationsPanel.test.tsx
git commit -m "feat: add player evaluations panel"
```

---

### Task 9: `PlayerDetailPage` (the "ficha") with tabs

**Files:**
- Create: `frontend/src/pages/PlayerDetailPage.tsx`
- Test: `frontend/src/pages/PlayerDetailPage.test.tsx`

**Interfaces:**
- Consumes: `getPlayers`, `type Player` from `api/players.ts` (Task 5); `PlayerMeasurementsPanel` (Task 7); `PlayerEvaluationsPanel` (Task 8); `PlayerStatsPage` (existing, reused as-is for the Stats tab since it reads `teamId`/`playerId` via `useParams`, and this page is rendered at the same `/teams/:teamId/players/:playerId` param shape).
- Produces: `PlayerDetailPage` component, wired into routing in Task 10 at `/teams/:teamId/players/:playerId`.

- [ ] **Step 1: Write the failing test**

Create `frontend/src/pages/PlayerDetailPage.test.tsx`:

```typescript
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { PlayerDetailPage } from './PlayerDetailPage'
import * as playersApi from '../api/players'

vi.mock('../api/players')
vi.mock('../components/PlayerMeasurementsPanel', () => ({
  PlayerMeasurementsPanel: () => <div>panel-mediciones</div>,
}))
vi.mock('../components/PlayerEvaluationsPanel', () => ({
  PlayerEvaluationsPanel: () => <div>panel-evaluaciones</div>,
}))
vi.mock('react-router-dom', async () => ({
  ...(await vi.importActual('react-router-dom')),
  useNavigate: () => vi.fn(),
}))

const player = {
  id: 10, name: 'Carlos García', number: 7, position: 'base',
  birthdate: '2010-05-01', photo_url: null, is_active: true, team_id: 1,
  dni: '12345678A', phone: '600111222', email: 'carlos@example.com',
  address: 'Calle Mayor 1', father_name: 'Luis García', father_phone: null,
  father_email: null, mother_name: null, mother_phone: null, mother_email: null,
}

function renderPage() {
  vi.mocked(playersApi.getPlayers).mockResolvedValue([player])
  return render(
    <MemoryRouter initialEntries={['/teams/1/players/10']}>
      <Routes>
        <Route path="/teams/:teamId/players/:playerId" element={<PlayerDetailPage />} />
      </Routes>
    </MemoryRouter>
  )
}

describe('PlayerDetailPage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('muestra la cabecera del jugador y la pestaña de Datos por defecto', async () => {
    renderPage()
    await screen.findByText('Carlos García')
    expect(screen.getByText('12345678A')).toBeInTheDocument()
    expect(screen.getByText('carlos@example.com')).toBeInTheDocument()
  })

  it('cambia a la pestaña de Mediciones al pulsarla', async () => {
    renderPage()
    await screen.findByText('Carlos García')
    fireEvent.click(screen.getByText('Mediciones'))
    await waitFor(() => expect(screen.getByText('panel-mediciones')).toBeInTheDocument())
  })

  it('cambia a la pestaña de Evaluaciones al pulsarla', async () => {
    renderPage()
    await screen.findByText('Carlos García')
    fireEvent.click(screen.getByText('Evaluaciones'))
    await waitFor(() => expect(screen.getByText('panel-evaluaciones')).toBeInTheDocument())
  })

  it('el botón de editar datos básicos enlaza al formulario de edición', async () => {
    renderPage()
    await screen.findByText('Carlos García')
    const link = screen.getByRole('link', { name: /Editar datos básicos/i })
    expect(link).toHaveAttribute('href', '/teams/1/players/10/edit')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/pages/PlayerDetailPage.test.tsx`
Expected: FAIL — cannot find module `./PlayerDetailPage`

- [ ] **Step 3: Implement the page**

Create `frontend/src/pages/PlayerDetailPage.tsx`:

```tsx
import { useEffect, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { getPlayers, type Player } from '../api/players'
import { PlayerMeasurementsPanel } from '../components/PlayerMeasurementsPanel'
import { PlayerEvaluationsPanel } from '../components/PlayerEvaluationsPanel'
import { PlayerStatsPage } from './PlayerStatsPage'

type Tab = 'datos' | 'mediciones' | 'evaluaciones' | 'stats'

const TABS: { id: Tab; label: string }[] = [
  { id: 'datos', label: 'Datos' },
  { id: 'mediciones', label: 'Mediciones' },
  { id: 'evaluaciones', label: 'Evaluaciones' },
  { id: 'stats', label: 'Stats' },
]

function DataRow({ label, value }: { label: string; value: string | null }) {
  if (!value) return null
  return (
    <div className="flex justify-between py-2 border-b border-gray-100 last:border-0">
      <span className="text-sm text-gray-500">{label}</span>
      <span className="text-sm text-gray-800 font-medium">{value}</span>
    </div>
  )
}

export function PlayerDetailPage() {
  const { teamId, playerId } = useParams<{ teamId: string; playerId: string }>()
  const navigate = useNavigate()
  const tId = Number(teamId)
  const pId = Number(playerId)

  const [player, setPlayer] = useState<Player | null>(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<Tab>('datos')

  useEffect(() => {
    getPlayers(tId)
      .then((players) => setPlayer(players.find((p) => p.id === pId) ?? null))
      .finally(() => setLoading(false))
  }, [tId, pId])

  if (loading) return <div className="p-4 text-center text-gray-500">Cargando...</div>
  if (!player) return <div className="p-4 text-center text-red-500">Jugador no encontrado</div>

  return (
    <div className="p-4 max-w-lg mx-auto space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(`/teams/${tId}`)} className="text-blue-600 text-lg">←</button>
        <div className="w-12 h-12 rounded-full overflow-hidden flex-shrink-0">
          {player.photo_url
            ? <img src={player.photo_url} alt={player.name} className="w-full h-full object-cover" />
            : <div className="w-12 h-12 rounded-full bg-blue-600 flex items-center justify-center text-white font-bold">{player.number}</div>
          }
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="text-xl font-bold text-gray-900 truncate">{player.name}</h1>
          <p className="text-sm text-gray-500">#{player.number}{player.position ? ` · ${player.position}` : ''}</p>
        </div>
        <Link
          to={`/teams/${tId}/players/${pId}/edit`}
          className="text-blue-600 text-sm font-medium whitespace-nowrap"
        >
          ✎ Editar datos básicos
        </Link>
      </div>

      <div className="flex border-b border-gray-200">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex-1 py-2 text-sm font-medium ${tab === t.id ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-500'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'datos' && (
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <DataRow label="Fecha de nacimiento" value={player.birthdate} />
          <DataRow label="DNI" value={player.dni} />
          <DataRow label="Teléfono" value={player.phone} />
          <DataRow label="Email" value={player.email} />
          <DataRow label="Dirección" value={player.address} />
          <DataRow label="Nombre del padre" value={player.father_name} />
          <DataRow label="Teléfono del padre" value={player.father_phone} />
          <DataRow label="Email del padre" value={player.father_email} />
          <DataRow label="Nombre de la madre" value={player.mother_name} />
          <DataRow label="Teléfono de la madre" value={player.mother_phone} />
          <DataRow label="Email de la madre" value={player.mother_email} />
        </div>
      )}

      {tab === 'mediciones' && <PlayerMeasurementsPanel teamId={tId} playerId={pId} />}
      {tab === 'evaluaciones' && <PlayerEvaluationsPanel teamId={tId} playerId={pId} />}
      {tab === 'stats' && <PlayerStatsPage />}
    </div>
  )
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/pages/PlayerDetailPage.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/PlayerDetailPage.tsx frontend/src/pages/PlayerDetailPage.test.tsx
git commit -m "feat: add player detail page with tabs"
```

---

### Task 10: Wire the route and update `TeamDetailPage` navigation

**Files:**
- Modify: `frontend/src/App.tsx`
- Modify: `frontend/src/pages/TeamDetailPage.tsx`
- Test: `frontend/src/pages/TeamDetailPage.test.tsx` (new file)

**Interfaces:**
- Consumes: `PlayerDetailPage` from Task 9.

- [ ] **Step 1: Write the failing test**

Create `frontend/src/pages/TeamDetailPage.test.tsx`:

```typescript
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { TeamDetailPage } from './TeamDetailPage'
import * as teamsApi from '../api/teams'
import * as playersApi from '../api/players'
import { useAuthStore } from '../store/auth'

vi.mock('../api/teams')
vi.mock('../api/players')

const mockNavigate = vi.fn()
vi.mock('react-router-dom', async () => ({
  ...(await vi.importActual('react-router-dom')),
  useNavigate: () => mockNavigate,
}))

const team = { id: 1, name: 'Cadete Masc', category: 'cadete', gender: 'masculino', season: '2024-25', is_active: true }
const player = {
  id: 10, name: 'Carlos García', number: 7, position: 'base', birthdate: null,
  photo_url: null, is_active: true, team_id: 1, dni: null, phone: null, email: null,
  address: null, father_name: null, father_phone: null, father_email: null,
  mother_name: null, mother_phone: null, mother_email: null,
}

function renderPage() {
  vi.mocked(teamsApi.getTeam).mockResolvedValue(team)
  vi.mocked(playersApi.getPlayers).mockResolvedValue([player])
  useAuthStore.setState({ token: 'x', user: { id: 1, name: 'Admin', email: 'a@a.com', role: 'admin' } })
  return render(
    <MemoryRouter initialEntries={['/teams/1']}>
      <Routes>
        <Route path="/teams/:teamId" element={<TeamDetailPage />} />
      </Routes>
    </MemoryRouter>
  )
}

describe('TeamDetailPage — navegación a la ficha', () => {
  beforeEach(() => vi.clearAllMocks())

  it('navega a la ficha del jugador al tocar su fila', async () => {
    renderPage()
    await screen.findByText('Carlos García')
    fireEvent.click(screen.getByText('Carlos García'))
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/teams/1/players/10'))
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/pages/TeamDetailPage.test.tsx`
Expected: FAIL — clicking the name doesn't call `navigate('/teams/1/players/10')` (it currently has no click handler at all on the row)

Note: check `frontend/src/store/auth.ts` first for the exact shape of `useAuthStore`'s state/`setState` (the test above assumes a `{ token, user }` shape with `user.role`) and adjust the test's `useAuthStore.setState(...)` call to match if it differs — the goal is just to make `isAdmin()` return `true` for this test.

- [ ] **Step 3: Update `TeamDetailPage.tsx`**

Modify the player row block (currently lines 51-72) to make the row clickable and drop the standalone "Editar" button (editing now happens from inside the ficha):

```tsx
        {players.map((player) => (
          <div
            key={player.id}
            onClick={() => navigate(`/teams/${id}/players/${player.id}`)}
            className="bg-white rounded-xl p-3 flex items-center gap-3 shadow-sm border border-gray-100 cursor-pointer"
          >
            <div className="w-10 h-10 rounded-full flex-shrink-0 overflow-hidden">
              {player.photo_url
                ? <img src={player.photo_url} alt={player.name} className="w-full h-full object-cover" />
                : <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white font-bold text-sm">{player.number}</div>
              }
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-gray-900 truncate">{player.name}</p>
              <p className="text-xs text-gray-500">{player.position ?? 'Sin posición'}</p>
            </div>
            {isAdmin && (
              <button
                onClick={(e) => { e.stopPropagation(); handleDeletePlayer(player.id) }}
                className="text-red-500 text-sm px-2 py-1"
              >
                Baja
              </button>
            )}
          </div>
        ))}
```

- [ ] **Step 4: Wire the route in `App.tsx`**

1. Add the import, right after the `PlayerFormPage` import:

```typescript
import { PlayerDetailPage } from './pages/PlayerDetailPage'
```

2. Add the route, right after `<Route path="/teams/:teamId" element={<TeamDetailPage />} />` and before the `players/new` route:

```tsx
                  <Route path="/teams/:teamId/players/:playerId" element={<PlayerDetailPage />} />
```

(Keep it before `players/new` and `players/:playerId/edit` in file order is not required for react-router v6 — routes are matched by specificity, not declaration order, but keep the block grouped with the other player routes for readability.)

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd frontend && npx vitest run src/pages/TeamDetailPage.test.tsx src/pages/PlayerDetailPage.test.tsx`
Expected: PASS

Then run the full frontend suite to confirm nothing else broke:

Run: `cd frontend && npx vitest run`
Expected: PASS — all test files, including the pre-existing 88 tests plus the new ones from Tasks 6–10

- [ ] **Step 6: Type-check the whole frontend**

Run: `cd frontend && npx tsc --noEmit`
Expected: no errors

- [ ] **Step 7: Commit**

```bash
git add frontend/src/App.tsx frontend/src/pages/TeamDetailPage.tsx frontend/src/pages/TeamDetailPage.test.tsx
git commit -m "feat: navigate to player detail page from team roster"
```

---

### Task 11: Full-suite verification

**Files:** none (verification only)

- [ ] **Step 1: Run the full backend suite**

Run: `cd backend && python -m pytest tests/ -v`
Expected: PASS — all tests, old and new (was 69 before this plan; should be 69 + the ~11 new tests added in Tasks 1–3)

- [ ] **Step 2: Run the full frontend suite**

Run: `cd frontend && npx vitest run`
Expected: PASS — all tests, old and new (was 88 before this plan; should be 88 + the new tests added in Tasks 6–10)

- [ ] **Step 3: Type-check and lint the frontend**

Run: `cd frontend && npx tsc --noEmit && npx eslint src`
Expected: no errors

- [ ] **Step 4: Manual smoke test**

Start both servers (`cd backend && uvicorn app.main:app --reload` and `cd frontend && npm run dev`), log in as admin, open a team, tap a player, confirm:
- The ficha loads with the "Datos" tab showing personal data (empty state fine if none set yet).
- "✎ Editar datos básicos" opens the form with the new contact fields, saving them round-trips back to the ficha.
- "Mediciones" tab: add two measurements with different heights, confirm the evolution chart appears.
- "Evaluaciones" tab: add an evaluation with a star rating and notes, confirm it lists correctly and can be deleted.
- "Stats" tab renders the existing player stats view without errors.

No commit for this task — verification only.
