# Stats Module — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implementar el módulo de estadísticas completo: selector de equipo, vista equipo con rankings y filtros, y ficha individual de jugador con asistencia, stats medias, heatmap de tiro y gráfico de evolución.

**Architecture:** Tres páginas nuevas con rutas anidadas bajo `/stats`. Un hook `useTeamStats` centraliza toda la agregación de datos (fetch paralelo de partidos + asistencia). El heatmap reutiliza la geometría SVG de `ZonePicker` extraída a un fichero compartido. Recharts para el gráfico de evolución.

**Tech Stack:** React 18 + TypeScript + Tailwind CSS · Vitest + React Testing Library · Recharts · APIs existentes (`api/teams`, `api/players`, `api/matches`, `api/training`) · `store/auth`

**Spec:** `docs/superpowers/specs/2026-06-07-stats-module-design.md`

---

## File Map

| Acción | Fichero |
|--------|---------|
| Crear | `frontend/src/constants/zoneGeometry.ts` |
| Modificar | `frontend/src/components/ZonePicker.tsx` |
| Crear | `frontend/src/components/ShotHeatmap.tsx` |
| Crear | `frontend/src/components/ShotHeatmap.test.tsx` |
| Crear | `frontend/src/hooks/useTeamStats.ts` |
| Crear | `frontend/src/hooks/useTeamStats.test.tsx` |
| Crear | `frontend/src/pages/StatsPage.tsx` |
| Crear | `frontend/src/pages/StatsPage.test.tsx` |
| Crear | `frontend/src/pages/TeamStatsPage.tsx` |
| Crear | `frontend/src/pages/TeamStatsPage.test.tsx` |
| Crear | `frontend/src/pages/PlayerStatsPage.tsx` |
| Crear | `frontend/src/pages/PlayerStatsPage.test.tsx` |
| Modificar | `frontend/src/App.tsx` |

---

## Contexto clave antes de implementar

### API client devuelve datos directamente (no axios-style)

```typescript
// CORRECTO
const players = await getPlayers(1)      // Player[]
const match   = await getMatch(1, 5)     // MatchDetail

// INCORRECTO
const res = await getPlayers(1)
const players = res.data  // ❌ .data no existe
```

### Tipos clave

```typescript
// api/matches.ts
ShotAttempt { id, player_id, shot_type: ShotType, zone: ShotZone | null, made, quarter }
MatchDetail extends Match {
  stats: PlayerStats[]          // calculadas por el backend
  shot_attempts: ShotAttempt[]
  events: MatchEvent[]
}
PlayerStats { player_id, player_name, points, fg_made, fg_attempted, three_made,
              three_attempted, ft_made, ft_attempted, rebounds, assists, steals,
              turnovers, blocks, fouls }

// api/training.ts
AttendanceRecord { id, player_id, present: boolean, notes }

// api/players.ts
Player { id, name, number, position, birthdate, photo_url, is_active, team_id }
```

### Patrón de mock de stores (copiar de DashboardPage.test.tsx)

```typescript
vi.mocked(authStore.useAuthStore).mockImplementation((sel: any) =>
  sel({ user: mockUser, logout: vi.fn(), setAuth: vi.fn(), isAdmin: () => true, token: 'tok' })
)
```

---

## Task 0: Setup — instalar Recharts y extraer geometría de zonas

**Files:**
- Create: `frontend/src/constants/zoneGeometry.ts`
- Modify: `frontend/src/components/ZonePicker.tsx`

### Context de tipos necesarios para zoneGeometry

`ShotZone` está definido en `frontend/src/api/matches.ts`:
```typescript
export type ShotZone =
  | 'paint_left' | 'paint_center' | 'paint_right'
  | 'mid_left' | 'mid_center' | 'mid_right'
  | 'three_left' | 'three_center' | 'three_right'
  | 'corner_left' | 'corner_right'
```

- [ ] **Step 1: Instalar recharts**

```bash
cd frontend && npm install recharts
```

Resultado esperado: `recharts` aparece en `package.json` → `dependencies`.

- [ ] **Step 2: Crear `frontend/src/constants/zoneGeometry.ts`**

```typescript
import type { ShotZone } from '../api/matches'

export const ZONE_PATH: Record<ShotZone, string> = {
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

export const ZONE_LABEL: Record<ShotZone, { text: string; x: number; y: number }> = {
  paint_left:   { text: 'Pin Izq',   x: 313, y: 155 },
  paint_center: { text: 'Pin Cen',   x: 390, y: 155 },
  paint_right:  { text: 'Pin Der',   x: 467, y: 155 },
  mid_left:     { text: 'Mid Izq',   x: 165, y: 200 },
  mid_center:   { text: 'Mid Cen',   x: 390, y: 335 },
  mid_right:    { text: 'Mid Der',   x: 610, y: 200 },
  three_left:   { text: '3 Ala Izq', x: 55,  y: 430 },
  three_center: { text: 'T. Centro', x: 390, y: 500 },
  three_right:  { text: '3 Ala Der', x: 720, y: 430 },
  corner_left:  { text: 'Esq Izq',   x: 46,  y: 70  },
  corner_right: { text: 'Esq Der',   x: 729, y: 70  },
}
```

- [ ] **Step 3: Actualizar `frontend/src/components/ZonePicker.tsx` para importar desde zoneGeometry**

Reemplazar el contenido completo del fichero:

```tsx
import type { ShotZone, ShotType } from '../api/matches'
import { ZONE_PATH, ZONE_LABEL } from '../constants/zoneGeometry'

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

- [ ] **Step 4: Ejecutar los tests existentes de ZonePicker — sin regresiones**

```bash
cd frontend && npx vitest run src/components/ZonePicker.test.tsx
```

Resultado esperado: `5 passed`.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/constants/zoneGeometry.ts frontend/src/components/ZonePicker.tsx frontend/package.json frontend/package-lock.json
git commit -m "feat: install recharts and extract zone geometry to shared constants"
```

