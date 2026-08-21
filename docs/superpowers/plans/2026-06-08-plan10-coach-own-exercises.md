# Coach Own Exercises — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Distinguir visualmente en la UI entre ejercicios privados de un entrenador y ejercicios compartidos del club, añadiendo tabs de filtrado y badges de propietario.

**Architecture:** El backend ya implementa toda la lógica (`owner_id`, filtrado por rol, `is_shared`). Solo hay dos cambios: (1) exponer `owner_name` en el schema `ExerciseRead` para que el admin pueda ver a quién pertenece cada ejercicio privado; (2) añadir tabs de scope y badges actualizadas en `ExercisesPage`. El filtrado es en cliente sobre el array ya cargado.

**Tech Stack:** React 18 + TypeScript + Tailwind, Vitest + React Testing Library, FastAPI + Pydantic v2.

---

## Ficheros

**Modificados:**
- `backend/app/schemas/exercise.py` — añadir `owner_name` con `model_validator`
- `frontend/src/api/exercises.ts` — añadir `owner_name: string | null` al tipo `Exercise`
- `frontend/src/pages/ExercisesPage.tsx` — tabs de scope + badges actualizadas

**Creados:**
- `frontend/src/pages/ExercisesPage.test.tsx` — tests de tabs y badges

---

## Contexto de tipos existentes

```typescript
// frontend/src/store/auth.ts
interface AuthUser { id: number; email: string; name: string; role: 'admin' | 'coach' }
export const useAuthStore  // selector → { user: AuthUser | null, isAdmin: () => boolean }

// frontend/src/api/exercises.ts (estado actual)
export interface Exercise {
  id: number; name: string; description: string | null; duration_min: number | null
  category: ExerciseCategory; owner_id: number | null
  concepts: Concept[]; images: ExerciseImage[]
}
// owner_name NO existe todavía — hay que añadirlo

// frontend/src/api/concepts.ts
export const getConcepts: () => Promise<Concept[]>
```

---

## Task 1: Backend — owner_name en ExerciseRead

**Files:**
- Modify: `backend/app/schemas/exercise.py`

- [ ] **Step 1: Reemplazar el contenido de `backend/app/schemas/exercise.py`**

```python
from typing import Any, Optional, List

from pydantic import BaseModel, model_validator

from app.models.exercise import ExerciseCategory


class ConceptCreate(BaseModel):
    name: str


class ConceptRead(BaseModel):
    id: int
    name: str

    model_config = {"from_attributes": True}


class ExerciseImageRead(BaseModel):
    id: int
    url: str

    model_config = {"from_attributes": True}


class ExerciseCreate(BaseModel):
    name: str
    description: Optional[str] = None
    duration_min: Optional[int] = None
    category: ExerciseCategory
    concept_ids: List[int] = []
    is_shared: bool = False


class ExerciseUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    duration_min: Optional[int] = None
    category: Optional[ExerciseCategory] = None
    concept_ids: Optional[List[int]] = None


class ExerciseRead(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    duration_min: Optional[int] = None
    category: ExerciseCategory
    owner_id: Optional[int] = None
    owner_name: Optional[str] = None
    concepts: List[ConceptRead] = []
    images: List[ExerciseImageRead] = []

    model_config = {"from_attributes": True}

    @model_validator(mode='before')
    @classmethod
    def extract_owner_name(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return {
                'id': data.id,
                'name': data.name,
                'description': data.description,
                'duration_min': data.duration_min,
                'category': data.category,
                'owner_id': data.owner_id,
                'owner_name': data.owner.name if data.owner else None,
                'concepts': list(data.concepts),
                'images': list(data.images),
            }
        return data
```

- [ ] **Step 2: Reiniciar el backend y verificar que `owner_name` aparece en la respuesta**

```bash
# Matar el proceso uvicorn existente y reiniciar
cd "/Users/miguel/Proyectos Claude/edo_app/backend"
pkill -f uvicorn || true
uvicorn app.main:app --host 0.0.0.0 --port 8000 &
sleep 2

# Obtener token de admin
TOKEN=$(curl -s -X POST http://localhost:8000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@test.com","password":"admin123"}' | python3 -c "import sys,json; print(json.load(sys.stdin)['access_token'])")

# Verificar que owner_name aparece en la respuesta
curl -s http://localhost:8000/exercises \
  -H "Authorization: Bearer $TOKEN" | python3 -c "import sys,json; exs=json.load(sys.stdin); print('owner_name present:', 'owner_name' in exs[0] if exs else 'no exercises')"
```

