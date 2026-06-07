# Módulo de Estadísticas — Spec

**Fecha:** 2026-06-07
**Referencia spec principal:** `docs/superpowers/specs/2026-06-04-edo-app-design.md` §5.4

---

## 1. Objetivo

Implementar el módulo de estadísticas accesible desde la pestaña "Stats" del nav inferior. Muestra stats agregadas por equipo y por jugador, calculadas en el cliente a partir de los endpoints existentes.

---

## 2. Rutas

```
/stats                                      → StatsPage
/stats/teams/:teamId                        → TeamStatsPage
/stats/teams/:teamId/players/:playerId      → PlayerStatsPage
```

**Comportamiento de `StatsPage`:**
- Carga `getTeams()`
- Si solo hay un equipo → `<Navigate to="/stats/teams/:id" replace />`
- Si hay varios → lista de tarjetas de equipo para seleccionar

---

## 3. Ficheros nuevos

| Fichero | Propósito |
|---|---|
| `frontend/src/pages/StatsPage.tsx` | Entrada / selector de equipo |
| `frontend/src/pages/StatsPage.test.tsx` | Tests de StatsPage |
| `frontend/src/pages/TeamStatsPage.tsx` | Vista equipo con rankings y filtros |
| `frontend/src/pages/TeamStatsPage.test.tsx` | Tests de TeamStatsPage |
| `frontend/src/pages/PlayerStatsPage.tsx` | Ficha individual de jugador |
| `frontend/src/pages/PlayerStatsPage.test.tsx` | Tests de PlayerStatsPage |
| `frontend/src/components/ShotHeatmap.tsx` | SVG heatmap de eficiencia por zona |
| `frontend/src/components/ShotHeatmap.test.tsx` | Tests de ShotHeatmap |
| `frontend/src/hooks/useTeamStats.ts` | Hook de agregación de datos |

**Ficheros modificados:**
| Fichero | Cambio |
|---|---|
| `frontend/src/App.tsx` | Añadir las 3 nuevas rutas |

**Dependencia nueva:**
```bash
cd frontend && npm install recharts
```

---

## 4. Hook `useTeamStats`

### Signatura

```typescript
type FilterType = 'all' | 'month' | 'last_n'

interface StatsFilter {
  type: FilterType
  n?: number  // solo usado cuando type === 'last_n'
}

interface AggregatedPlayerStats {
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

interface TeamTotals {
  gamesPlayed: number
  wins: number
  losses: number
  ptsForPerGame: number
  ptsAgainstPerGame: number
  attendancePct: number  // % global de asistencia a entrenamientos
}

function useTeamStats(teamId: number, filter: StatsFilter): {
  loading: boolean
  players: Player[]
  matches: MatchDetail[]
  sessions: TrainingSession[]
  attendanceByPlayer: Map<number, { attended: number; total: number }>
  statsByPlayer: Map<number, AggregatedPlayerStats>
  shotsByPlayer: Map<number, ShotAttempt[]>
  teamTotals: TeamTotals
}
```

### Proceso de carga

1. En paralelo: `getPlayers(teamId)`, `getMatches(teamId)`, `getSessions(teamId)`
2. Aplicar filtro sobre la lista de partidos:
   - `all` → todos los partidos con resultado (`score_us !== null`)
   - `month` → partidos de los últimos 30 días
   - `last_n` → los últimos N partidos ordenados por fecha descendente
3. `getMatch(teamId, matchId)` en paralelo para cada partido filtrado
4. `getAttendance(teamId, sessionId)` en paralelo para cada sesión
5. Agregar:
   - `statsByPlayer`: suma de stats de cada `MatchDetail.stats`, dividida por `gamesPlayed`
   - `shotsByPlayer`: todos los `ShotAttempt` de cada partido, agrupados por `player_id`
   - `attendanceByPlayer`: por jugador, `attended` = sesiones donde `present === true`, `total` = total de sesiones
   - `teamTotals`: calculado sobre los partidos filtrados que tengan score

### Lógica de fechas

```typescript
const today = new Date().toISOString().slice(0, 10)  // "YYYY-MM-DD"
const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
```

---

## 5. `StatsPage`

### Estado
- `teams: Team[]`
- `loading: boolean`

### Render
```
Cabecera: "Estadísticas"
Si loading → spinner
Si 1 equipo → <Navigate replace />
Si >1 equipos → lista de tarjetas (nombre, categoría, temporada)
  → onClick: navigate('/stats/teams/:id')
```

---

## 6. `TeamStatsPage`

### Estado local
- `filter: StatsFilter` — inicial: `{ type: 'all' }`
- `nInput: string` — valor del input "últimos N"

Datos: `useTeamStats(teamId, filter)`

### Estructura visual

```
← [Nombre del equipo]

[Temporada] [Último mes] [Últimos N ___]
                                    ↑ input numérico inline

┌─────┬─────┬──────────┬───────────┐
│ PJ  │ V/D │ Pts/P    │ % Asist   │
└─────┴─────┴──────────┴───────────┘

Anotadores
  1. Jugador A  —  18.3 pts/P   →
  2. Jugador B  —  12.1 pts/P   →
  ...

Reboteadores
  1. Jugador C  —  7.2 reb/P    →
  ...

Asistentes
  1. Jugador D  —  5.0 ast/P    →
  ...
```