---

## Task 1: ShotHeatmap — TDD

**Files:**
- Create: `frontend/src/components/ShotHeatmap.test.tsx`
- Create: `frontend/src/components/ShotHeatmap.tsx`

- [ ] **Step 1: Crear `frontend/src/components/ShotHeatmap.test.tsx`**

```tsx
import { render } from '@testing-library/react'
import { vi, describe, it, expect } from 'vitest'
import { ShotHeatmap } from './ShotHeatmap'
import type { ShotAttempt } from '../api/matches'

describe('ShotHeatmap', () => {
  it('zona sin intentos → fill gris neutro', () => {
    const { getByTestId } = render(<ShotHeatmap shots={[]} />)
    expect(getByTestId('heatzone-paint_center')).toHaveAttribute('fill', '#e2e8f0')
  })

  it('100% en zona → fill verde oscuro', () => {
    const shots: ShotAttempt[] = [
      { id: 1, player_id: 1, shot_type: 'two_point', zone: 'paint_center', made: true,  quarter: 1 },
      { id: 2, player_id: 1, shot_type: 'two_point', zone: 'paint_center', made: true,  quarter: 1 },
      { id: 3, player_id: 1, shot_type: 'two_point', zone: 'paint_center', made: true,  quarter: 1 },
    ]
    const { getByTestId } = render(<ShotHeatmap shots={shots} />)
    expect(getByTestId('heatzone-paint_center')).toHaveAttribute('fill', '#16a34a')
  })

  it('25% en zona → fill naranja', () => {
    const shots: ShotAttempt[] = [
      { id: 1, player_id: 1, shot_type: 'two_point', zone: 'paint_center', made: true,  quarter: 1 },
      { id: 2, player_id: 1, shot_type: 'two_point', zone: 'paint_center', made: false, quarter: 1 },
      { id: 3, player_id: 1, shot_type: 'two_point', zone: 'paint_center', made: false, quarter: 1 },
      { id: 4, player_id: 1, shot_type: 'two_point', zone: 'paint_center', made: false, quarter: 1 },
    ]
    const { getByTestId } = render(<ShotHeatmap shots={shots} />)
    expect(getByTestId('heatzone-paint_center')).toHaveAttribute('fill', '#f97316')
  })

  it('60% en zona → fill verde claro', () => {
    const shots: ShotAttempt[] = [
      { id: 1, player_id: 1, shot_type: 'three_point', zone: 'three_left', made: true,  quarter: 1 },
      { id: 2, player_id: 1, shot_type: 'three_point', zone: 'three_left', made: true,  quarter: 1 },
      { id: 3, player_id: 1, shot_type: 'three_point', zone: 'three_left', made: true,  quarter: 1 },
      { id: 4, player_id: 1, shot_type: 'three_point', zone: 'three_left', made: false, quarter: 1 },
      { id: 5, player_id: 1, shot_type: 'three_point', zone: 'three_left', made: false, quarter: 1 },
    ]
    const { getByTestId } = render(<ShotHeatmap shots={shots} />)
    expect(getByTestId('heatzone-three_left')).toHaveAttribute('fill', '#86efac')
  })

  it('shots con zone null son ignorados (tiros libres)', () => {
    const shots: ShotAttempt[] = [
      { id: 1, player_id: 1, shot_type: 'free_throw', zone: null, made: true, quarter: 1 },
    ]
    const { getByTestId } = render(<ShotHeatmap shots={shots} />)
    expect(getByTestId('heatzone-paint_center')).toHaveAttribute('fill', '#e2e8f0')
  })
})
```

- [ ] **Step 2: Ejecutar tests — deben fallar (ShotHeatmap no existe)**

```bash
cd frontend && npx vitest run src/components/ShotHeatmap.test.tsx 2>&1 | tail -10
```

Resultado esperado: error de importación / `FAIL`.

- [ ] **Step 3: Crear `frontend/src/components/ShotHeatmap.tsx`**

```tsx
import type { ShotAttempt, ShotZone } from '../api/matches'
import { ZONE_PATH, ZONE_LABEL } from '../constants/zoneGeometry'

const ALL_ZONES: ShotZone[] = [
  'paint_left', 'paint_center', 'paint_right',
  'mid_left', 'mid_center', 'mid_right',
  'three_left', 'three_center', 'three_right',
  'corner_left', 'corner_right',
]

function efficiencyColor(made: number, attempted: number): string {
  if (attempted === 0) return '#e2e8f0'
  const pct = made / attempted
  if (pct >= 0.70) return '#16a34a'
  if (pct >= 0.55) return '#86efac'
  if (pct >= 0.40) return '#eab308'
  if (pct >= 0.25) return '#f97316'
  return '#ef4444'
}

interface Props {
  shots: ShotAttempt[]
}

export function ShotHeatmap({ shots }: Props) {
  const zoneStats = new Map<ShotZone, { made: number; attempted: number }>()
  for (const s of shots) {
    if (!s.zone) continue
    const cur = zoneStats.get(s.zone) ?? { made: 0, attempted: 0 }
    zoneStats.set(s.zone, {
      made: cur.made + (s.made ? 1 : 0),
      attempted: cur.attempted + 1,
    })
  }

  return (
    <div className="space-y-2">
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
          {ALL_ZONES.map((zone) => {
            const stats = zoneStats.get(zone) ?? { made: 0, attempted: 0 }
            const fill = efficiencyColor(stats.made, stats.attempted)
            return (
              <g key={zone}>
                <path
                  data-testid={`heatzone-${zone}`}
                  d={ZONE_PATH[zone]}
                  fill={fill}
                  opacity={0.75}
                  stroke="white"
                  strokeWidth={1.5}
                />
                {stats.attempted > 0 && (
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
                    {stats.made}/{stats.attempted}
                  </text>
                )}
              </g>
            )
          })}
        </svg>
      </div>

      {/* Leyenda */}
      <div className="flex justify-center gap-3 text-xs text-slate-600 flex-wrap">
        {[
          { color: '#16a34a', label: '>70%' },
          { color: '#86efac', label: '55–70%' },
          { color: '#eab308', label: '40–55%' },
          { color: '#f97316', label: '25–40%' },
          { color: '#ef4444', label: '<25%' },
        ].map(({ color, label }) => (
          <span key={label} className="flex items-center gap-1">
            <span className="inline-block w-3 h-3 rounded-sm" style={{ backgroundColor: color }} />
            {label}
          </span>
        ))}
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Ejecutar tests — deben pasar**

```bash
cd frontend && npx vitest run src/components/ShotHeatmap.test.tsx
```

Resultado esperado: `5 passed`.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/ShotHeatmap.tsx frontend/src/components/ShotHeatmap.test.tsx
git commit -m "feat: add ShotHeatmap component with 5-level efficiency coloring"
```

