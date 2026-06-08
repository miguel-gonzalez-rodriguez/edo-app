# Session Exercise Picker Filters — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Añadir filtros de ámbito, categoría y concepto al picker de ejercicios en `SessionDetailPage`.

**Architecture:** Un solo fichero modificado (`SessionDetailPage.tsx`) + un fichero de tests nuevo. Se añaden 4 estados de filtro, un `useEffect` reactivo que re-fetcha ejercicios al cambiar categoría/concepto, y scope client-side sobre los datos ya cargados. Los conceptos se cargan una vez al abrir el picker.

**Tech Stack:** React 18 + TypeScript + Tailwind, Vitest + React Testing Library.

---

## Ficheros

**Modificados:**
- `frontend/src/pages/SessionDetailPage.tsx` — añadir filtros al picker

**Creados:**
- `frontend/src/pages/SessionDetailPage.test.tsx` — tests del picker con filtros

---

## Contexto de tipos existentes

```typescript
// frontend/src/api/exercises.ts
export type ExerciseCategory = 'tecnica' | 'tactica_individual' | 'tactica_colectiva' | 'juego_colectivo'
export const CATEGORY_LABELS: Record<ExerciseCategory, string> = { tecnica: 'Técnica', ... }
export const getExercises = (params?: { category?: ExerciseCategory; concept_id?: number }) => ...
// ya importado en SessionDetailPage: getExercises, Exercise, CATEGORY_LABELS
// FALTA importar: ExerciseCategory

// frontend/src/api/concepts.ts
export interface Concept { id: number; name: string }
export const getConcepts = () => api.get<Concept[]>('/concepts')
// NO importado en SessionDetailPage todavía

// frontend/src/store/auth.ts
export const useAuthStore  // selector → { user: { id, role, name } | null, ... }
// NO importado en SessionDetailPage todavía
```

---

## Task 1: Tests (TDD) + Implementación de filtros en SessionDetailPage

**Files:**
- Create: `frontend/src/pages/SessionDetailPage.test.tsx`
- Modify: `frontend/src/pages/SessionDetailPage.tsx`

---

- [ ] **Step 1: Crear `frontend/src/pages/SessionDetailPage.test.tsx`**