Cada fila de jugador navega a `/stats/teams/:teamId/players/:playerId`.

Los rankings muestran todos los jugadores ordenados descendente por la métrica. Jugadores sin partidos aparecen al final con `—`.

---

## 7. `PlayerStatsPage`

### Datos
- Recibe `teamId` y `playerId` de los params
- Llama a `useTeamStats(teamId, { type: 'all' })` (siempre temporada completa para la ficha individual)
- Filtra los datos del hook para el `playerId` concreto

### Estructura visual

```
← [Nombre · #Dorsal]

┌─────────────────────────────────────┐
│  Asistencia                         │
│  12 / 15 entrenamientos · 80%       │
│  ████████████████░░░░  (barra)      │
└─────────────────────────────────────┘

┌──────┬──────┬──────┐
│ Pts  │ Reb  │ Ast  │
│ 18.3 │  7.2 │  5.0 │
└──────┴──────┴──────┘
┌──────┬──────┬──────┐
│ Rob  │ Tap  │ Pérd │
│  1.2 │  0.5 │  2.1 │
└──────┴──────┴──────┘

Eficiencia de tiro por zona
[ShotHeatmap SVG]
[Leyenda de colores]

Puntos por partido
[LineChart de Recharts]
  eje X: fecha abreviada (dd/mm)
  eje Y: puntos
```

---

## 8. Componente `ShotHeatmap`

### Props
```typescript
interface Props {
  shots: ShotAttempt[]  // todos los intentos del jugador
}
```

### Lógica
1. Agrupar `shots` por `zone` (ignorar `zone === null`, que son tiros libres)
2. Para cada zona calcular `{ made, attempted }` → `pct = made / attempted`
3. Asignar color según:
   - Sin intentos → `#e2e8f0` (gris neutro)
   - `pct < 0.25`  → `#ef4444` (rojo)
   - `pct < 0.40`  → `#f97316` (naranja)
   - `pct < 0.55`  → `#eab308` (amarillo)
   - `pct < 0.70`  → `#86efac` (verde claro)
   - `pct >= 0.70` → `#16a34a` (verde oscuro)
4. Renderizar el SVG con los mismos `ZONE_PATH` que `ZonePicker`, pero coloreando con el mapa de eficiencia en vez de permitir selección
5. Mostrar el ratio `made/attempted` como label sobre cada zona con intentos

### Leyenda
Cinco rectángulos de color con etiquetas: `<25%` · `25–40%` · `40–55%` · `55–70%` · `>70%`

### Reutilización
Extraer `ZONE_PATH` y `ZONE_LABEL` de `ZonePicker.tsx` a un fichero compartido `constants/zoneGeometry.ts` para que ambos componentes los importen. No duplicar la geometría.

---

## 9. Gráfico de evolución (Recharts)

```typescript
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'

// datos: partidos ordenados por fecha ascendente donde el jugador tiene stats
const data = matches
  .filter(m => m.stats.some(s => s.player_id === playerId))
  .sort((a, b) => a.date.localeCompare(b.date))
  .map(m => ({
    date: m.date.slice(5),  // "MM-DD"
    pts: m.stats.find(s => s.player_id === playerId)?.points ?? 0,
  }))
```

Mock en tests: `vi.mock('recharts', () => ({ ResponsiveContainer: ..., LineChart: ..., ... }))`

---

## 10. Tests

### `ShotHeatmap.test.tsx`
- Zona con 0 intentos → fill `#e2e8f0`
- Zona con 3/4 intentos (75%) → fill `#16a34a`
- Zona con 1/4 intentos (25%) → fill `#f97316`

### `StatsPage.test.tsx`
- 1 equipo → redirige a `/stats/teams/1`
- 2 equipos → muestra los nombres de ambos

### `TeamStatsPage.test.tsx`
- Muestra totales correctos (PJ, V/D, pts/P)
- Filtro "últimos N" con N=2 acota la lista a 2 partidos
- Rankings ordenados correctamente

### `PlayerStatsPage.test.tsx`
- Asistencia: `12 / 15 · 80%` con los mocks correctos
- Stats medias calculadas con 1 decimal
- Sin partidos → stats en `0.0`

---

## 11. Contexto de tipos disponibles

```typescript
// Importar de api/matches.ts
ShotAttempt { player_id, shot_type, zone, made, quarter }
MatchDetail extends Match { stats: PlayerStats[], shot_attempts: ShotAttempt[], events: MatchEvent[] }
PlayerStats { player_id, player_name, points, fg_made, fg_attempted, three_made, three_attempted,
              ft_made, ft_attempted, rebounds, assists, steals, turnovers, blocks, fouls }

// Importar de api/training.ts
AttendanceRecord { id, player_id, present, notes }

// Importar de api/players.ts
Player { id, name, number, position, ... }
```

---

## 12. Fuera de alcance (esta versión)

- Comparativa entre jugadores
- Exportar stats a PDF/CSV
- Stats de tiros libres en el heatmap (zone === null → se ignoran)
- Vista admin global de todos los equipos (se implementará después)