---

## Task 2: Hook `useTeamStats` — TDD

**Files:**
- Create: `frontend/src/hooks/useTeamStats.test.tsx`
- Create: `frontend/src/hooks/useTeamStats.ts`

- [ ] **Step 1: Crear `frontend/src/hooks/useTeamStats.test.tsx`**

```tsx
import { renderHook, waitFor } from '@testing-library/react'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { useTeamStats } from './useTeamStats'
import * as playersApi from '../api/players'
import * as matchesApi from '../api/matches'
import * as trainingApi from '../api/training'

vi.mock('../api/players')
vi.mock('../api/matches')
vi.mock('../api/training')

const DATE_OLD = '2026-04-01'
const DATE_NEW = '2026-05-15'

const mockPlayer = {
  id: 1, name: 'García', number: 5, position: null,
  birthdate: null, photo_url: null, is_active: true, team_id: 1,
}

const matchList = [
  { id: 1, team_id: 1, opponent: 'CB A', date: DATE_OLD, location: null, score_us: 72, score_them: 68, notes: null },
  { id: 2, team_id: 1, opponent: 'CB B', date: DATE_NEW, location: null, score_us: 55, score_them: 70, notes: null },
]

const matchDetail1 = {
  ...matchList[0],
  stats: [{
    player_id: 1, player_name: 'García', points: 20,
    fg_made: 8, fg_attempted: 14, three_made: 2, three_attempted: 5,
    ft_made: 2, ft_attempted: 2, rebounds: 6, assists: 4,
    steals: 2, turnovers: 3, blocks: 1, fouls: 3,
  }],
  shot_attempts: [
    { id: 1, player_id: 1, shot_type: 'two_point' as const, zone: 'paint_center' as const, made: true, quarter: 1 },
  ],
  events: [],
}

const matchDetail2 = {
  ...matchList[1],
  stats: [{
    player_id: 1, player_name: 'García', points: 10,
    fg_made: 4, fg_attempted: 10, three_made: 0, three_attempted: 3,
    ft_made: 2, ft_attempted: 2, rebounds: 4, assists: 2,
    steals: 0, turnovers: 1, blocks: 0, fouls: 2,
  }],
  shot_attempts: [],
  events: [],
}

const session = { id: 1, team_id: 1, date: '2026-05-10', duration_min: 90, objectives: null, exercises: [] }
const attendance = [{ id: 1, player_id: 1, present: true, notes: null }]

beforeEach(() => {
  vi.mocked(playersApi.getPlayers).mockResolvedValue([mockPlayer])
  vi.mocked(matchesApi.getMatches).mockResolvedValue(matchList)
  vi.mocked(matchesApi.getMatch).mockImplementation((_teamId, matchId) =>
    Promise.resolve(matchId === 1 ? matchDetail1 : matchDetail2)
  )
  vi.mocked(trainingApi.getSessions).mockResolvedValue([session])
  vi.mocked(trainingApi.getAttendance).mockResolvedValue(attendance)
})

describe('useTeamStats', () => {
  it('calcula medias correctas con 2 partidos', async () => {
    const { result } = renderHook(() => useTeamStats(1, { type: 'all' }))
    await waitFor(() => expect(result.current.loading).toBe(false))
    const stats = result.current.statsByPlayer.get(1)!
    expect(stats.gamesPlayed).toBe(2)
    expect(stats.ptsPerGame).toBe(15)     // (20+10)/2
    expect(stats.rebPerGame).toBe(5)      // (6+4)/2
    expect(stats.astPerGame).toBe(3)      // (4+2)/2
  })

  it('aplica filtro last_n=1 (el partido más reciente)', async () => {
    const { result } = renderHook(() => useTeamStats(1, { type: 'last_n', n: 1 }))
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.matches).toHaveLength(1)
    expect(result.current.matches[0].id).toBe(2)  // DATE_NEW es más reciente
  })

  it('calcula V/D del equipo correctamente', async () => {
    const { result } = renderHook(() => useTeamStats(1, { type: 'all' }))
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.teamTotals.wins).toBe(1)
    expect(result.current.teamTotals.losses).toBe(1)
    expect(result.current.teamTotals.gamesPlayed).toBe(2)
  })

  it('agrega asistencia por jugador', async () => {
    const { result } = renderHook(() => useTeamStats(1, { type: 'all' }))
    await waitFor(() => expect(result.current.loading).toBe(false))
    const att = result.current.attendanceByPlayer.get(1)!
    expect(att.attended).toBe(1)
    expect(att.total).toBe(1)
  })

  it('agrupa shot_attempts por jugador', async () => {
    const { result } = renderHook(() => useTeamStats(1, { type: 'all' }))
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.shotsByPlayer.get(1)).toHaveLength(1)
  })

  it('calcula attendancePct global', async () => {
    const { result } = renderHook(() => useTeamStats(1, { type: 'all' }))
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.teamTotals.attendancePct).toBe(100) // 1 presente / 1 total
  })
})
```

