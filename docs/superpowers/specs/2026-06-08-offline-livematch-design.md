# Cola offline para LiveMatch — Spec

**Fecha:** 2026-06-08
**Referencia spec principal:** `docs/superpowers/specs/2026-06-04-edo-app-design.md` §2 (Capacidad offline), §5.3 (Módulo Partidos)

---

## Objetivo

Permitir que el entrenador registre eventos y tiros durante un partido sin conexión. Las acciones se encolan localmente y se sincronizan al reconectar. La UI da feedback optimista — el flujo se resetea normalmente, sin indicadores de "pendiente".

---

## Estado actual

**Ya implementado:**
- `useOfflineStore` con `pendingAttendance[]`, `queue()`, `remove()`
- `useSyncOffline` en `App.tsx` — sincroniza asistencia al reconectar
- `AttendancePage` — encola si `!navigator.onLine`, fallback en catch
- `LiveMatchPage` — llama `recordEvent` y `recordShot` sin manejo offline

**Faltan (alcance de este spec):**
- Colas `pendingEvents[]` y `pendingShots[]` en `useOfflineStore`
- Manejo offline en `handleActionSelect` y `handleResult` de `LiveMatchPage`
- Extensión de `useSyncOffline` para sincronizar eventos y tiros

---

## Cambios necesarios

### 1. `frontend/src/store/offline.ts`

Añadir tipos y colas para eventos y tiros. Renombrar `remove` → `removeAttendance` para simetría.

```typescript
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { EventType, ShotType, ShotZone } from '../api/matches'

export interface PendingAttendance {
  id: string
  teamId: number
  sessionId: number
  records: Array<{ player_id: number; present: boolean; notes?: string }>
  timestamp: number
}

export interface PendingEvent {
  id: string
  teamId: number
  matchId: number
  player_id: number
  event_type: EventType
  quarter: number
  timestamp: number
}

export interface PendingShot {
  id: string
  teamId: number
  matchId: number
  player_id: number
  shot_type: ShotType
  zone: ShotZone | null
  made: boolean
  quarter: number
  timestamp: number
}

interface OfflineState {
  pendingAttendance: PendingAttendance[]
  pendingEvents: PendingEvent[]
  pendingShots: PendingShot[]
  queue: (item: Omit<PendingAttendance, 'id' | 'timestamp'>) => void
  removeAttendance: (id: string) => void
  queueEvent: (item: Omit<PendingEvent, 'id' | 'timestamp'>) => void
  removeEvent: (id: string) => void
  queueShot: (item: Omit<PendingShot, 'id' | 'timestamp'>) => void
  removeShot: (id: string) => void
}

export const useOfflineStore = create<OfflineState>()(
  persist(
    (set) => ({
      pendingAttendance: [],
      pendingEvents: [],
      pendingShots: [],
      queue: (item) =>
        set((s) => ({
          pendingAttendance: [...s.pendingAttendance, { ...item, id: crypto.randomUUID(), timestamp: Date.now() }],
        })),
      removeAttendance: (id) =>
        set((s) => ({ pendingAttendance: s.pendingAttendance.filter((x) => x.id !== id) })),
      queueEvent: (item) =>
        set((s) => ({
          pendingEvents: [...s.pendingEvents, { ...item, id: crypto.randomUUID(), timestamp: Date.now() }],
        })),
      removeEvent: (id) =>
        set((s) => ({ pendingEvents: s.pendingEvents.filter((x) => x.id !== id) })),
      queueShot: (item) =>
        set((s) => ({
          pendingShots: [...s.pendingShots, { ...item, id: crypto.randomUUID(), timestamp: Date.now() }],
        })),
      removeShot: (id) =>
        set((s) => ({ pendingShots: s.pendingShots.filter((x) => x.id !== id) })),
    }),
    { name: 'edo-offline' }
  )
)
```

### 2. `frontend/src/pages/AttendancePage.tsx`

Actualizar la desestructuración de `remove` → `removeAttendance`:

```typescript
const { queue, removeAttendance } = useOfflineStore()
// y donde se usaba remove(id) → removeAttendance(id)  [no hay usos de remove en AttendancePage, solo queue]
```

Nota: `AttendancePage` solo usa `queue`, no `remove`. El rename afecta a `App.tsx` donde sí se usaba `remove`.

### 3. `frontend/src/pages/LiveMatchPage.tsx`

Añadir imports del store y tipos:

```typescript
import { useOfflineStore } from '../store/offline'
```

Añadir al componente:

```typescript
const { queueEvent, queueShot } = useOfflineStore()
const teamId = Number(useSearchParams()[0].get('team') ?? useParams().teamId)
```

Reemplazar `handleActionSelect` (rama de eventos, no tiros):

