# Foto de jugador — Spec

**Fecha:** 2026-06-08
**Referencia spec principal:** `docs/superpowers/specs/2026-06-04-edo-app-design.md` §4 (Modelo Player)

---

## Objetivo

Permitir subir y ver la foto de un jugador. El backend está completamente implementado (`photo_url` en modelo, `PlayerRead` schema, endpoint `POST /teams/{team_id}/players/{player_id}/photo`). Solo hay cambios de frontend.

---

## Estado actual

**Backend — completamente implementado:**
- `Player.photo_url: Optional[str]` — nullable FK a `/uploads/<uuid>.<ext>`
- `PlayerRead` expone `photo_url`
- `POST /teams/{team_id}/players/{player_id}/photo` — multipart upload, acepta jpg/png/webp, devuelve `PlayerRead`

**Frontend — parcialmente implementado:**
- `Player` interface tiene `photo_url: string | null` ✓
- `TeamDetailPage` — muestra círculo azul con dorsal, ignora `photo_url`
- `PlayerFormPage` — no tiene sección de foto
- `api/players.ts` — no tiene función `uploadPhoto`

---

## Cambios necesarios

### 1. `frontend/src/api/players.ts` — añadir `uploadPhoto`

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

### 2. `frontend/src/pages/TeamDetailPage.tsx` — avatar condicional

El círculo del dorsal se reemplaza por lógica condicional:
- `photo_url` existe → `<img>` con `object-cover` en círculo de 40×40
- `photo_url` null → círculo azul con el número (comportamiento actual)

```tsx
<div className="w-10 h-10 rounded-full flex-shrink-0 overflow-hidden">
  {player.photo_url
    ? <img src={player.photo_url} alt={player.name} className="w-full h-full object-cover" />
    : <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white font-bold text-sm">{player.number}</div>
  }
</div>
```

No cambia el layout ni la navegación.

### 3. `frontend/src/pages/PlayerFormPage.tsx` — sección de foto (solo modo edición)

Encima del formulario de campos, visible **solo cuando `isEdit === true`**:

- Avatar grande (64×64) con la foto actual o placeholder gris con icono de cámara
- Botón "Cambiar foto" que abre un `<input type="file" accept="image/jpeg,image/png,image/webp">` oculto
- Al seleccionar archivo: llama `uploadPhoto(tId, Number(playerId), file)`, muestra "Subiendo…", actualiza preview con el `photo_url` devuelto
- Sin botón de eliminar foto (no está en el spec)

**Flujo de datos:**
- `PlayerFormPage` ya carga el jugador en `useEffect` para modo edición — el `photo_url` viene de ahí
- Añadir estado local `photoUrl: string | null` inicializado desde el jugador cargado
- Tras upload exitoso, actualizar `photoUrl` con la URL devuelta

**En modo nuevo jugador:** el bloque de foto no se renderiza (no hay `player_id` para llamar al endpoint).

---

## Ficheros

| Fichero | Cambio |
|---------|--------|
| `frontend/src/api/players.ts` | Añadir `uploadPhoto` |
| `frontend/src/pages/TeamDetailPage.tsx` | Avatar condicional foto/número |
| `frontend/src/pages/PlayerFormPage.tsx` | Sección de foto en modo edición |
| `frontend/src/pages/PlayerFormPage.test.tsx` | Tests del bloque de foto |

Sin cambios de backend.

---

## Tests

`PlayerFormPage.test.tsx` (tests nuevos):
- En modo edición con `photo_url`: muestra la foto (img con src correcto)
- En modo edición sin `photo_url`: muestra placeholder
- En modo nuevo: no se renderiza el bloque de foto
- Al seleccionar archivo: llama `uploadPhoto` y actualiza el preview con la URL devuelta
- Muestra "Subiendo…" mientras carga

---

## Fuera de alcance

- Eliminar foto de un jugador
- Recortar/redimensionar la foto en el cliente
- Foto en la ficha de stats del jugador (puede añadirse después trivialmente)
