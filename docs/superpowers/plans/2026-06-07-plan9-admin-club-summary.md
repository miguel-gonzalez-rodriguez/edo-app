# Admin Club Summary — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mostrar al admin un resumen de todos los equipos del club con sus stats de temporada desde la pestaña Stats.

**Architecture:** Modificar `StatsPage` para que el admin vea todas las tarjetas de equipo con PJ/V/D/Pts·P calculados desde `getMatches`. Los entrenadores mantienen el comportamiento actual (redirect si 1 equipo, selector si varios). No hace falta página nueva ni hook nuevo.

**Tech Stack:** React 18 + TypeScript + Tailwind, Vitest.

---

## Ficheros

**Modificados:**
- `frontend/src/pages/StatsPage.tsx` — lógica de admin + tarjetas con stats
- `frontend/src/pages/StatsPage.test.tsx` — nuevos tests para la vista admin

---

## Contexto de tipos existentes

```typescript
// frontend/src/api/teams.ts
interface Team { id: number; name: string; category: string; gender: string; season: string; is_active: boolean; coaches: [...] }

// frontend/src/api/matches.ts
interface Match { id: number; opponent: string; date: string; score_us: number | null; score_them: number | null; ... }
export const getMatches = (teamId: number) => api.get<Match[]>(`/teams/${teamId}/matches`)

// frontend/src/store/auth.ts
export const useAuthStore — selector → { user: { role: 'admin' | 'coach' }, isAdmin: () => boolean }
```

---

## Task 1: Admin club summary en StatsPage

**Files:**
- Modify: `frontend/src/pages/StatsPage.tsx`
- Modify: `frontend/src/pages/StatsPage.test.tsx`

### Lógica de StatsPage tras el cambio

```
Admin:
  Cargar teams + matches de cada equipo en paralelo
  Mostrar: "Resumen del club" + tarjetas con PJ / V-D / Pts·P
  Click en tarjeta → /stats/teams/:id

Entrenador (sin cambios):
  Si 1 equipo → Navigate replace a /stats/teams/:id
  Si >1 → lista de tarjetas simple (comportamiento actual)
```

### Cálculo de stats por equipo

```typescript
function calcTeamStats(matches: Match[]) {
  const scored = matches.filter(m => m.score_us !== null && m.score_them !== null)
  const wins = scored.filter(m => m.score_us! > m.score_them!).length
  const losses = scored.filter(m => m.score_us! < m.score_them!).length
  const ptsPerGame = scored.length > 0
    ? scored.reduce((s, m) => s + m.score_us!, 0) / scored.length
    : null
  return { gamesPlayed: scored.length, wins, losses, ptsPerGame }
}
```

- [ ] **Step 1: Leer el test actual de StatsPage**

```bash
cat "/Users/miguel/Proyectos Claude/edo_app/frontend/src/pages/StatsPage.test.tsx"
```

- [ ] **Step 2: Añadir tests para la vista admin**

Los tests existentes prueban el comportamiento de entrenador (1 equipo → redirect, 2 equipos → selector). Añadir al final del fichero de tests existente:

```typescript
// Añadir imports nuevos al principio del test
import * as matchesApi from '../api/matches'
import * as authStore from '../store/auth'

vi.mock('../api/matches')
vi.mock('../store/auth')
```

Y en los tests existentes ya hay mocks de authStore que devuelven coach. Añadir estos nuevos describes:

```typescript
const mockMatchesTeam1: Match[] = [
  { id: 1, team_id: 1, opponent: 'Rival A', date: '2024-10-01', location: 'local', score_us: 72, score_them: 65, notes: null },
  { id: 2, team_id: 1, opponent: 'Rival B', date: '2024-10-15', location: 'visitante', score_us: 58, score_them: 70, notes: null },
]
const mockMatchesTeam2: Match[] = []

const mockTeams2 = [
  { id: 1, name: 'Cadete A', category: 'Cadete', gender: 'masculino' as const, season: '2024-25', is_active: true, coaches: [] },
  { id: 2, name: 'Infantil 2012', category: 'Infantil', gender: 'masculino' as const, season: '2026-27', is_active: true, coaches: [] },
]

function mockAdmin() {
  vi.mocked(authStore.useAuthStore).mockImplementation((sel: any) =>
    sel({ user: { id: 1, name: 'Admin', email: 'a@t.com', role: 'admin' }, isAdmin: () => true, token: 'tok', logout: vi.fn(), setAuth: vi.fn() })
  )
}

describe('StatsPage — admin club summary', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockAdmin()
    vi.mocked(teamsApi.getTeams).mockResolvedValue(mockTeams2)
    vi.mocked(matchesApi.getMatches).mockImplementation((teamId) =>
      teamId === 1
        ? Promise.resolve(mockMatchesTeam1)
        : Promise.resolve(mockMatchesTeam2)
    )
  })

  it('muestra el título Resumen del club', async () => {
    render(<MemoryRouter><StatsPage /></MemoryRouter>)
    expect(await screen.findByText('Resumen del club')).toBeInTheDocument()
  })

  it('muestra ambos equipos con sus nombres', async () => {
    render(<MemoryRouter><StatsPage /></MemoryRouter>)
    expect(await screen.findByText('Cadete A')).toBeInTheDocument()
    expect(screen.getByText('Infantil 2012')).toBeInTheDocument()
  })

  it('muestra PJ correcto para Cadete A (2 partidos jugados)', async () => {
    render(<MemoryRouter><StatsPage /></MemoryRouter>)
    await screen.findByText('Cadete A')
    expect(screen.getByText('2')).toBeInTheDocument()
  })

  it('muestra V/D correcto para Cadete A (1 victoria, 1 derrota)', async () => {
    render(<MemoryRouter><StatsPage /></MemoryRouter>)
    await screen.findByText('Cadete A')
    expect(screen.getByText('1 / 1')).toBeInTheDocument()
  })

  it('muestra Sin partidos para Infantil 2012', async () => {
    render(<MemoryRouter><StatsPage /></MemoryRouter>)
    await screen.findByText('Infantil 2012')
    expect(screen.getByText('Sin partidos')).toBeInTheDocument()
  })
})
```

- [ ] **Step 3: Ejecutar tests para verificar que los nuevos fallan**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app/frontend"
npx vitest run src/pages/StatsPage.test.tsx 2>&1 | tail -15
```

Los 2 tests existentes deben seguir pasando; los 5 nuevos deben fallar.

- [ ] **Step 4: Implementar la vista admin en StatsPage**

Reemplazar el contenido completo de `frontend/src/pages/StatsPage.tsx`:

```typescript
import { useEffect, useState } from 'react'
import { useNavigate, Navigate } from 'react-router-dom'
import { getTeams, type Team } from '../api/teams'
import { getMatches, type Match } from '../api/matches'
import { useAuthStore } from '../store/auth'

function calcTeamStats(matches: Match[]) {
  const scored = matches.filter(m => m.score_us !== null && m.score_them !== null)
  const wins = scored.filter(m => m.score_us! > m.score_them!).length
  const losses = scored.filter(m => m.score_us! < m.score_them!).length
  const ptsPerGame = scored.length > 0
    ? scored.reduce((s, m) => s + m.score_us!, 0) / scored.length
    : null
  return { gamesPlayed: scored.length, wins, losses, ptsPerGame }
}

interface TeamWithStats {
  team: Team
  gamesPlayed: number
  wins: number
  losses: number
  ptsPerGame: number | null
}

