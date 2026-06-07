# Plan 5 — Dashboard: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reemplazar el DashboardPage placeholder con un dashboard real que muestra próximo entrenamiento, próximo partido, último resultado con stats colectivas, accesos rápidos y un banner de sincronización offline.

**Architecture:** Modificación exclusiva de frontend — sin nuevos endpoints. El dashboard llama a los APIs existentes (`getTeams`, `getSessions`, `getMatches`, `getMatch`) en paralelo para cada equipo y filtra los datos relevantes en el cliente. Para admin muestra el evento más próximo de todos los equipos del club; para coach solo sus equipos (el backend ya filtra).

**Tech Stack:** React 18 + TypeScript + Tailwind CSS · Vitest + React Testing Library · APIs existentes en `api/teams.ts`, `api/training.ts`, `api/matches.ts` · Zustand stores: `store/auth.ts`, `store/offline.ts`

**Spec:** `docs/superpowers/specs/2026-06-04-edo-app-design.md` §5.2

---

## File Map

| Acción | Fichero |
|--------|---------|
| Modificar (reescritura) | `frontend/src/pages/DashboardPage.tsx` |
| Crear | `frontend/src/pages/DashboardPage.test.tsx` |

---

## Contexto clave antes de implementar

### API client devuelve datos directamente (no axios-style)

`api.get<T>()` devuelve `Promise<T>`, NO `Promise<{ data: T }>`.

```typescript
// CORRECTO
const teams = await getTeams()            // teams es Team[]
const sessions = await getSessions(1)     // sessions es TrainingSession[]

// INCORRECTO — no hagas esto
const res = await getTeams()
const teams = res.data  // ❌ .data no existe
```

### Patrones de tipos existentes

```typescript
// api/teams.ts
interface Team { id: number; name: string; category: string; gender: string; season: string; is_active: boolean; coaches: ... }

// api/training.ts
interface TrainingSession { id: number; team_id: number; date: string; duration_min: number | null; objectives: string | null; exercises: ... }

// api/matches.ts
interface Match { id: number; team_id: number; opponent: string; date: string; location: string | null; score_us: number | null; score_them: number | null; notes: string | null }
interface MatchDetail extends Match { stats: PlayerStats[]; shot_attempts: ...; events: ... }
interface PlayerStats { player_id: number; player_name: string; points: number; fg_made: number; fg_attempted: number; three_made: number; three_attempted: number; ft_made: number; ft_attempted: number; rebounds: number; assists: number; steals: number; turnovers: number; blocks: number; fouls: number }
```

### Stores

```typescript
// store/auth.ts — hook con selector
const user = useAuthStore((s) => s.user)      // AuthUser | null
const logout = useAuthStore((s) => s.logout)  // () => void

// store/offline.ts — hook con selector
const count = useOfflineStore((s) => s.pendingAttendance.length)  // number
```

### Lógica de fechas

Las fechas en la BD son strings `"YYYY-MM-DD"`. Comparación alfabética funciona correctamente:

```typescript
const today = new Date().toISOString().slice(0, 10) // "2026-06-05"
const isFuture = (date: string) => date >= today
const isPast   = (date: string) => date < today
```

---

## Task 1: DashboardPage — TDD

**Files:**
- Create: `frontend/src/pages/DashboardPage.test.tsx`
- Modify: `frontend/src/pages/DashboardPage.tsx`

### Step 1: Crear el fichero de tests `frontend/src/pages/DashboardPage.test.tsx`

