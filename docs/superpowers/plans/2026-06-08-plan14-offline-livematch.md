# Cola offline para LiveMatch — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permitir que el entrenador registre eventos y tiros en LiveMatchPage sin conexión, encolándolos en Zustand/localStorage y sincronizando al reconectar.

**Architecture:** Se extiende `useOfflineStore` con dos colas nuevas (`pendingEvents`, `pendingShots`). `LiveMatchPage` detecta si está offline (o si la llamada falla) y encola en lugar de llamar a la API. `useSyncOffline` en `App.tsx` sincroniza las tres colas al reconectar. Feedback optimista: la UI resetea normalmente sin indicador de "pendiente".

**Tech Stack:** React 18, Zustand + persist (localStorage), Vitest + React Testing Library.

---

## Ficheros

**Modificados:**
- `frontend/src/store/offline.ts` — añadir `PendingEvent`, `PendingShot`, colas y métodos; renombrar `remove` → `removeAttendance`
- `frontend/src/App.tsx` — renombrar `remove` → `removeAttendance`; extender `useSyncOffline` con las nuevas colas
- `frontend/src/pages/LiveMatchPage.tsx` — import `useOfflineStore`; offline handling en `handleActionSelect` y `handleResult`

**Creados:**
- `frontend/src/store/offline.test.ts` — tests unitarios del store
- `frontend/src/pages/LiveMatchPage.test.tsx` — tests del comportamiento offline

**Sin cambios funcionales:**
- `frontend/src/pages/AttendancePage.tsx` — solo usa `queue`, nunca `remove`; sigue compilando sin tocar

---

## Contexto: estado actual de los ficheros a modificar

```typescript
// frontend/src/store/offline.ts (estado actual — renombrar remove→removeAttendance y añadir colas)
// frontend/src/App.tsx — useSyncOffline usa { pendingAttendance, remove }
// frontend/src/pages/LiveMatchPage.tsx — handleActionSelect y handleResult sin offline handling
```

Los ficheros completos se pueden leer en el repositorio antes de editar.

---

## Task 1: Extender useOfflineStore con colas de eventos y tiros

**Files:**
- Create: `frontend/src/store/offline.test.ts`
- Modify: `frontend/src/store/offline.ts`

- [ ] **Step 1: Escribir los tests que fallan**

Crear `frontend/src/store/offline.test.ts`:

```typescript
import { describe, it, expect, beforeEach } from 'vitest'
import { useOfflineStore } from './offline'

beforeEach(() => {
  useOfflineStore.setState({
    pendingAttendance: [],
    pendingEvents: [],
    pendingShots: [],
  })
})

describe('useOfflineStore — attendance', () => {
  it('queue añade item con id y timestamp a pendingAttendance', () => {
    useOfflineStore.getState().queue({ teamId: 1, sessionId: 2, records: [{ player_id: 3, present: true }] })
    const { pendingAttendance } = useOfflineStore.getState()
    expect(pendingAttendance).toHaveLength(1)
    expect(pendingAttendance[0].id).toBeDefined()
    expect(pendingAttendance[0].timestamp).toBeGreaterThan(0)
    expect(pendingAttendance[0].teamId).toBe(1)
  })

  it('removeAttendance elimina item por id de pendingAttendance', () => {
    useOfflineStore.getState().queue({ teamId: 1, sessionId: 2, records: [] })
    const id = useOfflineStore.getState().pendingAttendance[0].id
    useOfflineStore.getState().removeAttendance(id)
    expect(useOfflineStore.getState().pendingAttendance).toHaveLength(0)
  })
})

describe('useOfflineStore — events', () => {
  it('queueEvent añade item con id y timestamp a pendingEvents', () => {
    useOfflineStore.getState().queueEvent({ teamId: 1, matchId: 5, player_id: 3, event_type: 'rebound', quarter: 2 })
    const { pendingEvents } = useOfflineStore.getState()
    expect(pendingEvents).toHaveLength(1)
    expect(pendingEvents[0].id).toBeDefined()
    expect(pendingEvents[0].timestamp).toBeGreaterThan(0)
    expect(pendingEvents[0].event_type).toBe('rebound')
    expect(pendingEvents[0].matchId).toBe(5)
  })

  it('removeEvent elimina item por id de pendingEvents', () => {
    useOfflineStore.getState().queueEvent({ teamId: 1, matchId: 5, player_id: 3, event_type: 'rebound', quarter: 2 })
    const id = useOfflineStore.getState().pendingEvents[0].id
    useOfflineStore.getState().removeEvent(id)
    expect(useOfflineStore.getState().pendingEvents).toHaveLength(0)
  })
})

describe('useOfflineStore — shots', () => {
  it('queueShot añade item con id y timestamp a pendingShots', () => {
    useOfflineStore.getState().queueShot({ teamId: 1, matchId: 5, player_id: 3, shot_type: 'two_point', zone: 'paint_center', made: true, quarter: 1 })
    const { pendingShots } = useOfflineStore.getState()
    expect(pendingShots).toHaveLength(1)
    expect(pendingShots[0].id).toBeDefined()
    expect(pendingShots[0].timestamp).toBeGreaterThan(0)
    expect(pendingShots[0].made).toBe(true)
    expect(pendingShots[0].shot_type).toBe('two_point')
  })

  it('removeShot elimina item por id de pendingShots', () => {
    useOfflineStore.getState().queueShot({ teamId: 1, matchId: 5, player_id: 3, shot_type: 'free_throw', zone: null, made: false, quarter: 1 })
    const id = useOfflineStore.getState().pendingShots[0].id
    useOfflineStore.getState().removeShot(id)
    expect(useOfflineStore.getState().pendingShots).toHaveLength(0)
  })
})
```