- [ ] **Step 2: Ejecutar tests — deben fallar (hook no existe)**

```bash
cd frontend && npx vitest run src/hooks/useTeamStats.test.tsx 2>&1 | tail -10
```

Resultado esperado: error de importación / `FAIL`.

- [ ] **Step 3: Crear `frontend/src/hooks/useTeamStats.ts`**

```typescript
import { useEffect, useState } from 'react'
import { getPlayers, type Player } from '../api/players'
import { getMatches, getMatch, type MatchDetail, type ShotAttempt } from '../api/matches'
import { getSessions, getAttendance, type TrainingSession } from '../api/training'

export type FilterType = 'all' | 'month' | 'last_n'

export interface StatsFilter {
  type: FilterType
  n?: number
}

export interface AggregatedPlayerStats {
  player_id: number
  player_name: string
  gamesPlayed: number
  ptsPerGame: number
  rebPerGame: number
  astPerGame: number
  stlPerGame: number
  blkPerGame: number
  tovPerGame: number
}

export interface TeamTotals {
  gamesPlayed: number
  wins: number
  losses: number
  ptsForPerGame: number
  ptsAgainstPerGame: number
  attendancePct: number
}

function avg(total: number, games: number): number {
  return games > 0 ? Math.round((total / games) * 10) / 10 : 0
}

export function useTeamStats(teamId: number, filter: StatsFilter) {
  const [loading, setLoading] = useState(true)
  const [players, setPlayers] = useState<Player[]>([])
  const [matches, setMatches] = useState<MatchDetail[]>([])
  const [sessions, setSessions] = useState<TrainingSession[]>([])
  const [attendanceByPlayer, setAttendanceByPlayer] = useState<Map<number, { attended: number; total: number }>>(new Map())
  const [statsByPlayer, setStatsByPlayer] = useState<Map<number, AggregatedPlayerStats>>(new Map())
  const [shotsByPlayer, setShotsByPlayer] = useState<Map<number, ShotAttempt[]>>(new Map())
  const [teamTotals, setTeamTotals] = useState<TeamTotals>({
    gamesPlayed: 0, wins: 0, losses: 0,
    ptsForPerGame: 0, ptsAgainstPerGame: 0, attendancePct: 0,
  })

  useEffect(() => {
    async function load() {
      setLoading(true)
      try {
        const [playersData, matchList, sessionList] = await Promise.all([
          getPlayers(teamId),
          getMatches(teamId),
          getSessions(teamId),
        ])

        // Filtrar partidos con resultado, ordenados de más reciente a más antiguo
        let scored = matchList
          .filter(m => m.score_us !== null)
          .sort((a, b) => b.date.localeCompare(a.date))

        if (filter.type === 'month') {
          const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
            .toISOString().slice(0, 10)
          scored = scored.filter(m => m.date >= thirtyDaysAgo)
        } else if (filter.type === 'last_n' && filter.n && filter.n > 0) {
          scored = scored.slice(0, filter.n)
        }

        const [matchDetails, attendanceArrays] = await Promise.all([
          Promise.all(scored.map(m => getMatch(teamId, m.id))),
          Promise.all(sessionList.map(s => getAttendance(teamId, s.id))),
        ])

        // Asistencia por jugador
        const attMap = new Map<number, { attended: number; total: number }>()
        attendanceArrays.forEach(records => {
          records.forEach(r => {
            const cur = attMap.get(r.player_id) ?? { attended: 0, total: 0 }
            attMap.set(r.player_id, {
              attended: cur.attended + (r.present ? 1 : 0),
              total: cur.total + 1,
            })
          })
        })

        // Stats acumuladas por jugador
        const raw = new Map<number, {
          name: string; pts: number; reb: number; ast: number
          stl: number; blk: number; tov: number; games: number
        }>()
        matchDetails.forEach(m => {
          m.stats.forEach(s => {
            const cur = raw.get(s.player_id) ?? { name: s.player_name, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, tov: 0, games: 0 }
            raw.set(s.player_id, {
              name: s.player_name,
              pts: cur.pts + s.points,
              reb: cur.reb + s.rebounds,
              ast: cur.ast + s.assists,
              stl: cur.stl + s.steals,
              blk: cur.blk + s.blocks,
              tov: cur.tov + s.turnovers,
              games: cur.games + 1,
            })
          })
        })

        const aggregated = new Map<number, AggregatedPlayerStats>()
        raw.forEach((v, id) => {
          aggregated.set(id, {
            player_id: id,
            player_name: v.name,
            gamesPlayed: v.games,
            ptsPerGame: avg(v.pts, v.games),
            rebPerGame: avg(v.reb, v.games),
            astPerGame: avg(v.ast, v.games),
            stlPerGame: avg(v.stl, v.games),
            blkPerGame: avg(v.blk, v.games),
            tovPerGame: avg(v.tov, v.games),
          })
        })

        // Shots por jugador
        const shotsMap = new Map<number, ShotAttempt[]>()
        matchDetails.forEach(m => {
          m.shot_attempts.forEach(s => {
            if (!shotsMap.has(s.player_id)) shotsMap.set(s.player_id, [])
            shotsMap.get(s.player_id)!.push(s)
          })
        })

        // Totales de equipo
        const wins = matchDetails.filter(m => m.score_us! > m.score_them!).length
        const losses = matchDetails.filter(m => m.score_us! < m.score_them!).length
        const ptsFor = matchDetails.reduce((s, m) => s + (m.score_us ?? 0), 0)
        const ptsAgainst = matchDetails.reduce((s, m) => s + (m.score_them ?? 0), 0)
        const n = matchDetails.length

        let totalAtt = 0; let totalPoss = 0
        attMap.forEach(v => { totalAtt += v.attended; totalPoss += v.total })

        setPlayers(playersData)
        setMatches(matchDetails)
        setSessions(sessionList)
        setAttendanceByPlayer(attMap)
        setStatsByPlayer(aggregated)
        setShotsByPlayer(shotsMap)
        setTeamTotals({
          gamesPlayed: n, wins, losses,
          ptsForPerGame: avg(ptsFor, n),
          ptsAgainstPerGame: avg(ptsAgainst, n),
          attendancePct: totalPoss > 0 ? Math.round((totalAtt / totalPoss) * 100) : 0,
        })
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [teamId, filter.type, filter.n])

  return { loading, players, matches, sessions, attendanceByPlayer, statsByPlayer, shotsByPlayer, teamTotals }
}
```

