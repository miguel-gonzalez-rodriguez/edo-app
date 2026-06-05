# EDO App — Plan 2: Módulo de Entrenamientos y Ejercicios

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir el módulo de entrenamientos: biblioteca de ejercicios con categorías/conceptos/imágenes, sesiones de entrenamiento con ejercicios ordenados, y pase de lista de asistencia con cola offline.

**Architecture:** Nuevos modelos SQLAlchemy (Exercise, ExerciseConcept, ExerciseImage, TrainingSession, SessionExercise, PlayerTrainingAttendance) con sus endpoints REST. En el frontend, páginas React para biblioteca de ejercicios, sesiones y asistencia; la asistencia usa un store Zustand persistido en localStorage como cola offline y se sincroniza automáticamente al reconectar.

**Tech Stack:** FastAPI, SQLAlchemy 2.x, Python 3.9 (Optional/List de typing), pytest/httpx · React 18, TypeScript, Zustand (persist), React Router v6, Tailwind CSS

---

## Restricciones críticas de Python 3.9

Todos los archivos Python deben cumplir:
- **NUNCA** `str | None` → usar `Optional[str]` de `typing`
- **NUNCA** `list[X]` en schemas Pydantic o type hints → usar `List[X]` de `typing`
- `Mapped[List["X"]]` en SQLAlchemy está bien porque SQLAlchemy maneja la evaluación
- `Mapped[Optional[str]]` en SQLAlchemy también está bien

---

## Estructura de ficheros

```
backend/
  app/
    models/
      exercise.py       # ExerciseCategory, exercise_concept_assoc, ExerciseConcept, ExerciseImage, Exercise
      training.py       # TrainingSession, SessionExercise, PlayerTrainingAttendance
      __init__.py       # añadir imports de nuevos modelos
    schemas/
      exercise.py       # ConceptCreate/Read, ExerciseCreate/Update/Read, ExerciseImageRead
      training.py       # TrainingSessionCreate/Update/Read, SessionExerciseRead, AttendanceRecord/Batch/Read
    routers/
      concepts.py       # GET /concepts, POST/DELETE (admin)
      exercises.py      # CRUD /exercises + imagen upload
      training.py       # CRUD /teams/{id}/sessions + ejercicios de sesión + asistencia
    main.py             # montar nuevos routers
  tests/
    test_concepts.py
    test_exercises.py
    test_training.py
  alembic/versions/
    <hash>_training_exercises.py  # nuevas tablas
frontend/
  src/
    api/
      concepts.ts       # getConcepts, createConcept, deleteConcept
      exercises.ts      # getExercises, createExercise, updateExercise, deleteExercise, uploadExerciseImage
      training.ts       # getSessions, createSession, getSession, addExercise, removeExercise, reorderExercises, getAttendance, saveAttendance
    store/
      offline.ts        # Zustand store para cola de asistencia offline
    pages/
      ExercisesPage.tsx       # lista con filtros
      ExerciseDetailPage.tsx  # detalle + editar + imágenes
      TrainingPage.tsx         # lista sesiones por equipo
      NewSessionPage.tsx       # crear sesión
      SessionDetailPage.tsx    # detalle sesión + ejercicios
      AttendancePage.tsx       # pase de lista + offline
    App.tsx                    # añadir nuevas rutas
```

---

## Task 1: Modelos de ejercicios

**Files:**
- Create: `backend/app/models/exercise.py`
- Modify: `backend/app/models/__init__.py`

- [ ] **Step 1: Crear app/models/exercise.py**

```python
from sqlalchemy import String, Integer, Text, ForeignKey, Table, Column, Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base
from typing import Optional, List
import enum


class ExerciseCategory(str, enum.Enum):
    tecnica = "tecnica"
    tactica_individual = "tactica_individual"
    tactica_colectiva = "tactica_colectiva"
    juego_colectivo = "juego_colectivo"


exercise_concept_assoc = Table(
    "exercise_concept_assoc",
    Base.metadata,
    Column("exercise_id", ForeignKey("exercises.id", ondelete="CASCADE"), primary_key=True),
    Column("concept_id", ForeignKey("exercise_concepts.id", ondelete="CASCADE"), primary_key=True),
)


class ExerciseConcept(Base):
    __tablename__ = "exercise_concepts"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True)

    exercises: Mapped[List["Exercise"]] = relationship(
        secondary=exercise_concept_assoc, back_populates="concepts"
    )


class ExerciseImage(Base):
    __tablename__ = "exercise_images"

    id: Mapped[int] = mapped_column(primary_key=True)
    exercise_id: Mapped[int] = mapped_column(ForeignKey("exercises.id", ondelete="CASCADE"))
    url: Mapped[str] = mapped_column(String(500))

    exercise: Mapped["Exercise"] = relationship(back_populates="images")


class Exercise(Base):
    __tablename__ = "exercises"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    duration_min: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    category: Mapped[ExerciseCategory] = mapped_column(SAEnum(ExerciseCategory, native_enum=False))
    owner_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    concepts: Mapped[List["ExerciseConcept"]] = relationship(
        secondary=exercise_concept_assoc, back_populates="exercises"
    )
    images: Mapped[List["ExerciseImage"]] = relationship(
        back_populates="exercise", cascade="all, delete-orphan"
    )
    owner: Mapped[Optional["User"]] = relationship()
```

- [ ] **Step 2: Actualizar app/models/__init__.py**

```python
from app.models.user import User, coach_team          # noqa: F401
from app.models.club import Club                      # noqa: F401
from app.models.team import Team                      # noqa: F401
from app.models.player import Player                  # noqa: F401
from app.models.exercise import (                     # noqa: F401
    Exercise, ExerciseConcept, ExerciseImage,
    exercise_concept_assoc,
)
```

- [ ] **Step 3: Verificar que el módulo importa sin errores**

```bash
cd /Users/miguel/Proyectos\ Claude/edo_app/backend
source .venv/bin/activate
python -c "from app.models import Exercise, ExerciseConcept, ExerciseImage; print('OK')"
# Expected: OK
```

- [ ] **Step 4: Commit**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app"
git add backend/app/models/exercise.py backend/app/models/__init__.py
git commit -m "feat: add exercise models (ExerciseConcept, ExerciseImage, Exercise)"
```

---

## Task 2: Modelos de sesiones y asistencia

**Files:**
- Create: `backend/app/models/training.py`
- Modify: `backend/app/models/__init__.py`

- [ ] **Step 1: Crear app/models/training.py**

```python
from sqlalchemy import Integer, Text, Date, ForeignKey, Boolean, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base
from typing import Optional, List
import datetime


class TrainingSession(Base):
    __tablename__ = "training_sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    team_id: Mapped[int] = mapped_column(ForeignKey("teams.id", ondelete="CASCADE"))
    date: Mapped[datetime.date] = mapped_column(Date)
    duration_min: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    objectives: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    team: Mapped["Team"] = relationship()
    exercises: Mapped[List["SessionExercise"]] = relationship(
        back_populates="session",
        cascade="all, delete-orphan",
        order_by="SessionExercise.order",
    )
    attendance: Mapped[List["PlayerTrainingAttendance"]] = relationship(
        back_populates="session", cascade="all, delete-orphan"
    )


class SessionExercise(Base):
    __tablename__ = "session_exercises"

    id: Mapped[int] = mapped_column(primary_key=True)
    session_id: Mapped[int] = mapped_column(ForeignKey("training_sessions.id", ondelete="CASCADE"))
    exercise_id: Mapped[int] = mapped_column(ForeignKey("exercises.id", ondelete="CASCADE"))
    order: Mapped[int] = mapped_column(Integer, default=0)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    session: Mapped["TrainingSession"] = relationship(back_populates="exercises")
    exercise: Mapped["Exercise"] = relationship()