```tsx
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { DashboardPage } from './DashboardPage'
import * as teamsApi from '../api/teams'
import * as trainingApi from '../api/training'
import * as matchesApi from '../api/matches'
import * as authStore from '../store/auth'
import * as offlineStore from '../store/offline'

vi.mock('../api/teams')
vi.mock('../api/training')
vi.mock('../api/matches')
vi.mock('../store/auth')
vi.mock('../store/offline')
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom')
  return { ...actual, useNavigate: () => vi.fn() }
})

const mockUser = { id: 1, name: 'Admin', email: 'a@test.com', role: 'admin' as const }

function mockAuthStore() {
  vi.mocked(authStore.useAuthStore).mockImplementation((sel: any) =>
    sel({ user: mockUser, logout: vi.fn(), setAuth: vi.fn(), isAdmin: () => true, token: 'tok' })
  )
}

function mockOfflineStore(pending = 0) {
  vi.mocked(offlineStore.useOfflineStore).mockImplementation((sel: any) =>
    sel({ pendingAttendance: Array.from({ length: pending }, (_, i) => ({ id: String(i), teamId: 1, sessionId: 1, records: [], timestamp: Date.now() })), queue: vi.fn(), remove: vi.fn() })
  )
}

beforeEach(() => {
  mockAuthStore()
  mockOfflineStore(0)
  vi.mocked(teamsApi.getTeams).mockResolvedValue([])
})

describe('DashboardPage', () => {
  it('muestra el saludo con el nombre del usuario', async () => {
    render(<MemoryRouter><DashboardPage /></MemoryRouter>)
    expect(await screen.findByText(/Hola, Admin/)).toBeInTheDocument()
  })

  it('NO muestra el banner offline cuando no hay pendientes', async () => {
    render(<MemoryRouter><DashboardPage /></MemoryRouter>)
    await screen.findByText(/Hola, Admin/)
    expect(screen.queryByText(/pendiente/)).not.toBeInTheDocument()
  })

  it('muestra el banner offline cuando hay 1 acción pendiente', async () => {
    mockOfflineStore(1)
    render(<MemoryRouter><DashboardPage /></MemoryRouter>)
    expect(await screen.findByText(/1 acción pendiente de sincronizar/)).toBeInTheDocument()
  })

  it('muestra el banner offline con plural para 3 acciones', async () => {
    mockOfflineStore(3)
    render(<MemoryRouter><DashboardPage /></MemoryRouter>)
    expect(await screen.findByText(/3 acciones pendientes de sincronizar/)).toBeInTheDocument()
  })

  it('muestra "sin sesiones" cuando no hay próximas sesiones', async () => {
    vi.mocked(teamsApi.getTeams).mockResolvedValue([
      { id: 1, name: 'Cadete A', category: 'cadete', gender: 'masculino', season: '2024-25', is_active: true, coaches: [] },
    ])
    vi.mocked(trainingApi.getSessions).mockResolvedValue([])
    vi.mocked(matchesApi.getMatches).mockResolvedValue([])
    render(<MemoryRouter><DashboardPage /></MemoryRouter>)
    expect(await screen.findByText('Sin sesiones programadas')).toBeInTheDocument()
  })

  it('muestra el equipo y la fecha del próximo entrenamiento', async () => {
    const futureDate = new Date()
    futureDate.setDate(futureDate.getDate() + 3)
    const dateStr = futureDate.toISOString().slice(0, 10)

    vi.mocked(teamsApi.getTeams).mockResolvedValue([
      { id: 1, name: 'Infantil B', category: 'infantil', gender: 'femenino', season: '2024-25', is_active: true, coaches: [] },
    ])
    vi.mocked(trainingApi.getSessions).mockResolvedValue([
      { id: 1, team_id: 1, date: dateStr, duration_min: 90, objectives: 'Defensa', exercises: [] },
    ])
    vi.mocked(matchesApi.getMatches).mockResolvedValue([])
    render(<MemoryRouter><DashboardPage /></MemoryRouter>)
    expect(await screen.findByText('Infantil B')).toBeInTheDocument()
  })

  it('muestra el rival del próximo partido', async () => {
    const futureDate = new Date()
    futureDate.setDate(futureDate.getDate() + 5)
    const dateStr = futureDate.toISOString().slice(0, 10)

    vi.mocked(teamsApi.getTeams).mockResolvedValue([
      { id: 1, name: 'Cadete A', category: 'cadete', gender: 'masculino', season: '2024-25', is_active: true, coaches: [] },
    ])
    vi.mocked(trainingApi.getSessions).mockResolvedValue([])
    vi.mocked(matchesApi.getMatches).mockResolvedValue([
      { id: 10, team_id: 1, opponent: 'CB Rivales', date: dateStr, location: null, score_us: null, score_them: null, notes: null },
    ])
    render(<MemoryRouter><DashboardPage /></MemoryRouter>)
    expect(await screen.findByText('vs CB Rivales')).toBeInTheDocument()
  })

  it('muestra el marcador del último partido', async () => {
    const pastDate = new Date()
    pastDate.setDate(pastDate.getDate() - 2)
    const dateStr = pastDate.toISOString().slice(0, 10)

    vi.mocked(teamsApi.getTeams).mockResolvedValue([
      { id: 1, name: 'Cadete A', category: 'cadete', gender: 'masculino', season: '2024-25', is_active: true, coaches: [] },
    ])
    vi.mocked(trainingApi.getSessions).mockResolvedValue([])
    vi.mocked(matchesApi.getMatches).mockResolvedValue([
      { id: 5, team_id: 1, opponent: 'CB Ejemplo', date: dateStr, location: null, score_us: 72, score_them: 68, notes: null },
    ])
    vi.mocked(matchesApi.getMatch).mockResolvedValue({
      id: 5, team_id: 1, opponent: 'CB Ejemplo', date: dateStr, location: null,
      score_us: 72, score_them: 68, notes: null,
      stats: [
        { player_id: 1, player_name: 'García', points: 18, fg_made: 6, fg_attempted: 10, three_made: 2, three_attempted: 4, ft_made: 2, ft_attempted: 2, rebounds: 5, assists: 3, steals: 1, turnovers: 2, blocks: 0, fouls: 3 },
      ],
      shot_attempts: [], events: [],
    })
    render(<MemoryRouter><DashboardPage /></MemoryRouter>)
    expect(await screen.findByText('72–68')).toBeInTheDocument()
  })
})
```

