# Config: Entrenadores y Temporadas — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implementar las páginas de configuración `/config/coaches` y `/config/seasons` que hoy existen como enlaces rotos en ConfigPage.

**Architecture:** El backend ya tiene los endpoints de asignación de equipos (`POST/DELETE /teams/{id}/coaches/{uid}`) y de club (`GET/PUT /clubs/me`). Solo faltan `GET /auth/users` y `PUT /auth/users/{id}` en el backend. El frontend añade dos páginas nuevas y un nuevo módulo de API.

**Tech Stack:** FastAPI (Python), React 18 + TypeScript, Tailwind CSS, Vitest + React Testing Library.

---

## Ficheros

**Nuevos:**
- `backend/app/schemas/user.py` — añadir `UserUpdate` (modificar existente)
- `backend/app/routers/auth.py` — añadir GET /users y PUT /users/{id} (modificar existente)
- `frontend/src/api/users.ts` — funciones getUsers, createUser, updateUser
- `frontend/src/api/clubs.ts` — funciones getClub, updateClub
- `frontend/src/pages/CoachesPage.tsx` — lista y gestión de entrenadores
- `frontend/src/pages/CoachesPage.test.tsx` — tests
- `frontend/src/pages/SeasonsPage.tsx` — temporadas y active_season del club
- `frontend/src/pages/SeasonsPage.test.tsx` — tests

**Modificados:**
- `frontend/src/App.tsx` — añadir rutas `/config/coaches` y `/config/seasons`

---

## Task 1: Backend — endpoints de usuarios

**Files:**
- Modify: `backend/app/schemas/user.py`
- Modify: `backend/app/routers/auth.py`

- [ ] **Step 1: Añadir `UserUpdate` al schema**

En `backend/app/schemas/user.py`, añadir al final:

```python
from typing import Optional

class UserUpdate(BaseModel):
    name: Optional[str] = None
    email: Optional[EmailStr] = None
    is_active: Optional[bool] = None
```

El fichero completo queda:

```python
from pydantic import BaseModel, EmailStr
from app.models.user import UserRole
from typing import Optional


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class TokenData(BaseModel):
    email: str
    role: UserRole


class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str
    role: UserRole = UserRole.coach


class UserRead(BaseModel):
    id: int
    email: str
    name: str
    role: UserRole
    is_active: bool

    model_config = {"from_attributes": True}


class UserUpdate(BaseModel):
    name: Optional[str] = None
    email: Optional[EmailStr] = None
    is_active: Optional[bool] = None
```

- [ ] **Step 2: Añadir GET /users y PUT /users/{id} al router**

En `backend/app/routers/auth.py`, añadir los imports necesarios y los dos endpoints al final del fichero:

```python
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app.models.user import User, UserRole
from app.schemas.user import Token, UserCreate, UserRead, UserUpdate
from app.security import hash_password, verify_password, create_access_token
from app.deps import get_current_user, require_admin

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=Token)
def login(form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == form.username, User.is_active == True).first()
    if not user or not verify_password(form.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Credenciales incorrectas",
        )
    return Token(access_token=create_access_token(user.email, user.role))


@router.get("/me", response_model=UserRead)
def me(current_user: User = Depends(get_current_user)):
    return current_user


@router.post("/users", response_model=UserRead, status_code=201)
def create_user(data: UserCreate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    if db.query(User).filter(User.email == data.email).first():
        raise HTTPException(status_code=400, detail="Email ya registrado")
    user = User(
        email=data.email,
        password_hash=hash_password(data.password),
        name=data.name,
        role=data.role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.get("/users", response_model=List[UserRead])
def list_users(db: Session = Depends(get_db), _: User = Depends(require_admin)):
    return db.query(User).filter(User.role == UserRole.coach).all()


@router.put("/users/{user_id}", response_model=UserRead)
def update_user(user_id: int, data: UserUpdate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(user, field, value)
    db.commit()
    db.refresh(user)
    return user
```

- [ ] **Step 3: Verificar manualmente los endpoints**