- [ ] **Step 2: Verificar que los tests fallan**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app/frontend"
npx vitest run src/store/offline.test.ts 2>&1 | tail -15
```

Esperado: FAIL — `removeAttendance is not a function`, `pendingEvents is undefined`, etc.

- [ ] **Step 3: Reemplazar el contenido de `frontend/src/store/offline.ts`**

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

- [ ] **Step 4: Verificar que los tests pasan**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app/frontend"
npx vitest run src/store/offline.test.ts 2>&1 | tail -10
```

Esperado: 6 tests PASS.

- [ ] **Step 5: TypeScript**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app/frontend"
npx tsc --noEmit 2>&1 | head -10
```

Esperado: un error en `App.tsx` sobre `remove` (ya no existe) — se corregirá en Task 3. Si hay otros errores, corregirlos.

- [ ] **Step 6: Commit**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app"
git add frontend/src/store/offline.ts frontend/src/store/offline.test.ts
git commit -m "feat: extend useOfflineStore with pendingEvents and pendingShots queues"
```

---

## Task 2: Añadir offline handling a LiveMatchPage

**Files:**
- Create: `frontend/src/pages/LiveMatchPage.test.tsx`
- Modify: `frontend/src/pages/LiveMatchPage.tsx`

- [ ] **Step 1: Escribir los tests que fallan**

Crear `frontend/src/pages/LiveMatchPage.test.tsx`:

```typescript
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest'
import { LiveMatchPage } from './LiveMatchPage'
import * as matchesApi from '../api/matches'
import * as playersApi from '../api/players'

vi.mock('../api/matches')
vi.mock('../api/players')

const mockQueueEvent = vi.fn()
const mockQueueShot = vi.fn()

vi.mock('../store/offline', () => ({
  useOfflineStore: () => ({ queueEvent: mockQueueEvent, queueShot: mockQueueShot }),
}))

const mockMatch = {
  id: 1, team_id: 1, opponent: 'Rival FC', date: '2026-06-08',
  location: null, score_us: null, score_them: null, notes: null,
  stats: [], shot_attempts: [], events: [],
}

const mockPlayers = [
  { id: 1, name: 'García', number: 4, position: 'base', birthdate: null, photo_url: null, is_active: true, team_id: 1 },
]

function renderPage() {
  vi.mocked(matchesApi.getMatch).mockResolvedValue(mockMatch)
  vi.mocked(playersApi.getPlayers).mockResolvedValue(mockPlayers)
  vi.mocked(matchesApi.recordEvent).mockResolvedValue(undefined as never)
  vi.mocked(matchesApi.recordShot).mockResolvedValue(undefined as never)
  return render(
    <MemoryRouter initialEntries={['/matches/1/live?teamId=1']}>
      <Routes>
        <Route path="/matches/:matchId/live" element={<LiveMatchPage />} />
      </Routes>
    </MemoryRouter>
  )
}

describe('LiveMatchPage — offline handling', () => {
  let onlineSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    vi.clearAllMocks()
    onlineSpy = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  })

  afterEach(() => {
    onlineSpy.mockRestore()
  })

  it('offline: registrar evento no llama a recordEvent, llama a queueEvent y resetea', async () => {
    onlineSpy.mockReturnValue(false)
    renderPage()
    await screen.findByText('#4')
    fireEvent.click(screen.getByText('#4'))
    await screen.findByText('Reb')
    fireEvent.click(screen.getByText('Reb'))
    await waitFor(() => expect(mockQueueEvent).toHaveBeenCalledOnce())
    expect(matchesApi.recordEvent).not.toHaveBeenCalled()
    expect(mockQueueEvent).toHaveBeenCalledWith({
      teamId: 1, matchId: 1, player_id: 1, event_type: 'rebound', quarter: 1,
    })
    await screen.findByText('#4') // reset al paso player
  })

  it('offline: registrar tiro libre no llama a recordShot, llama a queueShot y resetea', async () => {
    onlineSpy.mockReturnValue(false)
    renderPage()
    await screen.findByText('#4')
    fireEvent.click(screen.getByText('#4'))
    await screen.findByText('TL')
    fireEvent.click(screen.getByText('TL'))
    await screen.findByText('✓ Anotado')
    fireEvent.click(screen.getByText('✓ Anotado'))
    await waitFor(() => expect(mockQueueShot).toHaveBeenCalledOnce())
    expect(matchesApi.recordShot).not.toHaveBeenCalled()
    expect(mockQueueShot).toHaveBeenCalledWith({
      teamId: 1, matchId: 1, player_id: 1, shot_type: 'free_throw', zone: null, made: true, quarter: 1,
    })
    await screen.findByText('#4') // reset al paso player
  })

  it('online + recordEvent falla: llama a queueEvent como fallback', async () => {
    vi.mocked(matchesApi.recordEvent).mockRejectedValue(new Error('network error'))
    renderPage()
    await screen.findByText('#4')
    fireEvent.click(screen.getByText('#4'))
    await screen.findByText('Reb')
    fireEvent.click(screen.getByText('Reb'))
    await waitFor(() => expect(mockQueueEvent).toHaveBeenCalledOnce())
    expect(matchesApi.recordEvent).toHaveBeenCalledOnce()
  })

  it('online + recordShot falla: llama a queueShot como fallback', async () => {
    vi.mocked(matchesApi.recordShot).mockRejectedValue(new Error('network error'))
    renderPage()
    await screen.findByText('#4')
    fireEvent.click(screen.getByText('#4'))
    await screen.findByText('TL')
    fireEvent.click(screen.getByText('TL'))
    await screen.findByText('✓ Anotado')
    fireEvent.click(screen.getByText('✓ Anotado'))
    await waitFor(() => expect(mockQueueShot).toHaveBeenCalledOnce())
    expect(matchesApi.recordShot).toHaveBeenCalledOnce()
  })

  it('online: evento guardado correctamente llama a recordEvent, no a queueEvent', async () => {
    renderPage()
    await screen.findByText('#4')
    fireEvent.click(screen.getByText('#4'))
    await screen.findByText('Reb')
    fireEvent.click(screen.getByText('Reb'))
    await waitFor(() => expect(matchesApi.recordEvent).toHaveBeenCalledOnce())
    expect(mockQueueEvent).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Verificar que los tests fallan**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app/frontend"
npx vitest run src/pages/LiveMatchPage.test.tsx 2>&1 | tail -15
```

