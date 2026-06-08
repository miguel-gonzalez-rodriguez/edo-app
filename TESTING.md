# Guía de pruebas — EDO App

## Arrancar la aplicación

### 1. Backend (FastAPI)

```bash
cd backend
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Disponible en `http://localhost:8000`. Documentación interactiva: `http://localhost:8000/docs`.

### 2. Frontend (React + Vite)

```bash
cd frontend
npm run dev
```

Disponible en `http://localhost:5173`. El proxy de Vite redirige `/api/*` al backend.

---

## Cuentas de prueba

| Rol   | Email             | Contraseña |
|-------|-------------------|------------|
| Admin | admin@test.com    | admin123   |
| Coach | mi@gmail.com      | —          |
| Coach | carlos@club.com   | —          |

> Si necesitas crear un nuevo entrenador, inicia sesión como admin y ve a **Ajustes → Usuarios → Nuevo usuario**.

### Crear el primer admin (base de datos vacía)

```bash
cd backend
python3 -c "
from app.database import SessionLocal
from app.models.user import User, UserRole
from app.security import hash_password
db = SessionLocal()
db.add(User(email='admin@test.com', password_hash=hash_password('admin123'), name='Admin', role=UserRole.admin))
db.commit()
"
```

---

## Datos de prueba existentes

- **Equipos:** Cadete A, Infantil 2012
- **Jugadores:** García (#4), López (#7), Martínez (#10), Sánchez (#14)
- **Ejercicios:** Tiro en suspensión, Pase en movimiento, Defensa 1x1, Contraataque, Bloqueo directo
- **Sesiones:** 10/06/2026

---

## Flujos principales a probar

### Como Admin (`admin@test.com`)

**Gestión de equipos**
1. Ir a **Equipos** → ver listado de equipos
2. Entrar en un equipo → ver plantilla con avatares de jugadores
3. Pulsar en un jugador → editar nombre, dorsal, posición, fecha de nacimiento
4. En modo edición de jugador → subir foto (botón **Cambiar foto**)

**Gestión de ejercicios**
1. Ir a **Ejercicios** → ver lista con filtros de ámbito/categoría/concepto
2. Filtrar por **Compartidos** → ver ejercicios del club
3. Crear un nuevo ejercicio con **+ Nuevo** → rellenar campos, asignar conceptos
4. En detalle de ejercicio → subir imagen

**Vista admin del club**
1. Ir a **Dashboard** → ver panel con próxima sesión, último resultado
2. En **Ejercicios** → filtrar por **Todos** → ver ejercicios de todos los entrenadores con badge del propietario

---

### Como Coach (`carlos@club.com` u otro)

**Sesiones de entrenamiento**
1. Ir a **Entrenamiento** → ver lista de sesiones
2. Crear sesión → fecha, duración, objetivos
3. En detalle de sesión → pulsar **+ Añadir** para abrir el picker de ejercicios
4. En el picker: probar los tres filtros:
   - **Ámbito:** Todos / Míos / Compartidos
   - **Categoría:** Técnica, Táctica individual, etc.
   - **Concepto:** chips de concepto (scroll horizontal)
5. Añadir un ejercicio a la sesión
6. Reordenar ejercicios arrastrando
7. Pulsar **✓ Pasar lista de asistencia**

**Partidos**
1. Ir a **Partidos** → crear partido
2. Registrar resultado y eventos

**Ejercicios propios**
1. En **Ejercicios** → filtrar por **Míos**
2. Crear ejercicio → queda como propio (solo visible para este coach y el admin)

---

## Tests automatizados

### Frontend (Vitest + React Testing Library)

```bash
cd frontend
npx vitest run          # todos los tests (76 tests en 13 ficheros)
npx vitest run --watch  # modo watch
npx vitest run src/pages/SessionDetailPage.test.tsx  # un fichero concreto
```

### Backend (pytest)

```bash
cd backend
pytest                  # todos los tests
pytest tests/test_players.py -v  # un fichero concreto
```

### TypeScript

```bash
cd frontend
npx tsc --noEmit
```

---

## Notas

- La base de datos de desarrollo es `backend/test.db` (SQLite). Se puede borrar y recrear con `alembic upgrade head`.
- Las fotos e imágenes subidas se guardan en `backend/uploads/`.
- El frontend sirve las imágenes a través del proxy `/uploads/*` → backend.
- El token JWT expira en 60 minutos (configurable en `.env` con `ACCESS_TOKEN_EXPIRE_MINUTES`).