```bash
cd /Users/miguel/Proyectos\ Claude/edo_app
TOKEN=$(curl -s -X POST http://localhost:8000/api/auth/login \
  -d "username=admin@test.com&password=admin123" \
  -H "Content-Type: application/x-www-form-urlencoded" | python3 -c "import sys,json; print(json.load(sys.stdin)['access_token'])")

curl -s -H "Authorization: Bearer $TOKEN" http://localhost:8000/api/auth/users | python3 -m json.tool
```

Resultado esperado: array JSON con los entrenadores existentes.

- [ ] **Step 4: Commit**

```bash
git add backend/app/schemas/user.py backend/app/routers/auth.py
git commit -m "feat: add GET /auth/users and PUT /auth/users/{id} endpoints"
```

---

## Task 2: Frontend API — users.ts y clubs.ts

**Files:**
- Create: `frontend/src/api/users.ts`
- Create: `frontend/src/api/clubs.ts`

- [ ] **Step 1: Crear `frontend/src/api/users.ts`**

```typescript
import { api } from './client'

export interface User {
  id: number
  email: string
  name: string
  role: 'admin' | 'coach'
  is_active: boolean
}

export interface UserCreate {
  email: string
  password: string
  name: string
  role: 'admin' | 'coach'
}

export interface UserUpdate {
  name?: string
  email?: string
  is_active?: boolean
}

export const getUsers = () => api.get<User[]>('/auth/users')
export const createUser = (data: UserCreate) => api.post<User>('/auth/users', data)
export const updateUser = (id: number, data: UserUpdate) => api.put<User>(`/auth/users/${id}`, data)
```

- [ ] **Step 2: Crear `frontend/src/api/clubs.ts`**

```typescript
import { api } from './client'

export interface Club {
  id: number
  name: string
  logo_url: string | null
  active_season: string | null
}

export interface ClubUpdate {
  name?: string
  active_season?: string
}

export const getClub = () => api.get<Club>('/clubs/me')
export const updateClub = (data: ClubUpdate) => api.put<Club>('/clubs/me', data)
```

- [ ] **Step 3: Commit**

```bash
git add frontend/src/api/users.ts frontend/src/api/clubs.ts
git commit -m "feat: add users and clubs API clients"
```

---

## Task 3: CoachesPage — lista y gestión de entrenadores

**Files:**
- Create: `frontend/src/pages/CoachesPage.test.tsx`
- Create: `frontend/src/pages/CoachesPage.tsx`

La página lista todos los entrenadores (rol=coach). Permite: crear nuevo entrenador, activar/desactivar, asignar equipos.

Layout:
```
← Entrenadores          [+ Nuevo]

┌──────────────────────────────┐
│ María García                 │
│ maria@club.com               │
│ Cadete A · Infantil 2012     │
│ [Activo] [Asignar equipo ▾]  │
└──────────────────────────────┘
```

- [ ] **Step 1: Escribir tests que fallan**

