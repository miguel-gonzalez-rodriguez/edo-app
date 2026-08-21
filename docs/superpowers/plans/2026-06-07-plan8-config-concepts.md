# Config: Etiquetas de Ejercicios — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implementar `/config/concepts` — página para que el admin gestione las etiquetas (conceptos) de ejercicios: listar, crear y eliminar.

**Architecture:** Backend y API client ya existen. Solo hace falta una página React y cablearla en App.tsx. Un único task.

**Tech Stack:** React 18 + TypeScript + Tailwind CSS, Vitest + React Testing Library.

---

## Ficheros

**Nuevos:**
- `frontend/src/pages/ConceptsPage.tsx`
- `frontend/src/pages/ConceptsPage.test.tsx`

**Modificados:**
- `frontend/src/App.tsx` — añadir ruta `/config/concepts`

---

## APIs existentes (no tocar)

```typescript
// frontend/src/api/concepts.ts — ya existe
export interface Concept { id: number; name: string }
export const getConcepts = () => api.get<Concept[]>('/concepts')
export const createConcept = (name: string) => api.post<Concept>('/concepts', { name })
export const deleteConcept = (id: number) => api.delete<void>(`/concepts/${id}`)
```

```
Backend endpoints — ya existen:
GET    /concepts        → lista todos (autenticado)
POST   /concepts        → crea (admin). 400 si ya existe.
DELETE /concepts/{id}   → elimina (admin). 204.
```

---

## Task 1: ConceptsPage

**Files:**
- Create: `frontend/src/pages/ConceptsPage.test.tsx`
- Create: `frontend/src/pages/ConceptsPage.tsx`
- Modify: `frontend/src/App.tsx`

Layout:
```
← Etiquetas de ejercicios    [input + Añadir]

bote        ×
pase        ×
tiro        ×
1x1         ×
...
```

- [ ] **Step 1: Escribir el test**

```typescript
// frontend/src/pages/ConceptsPage.test.tsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { ConceptsPage } from './ConceptsPage'
import * as conceptsApi from '../api/concepts'

vi.mock('../api/concepts')
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom')
  return { ...actual, useNavigate: () => vi.fn() }
})

const mockConcepts = [
  { id: 1, name: 'bote' },
  { id: 2, name: 'pase' },
  { id: 3, name: 'tiro' },
]

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(conceptsApi.getConcepts).mockResolvedValue(mockConcepts)
  vi.mocked(conceptsApi.createConcept).mockResolvedValue({ id: 4, name: 'defensa' })
  vi.mocked(conceptsApi.deleteConcept).mockResolvedValue(undefined)
})

describe('ConceptsPage', () => {
  it('lista los conceptos existentes', async () => {
    render(<MemoryRouter><ConceptsPage /></MemoryRouter>)
    expect(await screen.findByText('bote')).toBeInTheDocument()
    expect(screen.getByText('pase')).toBeInTheDocument()
    expect(screen.getByText('tiro')).toBeInTheDocument()
  })

  it('crea un concepto al enviar el formulario', async () => {
    render(<MemoryRouter><ConceptsPage /></MemoryRouter>)
    await screen.findByText('bote')
    fireEvent.change(screen.getByPlaceholderText('Nuevo concepto…'), { target: { value: 'defensa' } })
    fireEvent.click(screen.getByRole('button', { name: 'Añadir' }))
    await waitFor(() =>
      expect(conceptsApi.createConcept).toHaveBeenCalledWith('defensa')
    )
  })

  it('elimina un concepto al pulsar ×', async () => {
    render(<MemoryRouter><ConceptsPage /></MemoryRouter>)
    await screen.findByText('bote')
    const deleteButtons = screen.getAllByRole('button', { name: '×' })
    fireEvent.click(deleteButtons[0])
    await waitFor(() =>
      expect(conceptsApi.deleteConcept).toHaveBeenCalledWith(1)
    )
  })

  it('vacía el input tras crear un concepto', async () => {
    render(<MemoryRouter><ConceptsPage /></MemoryRouter>)
    await screen.findByText('bote')
    const input = screen.getByPlaceholderText('Nuevo concepto…')
    fireEvent.change(input, { target: { value: 'defensa' } })
    fireEvent.click(screen.getByRole('button', { name: 'Añadir' }))
    await waitFor(() => expect(conceptsApi.createConcept).toHaveBeenCalled())
    expect(input).toHaveValue('')
  })
})
```