### Step 2: Ejecutar los tests — deben fallar (placeholder no implementa nada de esto)

```bash
cd frontend && npx vitest run src/pages/DashboardPage.test.tsx 2>&1 | tail -20
```

Resultado esperado: múltiples `FAIL` (salvo el saludo, que ya existe en el placeholder).

### Step 3: Reemplazar `frontend/src/pages/DashboardPage.tsx` con la implementación completa

```tsx
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getTeams } from '../api/teams'
import { getSessions } from '../api/training'
import { getMatches, getMatch } from '../api/matches'
import type { TrainingSession } from '../api/training'
import type { Match, MatchDetail } from '../api/matches'
import type { Team } from '../api/teams'
import { useAuthStore } from '../store/auth'
import { useOfflineStore } from '../store/offline'

interface NextSession { session: TrainingSession; teamName: string; teamId: number }
interface NextMatch   { match: Match;             teamName: string; teamId: number }
interface LastMatch   { match: MatchDetail;        teamName: string; teamId: number }

const todayStr = () => new Date().toISOString().slice(0, 10)

const formatDate = (d: string) => {
  const [y, m, day] = d.split('-')
  return `${day}/${m}/${y}`
}

export function DashboardPage() {
  const navigate   = useNavigate()
  const user       = useAuthStore((s) => s.user)
  const logout     = useAuthStore((s) => s.logout)
  const pendingCount = useOfflineStore((s) => s.pendingAttendance.length)

  const [loading,     setLoading]     = useState(true)
  const [nextSession, setNextSession] = useState<NextSession | null>(null)
  const [nextMatch,   setNextMatch]   = useState<NextMatch | null>(null)
  const [lastMatch,   setLastMatch]   = useState<LastMatch | null>(null)

  useEffect(() => {
    async function load() {
      try {
        const teams: Team[] = await getTeams()

        const results = await Promise.all(
          teams.map(async (team) => {
            const [sessions, matches] = await Promise.all([
              getSessions(team.id),
              getMatches(team.id),
            ])
            return { team, sessions, matches }
          })
        )

        const t = todayStr()

        // Próxima sesión: la más cercana en el futuro de todos los equipos
        let earliestSession: NextSession | null = null
        for (const { team, sessions } of results) {
          for (const s of sessions) {
            if (s.date >= t && (!earliestSession || s.date < earliestSession.session.date)) {
              earliestSession = { session: s, teamName: team.name, teamId: team.id }
            }
          }
        }
        setNextSession(earliestSession)

        // Próximo partido / último partido
        let earliestMatch: NextMatch | null = null
        let latestPast: { match: Match; teamName: string; teamId: number } | null = null
        for (const { team, matches } of results) {
          for (const m of matches) {
            if (m.date >= t) {
              if (!earliestMatch || m.date < earliestMatch.match.date)
                earliestMatch = { match: m, teamName: team.name, teamId: team.id }
            } else {
              if (!latestPast || m.date > latestPast.match.date)
                latestPast = { match: m, teamName: team.name, teamId: team.id }
            }
          }
        }
        setNextMatch(earliestMatch)

        if (latestPast) {
          const detail = await getMatch(latestPast.teamId, latestPast.match.id)
          setLastMatch({ match: detail, teamName: latestPast.teamName, teamId: latestPast.teamId })
        }
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  const resultBadge = (m: MatchDetail) => {
    if (m.score_us === null || m.score_them === null) return null
    if (m.score_us > m.score_them) return { label: 'V', color: 'text-green-400' }
    if (m.score_us < m.score_them) return { label: 'D', color: 'text-red-400' }
    return { label: 'E', color: 'text-slate-400' }
  }

  const teamStats = (m: MatchDetail) => {
    const totalPts    = m.stats.reduce((s, p) => s + p.points,       0)
    const totalFgMade = m.stats.reduce((s, p) => s + p.fg_made,      0)
    const totalFgAtt  = m.stats.reduce((s, p) => s + p.fg_attempted, 0)
    const totalReb    = m.stats.reduce((s, p) => s + p.rebounds,     0)
    const fgPct = totalFgAtt > 0 ? Math.round((totalFgMade / totalFgAtt) * 100) : 0
    return { totalPts, fgPct, totalReb }
  }

  return (
    <div className="p-4 max-w-lg mx-auto space-y-4">

      {/* Cabecera */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Hola, {user?.name} 👋</h1>
          <p className="text-sm text-slate-500 capitalize">{user?.role}</p>
        </div>
        <button
          onClick={logout}
          className="text-sm text-slate-500 bg-slate-100 px-3 py-1.5 rounded-lg"
        >
          Salir
        </button>
      </div>

      {/* Banner offline */}
      {pendingCount > 0 && (
        <div className="bg-yellow-50 border border-yellow-300 rounded-xl p-3 flex items-center gap-2 text-sm text-yellow-800">
          <span>⚠️</span>
          <span>
            {pendingCount} acción{pendingCount > 1 ? 'es' : ''} pendiente{pendingCount > 1 ? 's' : ''} de sincronizar
          </span>
        </div>
      )}

      {loading && <p className="text-slate-400 text-sm text-center py-8">Cargando…</p>}

      {!loading && (
        <>
          {/* Próximo entrenamiento */}
          <div
            className="bg-white rounded-xl border border-slate-200 p-4 cursor-pointer hover:border-blue-300 transition-colors"
            onClick={() => navigate('/training')}
          >
            <p className="text-xs text-slate-400 uppercase tracking-wide font-semibold mb-1">Próximo entrenamiento</p>
            {nextSession ? (
              <>
                <p className="font-semibold text-slate-800">{nextSession.teamName}</p>
                <p className="text-sm text-slate-500">{formatDate(nextSession.session.date)}</p>
                {nextSession.session.objectives && (
                  <p className="text-xs text-slate-400 mt-1 truncate">{nextSession.session.objectives}</p>
                )}
              </>
            ) : (
              <p className="text-slate-400 text-sm italic">Sin sesiones programadas</p>
            )}
          </div>

          {/* Próximo partido */}
          <div
            className="bg-white rounded-xl border border-slate-200 p-4 cursor-pointer hover:border-blue-300 transition-colors"
            onClick={() => navigate('/matches')}
          >
            <p className="text-xs text-slate-400 uppercase tracking-wide font-semibold mb-1">Próximo partido</p>
            {nextMatch ? (
              <>
                <p className="font-semibold text-slate-800">vs {nextMatch.match.opponent}</p>
                <p className="text-sm text-slate-500">
                  {nextMatch.teamName} · {formatDate(nextMatch.match.date)}
                </p>
                {nextMatch.match.location && (
                  <p className="text-xs text-slate-400 mt-1">{nextMatch.match.location}</p>
                )}
              </>
            ) : (
              <p className="text-slate-400 text-sm italic">Sin partidos programados</p>
            )}
          </div>

          {/* Último partido */}
          {lastMatch && (
            <div
              className="bg-slate-800 text-white rounded-xl p-4 cursor-pointer"
              onClick={() => navigate(`/matches/${lastMatch.match.id}?teamId=${lastMatch.teamId}`)}
            >
              <p className="text-xs text-slate-400 uppercase tracking-wide font-semibold mb-2">Último partido</p>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold">vs {lastMatch.match.opponent}</p>
                  <p className="text-xs text-slate-400">
                    {lastMatch.teamName} · {formatDate(lastMatch.match.date)}
                  </p>
                </div>
                {lastMatch.match.score_us !== null && (
                  <div className="text-right">
                    <p className="text-2xl font-bold">
                      {lastMatch.match.score_us}–{lastMatch.match.score_them}
                    </p>
                    {(() => {
                      const r = resultBadge(lastMatch.match)
                      return r ? <p className={`text-sm font-bold ${r.color}`}>{r.label}</p> : null
                    })()}
                  </div>
                )}
              </div>
              {lastMatch.match.stats.length > 0 && (() => {
                const { totalPts, fgPct, totalReb } = teamStats(lastMatch.match)
                return (
                  <div className="flex gap-6 mt-3 pt-3 border-t border-slate-700">
                    <div className="text-center">
                      <p className="font-bold text-lg">{totalPts}</p>
                      <p className="text-xs text-slate-400">Pts</p>
                    </div>
                    <div className="text-center">
                      <p className="font-bold text-lg">{fgPct}%</p>
                      <p className="text-xs text-slate-400">FG%</p>
                    </div>
                    <div className="text-center">
                      <p className="font-bold text-lg">{totalReb}</p>
                      <p className="text-xs text-slate-400">Reb</p>
                    </div>
                  </div>
                )
              })()}
            </div>
          )}

          {/* Accesos rápidos */}
          <div>
            <p className="text-xs text-slate-400 uppercase tracking-wide font-semibold mb-2">Accesos rápidos</p>
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={() => navigate('/training')}
                className="bg-white border border-slate-200 rounded-xl p-3 text-center text-sm font-medium text-slate-700 hover:border-blue-300"
              >
                📋<br />Nueva sesión
              </button>
              <button
                onClick={() => navigate('/matches')}
                className="bg-white border border-slate-200 rounded-xl p-3 text-center text-sm font-medium text-slate-700 hover:border-blue-300"
              >
                🏀<br />Partidos
              </button>
              <button
                onClick={() => navigate('/teams')}
                className="bg-white border border-slate-200 rounded-xl p-3 text-center text-sm font-medium text-slate-700 hover:border-blue-300"
              >
                👥<br />Equipos
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
```