Esperado: FAIL — `queueEvent` / `queueShot` no son llamados porque el componente no tiene offline handling aún.

- [ ] **Step 3: Modificar `frontend/src/pages/LiveMatchPage.tsx`**

Añadir el import del store (después de los imports existentes):

```typescript
import { useOfflineStore } from '../store/offline'
```

Añadir dentro del componente `LiveMatchPage`, justo antes del `useEffect`:

```typescript
const { queueEvent, queueShot } = useOfflineStore()
```

Reemplazar `handleActionSelect` completo:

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

Reemplazar `handleResult` completo:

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

- [ ] **Step 4: Verificar que los tests pasan**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app/frontend"
npx vitest run src/pages/LiveMatchPage.test.tsx 2>&1 | tail -10
```

Esperado: 5 tests PASS.

- [ ] **Step 5: Verificar todos los tests**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app/frontend"
npx vitest run 2>&1 | tail -6
```

Esperado: todos los tests pasan (82+ en 15 ficheros).

- [ ] **Step 6: Commit**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app"
git add frontend/src/pages/LiveMatchPage.tsx frontend/src/pages/LiveMatchPage.test.tsx
git commit -m "feat: add offline handling to LiveMatchPage (queue events and shots when offline)"
```

---

## Task 3: Extender useSyncOffline en App.tsx

**Files:**
- Modify: `frontend/src/App.tsx`

- [ ] **Step 1: Reemplazar `useSyncOffline` y sus imports en `frontend/src/App.tsx`**

Localizar la línea de imports que contiene `useOfflineStore` y `saveAttendance`:

```typescript
import { useOfflineStore } from './store/offline'
import { saveAttendance } from './api/training'
```

Reemplazarla con:

```typescript
import { useOfflineStore } from './store/offline'
import { saveAttendance } from './api/training'
import { recordEvent, recordShot } from './api/matches'
```

Localizar la función `useSyncOffline` completa y reemplazarla con:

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
        try {
          await saveAttendance(item.teamId, item.sessionId, item.records)
          removeAttendance(item.id)
        } catch {}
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

- [ ] **Step 2: Verificar todos los tests**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app/frontend"
npx vitest run 2>&1 | tail -6
```

Esperado: todos los tests pasan (82+ en 15 ficheros).

- [ ] **Step 3: TypeScript**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app/frontend"
npx tsc --noEmit 2>&1 | head -10
```

Esperado: sin errores.

- [ ] **Step 4: Verificar que el build sigue generando el SW**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app/frontend"
npm run build 2>&1 | tail -8
ls dist/sw.js dist/workbox-*.js 2>/dev/null
```

Esperado: `dist/sw.js` y `dist/workbox-*.js` presentes.

- [ ] **Step 5: Commit**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app"
git add frontend/src/App.tsx
git commit -m "feat: extend useSyncOffline to sync queued match events and shots on reconnect"
```