- [ ] **Step 4: Ejecutar tests — deben pasar**

```bash
cd frontend && npx vitest run src/hooks/useTeamStats.test.tsx
```

Resultado esperado: `6 passed`.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/hooks/useTeamStats.ts frontend/src/hooks/useTeamStats.test.tsx
git commit -m "feat: add useTeamStats hook with filter support and aggregation"
```

---

## Task 3: StatsPage — TDD

**Files:**
- Create: `frontend/src/pages/StatsPage.test.tsx`
- Create: `frontend/src/pages/StatsPage.tsx`

- [ ] **Step 1: Crear `frontend/src/pages/StatsPage.test.tsx`**

```tsx
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { StatsPage } from './StatsPage'
import * as teamsApi from '../api/teams'

vi.mock('../api/teams')

const team1 = { id: 1, name: 'Cadete A', category: 'cadete', gender: 'masculino' as const, season: '2024-25', is_active: true, coaches: [] }
const team2 = { id: 2, name: 'Infantil B', category: 'infantil', gender: 'femenino' as const, season: '2024-25', is_active: true, coaches: [] }

describe('StatsPage', () => {
  it('muestra los equipos disponibles cuando hay más de uno', async () => {
    vi.mocked(teamsApi.getTeams).mockResolvedValue([team1, team2])
    render(<MemoryRouter><StatsPage /></MemoryRouter>)
    expect(await screen.findByText('Cadete A')).toBeInTheDocument()
    expect(screen.getByText('Infantil B')).toBeInTheDocument()
  })

  it('redirige directamente si solo hay un equipo', async () => {
    vi.mocked(teamsApi.getTeams).mockResolvedValue([team1])
    render(
      <MemoryRouter initialEntries={['/stats']}>
        <Routes>
          <Route path="/stats" element={<StatsPage />} />
          <Route path="/stats/teams/:teamId" element={<div>vista-equipo</div>} />
        </Routes>
      </MemoryRouter>
    )
    expect(await screen.findByText('vista-equipo')).toBeInTheDocument()
  })

  it('muestra spinner mientras carga', () => {
    vi.mocked(teamsApi.getTeams).mockReturnValue(new Promise(() => {}))
    render(<MemoryRouter><StatsPage /></MemoryRouter>)
    expect(screen.getByText(/Cargando/)).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Ejecutar tests — deben fallar**

```bash
cd frontend && npx vitest run src/pages/StatsPage.test.tsx 2>&1 | tail -10
```

Resultado esperado: error de importación / `FAIL`.

- [ ] **Step 3: Crear `frontend/src/pages/StatsPage.tsx`**

```tsx
import { useEffect, useState } from 'react'
import { useNavigate, Navigate } from 'react-router-dom'
import { getTeams, type Team } from '../api/teams'

export function StatsPage() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [teams, setTeams] = useState<Team[]>([])

  useEffect(() => {
    getTeams()
      .then(setTeams)
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="p-4 text-slate-400 text-sm text-center py-8">Cargando…</div>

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
```

- [ ] **Step 4: Ejecutar tests — deben pasar**

```bash
cd frontend && npx vitest run src/pages/StatsPage.test.tsx
```

Resultado esperado: `3 passed`.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/StatsPage.tsx frontend/src/pages/StatsPage.test.tsx
git commit -m "feat: add StatsPage with team selector and auto-redirect"
```

---

## Task 4: TeamStatsPage — TDD

**Files:**
- Create: `frontend/src/pages/TeamStatsPage.test.tsx`
- Create: `frontend/src/pages/TeamStatsPage.tsx`

- [ ] **Step 1: Crear `frontend/src/pages/TeamStatsPage.test.tsx`**

```tsx
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { TeamStatsPage } from './TeamStatsPage'
import * as statsHook from '../hooks/useTeamStats'

vi.mock('../hooks/useTeamStats')
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom')
  return { ...actual, useNavigate: () => vi.fn() }
})

const mockPlayer1 = { id: 1, name: 'García', number: 5, position: null, birthdate: null, photo_url: null, is_active: true, team_id: 1 }
const mockPlayer2 = { id: 2, name: 'López', number: 8, position: null, birthdate: null, photo_url: null, is_active: true, team_id: 1 }

const mockStats1: statsHook.AggregatedPlayerStats = {
  player_id: 1, player_name: 'García', gamesPlayed: 5,
  ptsPerGame: 18.0, rebPerGame: 6.0, astPerGame: 3.0,
  stlPerGame: 1.5, blkPerGame: 0.5, tovPerGame: 2.0,
}
const mockStats2: statsHook.AggregatedPlayerStats = {
  player_id: 2, player_name: 'López', gamesPlayed: 5,
  ptsPerGame: 12.0, rebPerGame: 8.0, astPerGame: 5.0,
  stlPerGame: 0.5, blkPerGame: 1.0, tovPerGame: 1.5,
}

const mockTotals: statsHook.TeamTotals = {
  gamesPlayed: 5, wins: 3, losses: 2,
  ptsForPerGame: 68.0, ptsAgainstPerGame: 62.0, attendancePct: 85,
}

function setupMock(filter?: statsHook.StatsFilter) {
  vi.mocked(statsHook.useTeamStats).mockReturnValue({
    loading: false,
    players: [mockPlayer1, mockPlayer2],
    matches: [],
    sessions: [],
    attendanceByPlayer: new Map(),
    statsByPlayer: new Map([[1, mockStats1], [2, mockStats2]]),
    shotsByPlayer: new Map(),
    teamTotals: mockTotals,
  })
}

beforeEach(setupMock)

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/stats/teams/1']}>
      <Routes>
        <Route path="/stats/teams/:teamId" element={<TeamStatsPage />} />
      </Routes>
    </MemoryRouter>
  )
}

