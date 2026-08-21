# Player Photo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Añadir subida y visualización de foto de jugador — avatar en la lista de plantilla y upload en el formulario de edición.

**Architecture:** El backend ya tiene el endpoint `POST /teams/{team_id}/players/{player_id}/photo` y el campo `photo_url` en el schema. Solo hay cambios de frontend: añadir `uploadPhoto` a la API, mostrar avatar condicional en `TeamDetailPage`, y añadir sección de foto en `PlayerFormPage` (solo modo edición, porque el endpoint requiere `player_id`).

**Tech Stack:** React 18 + TypeScript + Tailwind, Vitest + React Testing Library.

---

## Ficheros

**Modificados:**
- `frontend/src/api/players.ts` — añadir `uploadPhoto`
- `frontend/src/pages/TeamDetailPage.tsx` — avatar condicional foto/número
- `frontend/src/pages/PlayerFormPage.tsx` — sección de foto en modo edición

**Creados:**
- `frontend/src/pages/PlayerFormPage.test.tsx` — tests del bloque de foto

---

## Contexto de tipos existentes

```typescript
// frontend/src/api/players.ts (estado actual)
export interface Player {
  id: number; name: string; number: number; position: string | null
  birthdate: string | null; photo_url: string | null
  is_active: boolean; team_id: number
}
export const getPlayers = (teamId: number) => api.get<Player[]>(`/teams/${teamId}/players`)
export const createPlayer = (teamId: number, data: PlayerCreate) => ...
export const updatePlayer = (teamId: number, playerId: number, data) => ...
export const deletePlayer = (teamId: number, playerId: number) => ...
// uploadPhoto NO existe todavía

// frontend/src/store/auth.ts
export const useAuthStore  // selector → { token: string | null }
```

---

## Task 1: uploadPhoto + avatar en TeamDetailPage

**Files:**
- Modify: `frontend/src/api/players.ts`
- Modify: `frontend/src/pages/TeamDetailPage.tsx`

- [ ] **Step 1: Añadir `uploadPhoto` al final de `frontend/src/api/players.ts`**

```typescript
export async function uploadPhoto(teamId: number, playerId: number, file: File): Promise<Player> {
  const { useAuthStore } = await import('../store/auth')
  const token = useAuthStore.getState().token
  const form = new FormData()
  form.append('file', file)
  const resp = await fetch(`/api/teams/${teamId}/players/${playerId}/photo`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  })
  if (!resp.ok) throw new Error('Error al subir foto')
  return resp.json()
}
```

- [ ] **Step 2: Actualizar el avatar en `frontend/src/pages/TeamDetailPage.tsx`**

Localiza este bloque (dentro del `.map((player) => ...)`, es el círculo azul con el dorsal):

```tsx
<div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
  {player.number}
</div>
```

Reemplázalo con:

```tsx
<div className="w-10 h-10 rounded-full flex-shrink-0 overflow-hidden">
  {player.photo_url
    ? <img src={player.photo_url} alt={player.name} className="w-full h-full object-cover" />
    : <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white font-bold text-sm">{player.number}</div>
  }
</div>
```

- [ ] **Step 3: Verificar TypeScript**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app/frontend"
npx tsc --noEmit 2>&1 | head -10
```

Esperado: sin errores.

- [ ] **Step 4: Commit**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app"
git add frontend/src/api/players.ts frontend/src/pages/TeamDetailPage.tsx
git commit -m "feat: add uploadPhoto API function and conditional avatar in TeamDetailPage"
```

---

## Task 2: Sección de foto en PlayerFormPage (TDD)

**Files:**
- Create: `frontend/src/pages/PlayerFormPage.test.tsx`
- Modify: `frontend/src/pages/PlayerFormPage.tsx`

- [ ] **Step 1: Crear `frontend/src/pages/PlayerFormPage.test.tsx`**

