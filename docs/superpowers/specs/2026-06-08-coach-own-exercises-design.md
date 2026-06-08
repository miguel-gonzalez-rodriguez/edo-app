# Ejercicios propios del entrenador — Spec

**Fecha:** 2026-06-08
**Referencia spec principal:** `docs/superpowers/specs/2026-06-04-edo-app-design.md` §5.6

---

## Objetivo

Distinguir visualmente en la UI entre ejercicios privados de un entrenador y ejercicios compartidos del club. El backend ya implementa la lógica completa (`owner_id`, filtrado por rol, `is_shared` en creación). Solo faltan cambios de presentación.

---

## Estado actual

**Backend — completamente implementado:**
- `Exercise.owner_id` (nullable FK a users) — `null` = compartido, `int` = privado del coach
- `GET /exercises` filtra: coaches ven `owner_id IS NULL OR owner_id = me`; admin ve todo
- `POST /exercises` acepta `is_shared: bool` — si `false`, asigna `owner_id = current_user.id`
- `_can_modify`: coaches solo editan sus propios; admin edita cualquiera

**Frontend — parcialmente implementado:**
- `ExerciseDetailPage`: checkbox "Compartir con todos los entrenadores del club" ya funciona
- `ExercisesPage`: badge "Compartido" para `owner_id === null`; ejercicios propios sin badge
- Sin tabs de filtrado por scope (Todos / Míos / Compartidos)
- Sin indicación del propietario para el admin en ejercicios privados ajenos

---

## Cambios necesarios

### 1. Backend — `ExerciseRead` schema

Añadir `owner_name: Optional[str]` calculado desde la relación `owner`:

```python
# backend/app/schemas/exercise.py
class ExerciseRead(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    duration_min: Optional[int] = None
    category: ExerciseCategory
    owner_id: Optional[int] = None
    owner_name: Optional[str] = None  # nombre del propietario si es privado
    concepts: List[ConceptRead] = []
    images: List[ExerciseImageRead] = []

    model_config = {"from_attributes": True}

    @model_validator(mode='before')
    @classmethod
    def set_owner_name(cls, data: Any) -> Any:
        if hasattr(data, 'owner') and data.owner is not None:
            data.__dict__['owner_name'] = data.owner.name
        return data
```

### 2. Frontend — tipo `Exercise`

```typescript
// frontend/src/api/exercises.ts
export interface Exercise {
  id: number
  name: string
  description: string | null
  duration_min: number | null
  category: ExerciseCategory
  owner_id: number | null
  owner_name: string | null   // añadir
  concepts: Concept[]
  images: ExerciseImage[]
}
```

### 3. Frontend — `ExercisesPage`

**Tabs de scope** (encima de los filtros existentes de categoría y concepto):

| Tab | Condición de filtro | Visible para |
|-----|---------------------|--------------|
| Todos | sin filtro de scope | coach + admin |
| Míos | `owner_id === user.id` | solo coach |
| Compartidos | `owner_id === null` | coach + admin |

El filtrado es en cliente sobre el array ya cargado. No hay llamada adicional a la API al cambiar de tab.

**Badges actualizadas en tarjetas:**

| Situación | Badge |
|-----------|-------|
| `owner_id === null` (compartido) | "Del club" verde |
| `owner_id === user.id` (propio del coach autenticado) | "Mío" azul |
| `owner_id !== null && owner_id !== user.id` (privado de otro coach, solo admin) | `owner_name` en gris |

### 4. Picker de sesiones — sin cambios

`SessionDetailPage` llama a `getExercises()` sin tabs. El backend ya filtra por visibilidad. No hay que tocar el picker.

---

## Ficheros modificados

| Fichero | Cambio |
|---------|--------|
| `backend/app/schemas/exercise.py` | Añadir `owner_name` con `model_validator` |
| `frontend/src/api/exercises.ts` | Añadir `owner_name: string \| null` al tipo `Exercise` |
| `frontend/src/pages/ExercisesPage.tsx` | Tabs de scope + badges actualizadas |
| `frontend/src/pages/ExercisesPage.test.tsx` | Tests de tabs y badges |

---

## Tests

`ExercisesPage.test.tsx` (tests nuevos):
- Tab "Míos" muestra solo ejercicios con `owner_id === user.id`
- Tab "Compartidos" muestra solo ejercicios con `owner_id === null`
- Tab "Todos" muestra todos
- Badge "Del club" aparece en ejercicios compartidos
- Badge "Mío" aparece en ejercicio propio del coach autenticado
- Badge con `owner_name` aparece en ejercicio privado ajeno (vista admin)

---

## Fuera de alcance

- Cambiar la lógica de visibilidad del backend (ya es correcta)
- Filtros adicionales en el picker de sesiones
- Transferir propiedad de un ejercicio privado a compartido desde la lista (ya se puede desde el detalle)
