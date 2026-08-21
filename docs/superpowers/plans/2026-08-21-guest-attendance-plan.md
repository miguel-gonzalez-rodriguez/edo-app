# Asistencia con jugadores invitados Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Allow a coach to add a player from any other team as a guest to a training session's attendance list, and have that attendance count toward the player's total training-sessions figure everywhere it's shown.

**Architecture:** The data model already allows `PlayerTrainingAttendance.player_id` to point to a player outside the session's team (no FK-level restriction) — this plan adds the missing endpoints, permission-appropriate cross-team lookup, and frontend UI to actually use that flexibility, plus fixes a pre-existing bug where attendance rows show "Jugador #N" instead of the real name.

**Tech Stack:** FastAPI, SQLAlchemy, pytest (backend) — React, TypeScript, Vitest, React Testing Library (frontend).

**Spec:** `docs/superpowers/specs/2026-08-21-guest-attendance-design.md`

## Global Constraints

- Guest search covers every active player on every active team in the club (single-tenant app — no club-scoping needed).
- Adding/removing a guest checks permission on the **session's team** (`_check_team_access`), not the guest's own team.
- The player's attendance-summary endpoint checks permission on the **player's own team** (admin, or coach of that team) — same rule already used to view a player's ficha.
- The training-count shown on a player's ficha is a single combined number (own team + guest elsewhere), not broken down.
- Adding/removing a guest requires connectivity — no offline queueing for these two actions (the existing offline queue for saving present/absent by batch is untouched).
- `TeamStatsPage` is out of scope — it keeps computing team-level attendance % from the team's own roster only.
- No schema/migration changes — `player_team_id`/`player_name`/`player_number` are derived via existing relationships, not stored columns.

---

### Task 1: `AttendanceRead` gains player name, number, and team id

**Files:**
- Modify: `backend/app/models/training.py`
- Modify: `backend/app/schemas/training.py`
- Test: `backend/tests/test_training.py`

**Interfaces:**
- Produces: `PlayerTrainingAttendance.player_name` / `.player_number` / `.player_team_id` (read-only Python properties delegating to `self.player`). `AttendanceRead` schema gains `player_name: str`, `player_number: int`, `player_team_id: int`, populated automatically via `from_attributes` in the existing `get_attendance`/`save_attendance` endpoints — no router code changes needed for this task.

- [ ] **Step 1: Write the failing test**

Append to `backend/tests/test_training.py`:

```python
def test_attendance_includes_player_name_number_and_team(client, admin_token, session, team, players):
    resp = client.get(
        f"/teams/{team.id}/sessions/{session.id}/attendance",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    body = resp.json()
    by_id = {r["player_id"]: r for r in body}
    assert by_id[players[0].id]["player_name"] == "Jugador 1"
    assert by_id[players[0].id]["player_number"] == 4
    assert by_id[players[0].id]["player_team_id"] == team.id
    assert by_id[players[1].id]["player_name"] == "Jugador 2"
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && source .venv/bin/activate && python -m pytest tests/test_training.py -k player_name_number_and_team -v`
Expected: FAIL — `KeyError: 'player_name'` (field doesn't exist on the response yet)

- [ ] **Step 3: Add the computed properties to the model**

In `backend/app/models/training.py`, inside the `PlayerTrainingAttendance` class, add after the `player: Mapped["Player"] = relationship()` line:

```python
    @property
    def player_name(self) -> str:
        return self.player.name

    @property
    def player_number(self) -> int:
        return self.player.number

    @property
    def player_team_id(self) -> int:
        return self.player.team_id
```

- [ ] **Step 4: Extend the schema**

In `backend/app/schemas/training.py`, replace `AttendanceRead` with:

```python
class AttendanceRead(BaseModel):
    id: int
    player_id: int
    present: bool
    notes: Optional[str] = None
    player_name: str
    player_number: int
    player_team_id: int

    model_config = {"from_attributes": True}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd backend && source .venv/bin/activate && python -m pytest tests/test_training.py -v`
Expected: PASS — all tests in the file, including the new one

- [ ] **Step 6: Commit**

```bash
git add backend/app/models/training.py backend/app/schemas/training.py backend/tests/test_training.py
git commit -m "feat: include player name, number and team id in attendance records"
```

---

### Task 2: Add/remove a guest player's attendance for a session

**Files:**
- Modify: `backend/app/routers/training.py`
- Test: `backend/tests/test_training.py`

**Interfaces:**
- Consumes: `AttendanceRead` (Task 1), `_check_team_access`, `_get_session_or_404` (already in `training.py`).
- Produces: `POST /teams/{team_id}/sessions/{session_id}/attendance/{player_id}` (idempotent add, returns `List[AttendanceRead]`) and `DELETE /teams/{team_id}/sessions/{session_id}/attendance/{player_id}` (204, 404 if no record).

- [ ] **Step 1: Write the failing tests**

Append to `backend/tests/test_training.py`:

```python
@pytest.fixture
def other_team(db):
    t = Team(name="Infantil 2012", category="infantil", gender=TeamGender.masculino, season="2024-25")
    db.add(t)
    db.commit()
    db.refresh(t)
    return t


@pytest.fixture
def guest_player(db, other_team):
    p = Player(name="Invitado", number=99, team_id=other_team.id)
    db.add(p)
    db.commit()
    db.refresh(p)
    return p


def test_add_guest_attendance(client, admin_token, session, team, guest_player):
    resp = client.post(
        f"/teams/{team.id}/sessions/{session.id}/attendance/{guest_player.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    guest_record = next(r for r in resp.json() if r["player_id"] == guest_player.id)
    assert guest_record["present"] is False
    assert guest_record["player_team_id"] == guest_player.team_id
    assert guest_record["player_team_id"] != team.id


def test_add_guest_attendance_is_idempotent(client, admin_token, session, team, guest_player):
    client.post(
        f"/teams/{team.id}/sessions/{session.id}/attendance/{guest_player.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    resp = client.post(
        f"/teams/{team.id}/sessions/{session.id}/attendance/{guest_player.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    guest_records = [r for r in resp.json() if r["player_id"] == guest_player.id]
    assert len(guest_records) == 1


def test_add_guest_attendance_player_not_found(client, admin_token, session, team):
    resp = client.post(
        f"/teams/{team.id}/sessions/{session.id}/attendance/999999",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 404


def test_remove_guest_attendance(client, admin_token, session, team, guest_player, db):
    from app.models.training import PlayerTrainingAttendance
    client.post(
        f"/teams/{team.id}/sessions/{session.id}/attendance/{guest_player.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    resp = client.delete(
        f"/teams/{team.id}/sessions/{session.id}/attendance/{guest_player.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 204
    db.expire_all()
    remaining = (
        db.query(PlayerTrainingAttendance)
        .filter(
            PlayerTrainingAttendance.session_id == session.id,
            PlayerTrainingAttendance.player_id == guest_player.id,
        )
        .all()
    )
    assert remaining == []


def test_remove_attendance_not_found(client, admin_token, session, team):
    resp = client.delete(
        f"/teams/{team.id}/sessions/{session.id}/attendance/999999",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 404


def test_coach_cannot_add_guest_to_unassigned_team_session(client, coach_token, session, team, guest_player):
    resp = client.post(
        f"/teams/{team.id}/sessions/{session.id}/attendance/{guest_player.id}",
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 403
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && source .venv/bin/activate && python -m pytest tests/test_training.py -k guest -v`
Expected: FAIL — 404 Not Found (routes don't exist yet)

- [ ] **Step 3: Add the endpoints**

In `backend/app/routers/training.py`, append at the end of the file:

```python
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
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && source .venv/bin/activate && python -m pytest tests/test_training.py -v`
Expected: PASS — all tests in the file

- [ ] **Step 5: Commit**

```bash
git add backend/app/routers/training.py backend/tests/test_training.py
git commit -m "feat: allow adding/removing guest players in session attendance"
```

---

### Task 3: Cross-team player search and attendance-summary endpoints

**Files:**
- Create: `backend/app/routers/players_lookup.py`
- Modify: `backend/app/schemas/player.py`
- Modify: `backend/app/main.py`
- Test: `backend/tests/test_players_lookup.py`

**Interfaces:**
- Produces: `PlayerSearchResult` and `PlayerAttendanceSummary` schemas (in `schemas/player.py`). Endpoints `GET /players/search?q=...` (`List[PlayerSearchResult]`) and `GET /players/{player_id}/attendance-summary` (`PlayerAttendanceSummary`), mounted with prefix `/players` — separate from the existing team-nested `routers/players.py` (different URL shape, no collision).

- [ ] **Step 1: Write the failing tests**

Create `backend/tests/test_players_lookup.py`:

```python
import datetime
import pytest
from app.models.team import Team, TeamGender
from app.models.player import Player
from app.models.training import TrainingSession, PlayerTrainingAttendance


@pytest.fixture
def team_a(db):
    t = Team(name="Cadete A", category="cadete", gender=TeamGender.masculino, season="2024-25")
    db.add(t)
    db.commit()
    db.refresh(t)
    return t


@pytest.fixture
def team_b(db):
    t = Team(name="Infantil B", category="infantil", gender=TeamGender.femenino, season="2024-25")
    db.add(t)
    db.commit()
    db.refresh(t)
    return t


@pytest.fixture
def player_a(db, team_a):
    p = Player(name="Ana Ruiz", number=5, team_id=team_a.id)
    db.add(p)
    db.commit()
    db.refresh(p)
    return p


@pytest.fixture
def player_b(db, team_b):
    p = Player(name="Ana López", number=8, team_id=team_b.id)
    db.add(p)
    db.commit()
    db.refresh(p)
    return p


def test_search_players_across_teams(client, admin_token, player_a, player_b):
    resp = client.get(
        "/players/search?q=Ana",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    names = {r["name"] for r in resp.json()}
    assert names == {"Ana Ruiz", "Ana López"}
    team_names = {r["team_name"] for r in resp.json()}
    assert team_names == {"Cadete A", "Infantil B"}


def test_search_players_filters_by_query(client, admin_token, player_a, player_b):
    resp = client.get(
        "/players/search?q=Ruiz",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert len(resp.json()) == 1
    assert resp.json()[0]["name"] == "Ana Ruiz"


def test_search_players_empty_query_returns_empty(client, admin_token, player_a):
    resp = client.get(
        "/players/search",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert resp.json() == []


def test_search_players_excludes_inactive_team(client, admin_token, db, player_a, team_b, player_b):
    team_b.is_active = False
    db.commit()
    resp = client.get(
        "/players/search?q=Ana",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    names = {r["name"] for r in resp.json()}
    assert names == {"Ana Ruiz"}


def test_coach_can_search_players_of_unassigned_team(client, coach_token, player_a):
    resp = client.get(
        "/players/search?q=Ana",
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 200
    assert len(resp.json()) == 1


def test_attendance_summary_aggregates_across_teams(client, admin_token, db, player_a, team_a, team_b):
    session_a = TrainingSession(team_id=team_a.id, date=datetime.date(2024, 10, 1))
    session_b = TrainingSession(team_id=team_b.id, date=datetime.date(2024, 10, 2))
    db.add_all([session_a, session_b])
    db.commit()
    db.refresh(session_a)
    db.refresh(session_b)
    db.add_all([
        PlayerTrainingAttendance(session_id=session_a.id, player_id=player_a.id, present=True),
        PlayerTrainingAttendance(session_id=session_b.id, player_id=player_a.id, present=False),
    ])
    db.commit()

    resp = client.get(
        f"/players/{player_a.id}/attendance-summary",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert resp.json() == {"attended": 1, "total": 2}


def test_attendance_summary_player_not_found(client, admin_token):
    resp = client.get(
        "/players/999999/attendance-summary",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 404


def test_coach_cannot_view_attendance_summary_of_unassigned_player(client, coach_token, player_a):
    resp = client.get(
        f"/players/{player_a.id}/attendance-summary",
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 403
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && source .venv/bin/activate && python -m pytest tests/test_players_lookup.py -v`
Expected: FAIL — 404 Not Found (routes don't exist yet; `players_lookup.py` doesn't exist)

- [ ] **Step 3: Add the schemas**

In `backend/app/schemas/player.py`, append at the end of the file:

```python
class PlayerSearchResult(BaseModel):
    id: int
    name: str
    number: int
    team_id: int
    team_name: str


class PlayerAttendanceSummary(BaseModel):
    attended: int
    total: int
```

- [ ] **Step 4: Create the router**

Create `backend/app/routers/players_lookup.py`:

```python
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
```

- [ ] **Step 5: Register the router**

In `backend/app/main.py`, change the import line from:

```python
from app.routers import auth, clubs, teams, players, concepts, exercises, training, matches
```

to:

```python
from app.routers import auth, clubs, teams, players, concepts, exercises, training, matches, players_lookup
```

Add, right after `app.include_router(matches.router)`:

```python
app.include_router(players_lookup.router)
```

- [ ] **Step 6: Run tests to verify they pass**

Run: `cd backend && source .venv/bin/activate && python -m pytest tests/test_players_lookup.py -v`
Expected: PASS — all tests in the file

Then run the full backend suite: `cd backend && source .venv/bin/activate && python -m pytest tests/ -v`
Expected: PASS — confirms nothing else broke (was 78 tests before this plan; should now be 78 + all tests added in Tasks 1-3)

- [ ] **Step 7: Commit**

```bash
git add backend/app/routers/players_lookup.py backend/app/schemas/player.py backend/app/main.py backend/tests/test_players_lookup.py
git commit -m "feat: add cross-team player search and attendance summary endpoints"
```

---

### Task 4: Frontend API client updates

**Files:**
- Modify: `frontend/src/api/training.ts`
- Modify: `frontend/src/api/players.ts`

**Interfaces:**
- Consumes: backend endpoints from Tasks 1-3.
- Produces: `AttendanceRecord` gains `player_name: string`, `player_number: number`, `player_team_id: number`. New functions `addGuestAttendance`, `removeAttendance` (in `api/training.ts`); `PlayerSearchResult`, `AttendanceSummary` types and `searchPlayers`, `getAttendanceSummary` functions (in `api/players.ts`) — all consumed by Tasks 5-7.

- [ ] **Step 1: Update `frontend/src/api/training.ts`**

Replace the `AttendanceRecord` interface with:

```typescript
export interface AttendanceRecord {
  id: number
  player_id: number
  present: boolean
  notes: string | null
  player_name: string
  player_number: number
  player_team_id: number
}
```

Append at the end of the file:

```typescript
export const addGuestAttendance = (teamId: number, sessionId: number, playerId: number) =>
  api.post<AttendanceRecord[]>(`/teams/${teamId}/sessions/${sessionId}/attendance/${playerId}`, {})

export const removeAttendance = (teamId: number, sessionId: number, playerId: number) =>
  api.delete<void>(`/teams/${teamId}/sessions/${sessionId}/attendance/${playerId}`)
```

- [ ] **Step 2: Update `frontend/src/api/players.ts`**

Append at the end of the file:

```typescript
export interface PlayerSearchResult {
  id: number
  name: string
  number: number
  team_id: number
  team_name: string
}

export interface AttendanceSummary {
  attended: number
  total: number
}

export const searchPlayers = (q: string) =>
  api.get<PlayerSearchResult[]>(`/players/search?q=${encodeURIComponent(q)}`)

export const getAttendanceSummary = (playerId: number) =>
  api.get<AttendanceSummary>(`/players/${playerId}/attendance-summary`)
```

- [ ] **Step 3: Type-check**

Run: `cd frontend && npx tsc --noEmit`
Expected: no errors (the new fields/functions are additive; any callers that used the old `AttendanceRecord` shape only read `player_id`/`present`, which are unchanged)

- [ ] **Step 4: Commit**

```bash
git add frontend/src/api/training.ts frontend/src/api/players.ts
git commit -m "feat: add guest attendance and player search API client functions"
```

---

### Task 5: `GuestPlayerSearch` component

**Files:**
- Create: `frontend/src/components/GuestPlayerSearch.tsx`
- Test: `frontend/src/components/GuestPlayerSearch.test.tsx`

**Interfaces:**
- Consumes: `searchPlayers`, `type PlayerSearchResult` from `api/players.ts` (Task 4).
- Produces: `GuestPlayerSearch({ onSelect, excludeIds }: { onSelect: (player: PlayerSearchResult) => void; excludeIds?: number[] })`, a self-contained debounced search box, used by `AttendancePage` (Task 6).

- [ ] **Step 1: Write the failing test**

Create `frontend/src/components/GuestPlayerSearch.test.tsx`:

```typescript
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest'
import { GuestPlayerSearch } from './GuestPlayerSearch'
import * as playersApi from '../api/players'

vi.mock('../api/players')

const results = [
  { id: 10, name: 'Ana Ruiz', number: 5, team_id: 2, team_name: 'Infantil 2012' },
  { id: 11, name: 'Ana López', number: 8, team_id: 3, team_name: 'Junior' },
]

describe('GuestPlayerSearch', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('busca tras un debounce cuando hay al menos 2 caracteres', async () => {
    vi.mocked(playersApi.searchPlayers).mockResolvedValue(results)
    render(<GuestPlayerSearch onSelect={vi.fn()} />)
    fireEvent.change(screen.getByPlaceholderText('Buscar jugador por nombre…'), { target: { value: 'An' } })

    expect(playersApi.searchPlayers).not.toHaveBeenCalled()
    vi.advanceTimersByTime(300)

    await waitFor(() => expect(playersApi.searchPlayers).toHaveBeenCalledWith('An'))
    expect(await screen.findByRole('button', { name: /Ana Ruiz/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Ana López/ })).toBeInTheDocument()
  })

  it('no busca con menos de 2 caracteres', () => {
    render(<GuestPlayerSearch onSelect={vi.fn()} />)
    fireEvent.change(screen.getByPlaceholderText('Buscar jugador por nombre…'), { target: { value: 'A' } })
    vi.advanceTimersByTime(300)
    expect(playersApi.searchPlayers).not.toHaveBeenCalled()
  })

  it('llama a onSelect y limpia la búsqueda al elegir un resultado', async () => {
    vi.mocked(playersApi.searchPlayers).mockResolvedValue(results)
    const onSelect = vi.fn()
    render(<GuestPlayerSearch onSelect={onSelect} />)
    fireEvent.change(screen.getByPlaceholderText('Buscar jugador por nombre…'), { target: { value: 'Ana' } })
    vi.advanceTimersByTime(300)
    const option = await screen.findByRole('button', { name: /Ana Ruiz/ })

    fireEvent.click(option)
    expect(onSelect).toHaveBeenCalledWith(results[0])
  })

  it('excluye ids ya presentes en la lista', async () => {
    vi.mocked(playersApi.searchPlayers).mockResolvedValue(results)
    render(<GuestPlayerSearch onSelect={vi.fn()} excludeIds={[10]} />)
    fireEvent.change(screen.getByPlaceholderText('Buscar jugador por nombre…'), { target: { value: 'Ana' } })
    vi.advanceTimersByTime(300)
    await screen.findByRole('button', { name: /Ana López/ })
    expect(screen.queryByRole('button', { name: /Ana Ruiz/ })).not.toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/components/GuestPlayerSearch.test.tsx`
Expected: FAIL — cannot find module `./GuestPlayerSearch`

- [ ] **Step 3: Implement the component**

Create `frontend/src/components/GuestPlayerSearch.tsx`:

```tsx
import { useEffect, useState } from 'react'
import { searchPlayers, type PlayerSearchResult } from '../api/players'

interface Props {
  onSelect: (player: PlayerSearchResult) => void
  excludeIds?: number[]
}

export function GuestPlayerSearch({ onSelect, excludeIds = [] }: Props) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<PlayerSearchResult[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([])
      return
    }
    setLoading(true)
    const handle = setTimeout(() => {
      searchPlayers(query.trim())
        .then((players) => setResults(players.filter((p) => !excludeIds.includes(p.id))))
        .finally(() => setLoading(false))
    }, 300)
    return () => clearTimeout(handle)
  }, [query, excludeIds])

  return (
    <div className="space-y-2">
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Buscar jugador por nombre…"
        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
      />
      {loading && <p className="text-xs text-gray-400">Buscando…</p>}
      {results.length > 0 && (
        <div className="space-y-1">
          {results.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => { onSelect(p); setQuery(''); setResults([]) }}
              className="w-full text-left bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm hover:bg-gray-50"
            >
              {p.name} <span className="text-gray-400">({p.team_name})</span>
            </button>
          ))}
        </div>
      )}
      {!loading && query.trim().length >= 2 && results.length === 0 && (
        <p className="text-xs text-gray-400">Sin resultados</p>
      )}
    </div>
  )
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/components/GuestPlayerSearch.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/GuestPlayerSearch.tsx frontend/src/components/GuestPlayerSearch.test.tsx
git commit -m "feat: add guest player search component"
```

---

### Task 6: `AttendancePage` — team/guest sections, real names, add/remove guest

**Files:**
- Modify: `frontend/src/pages/AttendancePage.tsx`
- Test: `frontend/src/pages/AttendancePage.test.tsx` (new file)

**Interfaces:**
- Consumes: `getAttendance`, `saveAttendance`, `addGuestAttendance`, `removeAttendance`, `type AttendanceRecord` from `api/training.ts` (Task 4); `type PlayerSearchResult` from `api/players.ts` (Task 4); `GuestPlayerSearch` from `components/GuestPlayerSearch.tsx` (Task 5).

- [ ] **Step 1: Write the failing tests**

Create `frontend/src/pages/AttendancePage.test.tsx`:

```typescript
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { AttendancePage } from './AttendancePage'
import * as trainingApi from '../api/training'
import * as playersApi from '../api/players'

vi.mock('../api/training')
vi.mock('../api/players')
vi.mock('react-router-dom', async () => ({
  ...(await vi.importActual('react-router-dom')),
  useNavigate: () => vi.fn(),
}))

const teamRecord = {
  id: 1, player_id: 10, present: false, notes: null,
  player_name: 'Carlos García', player_number: 7, player_team_id: 1,
}
const guestRecord = {
  id: 2, player_id: 20, present: false, notes: null,
  player_name: 'Juan Pérez', player_number: 9, player_team_id: 2,
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/training/sessions/5/attendance?team=1']}>
      <Routes>
        <Route path="/training/sessions/:sessionId/attendance" element={<AttendancePage />} />
      </Routes>
    </MemoryRouter>
  )
}

describe('AttendancePage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    Object.defineProperty(navigator, 'onLine', { value: true, writable: true })
  })

  it('separa jugadores del equipo e invitados en dos secciones', async () => {
    vi.mocked(trainingApi.getAttendance).mockResolvedValue([teamRecord, guestRecord])
    renderPage()
    await screen.findByText('Carlos García')
    expect(screen.getByText('Jugadores del equipo')).toBeInTheDocument()
    expect(screen.getByText('Invitados')).toBeInTheDocument()
    expect(screen.getByText('Juan Pérez')).toBeInTheDocument()
  })

  it('no muestra la sección de invitados si no hay ninguno', async () => {
    vi.mocked(trainingApi.getAttendance).mockResolvedValue([teamRecord])
    renderPage()
    await screen.findByText('Carlos García')
    expect(screen.queryByText('Invitados')).not.toBeInTheDocument()
  })

  it('muestra el botón de quitar solo en filas de invitados', async () => {
    vi.mocked(trainingApi.getAttendance).mockResolvedValue([teamRecord, guestRecord])
    renderPage()
    await screen.findByText('Carlos García')
    expect(screen.getByLabelText('Quitar a Juan Pérez')).toBeInTheDocument()
    expect(screen.queryByLabelText('Quitar a Carlos García')).not.toBeInTheDocument()
  })

  it('añade un invitado seleccionado en el buscador', async () => {
    vi.mocked(trainingApi.getAttendance).mockResolvedValue([teamRecord])
    vi.mocked(playersApi.searchPlayers).mockResolvedValue([
      { id: 20, name: 'Juan Pérez', number: 9, team_id: 2, team_name: 'Infantil 2012' },
    ])
    vi.mocked(trainingApi.addGuestAttendance).mockResolvedValue([teamRecord, guestRecord])

    renderPage()
    await screen.findByText('Carlos García')
    fireEvent.click(screen.getByText('+ Añadir invitado'))
    fireEvent.change(screen.getByPlaceholderText('Buscar jugador por nombre…'), { target: { value: 'Juan' } })

    const option = await screen.findByRole('button', { name: /Juan Pérez/ })
    fireEvent.click(option)

    await waitFor(() => {
      expect(trainingApi.addGuestAttendance).toHaveBeenCalledWith(1, 5, 20)
    })
    expect(await screen.findByText('Invitados')).toBeInTheDocument()
  })

  it('quita a un invitado de la lista', async () => {
    vi.mocked(trainingApi.getAttendance).mockResolvedValue([teamRecord, guestRecord])
    vi.mocked(trainingApi.removeAttendance).mockResolvedValue(undefined)

    renderPage()
    await screen.findByText('Juan Pérez')
    fireEvent.click(screen.getByLabelText('Quitar a Juan Pérez'))

    await waitFor(() => {
      expect(trainingApi.removeAttendance).toHaveBeenCalledWith(1, 5, 20)
    })
    await waitFor(() => expect(screen.queryByText('Juan Pérez')).not.toBeInTheDocument())
  })

  it('deshabilita "Añadir invitado" sin conexión', async () => {
    Object.defineProperty(navigator, 'onLine', { value: false, writable: true })
    vi.mocked(trainingApi.getAttendance).mockResolvedValue([teamRecord])
    renderPage()
    await screen.findByText('Carlos García')
    expect(screen.getByText('+ Añadir invitado')).toBeDisabled()
  })

  it('marca presente/ausente al tocar la fila', async () => {
    vi.mocked(trainingApi.getAttendance).mockResolvedValue([teamRecord])
    renderPage()
    await screen.findByText('Carlos García')
    fireEvent.click(screen.getByText('Carlos García'))
    expect(screen.getByText('1 / 1 presentes')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd frontend && npx vitest run src/pages/AttendancePage.test.tsx`
Expected: FAIL — sections/labels don't exist yet in the current implementation

- [ ] **Step 3: Rewrite `AttendancePage.tsx`**

Replace the full contents of `frontend/src/pages/AttendancePage.tsx` with:

```tsx
import { useEffect, useState } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import {
  getAttendance, saveAttendance, addGuestAttendance, removeAttendance,
  type AttendanceRecord,
} from '../api/training'
import type { PlayerSearchResult } from '../api/players'
import { GuestPlayerSearch } from '../components/GuestPlayerSearch'
import { useOfflineStore } from '../store/offline'

export function AttendancePage() {
  const { sessionId } = useParams<{ sessionId: string }>()
  const [searchParams] = useSearchParams()
  const teamId = Number(searchParams.get('team'))
  const navigate = useNavigate()

  const [records, setRecords] = useState<AttendanceRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [showSearch, setShowSearch] = useState(false)
  const [addingGuest, setAddingGuest] = useState(false)
  const { queue } = useOfflineStore()

  useEffect(() => {
    getAttendance(teamId, Number(sessionId))
      .then(setRecords)
      .finally(() => setLoading(false))
  }, [teamId, sessionId])

  function toggle(playerId: number) {
    setRecords((prev) =>
      prev.map((r) => (r.player_id === playerId ? { ...r, present: !r.present } : r))
    )
  }

  async function handleAddGuest(player: PlayerSearchResult) {
    setAddingGuest(true)
    try {
      const updated = await addGuestAttendance(teamId, Number(sessionId), player.id)
      setRecords(updated)
      setShowSearch(false)
    } finally {
      setAddingGuest(false)
    }
  }

  async function handleRemoveGuest(playerId: number) {
    await removeAttendance(teamId, Number(sessionId), playerId)
    setRecords((prev) => prev.filter((r) => r.player_id !== playerId))
  }

  async function handleSave() {
    setSaving(true)
    const data = records.map((r) => ({ player_id: r.player_id, present: r.present }))

    if (!navigator.onLine) {
      queue({ teamId, sessionId: Number(sessionId), records: data })
      setSaving(false)
      navigate(-1)
      return
    }

    try {
      await saveAttendance(teamId, Number(sessionId), data)
      navigate(-1)
    } catch {
      alert('Error al guardar. Inténtalo de nuevo.')
    } finally {
      setSaving(false)
    }
  }

  const teamRecords = records.filter((r) => r.player_team_id === teamId)
  const guestRecords = records.filter((r) => r.player_team_id !== teamId)
  const presentCount = records.filter((r) => r.present).length
  const isOnline = navigator.onLine

  function renderRow(r: AttendanceRecord, isGuest: boolean) {
    return (
      <div
        key={r.player_id}
        className={`w-full rounded-xl p-4 flex items-center gap-3 border-2 transition-colors ${
          r.present ? 'bg-green-50 border-green-400' : 'bg-white border-gray-200'
        }`}
      >
        <button onClick={() => toggle(r.player_id)} className="flex items-center gap-3 flex-1 text-left">
          <div className={`w-8 h-8 rounded-full flex items-center justify-center text-lg flex-shrink-0 ${
            r.present ? 'bg-green-500 text-white' : 'bg-gray-200 text-gray-400'
          }`}>
            {r.present ? '✓' : '○'}
          </div>
          <span className={`font-medium text-base ${r.present ? 'text-green-800' : 'text-gray-600'}`}>
            {r.player_name}
          </span>
        </button>
        {isGuest && (
          <button
            onClick={() => handleRemoveGuest(r.player_id)}
            aria-label={`Quitar a ${r.player_name}`}
            className="text-red-400 text-sm px-2 py-1"
          >
            ✕
          </button>
        )}
      </div>
    )
  }

  if (loading) return <div className="p-4 text-center text-gray-400">Cargando...</div>

  return (
    <div className="p-4">
      <div className="flex items-center gap-3 mb-4">
        <button onClick={() => navigate(-1)} className="text-blue-600 text-lg">←</button>
        <div>
          <h1 className="text-xl font-bold text-gray-900">Asistencia</h1>
          <p className="text-sm text-gray-500">
            {presentCount} / {records.length} presentes
          </p>
        </div>
      </div>

      {!isOnline && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-3 mb-4 text-sm text-yellow-800">
          ⚡ Sin conexión — la lista se guardará al reconectar
        </div>
      )}

      <div className="space-y-2 mb-4">
        <h2 className="text-sm font-semibold text-gray-700">Jugadores del equipo</h2>
        {teamRecords.map((r) => renderRow(r, false))}
        {teamRecords.length === 0 && (
          <p className="text-center text-gray-400 py-8">No hay jugadores activos en este equipo</p>
        )}
      </div>

      {guestRecords.length > 0 && (
        <div className="space-y-2 mb-4">
          <h2 className="text-sm font-semibold text-gray-700">Invitados</h2>
          {guestRecords.map((r) => renderRow(r, true))}
        </div>
      )}

      <div className="mb-6">
        {showSearch ? (
          <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 space-y-2">
            <GuestPlayerSearch
              onSelect={handleAddGuest}
              excludeIds={records.map((r) => r.player_id)}
            />
            <button onClick={() => setShowSearch(false)} className="text-sm text-gray-500">
              Cancelar
            </button>
            {addingGuest && <p className="text-xs text-gray-400">Añadiendo…</p>}
          </div>
        ) : (
          <button
            onClick={() => setShowSearch(true)}
            disabled={!isOnline}
            className="w-full border-2 border-dashed border-gray-300 text-gray-500 rounded-xl py-3 text-sm font-medium disabled:opacity-50"
          >
            + Añadir invitado
          </button>
        )}
      </div>

      <button
        onClick={handleSave}
        disabled={saving || records.length === 0}
        className="w-full bg-blue-600 text-white rounded-lg py-3 font-semibold text-base disabled:opacity-50"
      >
        {saving ? 'Guardando...' : 'Guardar lista'}
      </button>
    </div>
  )
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd frontend && npx vitest run src/pages/AttendancePage.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/AttendancePage.tsx frontend/src/pages/AttendancePage.test.tsx
git commit -m "feat: show real names and support guest players in attendance page"
```

---

### Task 7: Player ficha's training-attendance figure uses the cross-team summary

**Files:**
- Modify: `frontend/src/components/PlayerStatsPanel.tsx`
- Modify: `frontend/src/pages/PlayerStatsPage.test.tsx`

**Interfaces:**
- Consumes: `getAttendanceSummary`, `type AttendanceSummary` from `api/players.ts` (Task 4).

- [ ] **Step 1: Update the existing test file for the new data source**

Replace the full contents of `frontend/src/pages/PlayerStatsPage.test.tsx` with:

```typescript
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { PlayerStatsPage } from './PlayerStatsPage'
import * as statsHook from '../hooks/useTeamStats'
import * as playersApi from '../api/players'

vi.mock('../hooks/useTeamStats')
vi.mock('../api/players')
vi.mock('../components/ShotHeatmap', () => ({
  ShotHeatmap: () => <div data-testid="shot-heatmap" />,
}))
vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: any) => <div>{children}</div>,
  LineChart:           ({ children }: any) => <div data-testid="line-chart">{children}</div>,
  Line:      () => null,
  XAxis:     () => null,
  YAxis:     () => null,
  Tooltip:   () => null,
}))
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom')
  return { ...actual, useNavigate: () => vi.fn() }
})

const mockPlayer = {
  id: 1, name: 'García', number: 5, position: null,
  birthdate: null, photo_url: null, is_active: true, team_id: 1,
}

const DATE = '2026-05-01'

const mockMatchWithStats = {
  id: 1, team_id: 1, opponent: 'CB A', date: DATE, location: null,
  score_us: 72, score_them: 68, notes: null,
  stats: [{
    player_id: 1, player_name: 'García', points: 20,
    fg_made: 8, fg_attempted: 14, three_made: 2, three_attempted: 5,
    ft_made: 2, ft_attempted: 2, rebounds: 5, assists: 3,
    steals: 1, turnovers: 2, blocks: 0, fouls: 3,
  }],
  shot_attempts: [],
  events: [],
}

const mockAggregated: statsHook.AggregatedPlayerStats = {
  player_id: 1, player_name: 'García', gamesPlayed: 3,
  ptsPerGame: 18.0, rebPerGame: 6.0, astPerGame: 3.0,
  stlPerGame: 1.5, blkPerGame: 0.5, tovPerGame: 2.0,
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(statsHook.useTeamStats).mockReturnValue({
    loading: false,
    players: [mockPlayer],
    matches: [mockMatchWithStats],
    sessions: [],
    attendanceByPlayer: new Map(),
    statsByPlayer: new Map([[1, mockAggregated]]),
    shotsByPlayer: new Map([[1, []]]),
    teamTotals: { gamesPlayed: 3, wins: 2, losses: 1, ptsForPerGame: 68, ptsAgainstPerGame: 62, attendancePct: 80 },
    error: null,
  })
  vi.mocked(playersApi.getAttendanceSummary).mockResolvedValue({ attended: 12, total: 15 })
})

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/stats/teams/1/players/1']}>
      <Routes>
        <Route path="/stats/teams/:teamId/players/:playerId" element={<PlayerStatsPage />} />
      </Routes>
    </MemoryRouter>
  )
}

describe('PlayerStatsPage', () => {
  it('muestra nombre y dorsal del jugador', () => {
    renderPage()
    expect(screen.getByText(/García/)).toBeInTheDocument()
    expect(screen.getByText(/#5/)).toBeInTheDocument()
  })

  it('muestra asistencia correcta desde el resumen cruzado de equipos', async () => {
    renderPage()
    expect(await screen.findByText(/12 \/ 15/)).toBeInTheDocument()
    expect(screen.getByText(/80%/)).toBeInTheDocument()
    expect(playersApi.getAttendanceSummary).toHaveBeenCalledWith(1)
  })

  it('muestra stats medias', () => {
    renderPage()
    expect(screen.getByText('18.0')).toBeInTheDocument() // pts/P
    expect(screen.getByText('6.0')).toBeInTheDocument()  // reb/P
    expect(screen.getByText('3.0')).toBeInTheDocument()  // ast/P
  })

  it('renderiza el heatmap', () => {
    renderPage()
    expect(screen.getByTestId('shot-heatmap')).toBeInTheDocument()
  })

  it('renderiza el gráfico de evolución', () => {
    renderPage()
    expect(screen.getByTestId('line-chart')).toBeInTheDocument()
  })

  it('muestra 0 / 0 cuando no hay entrenos ni partidos', async () => {
    vi.mocked(statsHook.useTeamStats).mockReturnValue({
      loading: false,
      players: [mockPlayer],
      matches: [],
      sessions: [],
      attendanceByPlayer: new Map(),
      statsByPlayer: new Map(),
      shotsByPlayer: new Map(),
      teamTotals: { gamesPlayed: 0, wins: 0, losses: 0, ptsForPerGame: 0, ptsAgainstPerGame: 0, attendancePct: 0 },
      error: null,
    })
    vi.mocked(playersApi.getAttendanceSummary).mockResolvedValue({ attended: 0, total: 0 })
    renderPage()
    expect(await screen.findByText('0 / 0')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/pages/PlayerStatsPage.test.tsx`
Expected: FAIL — `playersApi.getAttendanceSummary` is not mocked/called by the component yet, so the "asistencia" assertion never resolves (times out) or shows the old `attendanceByPlayer`-derived value instead

- [ ] **Step 3: Update `PlayerStatsPanel.tsx`**

Replace the full contents of `frontend/src/components/PlayerStatsPanel.tsx` with:

```tsx
import { useEffect, useState } from 'react'
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip } from 'recharts'
import { useTeamStats } from '../hooks/useTeamStats'
import { getAttendanceSummary, type AttendanceSummary } from '../api/players'
import { ShotHeatmap } from './ShotHeatmap'

interface Props {
  teamId: number
  playerId: number
}

const StatCard = ({ label, value }: { label: string; value: string }) => (
  <div className="bg-white rounded-xl border border-slate-200 p-3 text-center">
    <p className="text-xl font-bold text-slate-800">{value}</p>
    <p className="text-xs text-slate-400">{label}</p>
  </div>
)

export function PlayerStatsPanel({ teamId, playerId }: Props) {
  const { loading, players, matches, statsByPlayer, shotsByPlayer } =
    useTeamStats(teamId, { type: 'all' })

  const [attendance, setAttendance] = useState<AttendanceSummary>({ attended: 0, total: 0 })

  useEffect(() => {
    getAttendanceSummary(playerId).then(setAttendance)
  }, [playerId])

  const player  = players.find(p => p.id === playerId)
  const stats   = statsByPlayer.get(playerId)
  const shots   = shotsByPlayer.get(playerId) ?? []
  const attPct  = attendance.total > 0 ? Math.round((attendance.attended / attendance.total) * 100) : 0

  const chartData = matches
    .filter(m => m.stats.some(s => s.player_id === playerId))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(m => ({
      date: m.date.slice(5).replace('-', '/'),
      pts: m.stats.find(s => s.player_id === playerId)?.points ?? 0,
    }))

  if (loading) return <div className="p-4 text-slate-400 text-sm text-center py-8">Cargando…</div>
  if (!player) return <div className="p-4 text-red-600">Jugador no encontrado</div>

  return (
    <div className="space-y-5">
      {/* Asistencia */}
      <div className="bg-white rounded-xl border border-slate-200 p-4">
        <p className="text-xs text-slate-400 uppercase tracking-wide font-semibold mb-2">Asistencia entrenamientos</p>
        <div className="flex items-baseline gap-2">
          <p className="text-lg font-bold text-slate-800">{`${attendance.attended} / ${attendance.total}`}</p>
          <p className="text-sm text-slate-500">{`${attPct}%`}</p>
        </div>
        <div className="mt-2 bg-slate-100 rounded-full h-2 overflow-hidden">
          <div
            className="bg-blue-500 h-2 rounded-full transition-all"
            style={{ width: `${attPct}%` }}
          />
        </div>
      </div>

      {/* Stats medias */}
      {stats ? (
        <>
          <div className="grid grid-cols-3 gap-2">
            <StatCard label="Pts/P"  value={stats.ptsPerGame.toFixed(1)} />
            <StatCard label="Reb/P"  value={stats.rebPerGame.toFixed(1)} />
            <StatCard label="Ast/P"  value={stats.astPerGame.toFixed(1)} />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <StatCard label="Rob/P"  value={stats.stlPerGame.toFixed(1)} />
            <StatCard label="Tap/P"  value={stats.blkPerGame.toFixed(1)} />
            <StatCard label="Pérd/P" value={stats.tovPerGame.toFixed(1)} />
          </div>
        </>
      ) : (
        <p className="text-slate-400 text-sm italic text-center">Sin partidos registrados</p>
      )}

      {/* Heatmap */}
      <div>
        <p className="text-xs text-slate-400 uppercase tracking-wide font-semibold mb-2">
          Eficiencia de tiro por zona
        </p>
        <ShotHeatmap shots={shots} />
      </div>

      {/* Gráfico de evolución */}
      {chartData.length > 0 && (
        <div>
          <p className="text-xs text-slate-400 uppercase tracking-wide font-semibold mb-2">
            Puntos por partido
          </p>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <ResponsiveContainer width="100%" height={160}>
              <LineChart data={chartData}>
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} width={28} />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="pts"
                  stroke="#2563eb"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd frontend && npx vitest run src/pages/PlayerStatsPage.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/PlayerStatsPanel.tsx frontend/src/pages/PlayerStatsPage.test.tsx
git commit -m "feat: player ficha attendance figure counts sessions across all teams"
```

---

### Task 8: Full-suite verification

**Files:** none (verification only)

- [ ] **Step 1: Run the full backend suite**

Run: `cd backend && source .venv/bin/activate && python -m pytest tests/ -v`
Expected: PASS — all tests, old and new (78 before this plan; should be 78 + the tests added in Tasks 1-3)

- [ ] **Step 2: Run the full frontend suite**

Run: `cd frontend && npx vitest run`
Expected: PASS — all tests, old and new (109 before this plan; should be 109 + the tests added/updated in Tasks 5-7)

- [ ] **Step 3: Type-check and lint the frontend**

Run: `cd frontend && npx tsc --noEmit && npx eslint src`
Expected: no new errors (any pre-existing eslint errors in files untouched by this plan are out of scope — compare the file list in eslint's output against the files this plan touched)

- [ ] **Step 4: Manual smoke test**

Start both servers (`cd backend && source .venv/bin/activate && uvicorn app.main:app --reload` and `cd frontend && npm run dev`), log in as admin, open a team's training session, go to attendance, and confirm:
- Team roster shows real names under "Jugadores del equipo".
- "+ Añadir invitado" opens a search box; typing 2+ characters of a player's name from a *different* team returns results labeled with that team's name.
- Selecting a result adds them under a new "Invitados" section with a "✕" button.
- Toggling and saving attendance works for both team members and guests.
- Removing a guest via "✕" takes them out of the list.
- Opening that guest's own player ficha (under their real team) shows the training-attendance count including the session they just attended as a guest.
- With the browser offline (devtools throttling), "+ Añadir invitado" is disabled, while the existing offline save-attendance flow still works as before.

No commit for this task — verification only.