```typescript
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { SessionDetailPage } from './SessionDetailPage'
import * as trainingApi from '../api/training'
import * as exercisesApi from '../api/exercises'
import * as conceptsApi from '../api/concepts'

vi.mock('../api/training')
vi.mock('../api/exercises')
vi.mock('../api/concepts')
vi.mock('../store/auth', () => ({
  useAuthStore: vi.fn((selector: (s: unknown) => unknown) =>
    selector({
      user: { id: 1, role: 'coach', name: 'Test Coach' },
      token: 'test-token',
      setAuth: vi.fn(),
      logout: vi.fn(),
      isAdmin: () => false,
    })
  ),
}))

const mockSession = {
  id: 1, date: '2026-06-08', duration_min: 90, objectives: null, team_id: 1,
  exercises: [],
}

const mockExercises = [
  { id: 1, name: 'Tiro libre', category: 'tecnica' as const, owner_id: null, owner_name: null, concepts: [], images: [], description: null, duration_min: null },
  { id: 2, name: 'Defensa 1v1', category: 'tactica_individual' as const, owner_id: 1, owner_name: 'Test Coach', concepts: [], images: [], description: null, duration_min: null },
  { id: 3, name: 'Contraataque', category: 'juego_colectivo' as const, owner_id: null, owner_name: null, concepts: [], images: [], description: null, duration_min: null },
]

const mockConcepts = [
  { id: 10, name: 'Bloqueo directo' },
  { id: 11, name: 'Transición' },
]

function renderPage() {
  vi.mocked(trainingApi.getSession).mockResolvedValue(mockSession)
  vi.mocked(exercisesApi.getExercises).mockResolvedValue(mockExercises)
  vi.mocked(conceptsApi.getConcepts).mockResolvedValue(mockConcepts)
  return render(
    <MemoryRouter initialEntries={['/training/sessions/1?team=1']}>
      <Routes>
        <Route path="/training/sessions/:sessionId" element={<SessionDetailPage />} />
      </Routes>
    </MemoryRouter>
  )
}

async function openPickerInTest() {
  fireEvent.click(screen.getByText('+ Añadir'))
  await screen.findByText('Añadir ejercicio')
}

describe('SessionDetailPage — picker con filtros', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(trainingApi.addExerciseToSession).mockResolvedValue({
      ...mockSession,
      exercises: [{ id: 100, order: 0, exercise: mockExercises[0] }],
    })
  })

  it('muestra tabs de ámbito, chips de categoría y chips de concepto al abrir el picker', async () => {
    renderPage()
    await screen.findByText('+ Añadir')
    await openPickerInTest()

    expect(screen.getByText('Todos')).toBeInTheDocument()
    expect(screen.getByText('Míos')).toBeInTheDocument()
    expect(screen.getByText('Compartidos')).toBeInTheDocument()
    expect(screen.getByText('Todas')).toBeInTheDocument()
    expect(screen.getByText('Técnica')).toBeInTheDocument()
    expect(await screen.findByText('Bloqueo directo')).toBeInTheDocument()
    expect(screen.getByText('Transición')).toBeInTheDocument()
  })

  it('seleccionar categoría relanza getExercises con el parámetro category', async () => {
    renderPage()
    await screen.findByText('+ Añadir')
    await openPickerInTest()

    fireEvent.click(screen.getByText('Técnica'))

    await waitFor(() => {
      expect(exercisesApi.getExercises).toHaveBeenCalledWith(
        expect.objectContaining({ category: 'tecnica' })
      )
    })
  })

  it('seleccionar concepto relanza getExercises con concept_id', async () => {
    renderPage()
    await screen.findByText('+ Añadir')
    await openPickerInTest()
    await screen.findByText('Bloqueo directo')

    fireEvent.click(screen.getByText('Bloqueo directo'))

    await waitFor(() => {
      expect(exercisesApi.getExercises).toHaveBeenCalledWith(
        expect.objectContaining({ concept_id: 10 })
      )
    })
  })

  it('el filtro de ámbito "Míos" filtra client-side sin relanzar getExercises', async () => {
    renderPage()
    await screen.findByText('+ Añadir')
    await openPickerInTest()
    await screen.findByText('Tiro libre')

    const callCountBefore = vi.mocked(exercisesApi.getExercises).mock.calls.length
    fireEvent.click(screen.getByText('Míos'))

    expect(vi.mocked(exercisesApi.getExercises).mock.calls.length).toBe(callCountBefore)
    expect(screen.queryByText('Tiro libre')).not.toBeInTheDocument()
    expect(screen.getByText('Defensa 1v1')).toBeInTheDocument()
  })

  it('añadir ejercicio cierra el picker y aparece en la lista de la sesión', async () => {
    renderPage()
    await screen.findByText('+ Añadir')
    await openPickerInTest()
    await screen.findByText('Tiro libre')

    fireEvent.click(screen.getByRole('button', { name: /tiro libre/i }))

    await waitFor(() => {
      expect(screen.queryByText('Añadir ejercicio')).not.toBeInTheDocument()
    })
    expect(screen.getByText('Ejercicios (1)')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Ejecutar tests para verificar que fallan**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app/frontend"
npx vitest run src/pages/SessionDetailPage.test.tsx 2>&1 | tail -20
```

Esperado: los 5 tests fallan (SessionDetailPage no tiene filtros todavía).

- [ ] **Step 3: Reemplazar el contenido completo de `frontend/src/pages/SessionDetailPage.tsx`**

