# Filtros en el picker de ejercicios (sesión) — Spec

**Fecha:** 2026-06-08
**Referencia spec principal:** `docs/superpowers/specs/2026-06-04-edo-app-design.md` §5.5

---

## Objetivo

Añadir filtros de ámbito, categoría y concepto al picker de ejercicios en `SessionDetailPage`. Actualmente el picker carga todos los ejercicios sin filtros. El backend ya soporta `category` y `concept_id` en `GET /exercises`.

---

## Alcance

**Un solo fichero cambia:** `frontend/src/pages/SessionDetailPage.tsx`.

**Creado:** `frontend/src/pages/SessionDetailPage.test.tsx` — tests del picker con filtros.

Sin cambios de backend. Sin nuevas API functions. Sin nuevos componentes.

---

## Comportamiento

### Apertura del picker

`openPicker()` lanza en paralelo:
- `getExercises()` — lista inicial (sin filtros)
- `getConcepts()` — para renderizar los chips de concepto

### Reactividad de filtros

Un `useEffect` en `[showPicker, pickerCategory, pickerConceptId]` relanza `getExercises({ category, concept_id })` cuando cambia la categoría o el concepto. El ámbito (scope) es client-side: `.filter()` sobre los resultados ya cargados, sin re-fetch.

### Persistencia de filtros

Los filtros **no se resetean al cerrar** el picker. Si el entrenador filtra por "Técnica", añade un ejercicio, y vuelve a abrir, sigue en "Técnica".

### Computed: `filteredExercises`

```typescript
const filteredExercises = exercises.filter((ex) => {
  if (pickerScope === 'mine') return ex.owner_id === user?.id
  if (pickerScope === 'shared') return ex.owner_id === null
  return true
})
```

Se usa `filteredExercises` (no `exercises`) al renderizar la lista del picker.

---

## Estado nuevo en SessionDetailPage

```typescript
const [pickerCategory, setPickerCategory] = useState<ExerciseCategory | ''>('')
const [pickerConceptId, setPickerConceptId] = useState<number | null>(null)
const [pickerScope, setPickerScope] = useState<'all' | 'mine' | 'shared'>('all')
const [concepts, setConcepts] = useState<Concept[]>([])
```

Y del store de auth (ya importado en otros sitios del proyecto):
```typescript
const user = useAuthStore((s) => s.user)
```

---

## Imports nuevos en SessionDetailPage

```typescript
import { getConcepts, type Concept } from '../api/concepts'
import { getExercises, type Exercise, type ExerciseCategory, CATEGORY_LABELS } from '../api/exercises'
import { useAuthStore } from '../store/auth'
```

(`getExercises`, `Exercise`, `CATEGORY_LABELS` ya están importados; se añade `ExerciseCategory`. `getConcepts` y `Concept` son nuevos.)

---

## UI del bottom sheet

Altura: `max-h-[80vh]` (antes 70vh).

Estructura fija encima de la lista scrollable:

```
┌─ Header: "Añadir ejercicio"  ×  ──────────┐
│ [Todos] [Míos] [Compartidos]               │  ← scope tabs
│ [Todas] [Técnica] [Táctica ind.] ...       │  ← category chips (scroll horizontal)
│ [Bloqueos] [Transición] ...                │  ← concept chips (scroll horizontal, solo si concepts.length > 0)
├────────────────────────────────────────────┤
│  Lista scrollable de ejercicios filtrados  │
└────────────────────────────────────────────┘
```

Los chips de categoría y concepto siguen el mismo estilo visual que `ExercisesPage`:
- Seleccionado: `bg-blue-600 text-white`
- No seleccionado: `bg-gray-100 text-gray-700`
- Scroll horizontal: `flex gap-2 overflow-x-auto pb-2`

Los scope tabs:
- Seleccionado: `bg-slate-800 text-white`
- No seleccionado: `bg-gray-100 text-gray-700`

Chip "Todas" en categoría equivale a `pickerCategory = ''`. Chip de concepto activo se deselecciona al pulsarlo de nuevo (`setPickerConceptId(id === pickerConceptId ? null : id)`).

---

## Tests (`SessionDetailPage.test.tsx`)

| Test | Descripción |
|------|-------------|
| 1 | Abrir picker muestra tabs de ámbito, chips de categoría y chips de concepto |
| 2 | Seleccionar categoría relanza `getExercises` con `{ category }` |
| 3 | Seleccionar concepto relanza `getExercises` con `{ concept_id }` |
| 4 | Filtro de scope `'mine'` es client-side (no relanza `getExercises`) |
| 5 | Añadir ejercicio cierra el picker y aparece en la lista de sesión |

Mocks: `../api/training`, `../api/exercises`, `../api/concepts`, `../store/auth`.

---

## Fuera de alcance

- Búsqueda de texto libre en el picker
- Múltiple selección de categorías o conceptos
- Reset explícito de filtros (botón "Limpiar")