Esperado: `owner_name present: True`

- [ ] **Step 3: Commit**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app"
git add backend/app/schemas/exercise.py
git commit -m "feat: expose owner_name in ExerciseRead schema"
```

---

## Task 2: Frontend — tests de ExercisesPage

**Files:**
- Create: `frontend/src/pages/ExercisesPage.test.tsx`

- [ ] **Step 1: Crear el fichero de tests**

```typescript
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { ExercisesPage } from './ExercisesPage'
import * as exercisesApi from '../api/exercises'
import * as conceptsApi from '../api/concepts'
import * as authStore from '../store/auth'

vi.mock('../api/exercises')
vi.mock('../api/concepts')
vi.mock('../store/auth')
vi.mock('react-router-dom', async () => ({
  ...(await vi.importActual('react-router-dom')),
  useNavigate: () => vi.fn(),
}))

const coachUser = { id: 5, name: 'Coach Test', email: 'coach@test.com', role: 'coach' as const }
const adminUser = { id: 1, name: 'Admin', email: 'admin@test.com', role: 'admin' as const }

const sharedEx = {
  id: 1, name: 'Bote cruzado', category: 'tecnica' as const,
  owner_id: null, owner_name: null,
  description: null, duration_min: null, concepts: [], images: [],
}
const ownEx = {
  id: 2, name: 'Mi tiro', category: 'tecnica' as const,
  owner_id: 5, owner_name: 'Coach Test',
  description: null, duration_min: null, concepts: [], images: [],
}
const otherEx = {
  id: 3, name: 'Ejercicio ajeno', category: 'tecnica' as const,
  owner_id: 7, owner_name: 'Otro Coach',
  description: null, duration_min: null, concepts: [], images: [],
}

function mockCoach() {
  vi.mocked(authStore.useAuthStore).mockImplementation((sel: any) =>
    sel({ user: coachUser, isAdmin: () => false, token: 'tok', logout: vi.fn(), setAuth: vi.fn() })
  )
}

function mockAdmin() {
  vi.mocked(authStore.useAuthStore).mockImplementation((sel: any) =>
    sel({ user: adminUser, isAdmin: () => true, token: 'tok', logout: vi.fn(), setAuth: vi.fn() })
  )
}

describe('ExercisesPage — scope tabs (coach)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCoach()
    vi.mocked(conceptsApi.getConcepts).mockResolvedValue([])
    vi.mocked(exercisesApi.getExercises).mockResolvedValue([sharedEx, ownEx])
  })

  it('muestra todos los ejercicios por defecto', async () => {
    render(<MemoryRouter><ExercisesPage /></MemoryRouter>)
    expect(await screen.findByText('Bote cruzado')).toBeInTheDocument()
    expect(screen.getByText('Mi tiro')).toBeInTheDocument()
  })

  it('tab Míos muestra solo ejercicios propios', async () => {
    render(<MemoryRouter><ExercisesPage /></MemoryRouter>)
    await screen.findByText('Bote cruzado')
    fireEvent.click(screen.getByRole('button', { name: 'Míos' }))
    expect(screen.queryByText('Bote cruzado')).not.toBeInTheDocument()
    expect(screen.getByText('Mi tiro')).toBeInTheDocument()
  })

  it('tab Compartidos muestra solo ejercicios del club', async () => {
    render(<MemoryRouter><ExercisesPage /></MemoryRouter>)
    await screen.findByText('Bote cruzado')
    fireEvent.click(screen.getByRole('button', { name: 'Compartidos' }))
    expect(screen.getByText('Bote cruzado')).toBeInTheDocument()
    expect(screen.queryByText('Mi tiro')).not.toBeInTheDocument()
  })

  it('muestra badge "Del club" en ejercicio compartido', async () => {
    render(<MemoryRouter><ExercisesPage /></MemoryRouter>)
    await screen.findByText('Bote cruzado')
    expect(screen.getByText('Del club')).toBeInTheDocument()
  })

  it('muestra badge "Mío" en ejercicio propio', async () => {
    render(<MemoryRouter><ExercisesPage /></MemoryRouter>)
    await screen.findByText('Mi tiro')
    expect(screen.getByText('Mío')).toBeInTheDocument()
  })

  it('no muestra tab Míos para admin', async () => {
    mockAdmin()
    vi.mocked(exercisesApi.getExercises).mockResolvedValue([sharedEx, otherEx])
    render(<MemoryRouter><ExercisesPage /></MemoryRouter>)
    await screen.findByText('Bote cruzado')
    expect(screen.queryByRole('button', { name: 'Míos' })).not.toBeInTheDocument()
  })
})