- [ ] **Step 2: Ejecutar test para verificar que falla**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app/frontend"
npx vitest run src/pages/ConceptsPage.test.tsx 2>&1 | tail -5
```

Esperado: error `Cannot find module './ConceptsPage'`

- [ ] **Step 3: Implementar ConceptsPage.tsx**

```typescript
// frontend/src/pages/ConceptsPage.tsx
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getConcepts, createConcept, deleteConcept, type Concept } from '../api/concepts'

export function ConceptsPage() {
  const navigate = useNavigate()
  const [concepts, setConcepts] = useState<Concept[]>([])
  const [loading, setLoading] = useState(true)
  const [newName, setNewName] = useState('')
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    getConcepts().then((c) => { setConcepts(c); setLoading(false) })
  }, [])

  async function handleAdd() {
    const trimmed = newName.trim()
    if (!trimmed) return
    setAdding(true)
    setError(null)
    try {
      const created = await createConcept(trimmed)
      setConcepts((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)))
      setNewName('')
    } catch {
      setError('El concepto ya existe o no se pudo crear')
    } finally {
      setAdding(false)
    }
  }

  async function handleDelete(id: number) {
    await deleteConcept(id)
    setConcepts((prev) => prev.filter((c) => c.id !== id))
  }

  if (loading) return <div className="p-4 text-slate-500">Cargando…</div>

  return (
    <div className="p-4 max-w-lg mx-auto space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="text-slate-500 text-lg">←</button>
        <h1 className="text-xl font-bold text-slate-800">Etiquetas de ejercicios</h1>
      </div>

      <div className="flex gap-2">
        <input
          value={newName}
          onChange={(e) => { setNewName(e.target.value); setError(null) }}
          onKeyDown={(e) => { if (e.key === 'Enter') handleAdd() }}
          placeholder="Nuevo concepto…"
          className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm"
        />
        <button
          onClick={handleAdd}
          disabled={adding || !newName.trim()}
          className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium disabled:opacity-50"
        >
          Añadir
        </button>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="bg-white rounded-xl shadow-sm border border-slate-100 divide-y divide-slate-50">
        {concepts.length === 0 && (
          <p className="p-4 text-slate-400 text-sm text-center">No hay etiquetas todavía</p>
        )}
        {concepts.map((concept) => (
          <div key={concept.id} className="flex items-center justify-between px-4 py-3">
            <span className="text-slate-800 text-sm">{concept.name}</span>
            <button
              onClick={() => handleDelete(concept.id)}
              className="text-slate-400 hover:text-red-500 text-sm font-medium transition-colors"
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Ejecutar tests y verificar que pasan**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app/frontend"
npx vitest run src/pages/ConceptsPage.test.tsx 2>&1 | tail -15
```

Esperado: 4 tests PASS. Si alguno falla, corregir antes de continuar.

- [ ] **Step 5: Añadir ruta en App.tsx**

Añadir el import de `ConceptsPage` junto a los otros imports de páginas, y añadir la ruta después de `/config/seasons`:

```tsx
import { ConceptsPage } from './pages/ConceptsPage'
```

```tsx
<Route path="/config/concepts" element={<AdminRoute><ConceptsPage /></AdminRoute>} />
```

- [ ] **Step 6: Ejecutar suite completa de tests**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app/frontend"
npx vitest run 2>&1 | tail -15
```

Esperado: todos los tests pasan, sin regresiones.

- [ ] **Step 7: TypeScript check**

```bash
npx tsc --noEmit 2>&1 | head -10
```

- [ ] **Step 8: Commit**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app"
git add frontend/src/pages/ConceptsPage.tsx frontend/src/pages/ConceptsPage.test.tsx frontend/src/App.tsx
git commit -m "feat: add ConceptsPage for exercise label management"
```