```typescript
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { PlayerFormPage } from './PlayerFormPage'
import * as playersApi from '../api/players'

vi.mock('../api/players')
vi.mock('react-router-dom', async () => ({
  ...(await vi.importActual('react-router-dom')),
  useNavigate: () => vi.fn(),
}))

const mockPlayerWithPhoto = {
  id: 10, name: 'Carlos García', number: 7, position: 'base',
  birthdate: null, photo_url: '/uploads/foto.jpg', is_active: true, team_id: 1,
}

const mockPlayerNoPhoto = {
  ...mockPlayerWithPhoto,
  photo_url: null,
}

function renderEdit(player = mockPlayerWithPhoto) {
  vi.mocked(playersApi.getPlayers).mockResolvedValue([player])
  return render(
    <MemoryRouter initialEntries={['/teams/1/players/10/edit']}>
      <Routes>
        <Route path="/teams/:teamId/players/:playerId/edit" element={<PlayerFormPage />} />
      </Routes>
    </MemoryRouter>
  )
}

function renderNew() {
  return render(
    <MemoryRouter initialEntries={['/teams/1/players/new']}>
      <Routes>
        <Route path="/teams/:teamId/players/new" element={<PlayerFormPage />} />
      </Routes>
    </MemoryRouter>
  )
}

describe('PlayerFormPage — foto (modo edición)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(playersApi.updatePlayer).mockResolvedValue(mockPlayerWithPhoto)
  })

  it('muestra la foto cuando el jugador tiene photo_url', async () => {
    renderEdit(mockPlayerWithPhoto)
    const img = await screen.findByRole('img', { name: 'Foto del jugador' })
    expect(img).toHaveAttribute('src', '/uploads/foto.jpg')
  })

  it('muestra placeholder cuando el jugador no tiene photo_url', async () => {
    renderEdit(mockPlayerNoPhoto)
    await screen.findByText('Carlos García')
    expect(screen.queryByRole('img', { name: 'Foto del jugador' })).not.toBeInTheDocument()
    expect(screen.getByText('Cambiar foto')).toBeInTheDocument()
  })

  it('no muestra el bloque de foto en modo nuevo', () => {
    renderNew()
    expect(screen.queryByText('Cambiar foto')).not.toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'Foto del jugador' })).not.toBeInTheDocument()
  })

  it('llama a uploadPhoto y actualiza el preview al seleccionar archivo', async () => {
    const updatedPlayer = { ...mockPlayerNoPhoto, photo_url: '/uploads/nueva.jpg' }
    vi.mocked(playersApi.uploadPhoto).mockResolvedValue(updatedPlayer)

    renderEdit(mockPlayerNoPhoto)
    await screen.findByText('Carlos García')

    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    const file = new File(['img'], 'foto.png', { type: 'image/png' })
    fireEvent.change(input, { target: { files: [file] } })

    await waitFor(() => {
      const img = screen.getByRole('img', { name: 'Foto del jugador' })
      expect(img).toHaveAttribute('src', '/uploads/nueva.jpg')
    })
    expect(playersApi.uploadPhoto).toHaveBeenCalledWith(1, 10, file)
  })

  it('muestra "Subiendo…" mientras carga la foto', async () => {
    let resolve: (p: typeof mockPlayerWithPhoto) => void
    vi.mocked(playersApi.uploadPhoto).mockReturnValue(new Promise(r => { resolve = r }))

    renderEdit(mockPlayerNoPhoto)
    await screen.findByText('Carlos García')

    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(input, { target: { files: [new File(['img'], 'foto.png', { type: 'image/png' })] } })

    expect(await screen.findByText('Subiendo…')).toBeInTheDocument()
    resolve!(mockPlayerWithPhoto)
  })
})
```

- [ ] **Step 2: Ejecutar tests para verificar que fallan**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app/frontend"
npx vitest run src/pages/PlayerFormPage.test.tsx 2>&1 | tail -15
```

Esperado: 5 tests fallan.

- [ ] **Step 3: Reemplazar el contenido completo de `frontend/src/pages/PlayerFormPage.tsx`**

```typescript
import { useEffect, useState } from 'react'
import type { FormEvent, ChangeEvent } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getPlayers, createPlayer, updatePlayer, uploadPhoto, type PlayerCreate } from '../api/players'