```typescript
const handleActionSelect = async (action: string) => {
  setSelectedAction(action)
  if (!SHOT_TYPES.has(action)) {
    setSaving(true)
    try {
      if (!navigator.onLine) {
        queueEvent({ teamId, matchId: Number(matchId), player_id: selectedPlayer!.id, event_type: action as EventType, quarter })
      } else {
        try {
          await recordEvent(teamId, Number(matchId), { player_id: selectedPlayer!.id, event_type: action as EventType, quarter })
        } catch {
          queueEvent({ teamId, matchId: Number(matchId), player_id: selectedPlayer!.id, event_type: action as EventType, quarter })
        }
      }
    } finally {
      setSaving(false)
      reset()
    }
    return
  }
  if (action === 'free_throw') {
    setStep('result')
  } else {
    setStep('zone')
  }
}
```

Reemplazar `handleResult`:

```typescript
const handleResult = async (made: boolean) => {
  setSaving(true)
  try {
    if (!navigator.onLine) {
      queueShot({ teamId, matchId: Number(matchId), player_id: selectedPlayer!.id, shot_type: selectedAction as ShotType, zone: selectedZone, made, quarter })
    } else {
      try {
        await recordShot(teamId, Number(matchId), { player_id: selectedPlayer!.id, shot_type: selectedAction as ShotType, zone: selectedZone ?? undefined, made, quarter })
      } catch {
        queueShot({ teamId, matchId: Number(matchId), player_id: selectedPlayer!.id, shot_type: selectedAction as ShotType, zone: selectedZone, made, quarter })
      }
    }
  } finally {
    setSaving(false)
    reset()
  }
}
```

`saveScore` (`updateMatch`) no se encola — es auto-guardado de conveniencia, no stats críticos.

### 4. `frontend/src/App.tsx`

Extender `useSyncOffline` para sincronizar las tres colas:

```typescript
function useSyncOffline() {
  const {
    pendingAttendance, removeAttendance,
    pendingEvents, removeEvent,
    pendingShots, removeShot,
  } = useOfflineStore()

  useEffect(() => {
    async function sync() {
      for (const item of pendingAttendance) {
        try { await saveAttendance(item.teamId, item.sessionId, item.records); removeAttendance(item.id) } catch {}
      }
      for (const item of pendingEvents) {
        try {
          await recordEvent(item.teamId, item.matchId, { player_id: item.player_id, event_type: item.event_type, quarter: item.quarter })
          removeEvent(item.id)
        } catch {}
      }
      for (const item of pendingShots) {
        try {
          await recordShot(item.teamId, item.matchId, { player_id: item.player_id, shot_type: item.shot_type, zone: item.zone ?? undefined, made: item.made, quarter: item.quarter })
          removeShot(item.id)
        } catch {}
      }
    }

    const hasWork = pendingAttendance.length > 0 || pendingEvents.length > 0 || pendingShots.length > 0
    if (navigator.onLine && hasWork) sync()
    window.addEventListener('online', sync)
    return () => window.removeEventListener('online', sync)
  }, [pendingAttendance, pendingEvents, pendingShots, removeAttendance, removeEvent, removeShot])
}
```

Añadir import de `recordEvent` y `recordShot` desde `../api/matches`.

---

## Ficheros

| Fichero | Cambio |
|---------|--------|
| `frontend/src/store/offline.ts` | Añadir `PendingEvent`, `PendingShot`, colas y métodos; renombrar `remove` → `removeAttendance` |
| `frontend/src/App.tsx` | Extender `useSyncOffline` con las dos colas nuevas; renombrar `remove` → `removeAttendance` |
| `frontend/src/pages/LiveMatchPage.tsx` | Offline handling en `handleActionSelect` y `handleResult` |
| `frontend/src/pages/AttendancePage.tsx` | Sin cambio funcional (solo usa `queue`, no `remove`) — verificar que sigue compilando |

Sin cambios de backend. Sin nuevos componentes.

---

## Tests

### `frontend/src/store/offline.test.ts` (nuevo)

| Test | Descripción |
|------|-------------|
| 1 | `queue` añade item con id y timestamp a `pendingAttendance` |
| 2 | `removeAttendance` elimina por id de `pendingAttendance` |
| 3 | `queueEvent` añade item con id y timestamp a `pendingEvents` |
| 4 | `removeEvent` elimina por id de `pendingEvents` |
| 5 | `queueShot` añade item con id y timestamp a `pendingShots` |
| 6 | `removeShot` elimina por id de `pendingShots` |

### `frontend/src/pages/LiveMatchPage.test.tsx` (nuevo)

Mocks: `../api/matches`, `../store/offline`, `../api/players`.

| Test | Descripción |
|------|-------------|
| 1 | Offline: seleccionar acción no-tiro llama a `queueEvent`, no a `recordEvent` |
| 2 | Offline: registrar resultado de tiro llama a `queueShot`, no a `recordShot` |
| 3 | Online + `recordEvent` falla: se llama a `queueEvent` (fallback) |
| 4 | Online + `recordShot` falla: se llama a `queueShot` (fallback) |
| 5 | Tras registrar (online u offline), el flujo resetea al paso 'player' |

---

## Fuera de alcance

- Cola offline para imágenes de ejercicios (requiere IndexedDB)
- Indicador visual de "N eventos pendientes" en LiveMatchPage
- Resolución de conflictos por timestamp (el spec menciona "prevalece el más reciente" pero solo aplica si dos dispositivos editan el mismo partido simultáneamente — caso no habitual)