```typescript
// frontend/src/pages/CoachesPage.test.tsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { CoachesPage } from './CoachesPage'
import * as usersApi from '../api/users'
import * as teamsApi from '../api/teams'

vi.mock('../api/users')
vi.mock('../api/teams')
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom')
  return { ...actual, useNavigate: () => vi.fn() }
})

const mockCoaches = [
  { id: 2, name: 'María García', email: 'maria@club.com', role: 'coach' as const, is_active: true },
  { id: 3, name: 'Juan López', email: 'juan@club.com', role: 'coach' as const, is_active: false },
]
const mockTeams = [
  { id: 1, name: 'Cadete A', category: 'Cadete', gender: 'masculino' as const, season: '2024-25', is_active: true, coaches: [mockCoaches[0]] },
  { id: 2, name: 'Infantil 2012', category: 'Infantil', gender: 'masculino' as const, season: '2026-27', is_active: true, coaches: [] },
]

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(usersApi.getUsers).mockResolvedValue(mockCoaches)
  vi.mocked(teamsApi.getTeams).mockResolvedValue(mockTeams)
  vi.mocked(usersApi.updateUser).mockResolvedValue({ ...mockCoaches[0], is_active: false })
  vi.mocked(usersApi.createUser).mockResolvedValue({ id: 4, name: 'Nuevo', email: 'nuevo@club.com', role: 'coach', is_active: true })
})

describe('CoachesPage', () => {
  it('muestra la lista de entrenadores', async () => {
    render(<MemoryRouter><CoachesPage /></MemoryRouter>)
    expect(await screen.findByText('María García')).toBeInTheDocument()
    expect(screen.getByText('Juan López')).toBeInTheDocument()
    expect(screen.getByText('maria@club.com')).toBeInTheDocument()
  })

  it('muestra los equipos asignados a cada entrenador', async () => {
    render(<MemoryRouter><CoachesPage /></MemoryRouter>)
    await screen.findByText('María García')
    expect(screen.getByText('Cadete A')).toBeInTheDocument()
  })

  it('muestra etiqueta Inactivo para entrenadores desactivados', async () => {
    render(<MemoryRouter><CoachesPage /></MemoryRouter>)
    await screen.findByText('Juan López')
    expect(screen.getByText('Inactivo')).toBeInTheDocument()
  })

  it('llama a updateUser al pulsar Desactivar', async () => {
    render(<MemoryRouter><CoachesPage /></MemoryRouter>)
    await screen.findByText('María García')
    fireEvent.click(screen.getByRole('button', { name: 'Desactivar' }))
    await waitFor(() =>
      expect(usersApi.updateUser).toHaveBeenCalledWith(2, { is_active: false })
    )
  })

  it('muestra formulario de nuevo entrenador al pulsar el botón', async () => {
    render(<MemoryRouter><CoachesPage /></MemoryRouter>)
    await screen.findByText('María García')
    fireEvent.click(screen.getByRole('button', { name: '+ Nuevo' }))
    expect(screen.getByPlaceholderText('Nombre')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Email')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Contraseña')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Ejecutar tests para verificar que fallan**

```bash
cd /Users/miguel/Proyectos\ Claude/edo_app/frontend
npx vitest run src/pages/CoachesPage.test.tsx 2>&1 | tail -20
```

Esperado: error `Cannot find module './CoachesPage'`

- [ ] **Step 3: Implementar `CoachesPage.tsx`**

```typescript
// frontend/src/pages/CoachesPage.tsx
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getUsers, createUser, updateUser, type User, type UserCreate } from '../api/users'
import { getTeams, type Team } from '../api/teams'
import { assignCoach, removeCoach } from '../api/teams'

