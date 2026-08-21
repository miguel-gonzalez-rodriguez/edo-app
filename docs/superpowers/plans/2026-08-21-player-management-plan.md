# Gestión de jugadores (historial de equipos y traspasos) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a club-wide "Jugadores" section for listing/creating players across all teams, plus a forward-only team-transfer history so an admin can move a player between teams and see where they've played.

**Architecture:** New `PlayerTeamHistory` table (player_id, team_id, start_date — end_date is always computed, never stored) records every team a player has belonged to. A new admin-only transfer endpoint updates `Player.team_id` and appends a history row in the same operation. All new cross-team endpoints live in the existing `players_lookup.py` router (prefix `/players`, already used for search/attendance-summary). The frontend gets a new `PlayersPage` (club-wide roster with filters), an adapted `PlayerFormPage` that can create a player without a team in the URL, and a new "Equipo" tab in the existing `PlayerDetailPage`.

**Tech Stack:** FastAPI, SQLAlchemy, Alembic, pytest (backend) — React, TypeScript, Vitest, React Testing Library (frontend).

**Spec:** `docs/superpowers/specs/2026-08-21-player-management-design.md`

## Global Constraints

- History is forward-only from now on: no backfill, no editing past entries. The plan below adds one pragmatic fallback (see Task 3) for players who already exist with zero history rows — this synthesizes a single "current team, unknown start date" entry rather than fabricating a date, and does not write anything to the database.
- `end_date` is never stored — always computed as the next entry's `start_date`, or `null` for the most recent entry.
- Only admin (`require_admin`) can transfer a player between teams. Viewing history uses the same permission rule already used for `attendance-summary`: admin, or coach of the player's own current team.
- A transfer's `date` must not be earlier than the player's last history entry's `start_date` (422 if it is).
- `TeamDetailPage`'s existing create/edit/delete flow is untouched.
- `GET /players/search` (existing, used by guest-attendance's picker) is untouched — a separate `GET /players/all` is added instead of changing its empty-query behavior.
- New cross-team endpoints live in `backend/app/routers/players_lookup.py`, not the team-nested `backend/app/routers/players.py`.

---

### Task 1: `PlayerTeamHistory` model, schema, migration, and initial history on create

**Files:**
- Modify: `backend/app/models/player.py`
- Modify: `backend/app/schemas/player.py`
- Modify: `backend/app/routers/players.py`
- Create: `backend/alembic/versions/f5a7c9d1b3e5_player_team_history.py`
- Modify: `backend/tests/test_players.py`

**Interfaces:**
- Produces: `PlayerTeamHistory` model (`player_id`, `team_id` nullable, `start_date`, `created_by_id`), `Player.team_history` relationship. Schema `PlayerTeamHistoryRead` (`id`, `team_id: Optional[int]`, `team_name: Optional[str]`, `start_date: Optional[date]`, `end_date: Optional[date]`) — consumed by Task 3. `create_player` in `players.py` now also inserts the player's first history row — this establishes the pattern Task 4's `POST /players` will mirror.

- [ ] **Step 1: Write the failing test**

Append to `backend/tests/test_players.py` (add `import datetime` at the top of the file if not already present):

```python
def test_create_player_creates_initial_team_history(client, admin_token, team, db):
    resp = client.post(
        f"/teams/{team.id}/players",
        json={"name": "Nuevo Jugador", "number": 21},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    player_id = resp.json()["id"]

    from app.models.player import PlayerTeamHistory
    history = db.query(PlayerTeamHistory).filter(PlayerTeamHistory.player_id == player_id).all()
    assert len(history) == 1
    assert history[0].team_id == team.id
    assert history[0].start_date == datetime.date.today()
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && source .venv/bin/activate && python -m pytest tests/test_players.py -k initial_team_history -v`
Expected: FAIL — `ImportError` or `AttributeError` (`PlayerTeamHistory` doesn't exist yet), or the query returns 0 rows.

- [ ] **Step 3: Add the model**

In `backend/app/models/player.py`, add the `team_history` relationship to `Player` (right after the `evaluations` relationship):

```python
    team_history: Mapped[List["PlayerTeamHistory"]] = relationship(
        back_populates="player", cascade="all, delete-orphan",
        order_by="PlayerTeamHistory.start_date",
    )
```

Append a new class at the end of the file:

```python
class PlayerTeamHistory(Base):
    __tablename__ = "player_team_history"

    id: Mapped[int] = mapped_column(primary_key=True)
    player_id: Mapped[int] = mapped_column(ForeignKey("players.id", ondelete="CASCADE"))
    team_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("teams.id", ondelete="SET NULL"), nullable=True
    )
    start_date: Mapped[datetime.date] = mapped_column(Date)
    created_by_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    player: Mapped["Player"] = relationship(back_populates="team_history")
```

- [ ] **Step 4: Add the schema**

In `backend/app/schemas/player.py`, append:

```python
class PlayerTeamHistoryRead(BaseModel):
    id: int
    team_id: Optional[int] = None
    team_name: Optional[str] = None
    start_date: Optional[datetime.date] = None
    end_date: Optional[datetime.date] = None
```

- [ ] **Step 5: Insert the initial history row on player creation**

In `backend/app/routers/players.py`, change the model import line from:
```python
from app.models.player import Player, PlayerMeasurement, PlayerEvaluation
```
to:
```python
from app.models.player import Player, PlayerMeasurement, PlayerEvaluation, PlayerTeamHistory
```

Replace `create_player`'s body:

```python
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
```

- [ ] **Step 6: Write the migration**

Create `backend/alembic/versions/f5a7c9d1b3e5_player_team_history.py`:

```python
"""player team history

Revision ID: f5a7c9d1b3e5
Revises: d4f6a8c0e2b4
Create Date: 2026-08-21 18:00:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = 'f5a7c9d1b3e5'
down_revision: Union[str, None] = 'd4f6a8c0e2b4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'player_team_history',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('player_id', sa.Integer(), nullable=False),
        sa.Column('team_id', sa.Integer(), nullable=True),
        sa.Column('start_date', sa.Date(), nullable=False),
        sa.Column('created_by_id', sa.Integer(), nullable=True),
        sa.ForeignKeyConstraint(['player_id'], ['players.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['team_id'], ['teams.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['created_by_id'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
    )


def downgrade() -> None:
    op.drop_table('player_team_history')
```

Verify it runs cleanly both directions against a throwaway sqlite file:

```bash
cd backend
rm -f /tmp/plan_history_migration_check.db
DATABASE_URL="sqlite:////tmp/plan_history_migration_check.db" .venv/bin/alembic upgrade head
DATABASE_URL="sqlite:////tmp/plan_history_migration_check.db" .venv/bin/alembic downgrade -1
DATABASE_URL="sqlite:////tmp/plan_history_migration_check.db" .venv/bin/alembic upgrade head
rm -f /tmp/plan_history_migration_check.db
```
Expected: all four commands exit 0, no tracebacks.

- [ ] **Step 7: Run tests to verify they pass**

Run: `cd backend && source .venv/bin/activate && python -m pytest tests/ -v`
Expected: PASS — full backend suite (confirms nothing else broke)

- [ ] **Step 8: Commit**

```bash
git add backend/app/models/player.py backend/app/schemas/player.py backend/app/routers/players.py backend/alembic/versions/f5a7c9d1b3e5_player_team_history.py backend/tests/test_players.py
git commit -m "feat: add player team history and record it on player creation"
```

---

### Task 2: Transfer endpoint

**Files:**
- Modify: `backend/app/routers/players_lookup.py`
- Modify: `backend/app/schemas/player.py`
- Test: `backend/tests/test_players_lookup.py`

**Interfaces:**
- Consumes: `PlayerTeamHistory` model (Task 1).
- Produces: `POST /players/{player_id}/transfer` (admin-only, body `{ team_id: int, date?: date }`, returns `PlayerRead`).

- [ ] **Step 1: Write the failing tests**

Append to `backend/tests/test_players_lookup.py` (add `import datetime` at the top if not already present — check first, the file already does `import datetime`):

```python
def test_transfer_player_updates_team_and_creates_history(client, admin_token, db, player_a, team_b):
    resp = client.post(
        f"/players/{player_a.id}/transfer",
        json={"team_id": team_b.id},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["team_id"] == team_b.id

    from app.models.player import PlayerTeamHistory
    history = db.query(PlayerTeamHistory).filter(PlayerTeamHistory.player_id == player_a.id).all()
    assert len(history) == 1
    assert history[0].team_id == team_b.id


def test_transfer_player_with_explicit_date(client, admin_token, player_a, team_b):
    resp = client.post(
        f"/players/{player_a.id}/transfer",
        json={"team_id": team_b.id, "date": "2026-01-15"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200


def test_transfer_player_rejects_date_before_last_history(client, admin_token, player_a, team_b):
    client.post(
        f"/players/{player_a.id}/transfer",
        json={"team_id": team_b.id, "date": "2026-01-15"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    resp = client.post(
        f"/players/{player_a.id}/transfer",
        json={"team_id": team_b.id, "date": "2026-01-01"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 422


def test_transfer_player_rejects_inactive_team(client, admin_token, db, player_a, team_b):
    team_b.is_active = False
    db.commit()
    resp = client.post(
        f"/players/{player_a.id}/transfer",
        json={"team_id": team_b.id},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 404


def test_transfer_player_not_found(client, admin_token, team_b):
    resp = client.post(
        "/players/999999/transfer",
        json={"team_id": team_b.id},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 404


def test_coach_cannot_transfer_player_even_if_coaches_the_team(client, coach_token, coach_user, db, player_a, team_a, team_b):
    from app.models.user import User
    from app.models.team import Team as TeamModel
    coach = db.get(User, coach_user.id)
    team_obj = db.get(TeamModel, team_a.id)
    team_obj.coaches.append(coach)
    db.commit()
    resp = client.post(
        f"/players/{player_a.id}/transfer",
        json={"team_id": team_b.id},
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 403
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && source .venv/bin/activate && python -m pytest tests/test_players_lookup.py -k transfer -v`
Expected: FAIL — 404 Not Found (route doesn't exist yet)

- [ ] **Step 3: Add the schema**

In `backend/app/schemas/player.py`, append:

```python
class PlayerTransferRequest(BaseModel):
    team_id: int
    date: Optional[datetime.date] = None
```

- [ ] **Step 4: Add the endpoint**

In `backend/app/routers/players_lookup.py`:

1. Add `import datetime` at the top of the file (after the `typing` import).
2. Change the model import to include `PlayerTeamHistory`:
   ```python
   from app.models.player import Player, PlayerTeamHistory
   ```
3. Change the schema import to include the new schemas:
   ```python
   from app.schemas.player import (
       PlayerAttendanceSummary, PlayerRead, PlayerSearchResult, PlayerTransferRequest,
   )
   ```
4. Change the deps import to include `require_admin`:
   ```python
   from app.deps import get_current_user, require_admin
   ```
5. Append at the end of the file:

```python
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

    player.team_id = team.id
    db.add(PlayerTeamHistory(
        player_id=player_id, team_id=team.id,
        start_date=transfer_date, created_by_id=current_user.id,
    ))
    db.commit()
    db.refresh(player)
    return player
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd backend && source .venv/bin/activate && python -m pytest tests/ -v`
Expected: PASS — full backend suite

- [ ] **Step 6: Commit**

```bash
git add backend/app/routers/players_lookup.py backend/app/schemas/player.py backend/tests/test_players_lookup.py
git commit -m "feat: add admin-only player transfer endpoint"
```

---

### Task 3: Team-history endpoint

**Files:**
- Modify: `backend/app/routers/players_lookup.py`
- Test: `backend/tests/test_players_lookup.py`

**Interfaces:**
- Consumes: `PlayerTeamHistory` (Task 1), `PlayerTeamHistoryRead` (Task 1), `_check_player_access` (already in this file).
- Produces: `GET /players/{player_id}/team-history` → `List[PlayerTeamHistoryRead]`, most recent first. If the player has zero history rows (e.g. existed before this feature shipped), synthesizes a single fallback entry from the player's current team with `start_date: null` and `end_date: null` — it does not write this fallback to the database.

- [ ] **Step 1: Write the failing tests**

Append to `backend/tests/test_players_lookup.py`:

```python
def test_team_history_orders_most_recent_first_with_computed_end_dates(client, admin_token, db, player_a, team_a, team_b):
    from app.models.player import PlayerTeamHistory
    db.add(PlayerTeamHistory(player_id=player_a.id, team_id=team_a.id, start_date=datetime.date(2025, 9, 1)))
    db.commit()
    client.post(
        f"/players/{player_a.id}/transfer",
        json={"team_id": team_b.id, "date": "2026-02-01"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )

    resp = client.get(
        f"/players/{player_a.id}/team-history",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert len(body) == 2
    assert body[0]["team_name"] == "Infantil B"
    assert body[0]["end_date"] is None
    assert body[1]["team_name"] == "Cadete A"
    assert body[1]["end_date"] == "2026-02-01"


def test_team_history_synthesizes_entry_when_no_history_rows_exist(client, admin_token, player_a, team_a):
    resp = client.get(
        f"/players/{player_a.id}/team-history",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert len(body) == 1
    assert body[0]["team_id"] == team_a.id
    assert body[0]["team_name"] == "Cadete A"
    assert body[0]["start_date"] is None
    assert body[0]["end_date"] is None


def test_team_history_player_not_found(client, admin_token):
    resp = client.get(
        "/players/999999/team-history",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 404


def test_coach_cannot_view_team_history_of_unassigned_player(client, coach_token, player_a):
    resp = client.get(
        f"/players/{player_a.id}/team-history",
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 403
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && source .venv/bin/activate && python -m pytest tests/test_players_lookup.py -k team_history -v`
Expected: FAIL — 404 Not Found (route doesn't exist yet)

- [ ] **Step 3: Add the endpoint**

In `backend/app/routers/players_lookup.py`, add `PlayerTeamHistoryRead` to the schema import (extend the import from Task 2 to also include it):

```python
from app.schemas.player import (
    PlayerAttendanceSummary, PlayerRead, PlayerSearchResult,
    PlayerTeamHistoryRead, PlayerTransferRequest,
)
```

Append at the end of the file:

```python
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
        .order_by(PlayerTeamHistory.start_date)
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
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && source .venv/bin/activate && python -m pytest tests/ -v`
Expected: PASS — full backend suite

- [ ] **Step 5: Commit**

```bash
git add backend/app/routers/players_lookup.py backend/tests/test_players_lookup.py
git commit -m "feat: add player team-history endpoint with computed end dates"
```

---

### Task 4: Club-wide player listing and team-in-body creation

**Files:**
- Modify: `backend/app/routers/players_lookup.py`
- Modify: `backend/app/schemas/player.py`
- Test: `backend/tests/test_players_lookup.py`

**Interfaces:**
- Consumes: `PlayerTeamHistory` (Task 1), `PlayerSearchResult` (already existed).
- Produces: `GET /players/all` → `List[PlayerSearchResult]` (all active players, any active team, no result limit). `POST /players` → `PlayerRead` (create a player given `team_id` in the body instead of the URL), also inserts the first history row — consumed by Task 6's `createPlayerAny` frontend function.

- [ ] **Step 1: Write the failing tests**

Append to `backend/tests/test_players_lookup.py`:

```python
def test_list_all_players_across_teams(client, admin_token, player_a, player_b):
    resp = client.get("/players/all", headers={"Authorization": f"Bearer {admin_token}"})
    assert resp.status_code == 200
    names = {r["name"] for r in resp.json()}
    assert names == {"Ana Ruiz", "Ana López"}


def test_list_all_players_excludes_inactive_team(client, admin_token, db, player_a, player_b, team_b):
    team_b.is_active = False
    db.commit()
    resp = client.get("/players/all", headers={"Authorization": f"Bearer {admin_token}"})
    assert resp.status_code == 200
    names = {r["name"] for r in resp.json()}
    assert names == {"Ana Ruiz"}


def test_create_player_with_team_in_body(client, admin_token, team_a, db):
    resp = client.post(
        "/players",
        json={"name": "Nuevo Jugador", "number": 30, "team_id": team_a.id},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["team_id"] == team_a.id

    from app.models.player import PlayerTeamHistory
    history = db.query(PlayerTeamHistory).filter(
        PlayerTeamHistory.player_id == resp.json()["id"]
    ).all()
    assert len(history) == 1
    assert history[0].team_id == team_a.id


def test_create_player_with_team_rejects_inactive_team(client, admin_token, db, team_a):
    team_a.is_active = False
    db.commit()
    resp = client.post(
        "/players",
        json={"name": "Nuevo Jugador", "number": 30, "team_id": team_a.id},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 404


def test_coach_cannot_create_player_for_unassigned_team(client, coach_token, team_a):
    resp = client.post(
        "/players",
        json={"name": "Nuevo Jugador", "number": 30, "team_id": team_a.id},
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 403
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && source .venv/bin/activate && python -m pytest tests/test_players_lookup.py -k "all_players or create_player_with_team or coach_cannot_create" -v`
Expected: FAIL — 404 Not Found (routes don't exist yet)

- [ ] **Step 3: Add the schema**

In `backend/app/schemas/player.py`, append:

```python
class PlayerCreateWithTeam(PlayerCreate):
    team_id: int
```

- [ ] **Step 4: Add the endpoints**

In `backend/app/routers/players_lookup.py`:

1. Extend the schema import to include `PlayerCreateWithTeam`:
   ```python
   from app.schemas.player import (
       PlayerAttendanceSummary, PlayerCreateWithTeam, PlayerRead, PlayerSearchResult,
       PlayerTeamHistoryRead, PlayerTransferRequest,
   )
   ```
2. Append `GET /all`, right after the existing `search_players` function:

```python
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
```

3. Append `POST ""` at the end of the file:

```python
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
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd backend && source .venv/bin/activate && python -m pytest tests/ -v`
Expected: PASS — full backend suite

- [ ] **Step 6: Commit**

```bash
git add backend/app/routers/players_lookup.py backend/app/schemas/player.py backend/tests/test_players_lookup.py
git commit -m "feat: add club-wide player listing and team-in-body player creation"
```

---

### Task 5: Frontend API client updates

**Files:**
- Modify: `frontend/src/api/players.ts`

**Interfaces:**
- Consumes: backend endpoints from Tasks 1-4.
- Produces: `PlayerTeamHistoryEntry` type, `getTeamHistory(playerId)`, `transferPlayer(playerId, teamId, date?)`, `getAllPlayers()`, `PlayerCreateWithTeam` type, `createPlayerAny(data)` — consumed by Tasks 6-8.

- [ ] **Step 1: Update `frontend/src/api/players.ts`**

Append at the end of the file:

```typescript
export interface PlayerTeamHistoryEntry {
  id: number
  team_id: number | null
  team_name: string | null
  start_date: string | null
  end_date: string | null
}

export const getTeamHistory = (playerId: number) =>
  api.get<PlayerTeamHistoryEntry[]>(`/players/${playerId}/team-history`)

export const transferPlayer = (playerId: number, teamId: number, date?: string) =>
  api.post<Player>(`/players/${playerId}/transfer`, { team_id: teamId, ...(date && { date }) })

export const getAllPlayers = () => api.get<PlayerSearchResult[]>('/players/all')

export interface PlayerCreateWithTeam extends PlayerCreate {
  team_id: number
}

export const createPlayerAny = (data: PlayerCreateWithTeam) =>
  api.post<Player>('/players', data)
```

- [ ] **Step 2: Type-check**

Run: `cd frontend && npx tsc --noEmit`
Expected: no errors

- [ ] **Step 3: Commit**

```bash
git add frontend/src/api/players.ts
git commit -m "feat: add team-history, transfer, and club-wide listing API client functions"
```

---

### Task 6: `PlayersPage` — club-wide roster with filters

**Files:**
- Create: `frontend/src/pages/PlayersPage.tsx`
- Test: `frontend/src/pages/PlayersPage.test.tsx`

**Interfaces:**
- Consumes: `getAllPlayers`, `type PlayerSearchResult` from `api/players.ts` (Task 5); `getTeams`, `type Team` from `api/teams.ts` (already exists).
- Produces: `PlayersPage` component, wired into routing in Task 9 at `/players`.

- [ ] **Step 1: Write the failing tests**

Create `frontend/src/pages/PlayersPage.test.tsx`:

```typescript
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { PlayersPage } from './PlayersPage'
import * as playersApi from '../api/players'
import * as teamsApi from '../api/teams'

vi.mock('../api/players')
vi.mock('../api/teams')
const mockNavigate = vi.fn()
vi.mock('react-router-dom', async () => ({
  ...(await vi.importActual('react-router-dom')),
  useNavigate: () => mockNavigate,
}))

const players = [
  { id: 1, name: 'Ana Ruiz', number: 5, team_id: 1, team_name: 'Cadete A' },
  { id: 2, name: 'Juan Pérez', number: 9, team_id: 2, team_name: 'Infantil B' },
]
const teams = [
  { id: 1, name: 'Cadete A', category: 'cadete', gender: 'masculino' as const, season: '2025-26', is_active: true, coaches: [] },
  { id: 2, name: 'Infantil B', category: 'infantil', gender: 'femenino' as const, season: '2025-26', is_active: true, coaches: [] },
]

function renderPage() {
  return render(<MemoryRouter><PlayersPage /></MemoryRouter>)
}

describe('PlayersPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(playersApi.getAllPlayers).mockResolvedValue(players)
    vi.mocked(teamsApi.getTeams).mockResolvedValue(teams)
  })

  it('lista todos los jugadores del club', async () => {
    renderPage()
    await screen.findByText('Ana Ruiz')
    expect(screen.getByText('Juan Pérez')).toBeInTheDocument()
  })

  it('filtra por nombre', async () => {
    renderPage()
    await screen.findByText('Ana Ruiz')
    fireEvent.change(screen.getByPlaceholderText('Buscar por nombre…'), { target: { value: 'Juan' } })
    expect(screen.queryByText('Ana Ruiz')).not.toBeInTheDocument()
    expect(screen.getByText('Juan Pérez')).toBeInTheDocument()
  })

  it('filtra por equipo', async () => {
    renderPage()
    await screen.findByText('Ana Ruiz')
    fireEvent.change(screen.getByDisplayValue('Todos los equipos'), { target: { value: '2' } })
    expect(screen.queryByText('Ana Ruiz')).not.toBeInTheDocument()
    expect(screen.getByText('Juan Pérez')).toBeInTheDocument()
  })

  it('navega a la ficha del jugador usando su equipo actual', async () => {
    renderPage()
    const row = await screen.findByText('Ana Ruiz')
    fireEvent.click(row)
    expect(mockNavigate).toHaveBeenCalledWith('/teams/1/players/1')
  })

  it('navega a nuevo jugador al pulsar "+ Nuevo jugador"', async () => {
    renderPage()
    await screen.findByText('Ana Ruiz')
    fireEvent.click(screen.getByText('+ Nuevo jugador'))
    expect(mockNavigate).toHaveBeenCalledWith('/players/new')
  })

  it('muestra un mensaje cuando ningún jugador coincide con el filtro', async () => {
    renderPage()
    await screen.findByText('Ana Ruiz')
    fireEvent.change(screen.getByPlaceholderText('Buscar por nombre…'), { target: { value: 'Nadie' } })
    expect(screen.getByText('No hay jugadores que coincidan')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd frontend && npx vitest run src/pages/PlayersPage.test.tsx`
Expected: FAIL — cannot find module `./PlayersPage`

- [ ] **Step 3: Implement the page**

Create `frontend/src/pages/PlayersPage.tsx`:

```tsx
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getAllPlayers, type PlayerSearchResult } from '../api/players'
import { getTeams, type Team } from '../api/teams'

export function PlayersPage() {
  const navigate = useNavigate()
  const [players, setPlayers] = useState<PlayerSearchResult[]>([])
  const [teams, setTeams] = useState<Team[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [teamFilter, setTeamFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')

  useEffect(() => {
    Promise.all([getAllPlayers(), getTeams()])
      .then(([p, t]) => { setPlayers(p); setTeams(t) })
      .finally(() => setLoading(false))
  }, [])

  const categories = useMemo(
    () => Array.from(new Set(teams.map((t) => t.category))).sort(),
    [teams]
  )
  const teamById = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams])

  const filtered = players.filter((p) => {
    if (query && !p.name.toLowerCase().includes(query.toLowerCase())) return false
    if (teamFilter && p.team_id !== Number(teamFilter)) return false
    if (categoryFilter) {
      const team = teamById.get(p.team_id)
      if (!team || team.category !== categoryFilter) return false
    }
    return true
  })

  if (loading) return <div className="p-4 text-center text-gray-500">Cargando...</div>

  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold text-gray-900">Jugadores</h1>
        <button
          onClick={() => navigate('/players/new')}
          className="bg-blue-600 text-white px-3 py-2 rounded-lg text-sm font-medium"
        >
          + Nuevo jugador
        </button>
      </div>

      <div className="space-y-2 mb-4">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por nombre…"
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
        />
        <div className="flex gap-2">
          <select value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)}
            className="flex-1 border border-gray-300 rounded-lg px-2 py-2 text-sm">
            <option value="">Todos los equipos</option>
            {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}
            className="flex-1 border border-gray-300 rounded-lg px-2 py-2 text-sm">
            <option value="">Todas las categorías</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>

      <div className="space-y-2">
        {filtered.map((p) => (
          <button
            key={p.id}
            onClick={() => navigate(`/teams/${p.team_id}/players/${p.id}`)}
            className="w-full bg-white rounded-xl p-3 flex items-center gap-3 shadow-sm border border-gray-100 text-left"
          >
            <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
              {p.number}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-gray-900 truncate">{p.name}</p>
              <p className="text-xs text-gray-500">{p.team_name}</p>
            </div>
            <span className="text-gray-400">›</span>
          </button>
        ))}
        {filtered.length === 0 && (
          <p className="text-center text-gray-400 py-8">No hay jugadores que coincidan</p>
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd frontend && npx vitest run src/pages/PlayersPage.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/PlayersPage.tsx frontend/src/pages/PlayersPage.test.tsx
git commit -m "feat: add club-wide players page with filters"
```

---

### Task 7: `PlayerFormPage` — create without a team in the URL

**Files:**
- Modify: `frontend/src/pages/PlayerFormPage.tsx`
- Modify: `frontend/src/pages/PlayerFormPage.test.tsx`

**Interfaces:**
- Consumes: `createPlayerAny` from `api/players.ts` (Task 5); `getTeams`, `type Team` from `api/teams.ts`.

- [ ] **Step 1: Write the failing tests**

Append to `frontend/src/pages/PlayerFormPage.test.tsx` (add `import * as teamsApi from '../api/teams'` and `vi.mock('../api/teams')` near the top, alongside the existing `vi.mock('../api/players')`):

```typescript
describe('PlayerFormPage — sin equipo en la URL', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(teamsApi.getTeams).mockResolvedValue([
      { id: 1, name: 'Cadete A', category: 'cadete', gender: 'masculino', season: '2025-26', is_active: true, coaches: [] },
      { id: 2, name: 'Infantil B', category: 'infantil', gender: 'femenino', season: '2025-26', is_active: true, coaches: [] },
    ])
    vi.mocked(playersApi.createPlayerAny).mockResolvedValue(mockPlayerWithPhoto)
  })

  function renderNewWithoutTeam() {
    return render(
      <MemoryRouter initialEntries={['/players/new']}>
        <Routes>
          <Route path="/players/new" element={<PlayerFormPage />} />
        </Routes>
      </MemoryRouter>
    )
  }

  it('muestra un selector de equipo cuando no hay equipo en la URL', async () => {
    renderNewWithoutTeam()
    expect(await screen.findByLabelText('Equipo')).toBeInTheDocument()
  })

  it('crea el jugador con el equipo elegido y navega a /players', async () => {
    renderNewWithoutTeam()
    await screen.findByLabelText('Equipo')
    fireEvent.change(screen.getByLabelText('Equipo'), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Nuevo Jugador' } })
    fireEvent.change(screen.getByLabelText('Dorsal'), { target: { value: '11' } })
    fireEvent.click(screen.getByText('Crear jugador'))

    await waitFor(() => {
      expect(playersApi.createPlayerAny).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Nuevo Jugador', number: 11, team_id: 2 })
      )
    })
    expect(mockNavigate).toHaveBeenCalledWith('/players')
  })

  it('no muestra selector de equipo cuando sí hay equipo en la URL', () => {
    render(
      <MemoryRouter initialEntries={['/teams/1/players/new']}>
        <Routes>
          <Route path="/teams/:teamId/players/new" element={<PlayerFormPage />} />
        </Routes>
      </MemoryRouter>
    )
    expect(screen.queryByLabelText('Equipo')).not.toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd frontend && npx vitest run src/pages/PlayerFormPage.test.tsx`
Expected: FAIL — no element with label "Equipo" (feature doesn't exist yet)

- [ ] **Step 3: Adapt `PlayerFormPage.tsx`**

Replace the full contents of `frontend/src/pages/PlayerFormPage.tsx` with:

```tsx
import { useEffect, useState } from 'react'
import type { FormEvent, ChangeEvent } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  getPlayers, createPlayer, createPlayerAny, updatePlayer, uploadPhoto,
  type PlayerCreate,
} from '../api/players'
import { getTeams, type Team } from '../api/teams'

export function PlayerFormPage() {
  const { teamId, playerId } = useParams<{ teamId?: string; playerId?: string }>()
  const navigate = useNavigate()
  const tId = Number(teamId)
  const hasTeam = Boolean(teamId)
  const isEdit = Boolean(playerId)

  const [name, setName] = useState('')
  const [number, setNumber] = useState('')
  const [position, setPosition] = useState('')
  const [birthdate, setBirthdate] = useState('')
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
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [teams, setTeams] = useState<Team[]>([])
  const [selectedTeamId, setSelectedTeamId] = useState('')

  useEffect(() => {
    if (isEdit) {
      getPlayers(tId).then((players) => {
        const p = players.find((p) => p.id === Number(playerId))
        if (p) {
          setName(p.name)
          setNumber(String(p.number))
          setPosition(p.position ?? '')
          setBirthdate(p.birthdate ?? '')
          setPhotoUrl(p.photo_url)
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
        }
      })
    } else if (!hasTeam) {
      getTeams().then(setTeams)
    }
  }, [isEdit, hasTeam, playerId, tId])

  async function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setError('')
    setUploading(true)
    try {
      const updated = await uploadPhoto(tId, Number(playerId), file)
      setPhotoUrl(updated.photo_url)
    } catch {
      setError('Error al subir la foto')
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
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
    try {
      if (isEdit) {
        await updatePlayer(tId, Number(playerId), data)
        navigate(`/teams/${tId}/players/${playerId}`)
      } else if (hasTeam) {
        await createPlayer(tId, data)
        navigate(`/teams/${tId}`)
      } else {
        await createPlayerAny({ ...data, team_id: Number(selectedTeamId) })
        navigate('/players')
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al guardar')
    } finally {
      setLoading(false)
    }
  }

  const positions = ['base', 'escolta', 'alero', 'ala-pívot', 'pívot']

  return (
    <div className="p-4">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate(hasTeam ? `/teams/${tId}` : '/players')} className="text-blue-600 text-lg">←</button>
        <h1 className="text-xl font-bold text-gray-900">{isEdit ? 'Editar jugador' : 'Nuevo jugador'}</h1>
      </div>

      {isEdit && (
        <div className="flex flex-col items-center mb-6">
          <div className="w-16 h-16 rounded-full overflow-hidden bg-gray-200 flex items-center justify-center mb-2">
            {photoUrl
              ? <img src={photoUrl} alt="Foto del jugador" className="w-full h-full object-cover" />
              : <span className="text-2xl text-gray-400">📷</span>
            }
          </div>
          {name && <p className="text-sm font-medium text-gray-800 mb-1">{name}</p>}
          <label className="text-sm text-blue-600 font-medium cursor-pointer">
            {uploading ? 'Subiendo…' : 'Cambiar foto'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handlePhotoChange}
              disabled={uploading}
            />
          </label>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {!isEdit && !hasTeam && (
          <div>
            <label htmlFor="player-team" className="block text-sm font-medium text-gray-700 mb-1">Equipo</label>
            <select id="player-team" value={selectedTeamId} onChange={(e) => setSelectedTeamId(e.target.value)} required
              className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base">
              <option value="" disabled>Selecciona un equipo</option>
              {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
        )}
        <div>
          <label htmlFor="player-name" className="block text-sm font-medium text-gray-700 mb-1">Nombre</label>
          <input id="player-name" value={name} onChange={(e) => setName(e.target.value)} required
            className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
        </div>
        <div>
          <label htmlFor="player-number" className="block text-sm font-medium text-gray-700 mb-1">Dorsal</label>
          <input id="player-number" type="number" value={number} onChange={(e) => setNumber(e.target.value)} required min={0} max={99}
            className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Posición</label>
          <div className="flex flex-wrap gap-2">
            {positions.map((p) => (
              <button type="button" key={p} onClick={() => setPosition(p)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium ${position === p ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'}`}>
                {p}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Fecha de nacimiento</label>
          <input type="date" value={birthdate} onChange={(e) => setBirthdate(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
        </div>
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
        {error && <p className="text-red-600 text-sm">{error}</p>}
        <button type="submit" disabled={loading}
          className="w-full bg-blue-600 text-white rounded-lg py-3 font-semibold text-base disabled:opacity-50">
          {loading ? 'Guardando...' : isEdit ? 'Guardar cambios' : 'Crear jugador'}
        </button>
      </form>
    </div>
  )
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd frontend && npx vitest run src/pages/PlayerFormPage.test.tsx`
Expected: PASS — all tests in the file, including all pre-existing ones (photo, contact fields, edit-redirect)

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/PlayerFormPage.tsx frontend/src/pages/PlayerFormPage.test.tsx
git commit -m "feat: allow creating a player without a team in the URL"
```

---

### Task 8: `PlayerTeamHistoryPanel` and the "Equipo" tab

**Files:**
- Create: `frontend/src/components/PlayerTeamHistoryPanel.tsx`
- Create: `frontend/src/components/PlayerTeamHistoryPanel.test.tsx`
- Modify: `frontend/src/pages/PlayerDetailPage.tsx`
- Modify: `frontend/src/pages/PlayerDetailPage.test.tsx`

**Interfaces:**
- Consumes: `getTeamHistory`, `transferPlayer`, `type PlayerTeamHistoryEntry` from `api/players.ts` (Task 5); `getTeams`, `type Team` from `api/teams.ts`.
- Produces: `PlayerTeamHistoryPanel({ playerId, isAdmin, onTransferred }: { playerId: number; isAdmin: boolean; onTransferred: (newTeamId: number) => void })`.

- [ ] **Step 1: Write the failing tests for the panel**

Create `frontend/src/components/PlayerTeamHistoryPanel.test.tsx`:

```typescript
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { PlayerTeamHistoryPanel } from './PlayerTeamHistoryPanel'
import * as playersApi from '../api/players'
import * as teamsApi from '../api/teams'

vi.mock('../api/players')
vi.mock('../api/teams')

const history = [
  { id: 2, team_id: 2, team_name: 'Infantil B', start_date: '2026-02-01', end_date: null },
  { id: 1, team_id: 1, team_name: 'Cadete A', start_date: null, end_date: '2026-02-01' },
]
const teams = [
  { id: 1, name: 'Cadete A', category: 'cadete', gender: 'masculino' as const, season: '2025-26', is_active: true, coaches: [] },
  { id: 3, name: 'Junior', category: 'junior', gender: 'masculino' as const, season: '2025-26', is_active: true, coaches: [] },
]

describe('PlayerTeamHistoryPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(playersApi.getTeamHistory).mockResolvedValue(history)
    vi.mocked(teamsApi.getTeams).mockResolvedValue(teams)
  })

  it('lista el historial con el más reciente primero', async () => {
    render(<PlayerTeamHistoryPanel playerId={10} isAdmin={false} onTransferred={vi.fn()} />)
    await screen.findByText('Infantil B')
    const rows = screen.getAllByText(/Cadete A|Infantil B/)
    expect(rows[0]).toHaveTextContent('Infantil B')
  })

  it('no muestra el botón de cambiar de equipo si no es admin', async () => {
    render(<PlayerTeamHistoryPanel playerId={10} isAdmin={false} onTransferred={vi.fn()} />)
    await screen.findByText('Infantil B')
    expect(screen.queryByText('Cambiar de equipo')).not.toBeInTheDocument()
  })

  it('permite a un admin trasladar al jugador', async () => {
    vi.mocked(playersApi.transferPlayer).mockResolvedValue({} as never)
    const onTransferred = vi.fn()
    render(<PlayerTeamHistoryPanel playerId={10} isAdmin={true} onTransferred={onTransferred} />)
    await screen.findByText('Infantil B')

    fireEvent.click(screen.getByText('Cambiar de equipo'))
    await screen.findByText('Junior')
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '3' } })
    fireEvent.click(screen.getByText('Confirmar traslado'))

    await waitFor(() => {
      expect(playersApi.transferPlayer).toHaveBeenCalledWith(10, 3)
    })
    expect(onTransferred).toHaveBeenCalledWith(3)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/components/PlayerTeamHistoryPanel.test.tsx`
Expected: FAIL — cannot find module `./PlayerTeamHistoryPanel`

- [ ] **Step 3: Implement the panel**

Create `frontend/src/components/PlayerTeamHistoryPanel.tsx`:

```tsx
import { useEffect, useState } from 'react'
import { getTeamHistory, transferPlayer, type PlayerTeamHistoryEntry } from '../api/players'
import { getTeams, type Team } from '../api/teams'

interface Props {
  playerId: number
  isAdmin: boolean
  onTransferred: (newTeamId: number) => void
}

export function PlayerTeamHistoryPanel({ playerId, isAdmin, onTransferred }: Props) {
  const [history, setHistory] = useState<PlayerTeamHistoryEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [showTransfer, setShowTransfer] = useState(false)
  const [teams, setTeams] = useState<Team[]>([])
  const [selectedTeamId, setSelectedTeamId] = useState('')
  const [transferring, setTransferring] = useState(false)
  const [error, setError] = useState('')

  const load = () => getTeamHistory(playerId).then(setHistory).finally(() => setLoading(false))

  useEffect(() => { load() }, [playerId])

  async function openTransfer() {
    setShowTransfer(true)
    if (teams.length === 0) {
      const t = await getTeams()
      setTeams(t)
    }
  }

  async function handleTransfer() {
    setError('')
    setTransferring(true)
    try {
      const teamId = Number(selectedTeamId)
      await transferPlayer(playerId, teamId)
      setShowTransfer(false)
      setLoading(true)
      await load()
      onTransferred(teamId)
    } catch {
      setError('Error al cambiar de equipo')
    } finally {
      setTransferring(false)
    }
  }

  if (loading) return <div className="text-slate-400 text-sm text-center py-8">Cargando…</div>

  return (
    <div className="space-y-4">
      {isAdmin && (
        <div>
          {showTransfer ? (
            <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 space-y-2">
              <select value={selectedTeamId} onChange={(e) => setSelectedTeamId(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm">
                <option value="" disabled>Selecciona un equipo</option>
                {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              <div className="flex gap-2">
                <button onClick={handleTransfer} disabled={!selectedTeamId || transferring}
                  className="flex-1 bg-blue-600 text-white rounded-lg py-2 text-sm font-medium disabled:opacity-50">
                  {transferring ? 'Guardando…' : 'Confirmar traslado'}
                </button>
                <button onClick={() => setShowTransfer(false)} className="text-sm text-gray-500 px-2">Cancelar</button>
              </div>
              {error && <p className="text-red-600 text-xs">{error}</p>}
            </div>
          ) : (
            <button onClick={openTransfer}
              className="w-full border-2 border-dashed border-gray-300 text-gray-500 rounded-xl py-3 text-sm font-medium">
              Cambiar de equipo
            </button>
          )}
        </div>
      )}

      <div className="space-y-2">
        {history.map((h) => (
          <div key={h.id} className="bg-white rounded-xl border border-gray-200 p-3">
            <p className="text-sm font-medium text-gray-800">{h.team_name ?? 'Sin equipo'}</p>
            <p className="text-xs text-gray-500">
              {h.start_date ? `Desde ${h.start_date}` : 'Desde siempre'}
              {' — '}
              {h.end_date ? `hasta ${h.end_date}` : 'actualidad'}
            </p>
          </div>
        ))}
        {history.length === 0 && (
          <p className="text-center text-gray-400 py-6">Sin historial de equipos</p>
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Run the panel test to verify it passes**

Run: `cd frontend && npx vitest run src/components/PlayerTeamHistoryPanel.test.tsx`
Expected: PASS

- [ ] **Step 5: Write the failing test for the "Equipo" tab in `PlayerDetailPage`**

In `frontend/src/pages/PlayerDetailPage.test.tsx`, add a mock for the new panel right after the existing `PlayerEvaluationsPanel` mock:

```typescript
vi.mock('../components/PlayerTeamHistoryPanel', () => ({
  PlayerTeamHistoryPanel: () => <div>panel-equipo</div>,
}))
```

Then append a new test inside the existing `describe('PlayerDetailPage', ...)` block:

```typescript
  it('cambia a la pestaña de Equipo al pulsarla', async () => {
    renderPage()
    await screen.findByText('Carlos García')
    fireEvent.click(screen.getByText('Equipo'))
    await waitFor(() => expect(screen.getByText('panel-equipo')).toBeInTheDocument())
  })
```

- [ ] **Step 6: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/pages/PlayerDetailPage.test.tsx`
Expected: FAIL — no "Equipo" tab exists yet

- [ ] **Step 7: Wire the tab into `PlayerDetailPage.tsx`**

In `frontend/src/pages/PlayerDetailPage.tsx`:

1. Add the import, right after the `PlayerStatsPanel` import:
   ```typescript
   import { PlayerTeamHistoryPanel } from '../components/PlayerTeamHistoryPanel'
   import { useAuthStore } from '../store/auth'
   ```
2. Change the `Tab` type and `TABS` array to:
   ```typescript
   type Tab = 'datos' | 'equipo' | 'mediciones' | 'evaluaciones' | 'stats'

   const TABS: { id: Tab; label: string }[] = [
     { id: 'datos', label: 'Datos' },
     { id: 'equipo', label: 'Equipo' },
     { id: 'mediciones', label: 'Mediciones' },
     { id: 'evaluaciones', label: 'Evaluaciones' },
     { id: 'stats', label: 'Stats' },
   ]
   ```
3. Inside the `PlayerDetailPage` function, add right after `const [tab, setTab] = useState<Tab>('datos')`:
   ```typescript
   const isAdmin = useAuthStore((s) => s.isAdmin())
   ```
4. Add the tab content, right after the `{tab === 'datos' && ...}` block:
   ```tsx
   {tab === 'equipo' && (
     <PlayerTeamHistoryPanel
       playerId={pId}
       isAdmin={isAdmin}
       onTransferred={(newTeamId) => navigate(`/teams/${newTeamId}/players/${pId}`, { replace: true })}
     />
   )}
   ```

- [ ] **Step 8: Run tests to verify they pass**

Run: `cd frontend && npx vitest run src/pages/PlayerDetailPage.test.tsx src/components/PlayerTeamHistoryPanel.test.tsx`
Expected: PASS

- [ ] **Step 9: Commit**

```bash
git add frontend/src/components/PlayerTeamHistoryPanel.tsx frontend/src/components/PlayerTeamHistoryPanel.test.tsx frontend/src/pages/PlayerDetailPage.tsx frontend/src/pages/PlayerDetailPage.test.tsx
git commit -m "feat: add team history panel and Equipo tab to player detail page"
```

---

### Task 9: Wire routing and navigation

**Files:**
- Modify: `frontend/src/App.tsx`
- Modify: `frontend/src/components/BottomNav.tsx`
- Test: `frontend/src/components/BottomNav.test.tsx` (new file)

**Interfaces:**
- Consumes: `PlayersPage` (Task 6), `PlayerFormPage` (Task 7, already imported in `App.tsx`).

- [ ] **Step 1: Write the failing test for `BottomNav`**

Create `frontend/src/components/BottomNav.test.tsx`:

```typescript
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, it, expect, beforeEach } from 'vitest'
import { BottomNav } from './BottomNav'
import { useAuthStore } from '../store/auth'

function renderNav() {
  return render(
    <MemoryRouter>
      <BottomNav />
    </MemoryRouter>
  )
}

describe('BottomNav', () => {
  beforeEach(() => {
    useAuthStore.setState({ token: 'x', user: { id: 1, name: 'Coach', email: 'c@c.com', role: 'coach' } })
  })

  it('muestra el enlace a Jugadores para cualquier usuario', () => {
    renderNav()
    const link = screen.getByText('Jugadores').closest('a')
    expect(link).toHaveAttribute('href', '/players')
  })

  it('no muestra Config para un coach', () => {
    renderNav()
    expect(screen.queryByText('Config')).not.toBeInTheDocument()
  })
})
```

Note: check `frontend/src/store/auth.ts` for the exact shape `useAuthStore.setState` expects (the `user` object's fields and `isAdmin()`'s logic) and adjust the fixture above if it differs — the goal is just a logged-in, non-admin user.

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/components/BottomNav.test.tsx`
Expected: FAIL — no element with text "Jugadores"

- [ ] **Step 3: Add the nav item**

In `frontend/src/components/BottomNav.tsx`, replace the `navItems` array with:

```typescript
const navItems = [
  { to: '/', label: 'Inicio', icon: '🏠', exact: true },
  { to: '/teams', label: 'Equipos', icon: '👥', exact: false },
  { to: '/training', label: 'Entrenos', icon: '📋', exact: false },
  { to: '/matches', label: 'Partidos', icon: '🏆', exact: false },
  { to: '/players', label: 'Jugadores', icon: '🎯', exact: false },
  { to: '/stats', label: 'Stats', icon: '📊', exact: false },
]
```

- [ ] **Step 4: Add the routes to `App.tsx`**

In `frontend/src/App.tsx`, add the import right after the `PlayerDetailPage` import:

```typescript
import { PlayersPage } from './pages/PlayersPage'
```

Add the routes, right after `<Route path="/teams/:teamId/players/:playerId/edit" element={<PlayerFormPage />} />`:

```tsx
                  <Route path="/players" element={<PlayersPage />} />
                  <Route path="/players/new" element={<PlayerFormPage />} />
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd frontend && npx vitest run src/components/BottomNav.test.tsx`
Expected: PASS

Then run the full frontend suite: `cd frontend && npx vitest run`
Expected: PASS — all tests, old and new

- [ ] **Step 6: Type-check the whole frontend**

Run: `cd frontend && npx tsc --noEmit`
Expected: no errors

- [ ] **Step 7: Commit**

```bash
git add frontend/src/App.tsx frontend/src/components/BottomNav.tsx frontend/src/components/BottomNav.test.tsx
git commit -m "feat: wire players section into navigation and routing"
```

---

### Task 10: Full-suite verification

**Files:** none (verification only)

- [ ] **Step 1: Run the full backend suite**

Run: `cd backend && source .venv/bin/activate && python -m pytest tests/ -v`
Expected: PASS — all tests, old and new (93 before this plan; should be 93 + the tests added in Tasks 1-4)

- [ ] **Step 2: Run the full frontend suite**

Run: `cd frontend && npx vitest run`
Expected: PASS — all tests, old and new (126 before this plan; should be 126 + the tests added in Tasks 6-9)

- [ ] **Step 3: Type-check and lint the frontend**

Run: `cd frontend && npx tsc --noEmit && npx eslint src`
Expected: no new errors (compare the file list in eslint's output against the files this plan touched — any pre-existing errors in untouched files are out of scope)

- [ ] **Step 4: Manual smoke test**

Start both servers (`cd backend && source .venv/bin/activate && uvicorn app.main:app --reload` and `cd frontend && npm run dev`), log in as admin, and confirm:
- The "Jugadores" icon appears in the bottom nav, between "Partidos" and "Stats".
- Tapping it shows every active player across every team, with working name/team/category filters.
- "+ Nuevo jugador" shows a team selector, creates the player, and lands back on `/players`.
- Opening a player's ficha shows a new "Equipo" tab with their current team and (for a brand-new player) a single history entry with no dates.
- As admin, "Cambiar de equipo" lets you pick a different team; after confirming, the ficha's URL and header update to the new team, and the "Equipo" tab now shows two entries (old team with an end date, new team with none).
- Log in as a coach: the "Equipo" tab shows the same history read-only, with no "Cambiar de equipo" button.

No commit for this task — verification only.