describe('ExercisesPage — vista admin', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockAdmin()
    vi.mocked(conceptsApi.getConcepts).mockResolvedValue([])
    vi.mocked(exercisesApi.getExercises).mockResolvedValue([sharedEx, ownEx, otherEx])
  })

  it('muestra badge con owner_name en ejercicios privados ajenos', async () => {
    render(<MemoryRouter><ExercisesPage /></MemoryRouter>)
    await screen.findByText('Ejercicio ajeno')
    expect(screen.getByText('Otro Coach')).toBeInTheDocument()
  })

  it('tab Compartidos filtra correctamente para admin', async () => {
    render(<MemoryRouter><ExercisesPage /></MemoryRouter>)
    await screen.findByText('Bote cruzado')
    fireEvent.click(screen.getByRole('button', { name: 'Compartidos' }))
    expect(screen.getByText('Bote cruzado')).toBeInTheDocument()
    expect(screen.queryByText('Mi tiro')).not.toBeInTheDocument()
    expect(screen.queryByText('Ejercicio ajeno')).not.toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Ejecutar los tests para verificar que fallan**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app/frontend"
npx vitest run src/pages/ExercisesPage.test.tsx 2>&1 | tail -20
```

Esperado: 8 tests fallan (el componente no tiene tabs ni badges correctas todavía).

---

## Task 3: Frontend — implementar tabs y badges en ExercisesPage

**Files:**
- Modify: `frontend/src/api/exercises.ts` — añadir `owner_name`
- Modify: `frontend/src/pages/ExercisesPage.tsx` — tabs + badges

- [ ] **Step 1: Añadir `owner_name` al tipo `Exercise` en `frontend/src/api/exercises.ts`**

Localizar la interfaz `Exercise` y añadir el campo `owner_name`:

```typescript
export interface Exercise {
  id: number
  name: string
  description: string | null
  duration_min: number | null
  category: ExerciseCategory
  owner_id: number | null
  owner_name: string | null   // añadir esta línea
  concepts: Concept[]
  images: ExerciseImage[]
}
```

- [ ] **Step 2: Reemplazar el contenido completo de `frontend/src/pages/ExercisesPage.tsx`**

```typescript
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  getExercises,
  type Exercise,
  type ExerciseCategory,
  CATEGORY_LABELS,
} from '../api/exercises'
import { getConcepts, type Concept } from '../api/concepts'
import { useAuthStore } from '../store/auth'

const CATEGORIES = Object.keys(CATEGORY_LABELS) as ExerciseCategory[]

type ScopeFilter = 'all' | 'mine' | 'shared'

export function ExercisesPage() {
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [concepts, setConcepts] = useState<Concept[]>([])
  const [category, setCategory] = useState<ExerciseCategory | ''>('')
  const [conceptId, setConceptId] = useState<number | null>(null)
  const [scope, setScope] = useState<ScopeFilter>('all')
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const isAdmin = useAuthStore((s) => s.isAdmin())

  useEffect(() => {
    getConcepts().then(setConcepts)
  }, [])

  useEffect(() => {
    setLoading(true)
    getExercises({
      category: category || undefined,
      concept_id: conceptId ?? undefined,
    })
      .then(setExercises)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [category, conceptId])

  const filtered = exercises.filter((ex) => {
    if (scope === 'mine') return ex.owner_id === user?.id
    if (scope === 'shared') return ex.owner_id === null
    return true
  })

  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold text-gray-900">Ejercicios</h1>
        <button
          onClick={() => navigate('/exercises/new')}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium"
        >
          + Nuevo
        </button>
      </div>

      {/* Scope tabs */}
      <div className="flex gap-2 mb-3">
        <button
          onClick={() => setScope('all')}
          className={`px-3 py-1.5 rounded-full text-sm font-medium ${
            scope === 'all' ? 'bg-slate-800 text-white' : 'bg-gray-100 text-gray-700'
          }`}
        >
          Todos
        </button>
        {!isAdmin && (
          <button
            onClick={() => setScope('mine')}
            className={`px-3 py-1.5 rounded-full text-sm font-medium ${
              scope === 'mine' ? 'bg-slate-800 text-white' : 'bg-gray-100 text-gray-700'
            }`}
          >
            Míos
          </button>
        )}
        <button
          onClick={() => setScope('shared')}
          className={`px-3 py-1.5 rounded-full text-sm font-medium ${
            scope === 'shared' ? 'bg-slate-800 text-white' : 'bg-gray-100 text-gray-700'
          }`}
        >
          Compartidos
        </button>
      </div>

      {/* Category filter */}
      <div className="flex gap-2 overflow-x-auto pb-2 mb-3">
        <button
          onClick={() => setCategory('')}
          className={`flex-shrink-0 px-3 py-1.5 rounded-full text-sm font-medium ${
            category === '' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'
          }`}
        >
          Todas
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            onClick={() => setCategory(cat === category ? '' : cat)}
            className={`flex-shrink-0 px-3 py-1.5 rounded-full text-sm font-medium ${
              category === cat ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'
            }`}
          >
            {CATEGORY_LABELS[cat]}
          </button>
        ))}
      </div>

      {/* Concept filter */}
      {concepts.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-2 mb-4">
          {concepts.map((c) => (
            <button
              key={c.id}
              onClick={() => setConceptId(conceptId === c.id ? null : c.id)}
              className={`flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border ${
                conceptId === c.id
                  ? 'bg-green-600 text-white border-green-600'
                  : 'bg-white text-gray-600 border-gray-300'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <p className="text-center text-gray-400 py-8">Cargando...</p>
      ) : (
        <div className="space-y-2">
          {filtered.map((ex) => (
            <button
              key={ex.id}
              onClick={() => navigate(`/exercises/${ex.id}`)}
              className="w-full bg-white rounded-xl p-4 text-left shadow-sm border border-gray-100"
            >
              <div className="flex items-start justify-between">
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-gray-900 truncate">{ex.name}</p>
                  <div className="flex gap-2 mt-1 flex-wrap">
                    <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
                      {CATEGORY_LABELS[ex.category]}
                    </span>
                    {ex.duration_min && (
                      <span className="text-xs text-gray-500">{ex.duration_min} min</span>
                    )}
                    {ex.owner_id === null && (
                      <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">
                        Del club
                      </span>
                    )}
                    {ex.owner_id !== null && ex.owner_id === user?.id && (
                      <span className="text-xs bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">
                        Mío
                      </span>
                    )}
                    {ex.owner_id !== null && ex.owner_id !== user?.id && ex.owner_name && (
                      <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                        {ex.owner_name}
                      </span>
                    )}
                  </div>
                  {ex.concepts.length > 0 && (
                    <div className="flex gap-1 mt-1 flex-wrap">
                      {ex.concepts.map((c) => (
                        <span key={c.id} className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                          {c.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <span className="text-gray-400 ml-2">›</span>
              </div>
            </button>
          ))}
          {filtered.length === 0 && (
            <p className="text-center text-gray-400 py-8">No hay ejercicios con estos filtros</p>
          )}
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 3: Ejecutar los tests de ExercisesPage y verificar que pasan**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app/frontend"
npx vitest run src/pages/ExercisesPage.test.tsx 2>&1 | tail -20
```

Esperado: 8 tests PASS.

- [ ] **Step 4: Suite completa**

```bash
npx vitest run 2>&1 | tail -10
```

Esperado: todos los tests pasan.

- [ ] **Step 5: TypeScript**

```bash
npx tsc --noEmit 2>&1 | head -20
```

Esperado: sin errores.

- [ ] **Step 6: Commit**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app"
git add frontend/src/api/exercises.ts frontend/src/pages/ExercisesPage.tsx frontend/src/pages/ExercisesPage.test.tsx
git commit -m "feat: add scope tabs and owner badges to ExercisesPage"
```