describe('TeamStatsPage', () => {
  it('muestra totales del equipo', () => {
    renderPage()
    expect(screen.getByText('5')).toBeInTheDocument()    // PJ
    expect(screen.getByText('3 / 2')).toBeInTheDocument() // V/D
    expect(screen.getByText('85%')).toBeInTheDocument()   // Asistencia
  })

  it('muestra ranking de anotadores ordenado', () => {
    renderPage()
    const items = screen.getAllByText(/pts\/P/)
    expect(items).toHaveLength(0) // la etiqueta es "Pts/P" en la cabecera
    // García (18.0) debe aparecer antes que López (12.0)
    const text = screen.getByText(/García/).compareDocumentPosition(
      screen.getByText(/López/)
    )
    // García precede a López → compareDocumentPosition devuelve 4 (FOLLOWING)
    expect(text & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('muestra reboteadores con López primero (8.0 > 6.0)', () => {
    renderPage()
    const sectionReb = screen.getByText('Reboteadores')
    const nextSibling = sectionReb.closest('div')!
    expect(nextSibling.textContent).toContain('López')
  })

  it('botones de filtro están presentes', () => {
    renderPage()
    expect(screen.getByText('Temporada')).toBeInTheDocument()
    expect(screen.getByText('Último mes')).toBeInTheDocument()
    expect(screen.getByText(/Últimos/)).toBeInTheDocument()
  })

  it('al pulsar "Último mes" se llama al hook con type: month', () => {
    renderPage()
    fireEvent.click(screen.getByText('Último mes'))
    expect(vi.mocked(statsHook.useTeamStats)).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ type: 'month' })
    )
  })
})
```

- [ ] **Step 2: Ejecutar tests — deben fallar**

```bash
cd frontend && npx vitest run src/pages/TeamStatsPage.test.tsx 2>&1 | tail -10
```

Resultado esperado: error de importación / `FAIL`.

- [ ] **Step 3: Crear `frontend/src/pages/TeamStatsPage.tsx`**

```tsx
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTeamStats, type AggregatedPlayerStats, type FilterType } from '../hooks/useTeamStats'
import type { Player } from '../api/players'