export function StatsPage() {
  const navigate = useNavigate()
  const isAdmin = useAuthStore((s) => s.isAdmin())
  const [loading, setLoading] = useState(true)
  const [teams, setTeams] = useState<Team[]>([])
  const [teamsWithStats, setTeamsWithStats] = useState<TeamWithStats[]>([])

  useEffect(() => {
    if (isAdmin) {
      getTeams().then(async (ts) => {
        setTeams(ts)
        const allMatches = await Promise.all(ts.map(t => getMatches(t.id)))
        setTeamsWithStats(ts.map((team, i) => ({ team, ...calcTeamStats(allMatches[i]) })))
        setLoading(false)
      })
    } else {
      getTeams().then(ts => { setTeams(ts); setLoading(false) })
    }
  }, [isAdmin])

  if (loading) return <div className="p-4 text-slate-400 text-sm text-center py-8">Cargando…</div>

  // Vista entrenador — sin cambios
  if (!isAdmin) {
    if (teams.length === 1) return <Navigate to={`/stats/teams/${teams[0].id}`} replace />
    return (
      <div className="p-4 max-w-lg mx-auto space-y-4">
        <h1 className="text-xl font-bold text-slate-800">Estadísticas</h1>
        <div className="space-y-2">
          {teams.map(team => (
            <button
              key={team.id}
              onClick={() => navigate(`/stats/teams/${team.id}`)}
              className="w-full text-left bg-white rounded-xl border border-slate-200 p-4 hover:border-blue-300 transition-colors"
            >
              <p className="font-semibold text-slate-800">{team.name}</p>
              <p className="text-sm text-slate-500 capitalize">{team.category} · {team.gender} · {team.season}</p>
            </button>
          ))}
        </div>
      </div>
    )
  }

  // Vista admin — resumen del club
  return (
    <div className="p-4 max-w-lg mx-auto space-y-4">
      <h1 className="text-xl font-bold text-slate-800">Resumen del club</h1>
      <div className="space-y-3">
        {teamsWithStats.map(({ team, gamesPlayed, wins, losses, ptsPerGame }) => (
          <button
            key={team.id}
            onClick={() => navigate(`/stats/teams/${team.id}`)}
            className="w-full text-left bg-white rounded-xl border border-slate-200 p-4 hover:border-blue-300 transition-colors"
          >
            <div className="flex items-start justify-between mb-2">
              <div>
                <p className="font-semibold text-slate-800">{team.name}</p>
                <p className="text-xs text-slate-500 capitalize">{team.category} · {team.season}</p>
              </div>
              <span className="text-xs text-slate-400">›</span>
            </div>
            {gamesPlayed === 0 ? (
              <p className="text-xs text-slate-400">Sin partidos</p>
            ) : (
              <div className="flex gap-4 text-sm">
                <div className="text-center">
                  <p className="font-bold text-slate-800">{gamesPlayed}</p>
                  <p className="text-xs text-slate-400">PJ</p>
                </div>
                <div className="text-center">
                  <p className="font-bold text-slate-800">{wins} / {losses}</p>
                  <p className="text-xs text-slate-400">V / D</p>
                </div>
                {ptsPerGame !== null && (
                  <div className="text-center">
                    <p className="font-bold text-slate-800">{ptsPerGame.toFixed(1)}</p>
                    <p className="text-xs text-slate-400">Pts/P</p>
                  </div>
                )}
              </div>
            )}
          </button>
        ))}
        {teamsWithStats.length === 0 && (
          <p className="text-center text-slate-400 py-8 text-sm">No hay equipos registrados</p>
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 5: Ejecutar todos los tests de StatsPage y verificar que pasan**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app/frontend"
npx vitest run src/pages/StatsPage.test.tsx 2>&1 | tail -20
```

Esperado: 7 tests PASS (2 existentes + 5 nuevos).

- [ ] **Step 6: Suite completa**

```bash
npx vitest run 2>&1 | tail -10
```

- [ ] **Step 7: TypeScript**

```bash
npx tsc --noEmit 2>&1 | head -10
```

- [ ] **Step 8: Commit**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app"
git add frontend/src/pages/StatsPage.tsx frontend/src/pages/StatsPage.test.tsx
git commit -m "feat: add admin club summary to StatsPage with per-team record"
```