```typescript
import { useEffect, useState } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import {
  getSession,
  addExerciseToSession,
  removeExerciseFromSession,
  reorderExercises,
  type TrainingSession,
  type SessionExercise,
} from '../api/training'
import { getExercises, type Exercise, type ExerciseCategory, CATEGORY_LABELS } from '../api/exercises'
import { getConcepts, type Concept } from '../api/concepts'
import { useAuthStore } from '../store/auth'

const CATEGORIES = Object.keys(CATEGORY_LABELS) as ExerciseCategory[]

export function SessionDetailPage() {
  const { sessionId } = useParams<{ sessionId: string }>()
  const [searchParams] = useSearchParams()
  const teamId = Number(searchParams.get('team'))
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)

  const [session, setSession] = useState<TrainingSession | null>(null)
  const [loading, setLoading] = useState(true)
  const [showPicker, setShowPicker] = useState(false)
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [adding, setAdding] = useState<number | null>(null)
  const [draggedId, setDraggedId] = useState<number | null>(null)
  const [dragOverId, setDragOverId] = useState<number | null>(null)

  const [pickerCategory, setPickerCategory] = useState<ExerciseCategory | ''>('')
  const [pickerConceptId, setPickerConceptId] = useState<number | null>(null)
  const [pickerScope, setPickerScope] = useState<'all' | 'mine' | 'shared'>('all')
  const [concepts, setConcepts] = useState<Concept[]>([])

  useEffect(() => {
    getSession(teamId, Number(sessionId))
      .then(setSession)
      .finally(() => setLoading(false))
  }, [teamId, sessionId])

  useEffect(() => {
    if (!showPicker) return
    getExercises({
      category: pickerCategory || undefined,
      concept_id: pickerConceptId ?? undefined,
    }).then(setExercises).catch(() => {})
  }, [showPicker, pickerCategory, pickerConceptId])

  function openPicker() {
    getConcepts().then(setConcepts).catch(() => {})
    setShowPicker(true)
  }

  async function handleAddExercise(exerciseId: number) {
    setAdding(exerciseId)
    const updated = await addExerciseToSession(teamId, Number(sessionId), exerciseId)
    setSession(updated)
    setShowPicker(false)
    setAdding(null)
  }

  async function handleRemoveExercise(seId: number) {
    const updated = await removeExerciseFromSession(teamId, Number(sessionId), seId)
    setSession(updated)
  }

  function handleDragStart(se: SessionExercise) {
    setDraggedId(se.id)
  }

  function handleDragOver(e: React.DragEvent, se: SessionExercise) {
    e.preventDefault()
    if (draggedId !== se.id) setDragOverId(se.id)
  }

  async function handleDrop(targetId: number) {
    if (!session || draggedId === null || draggedId === targetId) {
      setDraggedId(null)
      setDragOverId(null)
      return
    }
    const sorted = [...session.exercises].sort((a, b) => a.order - b.order)
    const fromIdx = sorted.findIndex((s) => s.id === draggedId)
    const toIdx = sorted.findIndex((s) => s.id === targetId)
    const reordered = [...sorted]
    const [moved] = reordered.splice(fromIdx, 1)
    reordered.splice(toIdx, 0, moved)
    const newOrder = reordered.map((s) => s.id)
    setSession({ ...session, exercises: reordered.map((s, i) => ({ ...s, order: i })) })
    setDraggedId(null)
    setDragOverId(null)
    const updated = await reorderExercises(teamId, Number(sessionId), newOrder)
    setSession(updated)
  }

  const filteredExercises = exercises.filter((ex) => {
    if (pickerScope === 'mine') return ex.owner_id === user?.id
    if (pickerScope === 'shared') return ex.owner_id === null
    return true
  })

  if (loading) return <div className="p-4 text-center text-gray-400">Cargando...</div>
  if (!session) return <div className="p-4 text-center text-red-500">Sesión no encontrada</div>

  const dateLabel = new Date(session.date + 'T00:00:00').toLocaleDateString('es-ES', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  })

  return (
    <div className="p-4">
      <div className="flex items-center gap-3 mb-2">
        <button onClick={() => navigate('/training')} className="text-blue-600 text-lg">←</button>
        <div className="flex-1">
          <h1 className="text-lg font-bold text-gray-900 capitalize">{dateLabel}</h1>
          <p className="text-sm text-gray-500">
            {session.duration_min ? `${session.duration_min} min` : ''}
          </p>
        </div>
      </div>

      {session.objectives && (
        <div className="bg-blue-50 rounded-xl p-3 mb-4 text-sm text-blue-800">
          <span className="font-semibold">Objetivos:</span> {session.objectives}
        </div>
      )}

      <button
        onClick={() => navigate(`/training/sessions/${sessionId}/attendance?team=${teamId}`)}
        className="w-full bg-green-600 text-white rounded-xl py-3 font-semibold text-sm mb-4"
      >
        ✓ Pasar lista de asistencia
      </button>

      <div className="flex items-center justify-between mb-3">
        <h2 className="font-semibold text-gray-700">Ejercicios ({session.exercises.length})</h2>
        <button
          onClick={openPicker}
          className="text-blue-600 text-sm font-medium"
        >
          + Añadir
        </button>
      </div>

      <div className="space-y-2">
        {[...session.exercises].sort((a, b) => a.order - b.order).map((se, idx) => (
          <div
            key={se.id}
            draggable
            onDragStart={() => handleDragStart(se)}
            onDragOver={(e) => handleDragOver(e, se)}
            onDrop={() => handleDrop(se.id)}
            onDragEnd={() => { setDraggedId(null); setDragOverId(null) }}
            className={`bg-white rounded-xl p-3 flex items-center gap-3 shadow-sm border transition-all cursor-grab active:cursor-grabbing ${
              dragOverId === se.id ? 'border-blue-400 bg-blue-50 scale-[1.02]' : 'border-gray-100'
            } ${draggedId === se.id ? 'opacity-40' : ''}`}
          >
            <span className="text-gray-300 text-sm select-none flex-shrink-0">⠿</span>
            <span className="w-5 h-5 rounded-full bg-gray-100 flex items-center justify-center text-xs font-bold text-gray-500 flex-shrink-0">
              {idx + 1}
            </span>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-gray-900 truncate">{se.exercise.name}</p>
              <p className="text-xs text-gray-500">{CATEGORY_LABELS[se.exercise.category]}</p>
            </div>
            <button
              onClick={() => handleRemoveExercise(se.id)}
              className="text-gray-400 text-lg px-1"
            >
              ×
            </button>
          </div>
        ))}
        {session.exercises.length === 0 && (
          <p className="text-center text-gray-400 py-4 text-sm">Añade ejercicios a esta sesión</p>
        )}
      </div>

      {showPicker && (
        <div className="fixed inset-0 z-40 flex flex-col">
          <div className="flex-1 bg-black/40" onClick={() => setShowPicker(false)} />
          <div className="bg-white rounded-t-2xl max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between p-4 border-b border-gray-100">
              <h3 className="font-semibold text-gray-900">Añadir ejercicio</h3>
              <button onClick={() => setShowPicker(false)} className="text-gray-400 text-xl">×</button>
            </div>

            <div className="flex gap-2 px-4 pt-3 pb-1">
              {(['all', 'mine', 'shared'] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setPickerScope(s)}
                  className={`px-3 py-1.5 rounded-full text-sm font-medium ${
                    pickerScope === s ? 'bg-slate-800 text-white' : 'bg-gray-100 text-gray-700'
                  }`}
                >
                  {s === 'all' ? 'Todos' : s === 'mine' ? 'Míos' : 'Compartidos'}
                </button>
              ))}
            </div>

            <div className="flex gap-2 overflow-x-auto px-4 py-1">
              <button
                onClick={() => setPickerCategory('')}
                className={`flex-shrink-0 px-3 py-1.5 rounded-full text-sm font-medium ${
                  pickerCategory === '' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'
                }`}
              >
                Todas
              </button>
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setPickerCategory(cat === pickerCategory ? '' : cat)}
                  className={`flex-shrink-0 px-3 py-1.5 rounded-full text-sm font-medium ${
                    pickerCategory === cat ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'
                  }`}
                >
                  {CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>

            {concepts.length > 0 && (
              <div className="flex gap-2 overflow-x-auto px-4 py-1">
                {concepts.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setPickerConceptId(pickerConceptId === c.id ? null : c.id)}
                    className={`flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border ${
                      pickerConceptId === c.id
                        ? 'bg-green-600 text-white border-green-600'
                        : 'bg-white text-gray-600 border-gray-300'
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            )}

            <div className="overflow-y-auto flex-1 p-4 space-y-2">
              {filteredExercises.map((ex) => (
                <button
                  key={ex.id}
                  onClick={() => handleAddExercise(ex.id)}
                  disabled={adding === ex.id}
                  className="w-full bg-gray-50 rounded-xl p-3 text-left flex items-center justify-between border border-gray-100 disabled:opacity-50"
                >
                  <div>
                    <p className="font-medium text-gray-900 text-sm">{ex.name}</p>
                    <p className="text-xs text-gray-500">{CATEGORY_LABELS[ex.category]}</p>
                  </div>
                  <span className="text-blue-600 text-lg">+</span>
                </button>
              ))}
              {filteredExercises.length === 0 && (
                <p className="text-center text-gray-400 py-4">No hay ejercicios con estos filtros</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 4: Ejecutar los tests y verificar que pasan**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app/frontend"
npx vitest run src/pages/SessionDetailPage.test.tsx 2>&1 | tail -20
```

Esperado: 5 tests PASS.

- [ ] **Step 5: Suite completa**

```bash
npx vitest run 2>&1 | tail -10
```

Esperado: todos los tests pasan (sin regresiones).

- [ ] **Step 6: TypeScript**

```bash
npx tsc --noEmit 2>&1 | head -10
```

Esperado: sin errores.

- [ ] **Step 7: Commit**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app"
git add frontend/src/pages/SessionDetailPage.tsx frontend/src/pages/SessionDetailPage.test.tsx
git commit -m "feat: add scope, category and concept filters to session exercise picker"
```