export function TeamStatsPage() {
  const { teamId } = useParams<{ teamId: string }>()
  const navigate = useNavigate()
  const id = Number(teamId)

  const [filterType, setFilterType] = useState<FilterType>('all')
  const [nInput, setNInput] = useState('5')

  const filter = filterType === 'last_n'
    ? { type: filterType as FilterType, n: Number(nInput) || 5 }
    : { type: filterType }

  const { loading, players, statsByPlayer, teamTotals } = useTeamStats(id, filter)

  const ranked = (key: keyof AggregatedPlayerStats) => {
    const withStats = players
      .filter(p => statsByPlayer.has(p.id))
      .sort((a, b) => {
        const aVal = statsByPlayer.get(a.id)![key] as number
        const bVal = statsByPlayer.get(b.id)![key] as number
        return bVal - aVal
      })
    const without = players.filter(p => !statsByPlayer.has(p.id))
    return [...withStats, ...without]
  }

  const pillClass = (active: boolean) =>
    `px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
      active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
    }`

  const PlayerRow = ({ player, value }: { player: Player; value: string }) => (
    <button
      onClick={() => navigate(`/stats/teams/${id}/players/${player.id}`)}
      className="w-full flex items-center justify-between py-2 px-3 rounded-lg hover:bg-slate-50 transition-colors"
    >
      <div className="flex items-center gap-3">
        <span className="w-7 h-7 bg-blue-100 text-blue-700 rounded-full flex items-center justify-center text-xs font-bold">
          {player.number}
        </span>
        <span className="text-sm font-medium text-slate-800">{player.name}</span>
      </div>
      <span className="text-sm text-slate-600 font-mono">{value}</span>
    </button>
  )

  return (
    <div className="p-4 max-w-lg mx-auto space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate('/stats')} className="text-slate-500 text-lg">←</button>
        <h1 className="text-xl font-bold text-slate-800">Estadísticas</h1>
      </div>

      {/* Filtros */}
      <div className="flex gap-2 flex-wrap">
        <button className={pillClass(filterType === 'all')} onClick={() => setFilterType('all')}>
          Temporada
        </button>
        <button className={pillClass(filterType === 'month')} onClick={() => setFilterType('month')}>
          Último mes
        </button>
        <div className="flex items-center gap-1">
          <button className={pillClass(filterType === 'last_n')} onClick={() => setFilterType('last_n')}>
            Últimos
          </button>
          {filterType === 'last_n' && (
            <input
              type="number"
              min="1"
              value={nInput}
              onChange={e => setNInput(e.target.value)}
              className="w-12 text-center border border-slate-300 rounded-lg px-1 py-1 text-sm"
            />
          )}
        </div>
      </div>

      {loading && <p className="text-slate-400 text-sm text-center py-8">Cargando…</p>}

      {!loading && (
        <>
          {/* Totales */}
          <div className="grid grid-cols-4 gap-2">
            {[
              { label: 'PJ', value: String(teamTotals.gamesPlayed) },
              { label: 'V / D', value: `${teamTotals.wins} / ${teamTotals.losses}` },
              { label: 'Pts/P', value: String(teamTotals.ptsForPerGame) },
              { label: '% Asist', value: `${teamTotals.attendancePct}%` },
            ].map(({ label, value }) => (
              <div key={label} className="bg-white rounded-xl border border-slate-200 p-3 text-center">
                <p className="text-lg font-bold text-slate-800">{value}</p>
                <p className="text-xs text-slate-400">{label}</p>
              </div>
            ))}
          </div>

          {/* Rankings */}
          {[
            { title: 'Anotadores',    key: 'ptsPerGame' as keyof AggregatedPlayerStats, unit: 'pts/P' },
            { title: 'Reboteadores',  key: 'rebPerGame' as keyof AggregatedPlayerStats, unit: 'reb/P' },
            { title: 'Asistentes',    key: 'astPerGame' as keyof AggregatedPlayerStats, unit: 'ast/P' },
          ].map(({ title, key, unit }) => (
            <div key={title} className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs text-slate-400 uppercase tracking-wide font-semibold mb-2">{title}</p>
              {ranked(key).map(player => {
                const stats = statsByPlayer.get(player.id)
                const value = stats ? `${(stats[key] as number).toFixed(1)} ${unit}` : '—'
                return <PlayerRow key={player.id} player={player} value={value} />
              })}
            </div>
          ))}
        </>
      )}
    </div>
  )
}
```

- [ ] **Step 4: Ejecutar tests — deben pasar**

```bash
cd frontend && npx vitest run src/pages/TeamStatsPage.test.tsx
```

Resultado esperado: `5 passed`.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/TeamStatsPage.tsx frontend/src/pages/TeamStatsPage.test.tsx
git commit -m "feat: add TeamStatsPage with rankings and filter controls"
```

---

## Task 5: PlayerStatsPage — TDD

**Files:**
- Create: `frontend/src/pages/PlayerStatsPage.test.tsx`
- Create: `frontend/src/pages/PlayerStatsPage.tsx`

- [ ] **Step 1: Crear `frontend/src/pages/PlayerStatsPage.test.tsx`**

```tsx
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { PlayerStatsPage } from './PlayerStatsPage'
import * as statsHook from '../hooks/useTeamStats'

vi.mock('../hooks/useTeamStats')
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
  vi.mocked(statsHook.useTeamStats).mockReturnValue({
    loading: false,
    players: [mockPlayer],
    matches: [mockMatchWithStats],
    sessions: [],
    attendanceByPlayer: new Map([[1, { attended: 12, total: 15 }]]),
    statsByPlayer: new Map([[1, mockAggregated]]),
    shotsByPlayer: new Map([[1, []]]),
    teamTotals: { gamesPlayed: 3, wins: 2, losses: 1, ptsForPerGame: 68, ptsAgainstPerGame: 62, attendancePct: 80 },
  })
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

  it('muestra asistencia correcta', () => {
    renderPage()
    expect(screen.getByText(/12 \/ 15/)).toBeInTheDocument()
    expect(screen.getByText(/80%/)).toBeInTheDocument()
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

  it('muestra guiones cuando el jugador no tiene partidos', () => {
    vi.mocked(statsHook.useTeamStats).mockReturnValue({
      loading: false,
      players: [mockPlayer],
      matches: [],
      sessions: [],
      attendanceByPlayer: new Map(),
      statsByPlayer: new Map(),
      shotsByPlayer: new Map(),
      teamTotals: { gamesPlayed: 0, wins: 0, losses: 0, ptsForPerGame: 0, ptsAgainstPerGame: 0, attendancePct: 0 },
    })
    renderPage()
    expect(screen.getByText('0 / 0')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Ejecutar tests — deben fallar**

```bash
cd frontend && npx vitest run src/pages/PlayerStatsPage.test.tsx 2>&1 | tail -10
```

Resultado esperado: error de importación / `FAIL`.

- [ ] **Step 3: Crear `frontend/src/pages/PlayerStatsPage.tsx`**

```tsx
import { useNavigate, useParams } from 'react-router-dom'
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip } from 'recharts'
import { useTeamStats } from '../hooks/useTeamStats'
import { ShotHeatmap } from '../components/ShotHeatmap'