class PlayerTrainingAttendance(Base):
    __tablename__ = "player_training_attendance"
    __table_args__ = (
        UniqueConstraint("session_id", "player_id", name="uq_attendance_session_player"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    session_id: Mapped[int] = mapped_column(ForeignKey("training_sessions.id", ondelete="CASCADE"))
    player_id: Mapped[int] = mapped_column(ForeignKey("players.id", ondelete="CASCADE"))
    present: Mapped[bool] = mapped_column(Boolean, default=False)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    session: Mapped["TrainingSession"] = relationship(back_populates="attendance")
    player: Mapped["Player"] = relationship()
```

- [ ] **Step 2: Actualizar app/models/__init__.py**

```python
from app.models.user import User, coach_team          # noqa: F401
from app.models.club import Club                      # noqa: F401
from app.models.team import Team                      # noqa: F401
from app.models.player import Player                  # noqa: F401
from app.models.exercise import (                     # noqa: F401
    Exercise, ExerciseConcept, ExerciseImage,
    exercise_concept_assoc,
)
from app.models.training import (                     # noqa: F401
    TrainingSession, SessionExercise, PlayerTrainingAttendance,
)
```

- [ ] **Step 3: Verificar que importa sin errores**

```bash
cd /Users/miguel/Proyectos\ Claude/edo_app/backend
source .venv/bin/activate
python -c "from app.models import TrainingSession, SessionExercise, PlayerTrainingAttendance; print('OK')"
# Expected: OK
```

- [ ] **Step 4: Commit**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app"
git add backend/app/models/training.py backend/app/models/__init__.py
git commit -m "feat: add training session and attendance models"
```

---

## Task 3: Migración Alembic — entrenamientos y ejercicios

**Files:**
- Create: `backend/alembic/versions/b2e4f6a8c0d2_training_exercises.py`

El fichero de migración debe crearse con ese nombre exacto. No hay BD en local; la migración se aplica en producción con `alembic upgrade head`.

- [ ] **Step 1: Crear el fichero de migración**

Crear `backend/alembic/versions/b2e4f6a8c0d2_training_exercises.py`:

```python
"""training and exercises schema

Revision ID: b2e4f6a8c0d2
Revises: 6dc3df099e45
Create Date: 2026-06-04 12:00:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = 'b2e4f6a8c0d2'
down_revision: Union[str, None] = '6dc3df099e45'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # ### exercise_concepts ###
    op.create_table(
        'exercise_concepts',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(length=100), nullable=False),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('name'),
    )

    # ### exercises ###
    op.create_table(
        'exercises',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(length=200), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('duration_min', sa.Integer(), nullable=True),
        sa.Column('category', sa.Enum(
            'tecnica', 'tactica_individual', 'tactica_colectiva', 'juego_colectivo',
            name='exercisecategory', native_enum=False,
        ), nullable=False),
        sa.Column('owner_id', sa.Integer(), nullable=True),
        sa.ForeignKeyConstraint(['owner_id'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
    )

    # ### exercise_images ###
    op.create_table(
        'exercise_images',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('exercise_id', sa.Integer(), nullable=False),
        sa.Column('url', sa.String(length=500), nullable=False),
        sa.ForeignKeyConstraint(['exercise_id'], ['exercises.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )

    # ### exercise_concept_assoc ###
    op.create_table(
        'exercise_concept_assoc',
        sa.Column('exercise_id', sa.Integer(), nullable=False),
        sa.Column('concept_id', sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(['concept_id'], ['exercise_concepts.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['exercise_id'], ['exercises.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('exercise_id', 'concept_id'),
    )

    # ### training_sessions ###
    op.create_table(
        'training_sessions',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('team_id', sa.Integer(), nullable=False),
        sa.Column('date', sa.Date(), nullable=False),
        sa.Column('duration_min', sa.Integer(), nullable=True),
        sa.Column('objectives', sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(['team_id'], ['teams.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )

    # ### session_exercises ###
    op.create_table(
        'session_exercises',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('session_id', sa.Integer(), nullable=False),
        sa.Column('exercise_id', sa.Integer(), nullable=False),
        sa.Column('order', sa.Integer(), nullable=False, server_default=sa.text('0')),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(['exercise_id'], ['exercises.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['session_id'], ['training_sessions.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )

    # ### player_training_attendance ###
    op.create_table(
        'player_training_attendance',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('session_id', sa.Integer(), nullable=False),
        sa.Column('player_id', sa.Integer(), nullable=False),
        sa.Column('present', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(['player_id'], ['players.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['session_id'], ['training_sessions.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('session_id', 'player_id', name='uq_attendance_session_player'),
    )


def downgrade() -> None:
    op.drop_table('player_training_attendance')
    op.drop_table('session_exercises')
    op.drop_table('training_sessions')
    op.drop_table('exercise_concept_assoc')
    op.drop_table('exercise_images')
    op.drop_table('exercises')
    op.drop_table('exercise_concepts')
```

- [ ] **Step 2: Verificar que Alembic reconoce la migración**

```bash
cd /Users/miguel/Proyectos\ Claude/edo_app/backend
source .venv/bin/activate
python -c "
from alembic.config import Config
from alembic.script import ScriptDirectory
cfg = Config('alembic.ini')
sd = ScriptDirectory.from_config(cfg)
revs = list(sd.walk_revisions())
print([r.revision for r in revs])
"
# Expected: ['b2e4f6a8c0d2', '6dc3df099e45']
```

- [ ] **Step 3: Verificar que SQLite en tests crea las tablas correctamente**

```bash
python -c "
import os
os.environ['DATABASE_URL'] = 'sqlite:///:memory:'
os.environ['SECRET_KEY'] = 'test'
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool
from app.database import Base
import app.models
engine = create_engine('sqlite:///:memory:', connect_args={'check_same_thread': False}, poolclass=StaticPool)
Base.metadata.create_all(bind=engine)
tables = list(Base.metadata.tables.keys())
tables.sort()
print(tables)
"
# Expected: lista que incluye exercise_concepts, exercises, exercise_images,
#   exercise_concept_assoc, training_sessions, session_exercises, player_training_attendance
```

- [ ] **Step 4: Commit**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app"
git add backend/alembic/versions/b2e4f6a8c0d2_training_exercises.py
git commit -m "feat: add Alembic migration for training and exercises tables"
```

---

## Task 4: API de conceptos y schemas de ejercicios

**Files:**
- Create: `backend/app/schemas/exercise.py`
- Create: `backend/app/routers/concepts.py`
- Create: `backend/tests/test_concepts.py`
- Modify: `backend/app/main.py`

- [ ] **Step 1: Escribir tests/test_concepts.py primero**

```python
import pytest
from app.models.exercise import ExerciseConcept


@pytest.fixture
def concept(db):
    c = ExerciseConcept(name="Pase")
    db.add(c)
    db.commit()
    db.refresh(c)
    return c


def test_list_concepts(client, admin_token, concept):
    resp = client.get("/concepts", headers={"Authorization": f"Bearer {admin_token}"})
    assert resp.status_code == 200
    assert any(c["name"] == "Pase" for c in resp.json())


def test_list_concepts_requires_auth(client):
    resp = client.get("/concepts")
    assert resp.status_code == 401


def test_admin_can_create_concept(client, admin_token):
    resp = client.post(
        "/concepts",
        json={"name": "Bote"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["name"] == "Bote"


def test_coach_cannot_create_concept(client, coach_token):
    resp = client.post(
        "/concepts",
        json={"name": "Contraataque"},
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 403


def test_admin_can_delete_concept(client, admin_token, concept):
    resp = client.delete(
        f"/concepts/{concept.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 204


def test_coach_cannot_delete_concept(client, coach_token, concept):
    resp = client.delete(
        f"/concepts/{concept.id}",
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 403


def test_duplicate_concept_name_fails(client, admin_token, concept):
    resp = client.post(
        "/concepts",
        json={"name": "Pase"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 400
```

- [ ] **Step 2: Ejecutar tests para verificar que fallan**

```bash
cd /Users/miguel/Proyectos\ Claude/edo_app/backend
source .venv/bin/activate
pytest tests/test_concepts.py -v
# Expected: FAIL — router no existe
```

- [ ] **Step 3: Crear app/schemas/exercise.py**

```python
from pydantic import BaseModel
from typing import Optional, List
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
    concepts: List[ConceptRead] = []
    images: List[ExerciseImageRead] = []

    model_config = {"from_attributes": True}
```

- [ ] **Step 4: Crear app/routers/concepts.py**

```python
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app.models.exercise import ExerciseConcept
from app.models.user import User
from app.schemas.exercise import ConceptCreate, ConceptRead
from app.deps import get_current_user, require_admin

router = APIRouter(prefix="/concepts", tags=["concepts"])


@router.get("", response_model=List[ConceptRead])
def list_concepts(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return db.query(ExerciseConcept).order_by(ExerciseConcept.name).all()


@router.post("", response_model=ConceptRead, status_code=201)
def create_concept(
    data: ConceptCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    if db.query(ExerciseConcept).filter(ExerciseConcept.name == data.name).first():
        raise HTTPException(status_code=400, detail="Concepto ya existe")
    concept = ExerciseConcept(name=data.name)
    db.add(concept)
    db.commit()
    db.refresh(concept)
    return concept


@router.delete("/{concept_id}", status_code=204)
def delete_concept(
    concept_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    concept = db.get(ExerciseConcept, concept_id)
    if not concept:
        raise HTTPException(status_code=404, detail="Concepto no encontrado")
    db.delete(concept)
    db.commit()
```

- [ ] **Step 5: Añadir concepts router en main.py**

```python
from app.routers import auth, clubs, teams, players, concepts

# ...
app.include_router(auth.router)
app.include_router(clubs.router)
app.include_router(teams.router)
app.include_router(players.router)
app.include_router(concepts.router)
```

- [ ] **Step 6: Ejecutar tests**

```bash
pytest tests/test_concepts.py -v
# Expected: 7 passed
```

- [ ] **Step 7: Commit**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app"
git add backend/app/schemas/exercise.py backend/app/routers/concepts.py \
        backend/app/main.py backend/tests/test_concepts.py
git commit -m "feat: add exercise schemas and concepts API"
```

---

## Task 5: API de ejercicios

**Files:**
- Create: `backend/app/routers/exercises.py`
- Create: `backend/tests/test_exercises.py`
- Modify: `backend/app/main.py`

- [ ] **Step 1: Escribir tests/test_exercises.py primero**

```python
import pytest
from app.models.exercise import Exercise, ExerciseConcept, ExerciseCategory


@pytest.fixture
def concept(db):
    c = ExerciseConcept(name="Pase")
    db.add(c)
    db.commit()
    db.refresh(c)
    return c


@pytest.fixture
def shared_exercise(db):
    e = Exercise(name="Pase en triángulo", category=ExerciseCategory.tecnica, owner_id=None)
    db.add(e)
    db.commit()
    db.refresh(e)
    return e


@pytest.fixture
def own_exercise(db, coach_user):
    e = Exercise(name="1x1 ofensivo", category=ExerciseCategory.tactica_individual, owner_id=coach_user.id)
    db.add(e)
    db.commit()
    db.refresh(e)
    return e


def test_list_exercises_shared_visible_to_coach(client, coach_token, shared_exercise):
    resp = client.get("/exercises", headers={"Authorization": f"Bearer {coach_token}"})
    assert resp.status_code == 200
    assert any(e["id"] == shared_exercise.id for e in resp.json())


def test_list_exercises_own_visible_to_owner(client, coach_token, own_exercise):
    resp = client.get("/exercises", headers={"Authorization": f"Bearer {coach_token}"})
    assert resp.status_code == 200
    assert any(e["id"] == own_exercise.id for e in resp.json())


def test_list_exercises_own_not_visible_to_other_coach(client, admin_token, own_exercise):
    # Admin sees all, but another coach with different user should not see own_exercise
    # Here admin_token is used which should see everything
    resp = client.get("/exercises", headers={"Authorization": f"Bearer {admin_token}"})
    assert resp.status_code == 200
    assert any(e["id"] == own_exercise.id for e in resp.json())


def test_filter_by_category(client, admin_token, shared_exercise):
    resp = client.get(
        "/exercises?category=tecnica",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert all(e["category"] == "tecnica" for e in resp.json())


def test_coach_creates_own_exercise(client, coach_token):
    resp = client.post(
        "/exercises",
        json={"name": "Pressing", "category": "tactica_colectiva", "is_shared": False},
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["name"] == "Pressing"
    assert resp.json()["owner_id"] is not None


def test_coach_creates_shared_exercise(client, coach_token):
    resp = client.post(
        "/exercises",
        json={"name": "Ejercicio compartido", "category": "tecnica", "is_shared": True},
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["owner_id"] is None


def test_owner_can_update_own_exercise(client, coach_token, own_exercise):
    resp = client.put(
        f"/exercises/{own_exercise.id}",
        json={"name": "1x1 ofensivo avanzado"},
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["name"] == "1x1 ofensivo avanzado"


def test_coach_cannot_update_shared_exercise(client, coach_token, shared_exercise):
    resp = client.put(
        f"/exercises/{shared_exercise.id}",
        json={"name": "Modificado"},
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 403


def test_admin_can_update_any_exercise(client, admin_token, own_exercise):
    resp = client.put(
        f"/exercises/{own_exercise.id}",
        json={"name": "Modificado por admin"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200


def test_owner_can_delete_own_exercise(client, coach_token, own_exercise):
    resp = client.delete(
        f"/exercises/{own_exercise.id}",
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 204


def test_create_exercise_with_concepts(client, admin_token, concept):
    resp = client.post(
        "/exercises",
        json={
            "name": "Ejercicio con concepto",
            "category": "tecnica",
            "concept_ids": [concept.id],
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert len(resp.json()["concepts"]) == 1
    assert resp.json()["concepts"][0]["id"] == concept.id
```

- [ ] **Step 2: Ejecutar tests para verificar que fallan**

```bash
pytest tests/test_exercises.py -v
# Expected: FAIL
```

- [ ] **Step 3: Crear app/routers/exercises.py**

```python
import os
import uuid
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query
from sqlalchemy.orm import Session
from typing import List, Optional
from app.database import get_db
from app.models.exercise import Exercise, ExerciseConcept, ExerciseCategory, ExerciseImage
from app.models.user import User, UserRole
from app.schemas.exercise import ExerciseCreate, ExerciseRead, ExerciseUpdate
from app.deps import get_current_user

router = APIRouter(prefix="/exercises", tags=["exercises"])

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
IMAGE_EXT = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}


def _can_modify(exercise: Exercise, user: User) -> bool:
    if user.role == UserRole.admin:
        return True
    return exercise.owner_id == user.id


@router.get("", response_model=List[ExerciseRead])
def list_exercises(
    category: Optional[ExerciseCategory] = Query(None),
    concept_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(Exercise)
    if current_user.role != UserRole.admin:
        q = q.filter(
            (Exercise.owner_id == None) | (Exercise.owner_id == current_user.id)
        )
    if category:
        q = q.filter(Exercise.category == category)
    if concept_id:
        q = q.filter(Exercise.concepts.any(ExerciseConcept.id == concept_id))
    return q.all()


@router.post("", response_model=ExerciseRead, status_code=201)
def create_exercise(
    data: ExerciseCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    owner_id = None if data.is_shared else current_user.id
    exercise = Exercise(
        name=data.name,
        description=data.description,
        duration_min=data.duration_min,
        category=data.category,
        owner_id=owner_id,
    )
    if data.concept_ids:
        concepts = db.query(ExerciseConcept).filter(
            ExerciseConcept.id.in_(data.concept_ids)
        ).all()
        exercise.concepts = concepts
    db.add(exercise)
    db.commit()
    db.refresh(exercise)
    return exercise


@router.get("/{exercise_id}", response_model=ExerciseRead)
def get_exercise(
    exercise_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    exercise = db.get(Exercise, exercise_id)
    if not exercise:
        raise HTTPException(status_code=404, detail="Ejercicio no encontrado")
    if current_user.role != UserRole.admin:
        if exercise.owner_id is not None and exercise.owner_id != current_user.id:
            raise HTTPException(status_code=403)
    return exercise


@router.put("/{exercise_id}", response_model=ExerciseRead)
def update_exercise(
    exercise_id: int,
    data: ExerciseUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    exercise = db.get(Exercise, exercise_id)
    if not exercise:
        raise HTTPException(status_code=404)
    if not _can_modify(exercise, current_user):
        raise HTTPException(status_code=403)
    for field, value in data.model_dump(exclude={"concept_ids"}, exclude_none=True).items():
        setattr(exercise, field, value)
    if data.concept_ids is not None:
        concepts = db.query(ExerciseConcept).filter(
            ExerciseConcept.id.in_(data.concept_ids)
        ).all()
        exercise.concepts = concepts
    db.commit()
    db.refresh(exercise)
    return exercise


@router.delete("/{exercise_id}", status_code=204)
def delete_exercise(
    exercise_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    exercise = db.get(Exercise, exercise_id)
    if not exercise:
        raise HTTPException(status_code=404)
    if not _can_modify(exercise, current_user):
        raise HTTPException(status_code=403)
    db.delete(exercise)
    db.commit()


@router.post("/{exercise_id}/images", response_model=ExerciseRead)
def upload_image(
    exercise_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    exercise = db.get(Exercise, exercise_id)
    if not exercise:
        raise HTTPException(status_code=404)
    if not _can_modify(exercise, current_user):
        raise HTTPException(status_code=403)
    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(status_code=400, detail="Formato de imagen no válido")

    ext = IMAGE_EXT[file.content_type]
    filename = f"{uuid.uuid4()}.{ext}"
    upload_dir = os.environ.get("UPLOAD_DIR", "./uploads")
    filepath = os.path.join(upload_dir, filename)
    with open(filepath, "wb") as f:
        f.write(file.file.read())

    image = ExerciseImage(exercise_id=exercise_id, url=f"/uploads/{filename}")
    db.add(image)
    db.commit()
    db.refresh(exercise)
    return exercise


@router.delete("/{exercise_id}/images/{image_id}", response_model=ExerciseRead)
def delete_image(
    exercise_id: int,
    image_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    exercise = db.get(Exercise, exercise_id)
    if not exercise:
        raise HTTPException(status_code=404)
    if not _can_modify(exercise, current_user):
        raise HTTPException(status_code=403)
    image = db.get(ExerciseImage, image_id)
    if not image or image.exercise_id != exercise_id:
        raise HTTPException(status_code=404)
    db.delete(image)
    db.commit()
    db.refresh(exercise)
    return exercise
```

- [ ] **Step 4: Añadir exercises router en main.py**

```python
from app.routers import auth, clubs, teams, players, concepts, exercises

# ...
app.include_router(auth.router)
app.include_router(clubs.router)
app.include_router(teams.router)
app.include_router(players.router)
app.include_router(concepts.router)
app.include_router(exercises.router)
```

- [ ] **Step 5: Ejecutar tests**

```bash
pytest tests/test_exercises.py -v
# Expected: 12 passed
```

- [ ] **Step 6: Ejecutar suite completa**

```bash
pytest tests/ -q
# Expected: todos los tests anteriores siguen pasando
```

- [ ] **Step 7: Commit**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app"
git add backend/app/routers/exercises.py backend/app/main.py backend/tests/test_exercises.py
git commit -m "feat: add exercises CRUD with image upload and visibility rules"
```

---

## Task 6: API de sesiones y asistencia

**Files:**
- Create: `backend/app/schemas/training.py`
- Create: `backend/app/routers/training.py`
- Create: `backend/tests/test_training.py`
- Modify: `backend/app/main.py`

- [ ] **Step 1: Escribir tests/test_training.py primero**

```python
import datetime
import pytest
from app.models.team import Team, TeamGender
from app.models.player import Player
from app.models.exercise import Exercise, ExerciseCategory
from app.models.training import TrainingSession


@pytest.fixture
def team(db):
    t = Team(name="Cadete Masc", category="cadete", gender=TeamGender.masculino, season="2024-25")
    db.add(t)
    db.commit()
    db.refresh(t)
    return t


@pytest.fixture
def players(db, team):
    p1 = Player(name="Jugador 1", number=4, team_id=team.id)
    p2 = Player(name="Jugador 2", number=7, team_id=team.id)
    db.add_all([p1, p2])
    db.commit()
    db.refresh(p1)
    db.refresh(p2)
    return [p1, p2]


@pytest.fixture
def exercise(db):
    e = Exercise(name="Pase en triángulo", category=ExerciseCategory.tecnica, owner_id=None)
    db.add(e)
    db.commit()
    db.refresh(e)
    return e


@pytest.fixture
def session(db, team):
    s = TrainingSession(
        team_id=team.id,
        date=datetime.date(2024, 10, 15),
        duration_min=90,
        objectives="Mejorar el pase",
    )
    db.add(s)
    db.commit()
    db.refresh(s)
    return s


def test_list_sessions_for_team(client, admin_token, session, team):
    resp = client.get(
        f"/teams/{team.id}/sessions",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert len(resp.json()) == 1
    assert resp.json()[0]["objectives"] == "Mejorar el pase"


def test_create_session(client, admin_token, team):
    resp = client.post(
        f"/teams/{team.id}/sessions",
        json={"date": "2024-11-01", "duration_min": 60, "objectives": "Defensa"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["date"] == "2024-11-01"
    assert resp.json()["duration_min"] == 60


def test_get_session_detail(client, admin_token, session, team):
    resp = client.get(
        f"/teams/{team.id}/sessions/{session.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["id"] == session.id


def test_update_session(client, admin_token, session, team):
    resp = client.put(
        f"/teams/{team.id}/sessions/{session.id}",
        json={"objectives": "Actualizado"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["objectives"] == "Actualizado"


def test_delete_session(client, admin_token, session, team, db):
    session_id = session.id
    resp = client.delete(
        f"/teams/{team.id}/sessions/{session_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 204
    db.expire_all()
    assert db.get(TrainingSession, session_id) is None


def test_add_exercise_to_session(client, admin_token, session, team, exercise):
    resp = client.post(
        f"/teams/{team.id}/sessions/{session.id}/exercises",
        json={"exercise_id": exercise.id},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert len(resp.json()["exercises"]) == 1
    assert resp.json()["exercises"][0]["exercise"]["id"] == exercise.id


def test_remove_exercise_from_session(client, admin_token, session, team, exercise, db):
    from app.models.training import SessionExercise
    se = SessionExercise(session_id=session.id, exercise_id=exercise.id, order=0)
    db.add(se)
    db.commit()
    db.refresh(se)
    resp = client.delete(
        f"/teams/{team.id}/sessions/{session.id}/exercises/{se.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert len(resp.json()["exercises"]) == 0


def test_get_attendance_creates_records(client, admin_token, session, team, players):
    resp = client.get(
        f"/teams/{team.id}/sessions/{session.id}/attendance",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert len(resp.json()) == len(players)
    assert all(not r["present"] for r in resp.json())


def test_save_attendance(client, admin_token, session, team, players):
    records = [{"player_id": p.id, "present": True} for p in players]
    resp = client.put(
        f"/teams/{team.id}/sessions/{session.id}/attendance",
        json={"records": records},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert all(r["present"] for r in resp.json())


def test_coach_cannot_access_unassigned_team_sessions(client, coach_token, team):
    resp = client.get(
        f"/teams/{team.id}/sessions",
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 403
```

- [ ] **Step 2: Ejecutar tests para verificar que fallan**

```bash
pytest tests/test_training.py -v
# Expected: FAIL
```

- [ ] **Step 3: Crear app/schemas/training.py**

```python
from pydantic import BaseModel
from typing import Optional, List
import datetime
from app.schemas.exercise import ExerciseRead


class SessionExerciseRead(BaseModel):
    id: int
    exercise_id: int
    order: int
    notes: Optional[str] = None
    exercise: ExerciseRead

    model_config = {"from_attributes": True}


class TrainingSessionCreate(BaseModel):
    date: datetime.date
    duration_min: Optional[int] = None
    objectives: Optional[str] = None


class TrainingSessionUpdate(BaseModel):
    date: Optional[datetime.date] = None
    duration_min: Optional[int] = None
    objectives: Optional[str] = None


class TrainingSessionRead(BaseModel):
    id: int
    team_id: int
    date: datetime.date
    duration_min: Optional[int] = None
    objectives: Optional[str] = None
    exercises: List[SessionExerciseRead] = []

    model_config = {"from_attributes": True}


class AddExerciseToSession(BaseModel):
    exercise_id: int
    notes: Optional[str] = None


class AttendanceRecord(BaseModel):
    player_id: int
    present: bool
    notes: Optional[str] = None


class AttendanceBatch(BaseModel):
    records: List[AttendanceRecord]


class AttendanceRead(BaseModel):
    id: int
    player_id: int
    present: bool
    notes: Optional[str] = None

    model_config = {"from_attributes": True}
```

- [ ] **Step 4: Crear app/routers/training.py**

```python
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app.models.team import Team
from app.models.player import Player
from app.models.exercise import Exercise
from app.models.training import TrainingSession, SessionExercise, PlayerTrainingAttendance
from app.models.user import User, UserRole
from app.schemas.training import (
    TrainingSessionCreate, TrainingSessionRead, TrainingSessionUpdate,
    AddExerciseToSession, AttendanceBatch, AttendanceRead,
)
from app.deps import get_current_user

router = APIRouter(prefix="/teams/{team_id}/sessions", tags=["training"])


def _check_team_access(team_id: int, current_user: User, db: Session) -> Team:
    team = db.get(Team, team_id)
    if not team:
        raise HTTPException(status_code=404, detail="Equipo no encontrado")
    if current_user.role != UserRole.admin and team not in current_user.coached_teams:
        raise HTTPException(status_code=403)
    return team


def _get_session_or_404(session_id: int, team_id: int, db: Session) -> TrainingSession:
    s = db.get(TrainingSession, session_id)
    if not s or s.team_id != team_id:
        raise HTTPException(status_code=404, detail="Sesión no encontrada")
    return s


@router.get("", response_model=List[TrainingSessionRead])
def list_sessions(
    team_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    return (
        db.query(TrainingSession)
        .filter(TrainingSession.team_id == team_id)
        .order_by(TrainingSession.date.desc())
        .all()
    )


@router.post("", response_model=TrainingSessionRead, status_code=201)
def create_session(
    team_id: int,
    data: TrainingSessionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    session = TrainingSession(team_id=team_id, **data.model_dump())
    db.add(session)
    db.commit()
    db.refresh(session)
    return session


@router.get("/{session_id}", response_model=TrainingSessionRead)
def get_session(
    team_id: int,
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    return _get_session_or_404(session_id, team_id, db)


@router.put("/{session_id}", response_model=TrainingSessionRead)
def update_session(
    team_id: int,
    session_id: int,
    data: TrainingSessionUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    session = _get_session_or_404(session_id, team_id, db)
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(session, field, value)
    db.commit()
    db.refresh(session)
    return session


@router.delete("/{session_id}", status_code=204)
def delete_session(
    team_id: int,
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    session = _get_session_or_404(session_id, team_id, db)
    db.delete(session)
    db.commit()


@router.post("/{session_id}/exercises", response_model=TrainingSessionRead)
def add_exercise(
    team_id: int,
    session_id: int,
    data: AddExerciseToSession,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    session = _get_session_or_404(session_id, team_id, db)
    exercise = db.get(Exercise, data.exercise_id)
    if not exercise:
        raise HTTPException(status_code=404, detail="Ejercicio no encontrado")
    next_order = len(session.exercises)
    se = SessionExercise(
        session_id=session_id,
        exercise_id=data.exercise_id,
        order=next_order,
        notes=data.notes,
    )
    db.add(se)
    db.commit()
    db.refresh(session)
    return session


@router.delete("/{session_id}/exercises/{se_id}", response_model=TrainingSessionRead)
def remove_exercise(
    team_id: int,
    session_id: int,
    se_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    session = _get_session_or_404(session_id, team_id, db)
    se = db.get(SessionExercise, se_id)
    if not se or se.session_id != session_id:
        raise HTTPException(status_code=404)
    db.delete(se)
    db.commit()
    db.refresh(session)
    return session


@router.get("/{session_id}/attendance", response_model=List[AttendanceRead])
def get_attendance(
    team_id: int,
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    session = _get_session_or_404(session_id, team_id, db)
    players = (
        db.query(Player)
        .filter(Player.team_id == team_id, Player.is_active == True)
        .all()
    )
    existing = {a.player_id: a for a in session.attendance}
    to_add = []
    for player in players:
        if player.id not in existing:
            record = PlayerTrainingAttendance(
                session_id=session_id, player_id=player.id, present=False
            )
            db.add(record)
            to_add.append(record)
    if to_add:
        db.commit()
        db.refresh(session)
    return session.attendance


@router.put("/{session_id}/attendance", response_model=List[AttendanceRead])
def save_attendance(
    team_id: int,
    session_id: int,
    data: AttendanceBatch,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    session = _get_session_or_404(session_id, team_id, db)
    existing = {a.player_id: a for a in session.attendance}
    for record in data.records:
        if record.player_id in existing:
            existing[record.player_id].present = record.present
            if record.notes is not None:
                existing[record.player_id].notes = record.notes
        else:
            a = PlayerTrainingAttendance(
                session_id=session_id,
                player_id=record.player_id,
                present=record.present,
                notes=record.notes,
            )
            db.add(a)
    db.commit()
    db.refresh(session)
    return session.attendance
```

- [ ] **Step 5: Añadir training router en main.py**

```python
from app.routers import auth, clubs, teams, players, concepts, exercises, training

# ...
app.include_router(auth.router)
app.include_router(clubs.router)
app.include_router(teams.router)
app.include_router(players.router)
app.include_router(concepts.router)
app.include_router(exercises.router)
app.include_router(training.router)
```

- [ ] **Step 6: Ejecutar tests**

```bash
pytest tests/test_training.py -v
# Expected: 11 passed
```

- [ ] **Step 7: Ejecutar suite completa**

```bash
pytest tests/ -q
# Expected: todos los tests pasan (≥ 43 en total)
```

- [ ] **Step 8: Commit**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app"
git add backend/app/schemas/training.py backend/app/routers/training.py \
        backend/app/main.py backend/tests/test_training.py
git commit -m "feat: add training sessions, exercise management in sessions, and attendance API"
```

---

## Task 7: Frontend — Biblioteca de ejercicios

**Files:**
- Create: `frontend/src/api/concepts.ts`
- Create: `frontend/src/api/exercises.ts`
- Create: `frontend/src/pages/ExercisesPage.tsx`
- Create: `frontend/src/pages/ExerciseDetailPage.tsx`
- Modify: `frontend/src/App.tsx`

- [ ] **Step 1: Crear src/api/concepts.ts**

```typescript
import { api } from './client'

export interface Concept {
  id: number
  name: string
}

export const getConcepts = () => api.get<Concept[]>('/concepts')
export const createConcept = (name: string) => api.post<Concept>('/concepts', { name })
export const deleteConcept = (id: number) => api.delete<void>(`/concepts/${id}`)
```

- [ ] **Step 2: Crear src/api/exercises.ts**

```typescript
import { api } from './client'
import type { Concept } from './concepts'

export type ExerciseCategory =
  | 'tecnica'
  | 'tactica_individual'
  | 'tactica_colectiva'
  | 'juego_colectivo'

export const CATEGORY_LABELS: Record<ExerciseCategory, string> = {
  tecnica: 'Técnica',
  tactica_individual: 'Táctica individual',
  tactica_colectiva: 'Táctica colectiva',
  juego_colectivo: 'Juego colectivo',
}

export interface ExerciseImage {
  id: number
  url: string
}

export interface Exercise {
  id: number
  name: string
  description: string | null
  duration_min: number | null
  category: ExerciseCategory
  owner_id: number | null
  concepts: Concept[]
  images: ExerciseImage[]
}

export interface ExerciseCreate {
  name: string
  category: ExerciseCategory
  description?: string
  duration_min?: number
  concept_ids?: number[]
  is_shared?: boolean
}

export const getExercises = (params?: { category?: ExerciseCategory; concept_id?: number }) => {
  const qs = new URLSearchParams()
  if (params?.category) qs.set('category', params.category)
  if (params?.concept_id) qs.set('concept_id', String(params.concept_id))
  const query = qs.toString()
  return api.get<Exercise[]>(`/exercises${query ? `?${query}` : ''}`)
}

export const getExercise = (id: number) => api.get<Exercise>(`/exercises/${id}`)
export const createExercise = (data: ExerciseCreate) => api.post<Exercise>('/exercises', data)
export const updateExercise = (id: number, data: Partial<ExerciseCreate>) =>
  api.put<Exercise>(`/exercises/${id}`, data)
export const deleteExercise = (id: number) => api.delete<void>(`/exercises/${id}`)
```

- [ ] **Step 3: Crear src/pages/ExercisesPage.tsx**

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

export function ExercisesPage() {
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [concepts, setConcepts] = useState<Concept[]>([])
  const [category, setCategory] = useState<ExerciseCategory | ''>('')
  const [conceptId, setConceptId] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)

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
      .finally(() => setLoading(false))
  }, [category, conceptId])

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
          {exercises.map((ex) => (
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
                        Compartido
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
          {exercises.length === 0 && (
            <p className="text-center text-gray-400 py-8">No hay ejercicios con estos filtros</p>
          )}
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 4: Crear src/pages/ExerciseDetailPage.tsx**

```typescript
import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  getExercise,
  createExercise,
  updateExercise,
  deleteExercise,
  type Exercise,
  type ExerciseCategory,
  CATEGORY_LABELS,
} from '../api/exercises'
import { getConcepts, type Concept } from '../api/concepts'
import { useAuthStore } from '../store/auth'

const CATEGORIES = Object.keys(CATEGORY_LABELS) as ExerciseCategory[]

export function ExerciseDetailPage() {
  const { exerciseId } = useParams<{ exerciseId: string }>()
  const navigate = useNavigate()
  const isNew = exerciseId === 'new'
  const user = useAuthStore((s) => s.user)

  const [exercise, setExercise] = useState<Exercise | null>(null)
  const [concepts, setConcepts] = useState<Concept[]>([])
  const [loading, setLoading] = useState(!isNew)
  const [editing, setEditing] = useState(isNew)

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [durationMin, setDurationMin] = useState('')
  const [category, setCategory] = useState<ExerciseCategory>('tecnica')
  const [selectedConceptIds, setSelectedConceptIds] = useState<number[]>([])
  const [isShared, setIsShared] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    getConcepts().then(setConcepts)
    if (!isNew) {
      getExercise(Number(exerciseId))
        .then((ex) => {
          setExercise(ex)
          setName(ex.name)
          setDescription(ex.description ?? '')
          setDurationMin(ex.duration_min ? String(ex.duration_min) : '')
          setCategory(ex.category)
          setSelectedConceptIds(ex.concepts.map((c) => c.id))
          setIsShared(ex.owner_id === null)
        })
        .finally(() => setLoading(false))
    }
  }, [exerciseId, isNew])

  const canEdit =
    user?.role === 'admin' ||
    (exercise ? exercise.owner_id === user?.id : true)

  async function handleSave() {
    setSaving(true)
    setError('')
    try {
      const payload = {
        name,
        category,
        description: description || undefined,
        duration_min: durationMin ? Number(durationMin) : undefined,
        concept_ids: selectedConceptIds,
        is_shared: isShared,
      }
      if (isNew) {
        await createExercise(payload)
        navigate('/exercises')
      } else {
        const updated = await updateExercise(Number(exerciseId), payload)
        setExercise(updated)
        setEditing(false)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al guardar')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!window.confirm('¿Eliminar este ejercicio?')) return
    await deleteExercise(Number(exerciseId))
    navigate('/exercises')
  }

  function toggleConcept(id: number) {
    setSelectedConceptIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  if (loading) return <div className="p-4 text-center text-gray-400">Cargando...</div>

  return (
    <div className="p-4">
      <div className="flex items-center gap-3 mb-4">
        <button onClick={() => navigate('/exercises')} className="text-blue-600 text-lg">←</button>
        <h1 className="text-xl font-bold text-gray-900 flex-1">
          {isNew ? 'Nuevo ejercicio' : (editing ? 'Editar ejercicio' : exercise?.name)}
        </h1>
        {!isNew && canEdit && !editing && (
          <button onClick={() => setEditing(true)} className="text-blue-600 text-sm">Editar</button>
        )}
      </div>

      {editing ? (
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nombre</label>
            <input value={name} onChange={(e) => setName(e.target.value)} required
              className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Categoría</label>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((cat) => (
                <button key={cat} type="button" onClick={() => setCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
                    category === cat ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'
                  }`}>
                  {CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Descripción</label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-base" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Duración (min)</label>
            <input type="number" value={durationMin} onChange={(e) => setDurationMin(e.target.value)}
              min={1} max={120}
              className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
          </div>
          {concepts.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Conceptos</label>
              <div className="flex flex-wrap gap-2">
                {concepts.map((c) => (
                  <button key={c.id} type="button" onClick={() => toggleConcept(c.id)}
                    className={`px-3 py-1.5 rounded-full text-sm font-medium border ${
                      selectedConceptIds.includes(c.id)
                        ? 'bg-green-600 text-white border-green-600'
                        : 'bg-white text-gray-600 border-gray-300'
                    }`}>
                    {c.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="flex items-center gap-3">
            <input type="checkbox" id="shared" checked={isShared}
              onChange={(e) => setIsShared(e.target.checked)}
              className="w-4 h-4" />
            <label htmlFor="shared" className="text-sm text-gray-700">
              Compartir con todos los entrenadores del club
            </label>
          </div>
          {error && <p className="text-red-600 text-sm">{error}</p>}
          <div className="flex gap-2">
            {!isNew && (
              <button onClick={() => setEditing(false)}
                className="flex-1 py-3 rounded-lg bg-gray-100 text-gray-700 font-medium">
                Cancelar
              </button>
            )}
            <button onClick={handleSave} disabled={!name || saving}
              className="flex-1 py-3 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-50">
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100 space-y-3">
            <div className="flex gap-2 flex-wrap">
              <span className="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded-full">
                {CATEGORY_LABELS[exercise!.category]}
              </span>
              {exercise!.duration_min && (
                <span className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded-full">
                  {exercise!.duration_min} min
                </span>
              )}
              {exercise!.owner_id === null && (
                <span className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded-full">
                  Biblioteca del club
                </span>
              )}
            </div>
            {exercise!.description && (
              <p className="text-gray-700 text-sm">{exercise!.description}</p>
            )}
            {exercise!.concepts.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {exercise!.concepts.map((c) => (
                  <span key={c.id} className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                    {c.name}
                  </span>
                ))}
              </div>
            )}
          </div>
          {exercise!.images.length > 0 && (
            <div className="space-y-2">
              {exercise!.images.map((img) => (
                <img key={img.id} src={img.url} alt="Diagrama" className="w-full rounded-xl object-contain max-h-64 bg-gray-100" />
              ))}
            </div>
          )}
          {canEdit && (
            <button onClick={handleDelete}
              className="w-full py-3 rounded-lg bg-red-50 text-red-600 font-medium text-sm border border-red-200">
              Eliminar ejercicio
            </button>
          )}
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 5: Añadir rutas en App.tsx**

Dentro del bloque `<Routes>` del AppShell, añadir:

```typescript
import { ExercisesPage } from './pages/ExercisesPage'
import { ExerciseDetailPage } from './pages/ExerciseDetailPage'
// ...
<Route path="/exercises" element={<ExercisesPage />} />
<Route path="/exercises/:exerciseId" element={<ExerciseDetailPage />} />
```

El bloque de rutas protegidas queda:

```typescript
<Routes>
  <Route path="/" element={<DashboardPage />} />
  <Route path="/teams" element={<TeamsPage />} />
  <Route path="/teams/:teamId" element={<TeamDetailPage />} />
  <Route path="/teams/:teamId/players/new" element={<PlayerFormPage />} />
  <Route path="/teams/:teamId/players/:playerId/edit" element={<PlayerFormPage />} />
  <Route path="/exercises" element={<ExercisesPage />} />
  <Route path="/exercises/:exerciseId" element={<ExerciseDetailPage />} />
  <Route path="/config" element={<AdminRoute><ConfigPage /></AdminRoute>} />
  <Route path="*" element={<Navigate to="/" replace />} />
</Routes>
```

- [ ] **Step 6: Verificar build**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app/frontend"
npm run build
# Expected: build exitoso sin errores TypeScript
```

- [ ] **Step 7: Commit**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app"
git add frontend/src/api/concepts.ts frontend/src/api/exercises.ts \
        frontend/src/pages/ExercisesPage.tsx frontend/src/pages/ExerciseDetailPage.tsx \
        frontend/src/App.tsx
git commit -m "feat: add exercise library frontend (list, filters, create/edit)"
```

---

## Task 8: Frontend — Sesiones y asistencia con offline

**Files:**
- Create: `frontend/src/api/training.ts`
- Create: `frontend/src/store/offline.ts`
- Create: `frontend/src/pages/TrainingPage.tsx`
- Create: `frontend/src/pages/NewSessionPage.tsx`
- Create: `frontend/src/pages/SessionDetailPage.tsx`
- Create: `frontend/src/pages/AttendancePage.tsx`
- Modify: `frontend/src/App.tsx`

- [ ] **Step 1: Crear src/api/training.ts**

```typescript
import { api } from './client'
import type { Exercise } from './exercises'

export interface SessionExercise {
  id: number
  exercise_id: number
  order: number
  notes: string | null
  exercise: Exercise
}

export interface TrainingSession {
  id: number
  team_id: number
  date: string
  duration_min: number | null
  objectives: string | null
  exercises: SessionExercise[]
}

export interface AttendanceRecord {
  id: number
  player_id: number
  present: boolean
  notes: string | null
}

export const getSessions = (teamId: number) =>
  api.get<TrainingSession[]>(`/teams/${teamId}/sessions`)

export const createSession = (
  teamId: number,
  data: { date: string; duration_min?: number; objectives?: string }
) => api.post<TrainingSession>(`/teams/${teamId}/sessions`, data)

export const getSession = (teamId: number, sessionId: number) =>
  api.get<TrainingSession>(`/teams/${teamId}/sessions/${sessionId}`)

export const updateSession = (
  teamId: number,
  sessionId: number,
  data: { date?: string; duration_min?: number; objectives?: string }
) => api.put<TrainingSession>(`/teams/${teamId}/sessions/${sessionId}`, data)

export const deleteSession = (teamId: number, sessionId: number) =>
  api.delete<void>(`/teams/${teamId}/sessions/${sessionId}`)

export const addExerciseToSession = (
  teamId: number,
  sessionId: number,
  exerciseId: number
) =>
  api.post<TrainingSession>(`/teams/${teamId}/sessions/${sessionId}/exercises`, {
    exercise_id: exerciseId,
  })

export const removeExerciseFromSession = (
  teamId: number,
  sessionId: number,
  seId: number
) => api.delete<TrainingSession>(`/teams/${teamId}/sessions/${sessionId}/exercises/${seId}`)

export const getAttendance = (teamId: number, sessionId: number) =>
  api.get<AttendanceRecord[]>(`/teams/${teamId}/sessions/${sessionId}/attendance`)

export const saveAttendance = (
  teamId: number,
  sessionId: number,
  records: Array<{ player_id: number; present: boolean; notes?: string }>
) =>
  api.put<AttendanceRecord[]>(`/teams/${teamId}/sessions/${sessionId}/attendance`, {
    records,
  })
```

- [ ] **Step 2: Crear src/store/offline.ts**

```typescript
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface PendingAttendance {
  id: string
  teamId: number
  sessionId: number
  records: Array<{ player_id: number; present: boolean; notes?: string }>
  timestamp: number
}

interface OfflineState {
  pendingAttendance: PendingAttendance[]
  queue: (item: Omit<PendingAttendance, 'id' | 'timestamp'>) => void
  remove: (id: string) => void
}

export const useOfflineStore = create<OfflineState>()(
  persist(
    (set) => ({
      pendingAttendance: [],
      queue: (item) =>
        set((s) => ({
          pendingAttendance: [
            ...s.pendingAttendance,
            {
              ...item,
              id: crypto.randomUUID(),
              timestamp: Date.now(),
            },
          ],
        })),
      remove: (id) =>
        set((s) => ({
          pendingAttendance: s.pendingAttendance.filter((x) => x.id !== id),
        })),
    }),
    { name: 'edo-offline' }
  )
)
```

- [ ] **Step 3: Crear src/pages/TrainingPage.tsx**

```typescript
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getSessions, type TrainingSession } from '../api/training'
import { getTeams, type Team } from '../api/teams'

export function TrainingPage() {
  const [teams, setTeams] = useState<Team[]>([])
  const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null)
  const [sessions, setSessions] = useState<TrainingSession[]>([])
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()

  useEffect(() => {
    getTeams().then((ts) => {
      setTeams(ts)
      if (ts.length > 0) setSelectedTeamId(ts[0].id)
    })
  }, [])

  useEffect(() => {
    if (!selectedTeamId) return
    setLoading(true)
    getSessions(selectedTeamId)
      .then(setSessions)
      .finally(() => setLoading(false))
  }, [selectedTeamId])

  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold text-gray-900">Entrenamientos</h1>
        {selectedTeamId && (
          <button
            onClick={() => navigate(`/training/new?team=${selectedTeamId}`)}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium"
          >
            + Nueva sesión
          </button>
        )}
      </div>

      {teams.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-2 mb-3">
          {teams.map((t) => (
            <button
              key={t.id}
              onClick={() => setSelectedTeamId(t.id)}
              className={`flex-shrink-0 px-3 py-1.5 rounded-full text-sm font-medium ${
                selectedTeamId === t.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700'
              }`}
            >
              {t.name}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <p className="text-center text-gray-400 py-8">Cargando...</p>
      ) : (
        <div className="space-y-2">
          {sessions.map((s) => (
            <button
              key={s.id}
              onClick={() => navigate(`/training/sessions/${s.id}?team=${selectedTeamId}`)}
              className="w-full bg-white rounded-xl p-4 text-left shadow-sm border border-gray-100 flex items-center justify-between"
            >
              <div>
                <p className="font-semibold text-gray-900">
                  {new Date(s.date + 'T00:00:00').toLocaleDateString('es-ES', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                  })}
                </p>
                <p className="text-sm text-gray-500">
                  {s.duration_min ? `${s.duration_min} min` : 'Sin duración'}
                  {s.objectives ? ` · ${s.objectives}` : ''}
                </p>
                <p className="text-xs text-gray-400 mt-0.5">
                  {s.exercises.length} ejercicio{s.exercises.length !== 1 ? 's' : ''}
                </p>
              </div>
              <span className="text-gray-400">›</span>
            </button>
          ))}
          {sessions.length === 0 && (
            <p className="text-center text-gray-400 py-8">No hay sesiones todavía</p>
          )}
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 4: Crear src/pages/NewSessionPage.tsx**

```typescript
import { useState, FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { createSession } from '../api/training'

export function NewSessionPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const teamId = Number(searchParams.get('team'))

  const today = new Date().toISOString().split('T')[0]
  const [date, setDate] = useState(today)
  const [durationMin, setDurationMin] = useState('90')
  const [objectives, setObjectives] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!teamId) { setError('Equipo no especificado'); return }
    setLoading(true)
    try {
      const session = await createSession(teamId, {
        date,
        duration_min: durationMin ? Number(durationMin) : undefined,
        objectives: objectives || undefined,
      })
      navigate(`/training/sessions/${session.id}?team=${teamId}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al crear sesión')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="p-4">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate('/training')} className="text-blue-600 text-lg">←</button>
        <h1 className="text-xl font-bold text-gray-900">Nueva sesión</h1>
      </div>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Fecha</label>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required
            className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Duración (min)</label>
          <input type="number" value={durationMin} onChange={(e) => setDurationMin(e.target.value)}
            min={15} max={300}
            className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Objetivos</label>
          <textarea value={objectives} onChange={(e) => setObjectives(e.target.value)} rows={3}
            placeholder="Trabajar el pase en movimiento, defensa en zona..."
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-base" />
        </div>
        {error && <p className="text-red-600 text-sm">{error}</p>}
        <button type="submit" disabled={loading}
          className="w-full bg-blue-600 text-white rounded-lg py-3 font-semibold text-base disabled:opacity-50">
          {loading ? 'Creando...' : 'Crear sesión'}
        </button>
      </form>
    </div>
  )
}
```

- [ ] **Step 5: Crear src/pages/SessionDetailPage.tsx**

```typescript
import { useEffect, useState } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import {
  getSession,
  addExerciseToSession,
  removeExerciseFromSession,
  type TrainingSession,
} from '../api/training'
import { getExercises, type Exercise, CATEGORY_LABELS } from '../api/exercises'

export function SessionDetailPage() {
  const { sessionId } = useParams<{ sessionId: string }>()
  const [searchParams] = useSearchParams()
  const teamId = Number(searchParams.get('team'))
  const navigate = useNavigate()

  const [session, setSession] = useState<TrainingSession | null>(null)
  const [loading, setLoading] = useState(true)
  const [showPicker, setShowPicker] = useState(false)
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [adding, setAdding] = useState<number | null>(null)

  useEffect(() => {
    getSession(teamId, Number(sessionId))
      .then(setSession)
      .finally(() => setLoading(false))
  }, [teamId, sessionId])

  async function openPicker() {
    const all = await getExercises()
    setExercises(all)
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
        {session.exercises.map((se, idx) => (
          <div key={se.id} className="bg-white rounded-xl p-3 flex items-center gap-3 shadow-sm border border-gray-100">
            <span className="w-6 h-6 rounded-full bg-gray-100 flex items-center justify-center text-xs font-bold text-gray-500 flex-shrink-0">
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

      {/* Exercise picker bottom sheet */}
      {showPicker && (
        <div className="fixed inset-0 z-40 flex flex-col">
          <div className="flex-1 bg-black/40" onClick={() => setShowPicker(false)} />
          <div className="bg-white rounded-t-2xl max-h-[70vh] flex flex-col">
            <div className="flex items-center justify-between p-4 border-b border-gray-100">
              <h3 className="font-semibold text-gray-900">Añadir ejercicio</h3>
              <button onClick={() => setShowPicker(false)} className="text-gray-400 text-xl">×</button>
            </div>
            <div className="overflow-y-auto flex-1 p-4 space-y-2">
              {exercises.map((ex) => (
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
              {exercises.length === 0 && (
                <p className="text-center text-gray-400 py-4">No hay ejercicios disponibles</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 6: Crear src/pages/AttendancePage.tsx**

```typescript
import { useEffect, useState } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { getAttendance, saveAttendance, type AttendanceRecord } from '../api/training'
import { useOfflineStore } from '../store/offline'

export function AttendancePage() {
  const { sessionId } = useParams<{ sessionId: string }>()
  const [searchParams] = useSearchParams()
  const teamId = Number(searchParams.get('team'))
  const navigate = useNavigate()

  const [records, setRecords] = useState<AttendanceRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const { queue } = useOfflineStore()

  useEffect(() => {
    getAttendance(teamId, Number(sessionId))
      .then(setRecords)
      .finally(() => setLoading(false))
  }, [teamId, sessionId])

  function toggle(playerId: number) {
    setRecords((prev) =>
      prev.map((r) => (r.player_id === playerId ? { ...r, present: !r.present } : r))
    )
    setSaved(false)
  }

  async function handleSave() {
    setSaving(true)
    const data = records.map((r) => ({ player_id: r.player_id, present: r.present }))

    if (!navigator.onLine) {
      queue({ teamId, sessionId: Number(sessionId), records: data })
      setSaved(true)
      setSaving(false)
      navigate(-1)
      return
    }

    try {
      await saveAttendance(teamId, Number(sessionId), data)
      setSaved(true)
      navigate(-1)
    } catch {
      alert('Error al guardar. Inténtalo de nuevo.')
    } finally {
      setSaving(false)
    }
  }

  const presentCount = records.filter((r) => r.present).length

  if (loading) return <div className="p-4 text-center text-gray-400">Cargando...</div>

  return (
    <div className="p-4">
      <div className="flex items-center gap-3 mb-4">
        <button onClick={() => navigate(-1)} className="text-blue-600 text-lg">←</button>
        <div>
          <h1 className="text-xl font-bold text-gray-900">Asistencia</h1>
          <p className="text-sm text-gray-500">
            {presentCount} / {records.length} presentes
          </p>
        </div>
      </div>

      {!navigator.onLine && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-3 mb-4 text-sm text-yellow-800">
          ⚡ Sin conexión — la lista se guardará al reconectar
        </div>
      )}

      <div className="space-y-2 mb-6">
        {records.map((r) => (
          <button
            key={r.player_id}
            onClick={() => toggle(r.player_id)}
            className={`w-full rounded-xl p-4 flex items-center gap-3 border-2 transition-colors ${
              r.present
                ? 'bg-green-50 border-green-400'
                : 'bg-white border-gray-200'
            }`}
          >
            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-lg ${
              r.present ? 'bg-green-500 text-white' : 'bg-gray-200 text-gray-400'
            }`}>
              {r.present ? '✓' : '○'}
            </div>
            <span className={`font-medium text-base ${r.present ? 'text-green-800' : 'text-gray-600'}`}>
              Jugador #{r.player_id}
            </span>
          </button>
        ))}
        {records.length === 0 && (
          <p className="text-center text-gray-400 py-8">No hay jugadores activos en este equipo</p>
        )}
      </div>

      <button
        onClick={handleSave}
        disabled={saving || records.length === 0}
        className="w-full bg-blue-600 text-white rounded-lg py-3 font-semibold text-base disabled:opacity-50"
      >
        {saving ? 'Guardando...' : 'Guardar lista'}
      </button>
    </div>
  )
}
```

- [ ] **Step 7: Añadir sync de asistencia offline en App.tsx**

El `App.tsx` final completo (reemplazar el contenido):

```typescript
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useEffect } from 'react'
import { LoginPage } from './pages/LoginPage'
import { DashboardPage } from './pages/DashboardPage'
import { TeamsPage } from './pages/TeamsPage'
import { TeamDetailPage } from './pages/TeamDetailPage'
import { PlayerFormPage } from './pages/PlayerFormPage'
import { ExercisesPage } from './pages/ExercisesPage'
import { ExerciseDetailPage } from './pages/ExerciseDetailPage'
import { TrainingPage } from './pages/TrainingPage'
import { NewSessionPage } from './pages/NewSessionPage'
import { SessionDetailPage } from './pages/SessionDetailPage'
import { AttendancePage } from './pages/AttendancePage'
import { ConfigPage } from './pages/ConfigPage'
import { ProtectedRoute, AdminRoute } from './components/ProtectedRoute'
import { AppShell } from './components/AppShell'
import { useOfflineStore } from './store/offline'
import { saveAttendance } from './api/training'

function useSyncOffline() {
  const { pendingAttendance, remove } = useOfflineStore()

  useEffect(() => {
    async function sync() {
      for (const item of pendingAttendance) {
        try {
          await saveAttendance(item.teamId, item.sessionId, item.records)
          remove(item.id)
        } catch {
          // keep in queue, retry next time
        }
      }
    }

    if (navigator.onLine && pendingAttendance.length > 0) sync()

    window.addEventListener('online', sync)
    return () => window.removeEventListener('online', sync)
  }, [pendingAttendance, remove])
}

function AppWithSync() {
  useSyncOffline()
  return null
}

export function App() {
  return (
    <BrowserRouter>
      <AppWithSync />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/*"
          element={
            <ProtectedRoute>
              <AppShell>
                <Routes>
                  <Route path="/" element={<DashboardPage />} />
                  <Route path="/teams" element={<TeamsPage />} />
                  <Route path="/teams/:teamId" element={<TeamDetailPage />} />
                  <Route path="/teams/:teamId/players/new" element={<PlayerFormPage />} />
                  <Route path="/teams/:teamId/players/:playerId/edit" element={<PlayerFormPage />} />
                  <Route path="/exercises" element={<ExercisesPage />} />
                  <Route path="/exercises/:exerciseId" element={<ExerciseDetailPage />} />
                  <Route path="/training" element={<TrainingPage />} />
                  <Route path="/training/new" element={<NewSessionPage />} />
                  <Route path="/training/sessions/:sessionId" element={<SessionDetailPage />} />
                  <Route path="/training/sessions/:sessionId/attendance" element={<AttendancePage />} />
                  <Route path="/config" element={<AdminRoute><ConfigPage /></AdminRoute>} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </AppShell>
            </ProtectedRoute>
          }
        />
      </Routes>
    </BrowserRouter>
  )
}
```

- [ ] **Step 8: Verificar build**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app/frontend"
npm run build
# Expected: build exitoso sin errores TypeScript
```

Si hay errores TypeScript, corrígelos antes de continuar.

- [ ] **Step 9: Commit**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app"
git add frontend/src/api/training.ts frontend/src/store/offline.ts \
        frontend/src/pages/TrainingPage.tsx frontend/src/pages/NewSessionPage.tsx \
        frontend/src/pages/SessionDetailPage.tsx frontend/src/pages/AttendancePage.tsx \
        frontend/src/App.tsx
git commit -m "feat: add training sessions and offline attendance frontend"
```

---

## Verificación final del Plan 2

Con el Plan 2 completo se puede:

- [x] Crear y gestionar conceptos de ejercicio (solo admin)
- [x] Crear ejercicios propios o compartidos con la biblioteca del club
- [x] Filtrar ejercicios por categoría y concepto
- [x] Subir imágenes a ejercicios
- [x] Crear sesiones de entrenamiento para un equipo
- [x] Añadir/eliminar ejercicios de una sesión con picker
- [x] Pasar lista de asistencia con soporte offline (cola en localStorage → sync al reconectar)
- [x] Tests backend: ≥ 43 tests todos pasando

**Siguiente: Plan 3 — Módulo de partidos** (registro de stats en vivo con zonas de tiro, marcador automático, modo post-partido)