export function PlayerFormPage() {
  const { teamId, playerId } = useParams<{ teamId: string; playerId?: string }>()
  const navigate = useNavigate()
  const tId = Number(teamId)
  const isEdit = Boolean(playerId)

  const [name, setName] = useState('')
  const [number, setNumber] = useState('')
  const [position, setPosition] = useState('')
  const [birthdate, setBirthdate] = useState('')
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (isEdit) {
      getPlayers(tId).then((players) => {
        const p = players.find((p) => p.id === Number(playerId))
        if (p) {
          setName(p.name)
          setNumber(String(p.number))
          setPosition(p.position ?? '')
          setBirthdate(p.birthdate ?? '')
          setPhotoUrl(p.photo_url)
        }
      })
    }
  }, [isEdit, playerId, tId])

  async function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const updated = await uploadPhoto(tId, Number(playerId), file)
      setPhotoUrl(updated.photo_url)
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    const data: PlayerCreate = {
      name,
      number: Number(number),
      ...(position && { position }),
      ...(birthdate && { birthdate }),
    }
    try {
      if (isEdit) {
        await updatePlayer(tId, Number(playerId), data)
      } else {
        await createPlayer(tId, data)
      }
      navigate(`/teams/${tId}`)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al guardar')
    } finally {
      setLoading(false)
    }
  }

  const positions = ['base', 'escolta', 'alero', 'ala-pívot', 'pívot']

  return (
    <div className="p-4">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate(`/teams/${tId}`)} className="text-blue-600 text-lg">←</button>
        <h1 className="text-xl font-bold text-gray-900">{isEdit ? 'Editar jugador' : 'Nuevo jugador'}</h1>
      </div>

      {isEdit && (
        <div className="flex flex-col items-center mb-6">
          <div className="w-16 h-16 rounded-full overflow-hidden bg-gray-200 flex items-center justify-center mb-2">
            {photoUrl
              ? <img src={photoUrl} alt="Foto del jugador" className="w-full h-full object-cover" />
              : <span className="text-2xl text-gray-400">📷</span>
            }
          </div>
          <label className="text-sm text-blue-600 font-medium cursor-pointer">
            {uploading ? 'Subiendo…' : 'Cambiar foto'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handlePhotoChange}
              disabled={uploading}
            />
          </label>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Nombre</label>
          <input value={name} onChange={(e) => setName(e.target.value)} required
            className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Dorsal</label>
          <input type="number" value={number} onChange={(e) => setNumber(e.target.value)} required min={0} max={99}
            className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Posición</label>
          <div className="flex flex-wrap gap-2">
            {positions.map((p) => (
              <button type="button" key={p} onClick={() => setPosition(p)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium ${position === p ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'}`}>
                {p}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Fecha de nacimiento</label>
          <input type="date" value={birthdate} onChange={(e) => setBirthdate(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
        </div>
        {error && <p className="text-red-600 text-sm">{error}</p>}
        <button type="submit" disabled={loading}
          className="w-full bg-blue-600 text-white rounded-lg py-3 font-semibold text-base disabled:opacity-50">
          {loading ? 'Guardando...' : isEdit ? 'Guardar cambios' : 'Crear jugador'}
        </button>
      </form>
    </div>
  )
}
```

- [ ] **Step 4: Ejecutar tests y verificar que pasan**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app/frontend"
npx vitest run src/pages/PlayerFormPage.test.tsx 2>&1 | tail -15
```

Esperado: 5 tests PASS.

- [ ] **Step 5: Suite completa**

```bash
npx vitest run 2>&1 | tail -10
```

Esperado: todos los tests pasan.

- [ ] **Step 6: TypeScript**

```bash
npx tsc --noEmit 2>&1 | head -10
```

Esperado: sin errores.

- [ ] **Step 7: Commit**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app"
git add frontend/src/pages/PlayerFormPage.tsx frontend/src/pages/PlayerFormPage.test.tsx
git commit -m "feat: add photo upload section to PlayerFormPage"
```