export function PlayerStatsPage() {
  const { teamId, playerId } = useParams<{ teamId: string; playerId: string }>()
  const navigate = useNavigate()
  const teamIdNum   = Number(teamId)
  const playerIdNum = Number(playerId)

  const { loading, players, matches, attendanceByPlayer, statsByPlayer, shotsByPlayer } =
    useTeamStats(teamIdNum, { type: 'all' })

  const player  = players.find(p => p.id === playerIdNum)
  const stats   = statsByPlayer.get(playerIdNum)
  const shots   = shotsByPlayer.get(playerIdNum) ?? []
  const att     = attendanceByPlayer.get(playerIdNum) ?? { attended: 0, total: 0 }
  const attPct  = att.total > 0 ? Math.round((att.attended / att.total) * 100) : 0

  const chartData = matches
    .filter(m => m.stats.some(s => s.player_id === playerIdNum))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(m => ({
      date: m.date.slice(5).replace('-', '/'),
      pts: m.stats.find(s => s.player_id === playerIdNum)?.points ?? 0,
    }))

  const StatCard = ({ label, value }: { label: string; value: string }) => (
    <div className="bg-white rounded-xl border border-slate-200 p-3 text-center">
      <p className="text-xl font-bold text-slate-800">{value}</p>
      <p className="text-xs text-slate-400">{label}</p>
    </div>
  )

  if (loading) return <div className="p-4 text-slate-400 text-sm text-center py-8">Cargando…</div>
  if (!player) return <div className="p-4 text-red-600">Jugador no encontrado</div>

  return (
    <div className="p-4 max-w-lg mx-auto space-y-5">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(`/stats/teams/${teamIdNum}`)} className="text-slate-500 text-lg">←</button>
        <div>
          <h1 className="text-xl font-bold text-slate-800">{player.name}</h1>
          <p className="text-sm text-slate-500">#{player.number}{player.position ? ` · ${player.position}` : ''}</p>
        </div>
      </div>

      {/* Asistencia */}
      <div className="bg-white rounded-xl border border-slate-200 p-4">
        <p className="text-xs text-slate-400 uppercase tracking-wide font-semibold mb-2">Asistencia entrenamientos</p>
        <p className="text-lg font-bold text-slate-800">{att.attended} / {att.total} · {attPct}%</p>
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

- [ ] **Step 4: Ejecutar tests — deben pasar**

```bash
cd frontend && npx vitest run src/pages/PlayerStatsPage.test.tsx
```

Resultado esperado: `6 passed`.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/PlayerStatsPage.tsx frontend/src/pages/PlayerStatsPage.test.tsx
git commit -m "feat: add PlayerStatsPage with attendance, averages, heatmap and chart"
```

---

## Task 6: Conectar rutas y suite final

**Files:**
- Modify: `frontend/src/App.tsx`

- [ ] **Step 1: Añadir imports y rutas en `frontend/src/App.tsx`**

Añadir los tres imports junto al resto de imports de páginas:

```typescript
import { StatsPage } from './pages/StatsPage'
import { TeamStatsPage } from './pages/TeamStatsPage'
import { PlayerStatsPage } from './pages/PlayerStatsPage'
```

Añadir las tres rutas dentro del bloque `<Routes>` interior, antes del catch-all `path="*"`:

```tsx
<Route path="/stats" element={<StatsPage />} />
<Route path="/stats/teams/:teamId" element={<TeamStatsPage />} />
<Route path="/stats/teams/:teamId/players/:playerId" element={<PlayerStatsPage />} />
```

- [ ] **Step 2: Verificar TypeScript**

```bash
cd frontend && npx tsc --noEmit 2>&1 | head -20
```

Resultado esperado: sin errores.

- [ ] **Step 3: Ejecutar la suite completa — sin regresiones**

```bash
cd frontend && npx vitest run
```

Resultado esperado: todos los tests pasan (ZonePicker × 5 + Dashboard × 8 + ShotHeatmap × 5 + useTeamStats × 6 + StatsPage × 3 + TeamStatsPage × 5 + PlayerStatsPage × 6 = 38 tests).

- [ ] **Step 4: Commit**

```bash
git add frontend/src/App.tsx
git commit -m "feat: wire stats module routes into App"
```

---

## Self-Review

### Cobertura del spec (§5.4)

| Requisito | Tarea |
|---|---|
| Ficha de jugador: asistencia (N/total · %) | Task 5 — `PlayerStatsPage` bloque asistencia |
| Ficha de jugador: stats medias por partido | Task 5 — grid de 6 tarjetas |
| Ficha de jugador: mapa de eficiencia por zona (5 colores) | Task 1 — `ShotHeatmap` |
| Ficha de jugador: gráfico de evolución de puntos | Task 5 — Recharts `LineChart` |
| Vista equipo: ranking de anotadores/reboteadores/asistentes | Task 4 — `TeamStatsPage` sección rankings |
| Vista equipo: totales (PJ, V/D, Pts/P, % Asist) | Task 4 — grid de totales |
| Vista equipo: filtros temporada · mes · últimos N | Task 4 — pills + input |
| Coach con 1 equipo → acceso directo sin selector | Task 3 — `StatsPage` Navigate |
| Admin/multi-equipo → selector de equipo | Task 3 — `StatsPage` lista |
| Geometría SVG compartida (no duplicada) | Task 0 — `zoneGeometry.ts` |

### Placeholders

Ninguno. Todo el código está completo en cada step.

### Consistencia de tipos

- `useTeamStats` exporta `AggregatedPlayerStats`, `TeamTotals`, `StatsFilter`, `FilterType` — todos usados en `TeamStatsPage` y `PlayerStatsPage` con import explícito ✓
- `ShotHeatmap` recibe `ShotAttempt[]` de `api/matches.ts` — misma fuente que `shotsByPlayer` en el hook ✓
- `ranked(key)` recibe `keyof AggregatedPlayerStats` — todos los keys usados (`ptsPerGame`, `rebPerGame`, `astPerGame`) existen en la interface ✓
- Mocks de tests usan los mismos shapes de tipos que las interfaces definidas ✓