export function CoachesPage() {
  const navigate = useNavigate()
  const [coaches, setCoaches] = useState<User[]>([])
  const [teams, setTeams] = useState<Team[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)

  async function load() {
    const [c, t] = await Promise.all([getUsers(), getTeams()])
    setCoaches(c)
    setTeams(t)
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  async function handleCreate(data: UserCreate) {
    await createUser(data)
    setShowForm(false)
    load()
  }

  async function handleToggleActive(coach: User) {
    await updateUser(coach.id, { is_active: !coach.is_active })
    load()
  }

  async function handleAssign(teamId: number, coachId: number) {
    await assignCoach(teamId, coachId)
    load()
  }

  async function handleUnassign(teamId: number, coachId: number) {
    await removeCoach(teamId, coachId)
    load()
  }

  if (loading) return <div className="p-4 text-slate-500">Cargando…</div>

  return (
    <div className="p-4 max-w-lg mx-auto space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="text-slate-500 text-lg">←</button>
        <h1 className="text-xl font-bold text-slate-800 flex-1">Entrenadores</h1>
        <button
          onClick={() => setShowForm(true)}
          className="bg-blue-600 text-white px-3 py-1.5 rounded-lg text-sm font-medium"
        >
          + Nuevo
        </button>
      </div>

      {showForm && (
        <CoachForm onSubmit={handleCreate} onCancel={() => setShowForm(false)} />
      )}

      <div className="space-y-3">
        {coaches.map((coach) => {
          const assignedTeams = teams.filter((t) =>
            t.coaches.some((c) => c.id === coach.id)
          )
          const unassignedTeams = teams.filter(
            (t) => !t.coaches.some((c) => c.id === coach.id)
          )
          return (
            <CoachCard
              key={coach.id}
              coach={coach}
              assignedTeams={assignedTeams}
              unassignedTeams={unassignedTeams}
              onToggleActive={() => handleToggleActive(coach)}
              onAssign={(teamId) => handleAssign(teamId, coach.id)}
              onUnassign={(teamId) => handleUnassign(teamId, coach.id)}
            />
          )
        })}
        {coaches.length === 0 && (
          <p className="text-center text-slate-400 py-8">No hay entrenadores todavía</p>
        )}
      </div>
    </div>
  )
}

interface CoachCardProps {
  coach: User
  assignedTeams: Team[]
  unassignedTeams: Team[]
  onToggleActive: () => void
  onAssign: (teamId: number) => void
  onUnassign: (teamId: number) => void
}

function CoachCard({ coach, assignedTeams, unassignedTeams, onToggleActive, onAssign, onUnassign }: CoachCardProps) {
  const [showAssign, setShowAssign] = useState(false)

  return (
    <div className={`bg-white rounded-xl p-4 shadow-sm border ${coach.is_active ? 'border-slate-100' : 'border-slate-200 opacity-70'}`}>
      <div className="flex items-start justify-between">
        <div>
          <p className="font-semibold text-slate-800">{coach.name}</p>
          <p className="text-sm text-slate-500">{coach.email}</p>
        </div>
        {!coach.is_active && (
          <span className="text-xs bg-slate-200 text-slate-600 px-2 py-0.5 rounded-full">Inactivo</span>
        )}
      </div>

      {assignedTeams.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {assignedTeams.map((t) => (
            <button
              key={t.id}
              onClick={() => onUnassign(t.id)}
              className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full hover:bg-red-100 hover:text-red-700 transition-colors"
              title="Pulsa para desasignar"
            >
              {t.name} ×
            </button>
          ))}
        </div>
      )}

      <div className="mt-3 flex gap-2 flex-wrap">
        <button
          onClick={onToggleActive}
          className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
        >
          {coach.is_active ? 'Desactivar' : 'Activar'}
        </button>
        {unassignedTeams.length > 0 && (
          <div className="relative">
            <button
              onClick={() => setShowAssign((v) => !v)}
              className="text-xs px-3 py-1.5 rounded-lg border border-blue-200 text-blue-600 hover:bg-blue-50"
            >
              Asignar equipo ▾
            </button>
            {showAssign && (
              <div className="absolute left-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg z-10 min-w-max">
                {unassignedTeams.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => { onAssign(t.id); setShowAssign(false) }}
                    className="block w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function CoachForm({ onSubmit, onCancel }: { onSubmit: (d: UserCreate) => void; onCancel: () => void }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  return (
    <div className="bg-white rounded-xl p-4 shadow-sm border border-blue-200 space-y-3">
      <h2 className="font-semibold text-slate-800">Nuevo entrenador</h2>
      <input
        value={name} onChange={(e) => setName(e.target.value)}
        placeholder="Nombre"
        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
      />
      <input
        value={email} onChange={(e) => setEmail(e.target.value)}
        placeholder="Email" type="email"
        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
      />
      <input
        value={password} onChange={(e) => setPassword(e.target.value)}
        placeholder="Contraseña" type="password"
        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
      />
      <div className="flex gap-2">
        <button onClick={onCancel} className="flex-1 py-2 rounded-lg bg-slate-100 text-slate-700 text-sm font-medium">
          Cancelar
        </button>
        <button
          onClick={() => onSubmit({ name, email, password, role: 'coach' })}
          disabled={!name || !email || !password}
          className="flex-1 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium disabled:opacity-50"
        >
          Crear
        </button>
      </div>
    </div>
  )
}
```

**IMPORTANTE:** La función `assignCoach` y `removeCoach` no existen aún en `frontend/src/api/teams.ts`. Añadirlas en el mismo paso:

En `frontend/src/api/teams.ts`, añadir al final:

```typescript
export const assignCoach = (teamId: number, userId: number) =>
  api.post<Team>(`/teams/${teamId}/coaches/${userId}`, {})
export const removeCoach = (teamId: number, userId: number) =>
  api.delete<Team>(`/teams/${teamId}/coaches/${userId}`)
```

- [ ] **Step 4: Ejecutar tests y verificar que pasan**

```bash
cd /Users/miguel/Proyectos\ Claude/edo_app/frontend
npx vitest run src/pages/CoachesPage.test.tsx 2>&1 | tail -20
```

Esperado: todos los tests PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/CoachesPage.tsx frontend/src/pages/CoachesPage.test.tsx frontend/src/api/teams.ts
git commit -m "feat: add CoachesPage with create, toggle-active and team assignment"
```

---

## Task 4: SeasonsPage — gestión de temporadas

**Files:**
- Create: `frontend/src/pages/SeasonsPage.test.tsx`
- Create: `frontend/src/pages/SeasonsPage.tsx`

La temporada no tiene modelo propio: es un string en cada equipo y `active_season` en el club. La página muestra las temporadas existentes (valores únicos de `team.season`), la temporada activa del club, y permite cambiarla.

Layout:
```
← Temporadas

Temporada activa del club
[2024-25        ] [Guardar]

Temporadas registradas
  • 2024-25  (2 equipos)
  • 2026-27  (1 equipo)
```

- [ ] **Step 1: Escribir tests que fallan**

```typescript
// frontend/src/pages/SeasonsPage.test.tsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { SeasonsPage } from './SeasonsPage'
import * as clubsApi from '../api/clubs'
import * as teamsApi from '../api/teams'

vi.mock('../api/clubs')
vi.mock('../api/teams')
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom')
  return { ...actual, useNavigate: () => vi.fn() }
})

const mockClub = { id: 1, name: 'Club Test', logo_url: null, active_season: '2024-25' }
const mockTeams = [
  { id: 1, name: 'Cadete A', category: 'Cadete', gender: 'masculino' as const, season: '2024-25', is_active: true, coaches: [] },
  { id: 2, name: 'Cadete B', category: 'Cadete', gender: 'femenino' as const, season: '2024-25', is_active: true, coaches: [] },
  { id: 3, name: 'Infantil 2012', category: 'Infantil', gender: 'masculino' as const, season: '2026-27', is_active: true, coaches: [] },
]

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(clubsApi.getClub).mockResolvedValue(mockClub)
  vi.mocked(teamsApi.getTeams).mockResolvedValue(mockTeams)
  vi.mocked(clubsApi.updateClub).mockResolvedValue({ ...mockClub, active_season: '2026-27' })
})

describe('SeasonsPage', () => {
  it('muestra la temporada activa del club', async () => {
    render(<MemoryRouter><SeasonsPage /></MemoryRouter>)
    const input = await screen.findByDisplayValue('2024-25')
    expect(input).toBeInTheDocument()
  })

  it('lista las temporadas únicas con número de equipos', async () => {
    render(<MemoryRouter><SeasonsPage /></MemoryRouter>)
    await screen.findByDisplayValue('2024-25')
    expect(screen.getByText(/2024-25/)).toBeInTheDocument()
    expect(screen.getByText(/2026-27/)).toBeInTheDocument()
    expect(screen.getByText('2 equipos')).toBeInTheDocument()
    expect(screen.getByText('1 equipo')).toBeInTheDocument()
  })

  it('llama a updateClub al guardar nueva temporada activa', async () => {
    render(<MemoryRouter><SeasonsPage /></MemoryRouter>)
    const input = await screen.findByDisplayValue('2024-25')
    fireEvent.change(input, { target: { value: '2026-27' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() =>
      expect(clubsApi.updateClub).toHaveBeenCalledWith({ active_season: '2026-27' })
    )
  })
})
```

- [ ] **Step 2: Ejecutar tests para verificar que fallan**

```bash
cd /Users/miguel/Proyectos\ Claude/edo_app/frontend
npx vitest run src/pages/SeasonsPage.test.tsx 2>&1 | tail -10
```

Esperado: error `Cannot find module './SeasonsPage'`

- [ ] **Step 3: Implementar `SeasonsPage.tsx`**

```typescript
// frontend/src/pages/SeasonsPage.tsx
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getClub, updateClub, type Club } from '../api/clubs'
import { getTeams, type Team } from '../api/teams'

export function SeasonsPage() {
  const navigate = useNavigate()
  const [club, setClub] = useState<Club | null>(null)
  const [teams, setTeams] = useState<Team[]>([])
  const [activeSeason, setActiveSeason] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([getClub(), getTeams()]).then(([c, t]) => {
      setClub(c)
      setActiveSeason(c.active_season ?? '')
      setTeams(t)
      setLoading(false)
    })
  }, [])

  async function handleSave() {
    setSaving(true)
    const updated = await updateClub({ active_season: activeSeason })
    setClub(updated)
    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  if (loading) return <div className="p-4 text-slate-500">Cargando…</div>

  const seasonCounts = teams.reduce<Record<string, number>>((acc, t) => {
    acc[t.season] = (acc[t.season] ?? 0) + 1
    return acc
  }, {})
  const seasons = Object.entries(seasonCounts).sort(([a], [b]) => b.localeCompare(a))

  return (
    <div className="p-4 max-w-lg mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="text-slate-500 text-lg">←</button>
        <h1 className="text-xl font-bold text-slate-800">Temporadas</h1>
      </div>

      <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-100 space-y-3">
        <h2 className="font-semibold text-slate-700 text-sm uppercase tracking-wide">Temporada activa del club</h2>
        <div className="flex gap-2">
          <input
            value={activeSeason}
            onChange={(e) => { setActiveSeason(e.target.value); setSaved(false) }}
            placeholder="ej. 2024-25"
            className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm"
          />
          <button
            onClick={handleSave}
            disabled={saving || activeSeason === club?.active_season}
            className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium disabled:opacity-50"
          >
            {saved ? '✓ Guardado' : 'Guardar'}
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-100 space-y-2">
        <h2 className="font-semibold text-slate-700 text-sm uppercase tracking-wide mb-3">Temporadas registradas</h2>
        {seasons.length === 0 && (
          <p className="text-slate-400 text-sm">No hay equipos registrados todavía</p>
        )}
        {seasons.map(([season, count]) => (
          <div key={season} className="flex items-center justify-between py-2 border-b border-slate-50 last:border-0">
            <div className="flex items-center gap-2">
              <span className="font-medium text-slate-800">{season}</span>
              {season === club?.active_season && (
                <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">Activa</span>
              )}
            </div>
            <span className="text-sm text-slate-500">{count === 1 ? '1 equipo' : `${count} equipos`}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Ejecutar tests y verificar que pasan**

```bash
cd /Users/miguel/Proyectos\ Claude/edo_app/frontend
npx vitest run src/pages/SeasonsPage.test.tsx 2>&1 | tail -20
```

Esperado: todos los tests PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/SeasonsPage.tsx frontend/src/pages/SeasonsPage.test.tsx frontend/src/api/clubs.ts
git commit -m "feat: add SeasonsPage with active season editor and team count per season"
```

---

## Task 5: Wiring — rutas y suite completa de tests

**Files:**
- Modify: `frontend/src/App.tsx`

- [ ] **Step 1: Añadir imports y rutas en App.tsx**

Localizar el bloque de imports de páginas en `frontend/src/App.tsx` (alrededor de línea 1-20) y añadir:

```typescript
import { CoachesPage } from './pages/CoachesPage'
import { SeasonsPage } from './pages/SeasonsPage'
```

Localizar la ruta `<Route path="/config" ...>` (línea ~81) y añadir después:

```tsx
<Route path="/config/coaches" element={<AdminRoute><CoachesPage /></AdminRoute>} />
<Route path="/config/seasons" element={<AdminRoute><SeasonsPage /></AdminRoute>} />
```

- [ ] **Step 2: Ejecutar la suite completa de tests**

```bash
cd /Users/miguel/Proyectos\ Claude/edo_app/frontend
npx vitest run 2>&1 | tail -30
```

Esperado: todos los tests PASS, sin regresiones.

- [ ] **Step 3: Verificar en el navegador**

Con el servidor corriendo (`npm run dev` desde `frontend/`), navegar a `http://localhost:5173`, logarse como `admin@test.com` / `admin123`, ir a la pestaña Config y verificar que:
- "Entrenadores" navega a `/config/coaches` y muestra la lista
- "Temporadas" navega a `/config/seasons` y muestra `active_season` del club

- [ ] **Step 4: Commit final**

```bash
git add frontend/src/App.tsx
git commit -m "feat: wire /config/coaches and /config/seasons routes"
```