### Step 4: Ejecutar los tests — deben pasar todos

```bash
cd frontend && npx vitest run src/pages/DashboardPage.test.tsx
```

Resultado esperado: `8 passed`.

### Step 5: Verificar TypeScript

```bash
cd frontend && npx tsc --noEmit 2>&1 | grep -i "Dashboard" | head -10
```

Resultado esperado: sin errores.

### Step 6: Ejecutar la suite completa — sin regresiones

```bash
cd frontend && npx vitest run
```

Resultado esperado: todos los tests anteriores siguen pasando (ZonePicker × 5 + Dashboard × 8).

### Step 7: Commit

```bash
git add frontend/src/pages/DashboardPage.tsx frontend/src/pages/DashboardPage.test.tsx
git commit -m "feat: implement Dashboard with next session, next match, last result and offline banner"
```

---

## Self-Review

### Cobertura del spec (§5.2)

| Requisito | Implementado |
|-----------|-------------|
| Próxima sesión de entrenamiento (fecha, equipo) | ✅ Task 1 Step 3 — card con teamName + date |
| Próximo partido (fecha, rival) | ✅ Task 1 Step 3 — card con opponent + date |
| Últimas estadísticas registradas | ✅ Task 1 Step 3 — tarjeta oscura con pts totales, FG% y rebotes del último partido |
| Indicador offline + acciones pendientes | ✅ Task 1 Step 3 — banner amarillo con count (singular/plural) |
| Admin ve resumen global (todos los equipos) | ✅ `getTeams()` devuelve todos para admin; el backend ya filtra para coach |

### Scan de placeholders

Sin TBD, sin "similar al task anterior", sin "add validation" genérico. Todo el código está completo.

### Consistencia de tipos

- `getTeams()` → `Team[]` ✓ (usa `Team` de `api/teams.ts`)
- `getSessions(id)` → `TrainingSession[]` ✓
- `getMatches(id)` → `Match[]` ✓
- `getMatch(teamId, matchId)` → `MatchDetail` ✓ (con `.stats`, `.shot_attempts`, `.events`)
- `teamStats(m: MatchDetail)` accede a `m.stats[i].points`, `.fg_made`, `.fg_attempted`, `.rebounds` — todos existen en `PlayerStats` ✓
- `resultBadge(m: MatchDetail)` accede a `m.score_us`, `m.score_them` — heredados de `Match` vía `MatchDetail extends Match` ✓
- Los mocks de los tests usan los mismos shapes de tipos ✓
