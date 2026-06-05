# EDO App — Plan 1: Fundación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir el backend (FastAPI + PostgreSQL) y el frontend (React PWA) con autenticación JWT, gestión de club, equipos y jugadores completamente funcional.

**Architecture:** API REST con FastAPI y SQLAlchemy 2.x sobre PostgreSQL. Frontend React 18 + TypeScript + Vite servido como PWA desde Nginx. Autenticación con JWT; el admin crea las cuentas de entrenadores. Un único club por instalación.

**Tech Stack:** Python 3.11, FastAPI, SQLAlchemy 2, Alembic, PostgreSQL, python-jose, passlib, pytest, httpx · React 18, TypeScript, Vite, Tailwind CSS 3, React Router v6, Zustand, Vitest, React Testing Library

---

## Estructura de ficheros

```
edo_app/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app, CORS, montaje de routers
│   │   ├── database.py          # Engine SQLAlchemy, SessionLocal, Base
│   │   ├── security.py          # Hash/verify password, crear/decodificar JWT
│   │   ├── deps.py              # Dependencias: get_db, get_current_user, require_admin
│   │   ├── models/
│   │   │   ├── __init__.py
│   │   │   ├── user.py          # User (email, role, assigned_teams)
│   │   │   ├── club.py          # Club (name, logo_url, active_season)
│   │   │   ├── team.py          # Team (name, category, gender, season, coach_id)
│   │   │   └── player.py        # Player (name, number, position, birthdate, photo_url)
│   │   ├── schemas/
│   │   │   ├── __init__.py
│   │   │   ├── user.py          # UserCreate, UserRead, Token, TokenData
│   │   │   ├── club.py          # ClubRead, ClubUpdate
│   │   │   ├── team.py          # TeamCreate, TeamRead, TeamUpdate
│   │   │   └── player.py        # PlayerCreate, PlayerRead, PlayerUpdate
│   │   └── routers/
│   │       ├── __init__.py
│   │       ├── auth.py          # POST /auth/login
│   │       ├── clubs.py         # GET/PUT /clubs/me
│   │       ├── teams.py         # CRUD /teams
│   │       └── players.py       # CRUD /teams/{id}/players + photo upload
│   ├── tests/
│   │   ├── conftest.py          # Fixtures: test DB, test client, usuarios de prueba
│   │   ├── test_auth.py
│   │   ├── test_clubs.py
│   │   ├── test_teams.py
│   │   └── test_players.py
│   ├── alembic/
│   │   ├── env.py
│   │   └── versions/
│   ├── alembic.ini
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── main.tsx
    │   ├── App.tsx              # Router principal
    │   ├── api/
    │   │   ├── client.ts        # fetch wrapper con JWT interceptor
    │   │   ├── auth.ts          # login()
    │   │   ├── teams.ts         # getTeams, createTeam, updateTeam, deleteTeam
    │   │   └── players.ts       # getPlayers, createPlayer, updatePlayer, deletePlayer
    │   ├── store/
    │   │   └── auth.ts          # Zustand: token, user, login(), logout()
    │   ├── pages/
    │   │   ├── LoginPage.tsx
    │   │   ├── DashboardPage.tsx
    │   │   ├── TeamsPage.tsx
    │   │   ├── TeamDetailPage.tsx
    │   │   └── PlayerFormPage.tsx
    │   └── components/
    │       ├── BottomNav.tsx
    │       ├── OfflineBanner.tsx
    │       └── ProtectedRoute.tsx
    ├── public/
    │   └── manifest.json
    ├── index.html
    ├── vite.config.ts
    ├── tailwind.config.ts
    ├── tsconfig.json
    └── package.json
```

---

## Task 1: Inicializar el repositorio y el proyecto backend

**Files:**
- Create: `backend/requirements.txt`
- Create: `backend/.env.example`
- Create: `backend/app/main.py`
- Create: `backend/app/database.py`

- [ ] **Step 1: Inicializar git y estructura de directorios**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app"
git init
mkdir -p backend/app/models backend/app/schemas backend/app/routers backend/tests
touch backend/app/__init__.py backend/app/models/__init__.py
touch backend/app/schemas/__init__.py backend/app/routers/__init__.py
```

- [ ] **Step 2: Crear requirements.txt**

```text
fastapi==0.111.0
uvicorn[standard]==0.29.0
sqlalchemy==2.0.30
alembic==1.13.1
psycopg2-binary==2.9.9
python-jose[cryptography]==3.3.0
passlib[bcrypt]==1.7.4
python-multipart==0.0.9
pytest==8.2.0
httpx==0.27.0
pytest-asyncio==0.23.6
python-dotenv==1.0.1
```

- [ ] **Step 3: Crear .env.example**

```bash
DATABASE_URL=postgresql://user:password@localhost:5432/edo_app
SECRET_KEY=change-me-to-a-random-64-char-hex-string
ACCESS_TOKEN_EXPIRE_MINUTES=60
UPLOAD_DIR=./uploads
```

- [ ] **Step 4: Crear app/database.py**

```python
import os
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.environ["DATABASE_URL"]

engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
```

- [ ] **Step 5: Crear app/main.py**

```python
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
import os

app = FastAPI(title="EDO App", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

upload_dir = os.environ.get("UPLOAD_DIR", "./uploads")
os.makedirs(upload_dir, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=upload_dir), name="uploads")


@app.get("/health")
def health():
    return {"status": "ok"}
```

- [ ] **Step 6: Instalar dependencias y verificar que arranca**

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env  # editar con credenciales reales de PostgreSQL
uvicorn app.main:app --reload
# Abrir http://localhost:8000/health → {"status": "ok"}
```

- [ ] **Step 7: Commit**

```bash
git add backend/
git commit -m "feat: initialize backend project structure"
```

---

## Task 2: Modelos de base de datos

**Files:**
- Create: `backend/app/models/user.py`
- Create: `backend/app/models/club.py`
- Create: `backend/app/models/team.py`
- Create: `backend/app/models/player.py`
- Modify: `backend/app/models/__init__.py`

- [ ] **Step 1: Crear app/models/user.py**

```python
from sqlalchemy import String, Enum as SAEnum, Table, Column, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base
import enum

class UserRole(str, enum.Enum):
    admin = "admin"
    coach = "coach"

# Tabla asociativa entrenador ↔ equipo
coach_team = Table(
    "coach_team",
    Base.metadata,
    Column("user_id", ForeignKey("users.id"), primary_key=True),
    Column("team_id", ForeignKey("teams.id"), primary_key=True),
)

class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    name: Mapped[str] = mapped_column(String(100))
    role: Mapped[UserRole] = mapped_column(SAEnum(UserRole, native_enum=False), default=UserRole.coach)
    is_active: Mapped[bool] = mapped_column(default=True)

    coached_teams: Mapped[list["Team"]] = relationship(
        secondary=coach_team, back_populates="coaches"
    )
```

- [ ] **Step 2: Crear app/models/club.py**

```python
from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column
from app.database import Base


class Club(Base):
    __tablename__ = "clubs"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    logo_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    active_season: Mapped[str | None] = mapped_column(String(20), nullable=True)
```

- [ ] **Step 3: Crear app/models/team.py**

```python
from sqlalchemy import String, Enum as SAEnum, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base
from app.models.user import coach_team
import enum


class TeamGender(str, enum.Enum):
    masculino = "masculino"
    femenino = "femenino"


class Team(Base):
    __tablename__ = "teams"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    category: Mapped[str] = mapped_column(String(50))
    gender: Mapped[TeamGender] = mapped_column(SAEnum(TeamGender, native_enum=False))
    season: Mapped[str] = mapped_column(String(20))
    is_active: Mapped[bool] = mapped_column(default=True)

    coaches: Mapped[list["User"]] = relationship(
        secondary=coach_team, back_populates="coached_teams"
    )
    players: Mapped[list["Player"]] = relationship(
        back_populates="team", cascade="all, delete-orphan"
    )
```

- [ ] **Step 4: Crear app/models/player.py**

```python
from sqlalchemy import String, Date, ForeignKey, Integer
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base
import datetime


class Player(Base):
    __tablename__ = "players"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    number: Mapped[int] = mapped_column(Integer)
    position: Mapped[str | None] = mapped_column(String(20), nullable=True)
    birthdate: Mapped[datetime.date | None] = mapped_column(Date, nullable=True)
    photo_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    is_active: Mapped[bool] = mapped_column(default=True)
    team_id: Mapped[int] = mapped_column(ForeignKey("teams.id"))

    team: Mapped["Team"] = relationship(back_populates="players")
```

- [ ] **Step 5: Actualizar app/models/__init__.py para que Alembic detecte los modelos**

```python
from app.models.user import User, coach_team  # noqa: F401
from app.models.club import Club              # noqa: F401
from app.models.team import Team              # noqa: F401
from app.models.player import Player          # noqa: F401
```

- [ ] **Step 6: Commit**

```bash
git add backend/app/models/
git commit -m "feat: add database models (User, Club, Team, Player)"
```

---

## Task 3: Migraciones con Alembic

**Files:**
- Create: `backend/alembic.ini`
- Create: `backend/alembic/env.py`
- Create: `backend/alembic/versions/<hash>_initial_schema.py` (generado)

- [ ] **Step 1: Inicializar Alembic**

```bash
cd backend
alembic init alembic
```

- [ ] **Step 2: Editar alembic/env.py para usar los modelos**

Reemplazar el contenido de `backend/alembic/env.py`:

```python
import os
from logging.config import fileConfig
from sqlalchemy import engine_from_config, pool
from alembic import context
from dotenv import load_dotenv

load_dotenv()

config = context.config
config.set_main_option("sqlalchemy.url", os.environ["DATABASE_URL"])

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

import app.models  # noqa: F401 — registra todos los modelos en Base.metadata
from app.database import Base

target_metadata = Base.metadata


def run_migrations_offline() -> None:
    url = config.get_main_option("sqlalchemy.url")
    context.configure(url=url, target_metadata=target_metadata, literal_binds=True)
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connectable = engine_from_config(
        config.get_section(config.config_ini_section) or {},
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
        url=os.environ["DATABASE_URL"],
    )
    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
```

- [ ] **Step 3: Generar y aplicar la migración inicial**

```bash
cd backend
alembic revision --autogenerate -m "initial schema"
alembic upgrade head
# Expected: CREATE TABLE users, clubs, teams, players, coach_team
```

- [ ] **Step 4: Commit**

```bash
git add backend/alembic/
git commit -m "feat: add Alembic migrations — initial schema"
```

---

## Task 4: Seguridad y autenticación

**Files:**
- Create: `backend/app/security.py`
- Create: `backend/app/deps.py`
- Create: `backend/app/schemas/user.py`
- Create: `backend/app/routers/auth.py`
- Create: `backend/tests/conftest.py`
- Create: `backend/tests/test_auth.py`
- Modify: `backend/app/main.py`

- [ ] **Step 1: Crear app/security.py**

```python
import os
from datetime import datetime, timedelta, timezone
from jose import JWTError, jwt
from passlib.context import CryptContext

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
SECRET_KEY = os.environ.get("SECRET_KEY", "dev-secret-change-me")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.environ.get("ACCESS_TOKEN_EXPIRE_MINUTES", 60))


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)


def create_access_token(subject: str, role: str) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    return jwt.encode(
        {"sub": subject, "role": role, "exp": expire},
        SECRET_KEY,
        algorithm=ALGORITHM,
    )


def decode_token(token: str) -> dict:
    return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
```

- [ ] **Step 2: Crear app/schemas/user.py**

```python
from pydantic import BaseModel, EmailStr
from app.models.user import UserRole


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class TokenData(BaseModel):
    email: str
    role: UserRole


class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str
    role: UserRole = UserRole.coach


class UserRead(BaseModel):
    id: int
    email: str
    name: str
    role: UserRole
    is_active: bool

    model_config = {"from_attributes": True}
```

- [ ] **Step 3: Crear app/deps.py**

```python
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.user import User, UserRole
from app.security import decode_token

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")


def get_current_user(
    token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)
) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = decode_token(token)
        email: str = payload.get("sub")
        if not email:
            raise credentials_exception
    except JWTError:
        raise credentials_exception

    user = db.query(User).filter(User.email == email, User.is_active == True).first()
    if not user:
        raise credentials_exception
    return user


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != UserRole.admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN)
    return current_user
```

- [ ] **Step 4: Crear app/routers/auth.py**

```python
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.user import User, UserRole
from app.schemas.user import Token, UserCreate, UserRead
from app.security import hash_password, verify_password, create_access_token
from app.deps import get_current_user, require_admin

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=Token)
def login(form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == form.username, User.is_active == True).first()
    if not user or not verify_password(form.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Credenciales incorrectas",
        )
    return Token(access_token=create_access_token(user.email, user.role))


@router.get("/me", response_model=UserRead)
def me(current_user: User = Depends(get_current_user)):
    return current_user


@router.post("/users", response_model=UserRead, status_code=201)
def create_user(data: UserCreate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    if db.query(User).filter(User.email == data.email).first():
        raise HTTPException(status_code=400, detail="Email ya registrado")
    user = User(
        email=data.email,
        password_hash=hash_password(data.password),
        name=data.name,
        role=data.role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user
```

- [ ] **Step 5: Montar router en main.py**

Añadir al final de `backend/app/main.py`:

```python
from app.routers import auth

app.include_router(auth.router)
```

- [ ] **Step 6: Escribir tests — crear tests/conftest.py**

```python
import os
os.environ["DATABASE_URL"] = "sqlite:///./test.db"
os.environ["SECRET_KEY"] = "test-secret"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app.database import Base, get_db
from app.main import app
from app.models.user import User, UserRole
from app.security import hash_password

engine = create_engine("sqlite:///./test.db", connect_args={"check_same_thread": False})
TestingSessionLocal = sessionmaker(bind=engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


@pytest.fixture(autouse=True)
def setup_db():
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture
def db():
    return TestingSessionLocal()


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def admin_user(db):
    user = User(
        email="admin@club.com",
        password_hash=hash_password("admin123"),
        name="Administrador",
        role=UserRole.admin,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@pytest.fixture
def coach_user(db):
    user = User(
        email="coach@club.com",
        password_hash=hash_password("coach123"),
        name="Entrenador",
        role=UserRole.coach,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@pytest.fixture
def admin_token(client, admin_user):
    resp = client.post("/auth/login", data={"username": "admin@club.com", "password": "admin123"})
    return resp.json()["access_token"]


@pytest.fixture
def coach_token(client, coach_user):
    resp = client.post("/auth/login", data={"username": "coach@club.com", "password": "coach123"})
    return resp.json()["access_token"]
```

- [ ] **Step 7: Escribir tests/test_auth.py**

```python
def test_login_success(client, admin_user):
    resp = client.post("/auth/login", data={"username": "admin@club.com", "password": "admin123"})
    assert resp.status_code == 200
    assert "access_token" in resp.json()


def test_login_wrong_password(client, admin_user):
    resp = client.post("/auth/login", data={"username": "admin@club.com", "password": "wrong"})
    assert resp.status_code == 401


def test_me_returns_current_user(client, admin_token):
    resp = client.get("/auth/me", headers={"Authorization": f"Bearer {admin_token}"})
    assert resp.status_code == 200
    assert resp.json()["email"] == "admin@club.com"
    assert resp.json()["role"] == "admin"


def test_create_user_requires_admin(client, coach_token):
    resp = client.post(
        "/auth/users",
        json={"email": "new@club.com", "password": "pass123", "name": "Nuevo"},
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 403


def test_admin_can_create_user(client, admin_token):
    resp = client.post(
        "/auth/users",
        json={"email": "nuevo@club.com", "password": "pass123", "name": "Nuevo Coach"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["email"] == "nuevo@club.com"
```

- [ ] **Step 8: Ejecutar tests**

```bash
cd backend
pytest tests/test_auth.py -v
# Expected: 5 passed
```

- [ ] **Step 9: Commit**

```bash
git add backend/app/security.py backend/app/deps.py backend/app/schemas/user.py
git add backend/app/routers/auth.py backend/app/main.py backend/tests/
git commit -m "feat: add JWT authentication and user management"
```

---

## Task 5: Endpoint de club

**Files:**
- Create: `backend/app/schemas/club.py`
- Create: `backend/app/routers/clubs.py`
- Create: `backend/tests/test_clubs.py`
- Modify: `backend/app/main.py`

- [ ] **Step 1: Escribir test/test_clubs.py (primero el test)**

```python
def test_get_club_unauthenticated(client):
    resp = client.get("/clubs/me")
    assert resp.status_code == 401


def test_get_club_returns_none_when_empty(client, admin_token):
    resp = client.get("/clubs/me", headers={"Authorization": f"Bearer {admin_token}"})
    assert resp.status_code == 200
    assert resp.json() is None


def test_admin_can_update_club(client, admin_token):
    resp = client.put(
        "/clubs/me",
        json={"name": "CB Ejemplo", "active_season": "2024-25"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["name"] == "CB Ejemplo"
    assert resp.json()["active_season"] == "2024-25"


def test_coach_cannot_update_club(client, coach_token):
    resp = client.put(
        "/clubs/me",
        json={"name": "CB Ejemplo"},
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 403
```

- [ ] **Step 2: Ejecutar tests para verificar que fallan**

```bash
pytest tests/test_clubs.py -v
# Expected: FAIL — router no existe aún
```

- [ ] **Step 3: Crear app/schemas/club.py**

```python
from pydantic import BaseModel


class ClubUpdate(BaseModel):
    name: str | None = None
    logo_url: str | None = None
    active_season: str | None = None


class ClubRead(BaseModel):
    id: int
    name: str
    logo_url: str | None
    active_season: str | None

    model_config = {"from_attributes": True}
```

- [ ] **Step 4: Crear app/routers/clubs.py**

```python
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.club import Club
from app.models.user import User
from app.schemas.club import ClubRead, ClubUpdate
from app.deps import get_current_user, require_admin

router = APIRouter(prefix="/clubs", tags=["clubs"])


@router.get("/me", response_model=ClubRead | None)
def get_club(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return db.query(Club).first()


@router.put("/me", response_model=ClubRead)
def update_club(
    data: ClubUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    club = db.query(Club).first()
    if not club:
        club = Club()
        db.add(club)
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(club, field, value)
    db.commit()
    db.refresh(club)
    return club
```

- [ ] **Step 5: Montar router en main.py**

Añadir en `backend/app/main.py`:

```python
from app.routers import auth, clubs

app.include_router(auth.router)
app.include_router(clubs.router)
```

- [ ] **Step 6: Ejecutar tests**

```bash
pytest tests/test_clubs.py -v
# Expected: 4 passed
```

- [ ] **Step 7: Commit**

```bash
git add backend/app/schemas/club.py backend/app/routers/clubs.py backend/app/main.py backend/tests/test_clubs.py
git commit -m "feat: add club endpoint (GET/PUT /clubs/me)"
```

---

## Task 6: CRUD de equipos

**Files:**
- Create: `backend/app/schemas/team.py`
- Create: `backend/app/routers/teams.py`
- Create: `backend/tests/test_teams.py`
- Modify: `backend/app/main.py`

- [ ] **Step 1: Escribir tests/test_teams.py**

```python
import pytest
from app.models.team import Team, TeamGender


@pytest.fixture
def team(db):
    t = Team(name="Cadete Masculino", category="cadete", gender=TeamGender.masculino, season="2024-25")
    db.add(t)
    db.commit()
    db.refresh(t)
    return t


def test_list_teams(client, admin_token, team):
    resp = client.get("/teams", headers={"Authorization": f"Bearer {admin_token}"})
    assert resp.status_code == 200
    assert len(resp.json()) == 1
    assert resp.json()[0]["name"] == "Cadete Masculino"


def test_coach_sees_only_assigned_teams(client, coach_token, coach_user, team, db):
    # El entrenador no tiene equipos asignados → lista vacía
    resp = client.get("/teams", headers={"Authorization": f"Bearer {coach_token}"})
    assert resp.status_code == 200
    assert resp.json() == []


def test_admin_creates_team(client, admin_token):
    resp = client.post(
        "/teams",
        json={"name": "Infantil Femenino", "category": "infantil", "gender": "femenino", "season": "2024-25"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["name"] == "Infantil Femenino"


def test_coach_cannot_create_team(client, coach_token):
    resp = client.post(
        "/teams",
        json={"name": "X", "category": "cadete", "gender": "masculino", "season": "2024-25"},
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 403


def test_update_team(client, admin_token, team):
    resp = client.put(
        f"/teams/{team.id}",
        json={"name": "Cadete Masculino A"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["name"] == "Cadete Masculino A"


def test_delete_team(client, admin_token, team, db):
    resp = client.delete(f"/teams/{team.id}", headers={"Authorization": f"Bearer {admin_token}"})
    assert resp.status_code == 204
    assert db.get(Team, team.id) is None


def test_assign_coach_to_team(client, admin_token, team, coach_user):
    resp = client.post(
        f"/teams/{team.id}/coaches/{coach_user.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert any(c["id"] == coach_user.id for c in resp.json()["coaches"])
```

- [ ] **Step 2: Ejecutar tests para verificar que fallan**

```bash
pytest tests/test_teams.py -v
# Expected: FAIL
```

- [ ] **Step 3: Crear app/schemas/team.py**

```python
from pydantic import BaseModel
from app.models.team import TeamGender
from app.schemas.user import UserRead


class TeamCreate(BaseModel):
    name: str
    category: str
    gender: TeamGender
    season: str


class TeamUpdate(BaseModel):
    name: str | None = None
    category: str | None = None
    gender: TeamGender | None = None
    season: str | None = None
    is_active: bool | None = None


class TeamRead(BaseModel):
    id: int
    name: str
    category: str
    gender: TeamGender
    season: str
    is_active: bool
    coaches: list[UserRead] = []

    model_config = {"from_attributes": True}
```

- [ ] **Step 4: Crear app/routers/teams.py**

```python
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.team import Team
from app.models.user import User, UserRole
from app.schemas.team import TeamCreate, TeamRead, TeamUpdate
from app.deps import get_current_user, require_admin

router = APIRouter(prefix="/teams", tags=["teams"])


def _get_team_or_404(team_id: int, db: Session) -> Team:
    team = db.get(Team, team_id)
    if not team:
        raise HTTPException(status_code=404, detail="Equipo no encontrado")
    return team


@router.get("", response_model=list[TeamRead])
def list_teams(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    if current_user.role == UserRole.admin:
        return db.query(Team).filter(Team.is_active == True).all()
    return current_user.coached_teams


@router.post("", response_model=TeamRead, status_code=201)
def create_team(data: TeamCreate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    team = Team(**data.model_dump())
    db.add(team)
    db.commit()
    db.refresh(team)
    return team


@router.get("/{team_id}", response_model=TeamRead)
def get_team(team_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    team = _get_team_or_404(team_id, db)
    if current_user.role != UserRole.admin and team not in current_user.coached_teams:
        raise HTTPException(status_code=403)
    return team


@router.put("/{team_id}", response_model=TeamRead)
def update_team(team_id: int, data: TeamUpdate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    team = _get_team_or_404(team_id, db)
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(team, field, value)
    db.commit()
    db.refresh(team)
    return team


@router.delete("/{team_id}", status_code=204)
def delete_team(team_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    team = _get_team_or_404(team_id, db)
    db.delete(team)
    db.commit()


@router.post("/{team_id}/coaches/{user_id}", response_model=TeamRead)
def assign_coach(team_id: int, user_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    team = _get_team_or_404(team_id, db)
    coach = db.get(User, user_id)
    if not coach:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    if coach not in team.coaches:
        team.coaches.append(coach)
        db.commit()
        db.refresh(team)
    return team


@router.delete("/{team_id}/coaches/{user_id}", response_model=TeamRead)
def remove_coach(team_id: int, user_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    team = _get_team_or_404(team_id, db)
    coach = db.get(User, user_id)
    if coach and coach in team.coaches:
        team.coaches.remove(coach)
        db.commit()
        db.refresh(team)
    return team
```

- [ ] **Step 5: Montar router en main.py**

```python
from app.routers import auth, clubs, teams

app.include_router(auth.router)
app.include_router(clubs.router)
app.include_router(teams.router)
```

- [ ] **Step 6: Ejecutar tests**

```bash
pytest tests/test_teams.py -v
# Expected: 8 passed
```

- [ ] **Step 7: Commit**

```bash
git add backend/app/schemas/team.py backend/app/routers/teams.py backend/app/main.py backend/tests/test_teams.py
git commit -m "feat: add teams CRUD with coach assignment"
```

---

## Task 7: CRUD de jugadores con subida de foto

**Files:**
- Create: `backend/app/schemas/player.py`
- Create: `backend/app/routers/players.py`
- Create: `backend/tests/test_players.py`
- Modify: `backend/app/main.py`

- [ ] **Step 1: Escribir tests/test_players.py**

```python
import pytest
from app.models.team import Team, TeamGender
from app.models.player import Player


@pytest.fixture
def team(db):
    t = Team(name="Cadete Masc", category="cadete", gender=TeamGender.masculino, season="2024-25")
    db.add(t)
    db.commit()
    db.refresh(t)
    return t


@pytest.fixture
def player(db, team):
    p = Player(name="Carlos García", number=7, position="base", team_id=team.id)
    db.add(p)
    db.commit()
    db.refresh(p)
    return p


def test_list_players(client, admin_token, player, team):
    resp = client.get(f"/teams/{team.id}/players", headers={"Authorization": f"Bearer {admin_token}"})
    assert resp.status_code == 200
    assert len(resp.json()) == 1
    assert resp.json()[0]["name"] == "Carlos García"


def test_create_player(client, admin_token, team):
    resp = client.post(
        f"/teams/{team.id}/players",
        json={"name": "Pedro López", "number": 12, "position": "alero"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["name"] == "Pedro López"
    assert resp.json()["number"] == 12


def test_update_player(client, admin_token, player, team):
    resp = client.put(
        f"/teams/{team.id}/players/{player.id}",
        json={"number": 9},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["number"] == 9


def test_delete_player(client, admin_token, player, team, db):
    resp = client.delete(
        f"/teams/{team.id}/players/{player.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 204
    assert db.get(Player, player.id) is None


def test_coach_can_list_players_of_assigned_team(client, coach_token, coach_user, team, player, db):
    from app.models.user import User
    coach = db.get(User, coach_user.id)
    coach.coached_teams.append(team)
    db.commit()
    resp = client.get(f"/teams/{team.id}/players", headers={"Authorization": f"Bearer {coach_token}"})
    assert resp.status_code == 200
    assert len(resp.json()) == 1


def test_coach_cannot_access_unassigned_team_players(client, coach_token, team):
    resp = client.get(f"/teams/{team.id}/players", headers={"Authorization": f"Bearer {coach_token}"})
    assert resp.status_code == 403
```

- [ ] **Step 2: Ejecutar tests para verificar que fallan**

```bash
pytest tests/test_players.py -v
# Expected: FAIL
```

- [ ] **Step 3: Crear app/schemas/player.py**

```python
from pydantic import BaseModel
import datetime


class PlayerCreate(BaseModel):
    name: str
    number: int
    position: str | None = None
    birthdate: datetime.date | None = None


class PlayerUpdate(BaseModel):
    name: str | None = None
    number: int | None = None
    position: str | None = None
    birthdate: datetime.date | None = None
    is_active: bool | None = None


class PlayerRead(BaseModel):
    id: int
    name: str
    number: int
    position: str | None
    birthdate: datetime.date | None
    photo_url: str | None
    is_active: bool
    team_id: int

    model_config = {"from_attributes": True}
```

- [ ] **Step 4: Crear app/routers/players.py**

```python
import os
import uuid
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.player import Player
from app.models.team import Team
from app.models.user import User, UserRole
from app.schemas.player import PlayerCreate, PlayerRead, PlayerUpdate
from app.deps import get_current_user

router = APIRouter(prefix="/teams/{team_id}/players", tags=["players"])

ALLOWED_PHOTO_TYPES = {"image/jpeg", "image/png", "image/webp"}


def _check_team_access(team_id: int, current_user: User, db: Session) -> Team:
    team = db.get(Team, team_id)
    if not team:
        raise HTTPException(status_code=404, detail="Equipo no encontrado")
    if current_user.role != UserRole.admin and team not in current_user.coached_teams:
        raise HTTPException(status_code=403)
    return team


@router.get("", response_model=list[PlayerRead])
def list_players(team_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    _check_team_access(team_id, current_user, db)
    return db.query(Player).filter(Player.team_id == team_id, Player.is_active == True).all()


@router.post("", response_model=PlayerRead, status_code=201)
def create_player(team_id: int, data: PlayerCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    _check_team_access(team_id, current_user, db)
    player = Player(**data.model_dump(), team_id=team_id)
    db.add(player)
    db.commit()
    db.refresh(player)
    return player


@router.put("/{player_id}", response_model=PlayerRead)
def update_player(team_id: int, player_id: int, data: PlayerUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    _check_team_access(team_id, current_user, db)
    player = db.get(Player, player_id)
    if not player or player.team_id != team_id:
        raise HTTPException(status_code=404)
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(player, field, value)
    db.commit()
    db.refresh(player)
    return player


@router.delete("/{player_id}", status_code=204)
def delete_player(team_id: int, player_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    _check_team_access(team_id, current_user, db)
    player = db.get(Player, player_id)
    if not player or player.team_id != team_id:
        raise HTTPException(status_code=404)
    db.delete(player)
    db.commit()


@router.post("/{player_id}/photo", response_model=PlayerRead)
async def upload_photo(
    team_id: int,
    player_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_team_access(team_id, current_user, db)
    if file.content_type not in ALLOWED_PHOTO_TYPES:
        raise HTTPException(status_code=400, detail="Formato de imagen no válido")
    player = db.get(Player, player_id)
    if not player or player.team_id != team_id:
        raise HTTPException(status_code=404)

    ext = file.filename.rsplit(".", 1)[-1] if "." in file.filename else "jpg"
    filename = f"{uuid.uuid4()}.{ext}"
    upload_dir = os.environ.get("UPLOAD_DIR", "./uploads")
    filepath = os.path.join(upload_dir, filename)

    with open(filepath, "wb") as f:
        f.write(await file.read())

    player.photo_url = f"/uploads/{filename}"
    db.commit()
    db.refresh(player)
    return player
```

- [ ] **Step 5: Montar router en main.py**

```python
from app.routers import auth, clubs, teams, players

app.include_router(auth.router)
app.include_router(clubs.router)
app.include_router(teams.router)
app.include_router(players.router)
```

- [ ] **Step 6: Ejecutar todos los tests**

```bash
pytest tests/ -v
# Expected: todos los tests pasan
```

- [ ] **Step 7: Commit**

```bash
git add backend/app/schemas/player.py backend/app/routers/players.py backend/app/main.py backend/tests/test_players.py
git commit -m "feat: add players CRUD with photo upload"
```

---

## Task 8: Inicializar el proyecto frontend

**Files:**
- Create: `frontend/` (proyecto Vite)
- Create: `frontend/public/manifest.json`
- Create: `frontend/src/api/client.ts`
- Create: `frontend/src/store/auth.ts`

- [ ] **Step 1: Crear proyecto Vite + React + TypeScript**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app"
npm create vite@latest frontend -- --template react-ts
cd frontend
npm install
npm install -D tailwindcss @tailwindcss/vite
npm install react-router-dom zustand
npm install -D vitest @vitest/ui jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event
```

- [ ] **Step 2: Configurar Tailwind en vite.config.ts**

```typescript
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    globals: true,
  },
  server: {
    proxy: {
      '/api': { target: 'http://localhost:8000', rewrite: (p) => p.replace(/^\/api/, '') },
    },
  },
})
```

- [ ] **Step 3: Añadir @import en src/index.css**

```css
@import "tailwindcss";
```

- [ ] **Step 4: Crear src/test-setup.ts**

```typescript
import '@testing-library/jest-dom'
```

- [ ] **Step 5: Crear public/manifest.json (PWA)**

```json
{
  "name": "EDO App — Gestión de entrenamientos",
  "short_name": "EDO App",
  "description": "Gestión de entrenamientos de baloncesto",
  "start_url": "/",
  "display": "standalone",
  "background_color": "#ffffff",
  "theme_color": "#1e40af",
  "icons": [
    { "src": "/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icon-512.png", "sizes": "512x512", "type": "image/png" }
  ]
}
```

- [ ] **Step 6: Añadir manifest y meta viewport en index.html**

```html
<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
    <meta name="theme-color" content="#1e40af" />
    <link rel="manifest" href="/manifest.json" />
    <title>EDO App</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 7: Crear src/api/client.ts**

```typescript
import { useAuthStore } from '../store/auth'

const BASE_URL = '/api'

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = useAuthStore.getState().token
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  }
  const resp = await fetch(`${BASE_URL}${path}`, { ...options, headers })
  if (resp.status === 401) {
    useAuthStore.getState().logout()
    throw new Error('Sesión expirada')
  }
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}))
    throw new Error(err.detail ?? `Error ${resp.status}`)
  }
  if (resp.status === 204) return undefined as T
  return resp.json()
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body: unknown) =>
    request<T>(path, { method: 'POST', body: JSON.stringify(body) }),
  put: <T>(path: string, body: unknown) =>
    request<T>(path, { method: 'PUT', body: JSON.stringify(body) }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
}
```

- [ ] **Step 8: Crear src/store/auth.ts**

```typescript
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface AuthUser {
  id: number
  email: string
  name: string
  role: 'admin' | 'coach'
}

interface AuthState {
  token: string | null
  user: AuthUser | null
  setAuth: (token: string, user: AuthUser) => void
  logout: () => void
  isAdmin: () => boolean
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      token: null,
      user: null,
      setAuth: (token, user) => set({ token, user }),
      logout: () => set({ token: null, user: null }),
      isAdmin: () => get().user?.role === 'admin',
    }),
    { name: 'edo-auth' }
  )
)
```

- [ ] **Step 9: Crear src/api/auth.ts**

```typescript
import { api } from './client'

interface LoginResponse {
  access_token: string
  token_type: string
}

interface UserMe {
  id: number
  email: string
  name: string
  role: 'admin' | 'coach'
}

export async function login(email: string, password: string): Promise<LoginResponse> {
  const form = new URLSearchParams({ username: email, password })
  const resp = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  })
  if (!resp.ok) throw new Error('Credenciales incorrectas')
  return resp.json()
}

export const getMe = (): Promise<UserMe> => api.get('/auth/me')
```

- [ ] **Step 10: Commit**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app"
git add frontend/
git commit -m "feat: initialize React PWA frontend with Vite, Tailwind and Zustand"
```

---

## Task 9: Login y rutas protegidas

**Files:**
- Create: `frontend/src/pages/LoginPage.tsx`
- Create: `frontend/src/components/ProtectedRoute.tsx`
- Create: `frontend/src/App.tsx`
- Modify: `frontend/src/main.tsx`

- [ ] **Step 1: Crear src/components/ProtectedRoute.tsx**

```typescript
import { Navigate } from 'react-router-dom'
import { useAuthStore } from '../store/auth'
import type { ReactNode } from 'react'

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const token = useAuthStore((s) => s.token)
  if (!token) return <Navigate to="/login" replace />
  return <>{children}</>
}

export function AdminRoute({ children }: { children: ReactNode }) {
  const { token, isAdmin } = useAuthStore()
  if (!token) return <Navigate to="/login" replace />
  if (!isAdmin()) return <Navigate to="/" replace />
  return <>{children}</>
}
```

- [ ] **Step 2: Crear src/pages/LoginPage.tsx**

```typescript
import { useState, FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { login, getMe } from '../api/auth'
import { useAuthStore } from '../store/auth'

export function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const setAuth = useAuthStore((s) => s.setAuth)
  const navigate = useNavigate()

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const { access_token } = await login(email, password)
      // Guardamos token temporalmente para poder llamar a /auth/me
      useAuthStore.setState({ token: access_token })
      const user = await getMe()
      setAuth(access_token, user)
      navigate('/', { replace: true })
    } catch {
      setError('Email o contraseña incorrectos')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <span className="text-4xl">🏀</span>
          <h1 className="text-2xl font-bold text-gray-900 mt-2">EDO App</h1>
          <p className="text-gray-500 text-sm">Gestión de entrenamientos</p>
        </div>
        <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-sm p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="entrenador@club.com"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Contraseña</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          {error && <p className="text-red-600 text-sm">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-600 text-white rounded-lg py-3 font-semibold text-base disabled:opacity-50"
          >
            {loading ? 'Accediendo...' : 'Entrar'}
          </button>
        </form>
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Crear src/App.tsx con routing**

```typescript
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { LoginPage } from './pages/LoginPage'
import { DashboardPage } from './pages/DashboardPage'
import { TeamsPage } from './pages/TeamsPage'
import { TeamDetailPage } from './pages/TeamDetailPage'
import { PlayerFormPage } from './pages/PlayerFormPage'
import { ProtectedRoute } from './components/ProtectedRoute'

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/teams"
          element={
            <ProtectedRoute>
              <TeamsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/teams/:teamId"
          element={
            <ProtectedRoute>
              <TeamDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/teams/:teamId/players/new"
          element={
            <ProtectedRoute>
              <PlayerFormPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/teams/:teamId/players/:playerId/edit"
          element={
            <ProtectedRoute>
              <PlayerFormPage />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
```

- [ ] **Step 4: Actualizar src/main.tsx**

```typescript
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
```

- [ ] **Step 5: Crear páginas placeholder (para que compile)**

Crear `frontend/src/pages/DashboardPage.tsx`:
```typescript
export function DashboardPage() {
  return <div className="p-4"><h1 className="text-xl font-bold">Dashboard</h1></div>
}
```

Crear `frontend/src/pages/TeamsPage.tsx`:
```typescript
export function TeamsPage() {
  return <div className="p-4"><h1 className="text-xl font-bold">Equipos</h1></div>
}
```

Crear `frontend/src/pages/TeamDetailPage.tsx`:
```typescript
export function TeamDetailPage() {
  return <div className="p-4"><h1 className="text-xl font-bold">Equipo</h1></div>
}
```

Crear `frontend/src/pages/PlayerFormPage.tsx`:
```typescript
export function PlayerFormPage() {
  return <div className="p-4"><h1 className="text-xl font-bold">Jugador</h1></div>
}
```

- [ ] **Step 6: Verificar que compila**

```bash
cd frontend
npm run dev
# Abrir http://localhost:5173 → redirige a /login
```

- [ ] **Step 7: Commit**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app"
git add frontend/src/
git commit -m "feat: add login page, protected routes and app routing"
```

---

## Task 10: Shell de la app — navegación inferior y banner offline

**Files:**
- Create: `frontend/src/components/BottomNav.tsx`
- Create: `frontend/src/components/OfflineBanner.tsx`
- Create: `frontend/src/components/AppShell.tsx`
- Modify: `frontend/src/App.tsx`

- [ ] **Step 1: Crear src/components/BottomNav.tsx**

```typescript
import { NavLink } from 'react-router-dom'
import { useAuthStore } from '../store/auth'

const navItems = [
  { to: '/', label: 'Inicio', icon: '🏠', exact: true },
  { to: '/teams', label: 'Equipos', icon: '👥', exact: false },
  { to: '/training', label: 'Entrenos', icon: '📋', exact: false },
  { to: '/matches', label: 'Partidos', icon: '🏆', exact: false },
  { to: '/stats', label: 'Stats', icon: '📊', exact: false },
]

export function BottomNav() {
  const isAdmin = useAuthStore((s) => s.isAdmin())

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 safe-area-pb">
      <div className="flex">
        {navItems.map(({ to, label, icon, exact }) => (
          <NavLink
            key={to}
            to={to}
            end={exact}
            className={({ isActive }) =>
              `flex-1 flex flex-col items-center py-2 text-xs font-medium transition-colors ${
                isActive ? 'text-blue-600' : 'text-gray-500'
              }`
            }
          >
            <span className="text-xl mb-0.5">{icon}</span>
            {label}
          </NavLink>
        ))}
        {isAdmin && (
          <NavLink
            to="/config"
            className={({ isActive }) =>
              `flex-1 flex flex-col items-center py-2 text-xs font-medium transition-colors ${
                isActive ? 'text-blue-600' : 'text-gray-500'
              }`
            }
          >
            <span className="text-xl mb-0.5">⚙️</span>
            Config
          </NavLink>
        )}
      </div>
    </nav>
  )
}
```

- [ ] **Step 2: Crear src/components/OfflineBanner.tsx**

```typescript
import { useState, useEffect } from 'react'

export function OfflineBanner() {
  const [isOffline, setIsOffline] = useState(!navigator.onLine)

  useEffect(() => {
    const onOnline = () => setIsOffline(false)
    const onOffline = () => setIsOffline(true)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  if (!isOffline) return null

  return (
    <div className="fixed top-0 left-0 right-0 z-50 bg-yellow-400 text-yellow-900 text-sm font-medium text-center py-2 px-4">
      ⚡ Sin conexión — los datos se sincronizarán al reconectar
    </div>
  )
}
```

- [ ] **Step 3: Crear src/components/AppShell.tsx**

```typescript
import type { ReactNode } from 'react'
import { BottomNav } from './BottomNav'
import { OfflineBanner } from './OfflineBanner'

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50 pb-16">
      <OfflineBanner />
      <main>{children}</main>
      <BottomNav />
    </div>
  )
}
```

- [ ] **Step 4: Envolver rutas protegidas con AppShell en App.tsx**

```typescript
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { LoginPage } from './pages/LoginPage'
import { DashboardPage } from './pages/DashboardPage'
import { TeamsPage } from './pages/TeamsPage'
import { TeamDetailPage } from './pages/TeamDetailPage'
import { PlayerFormPage } from './pages/PlayerFormPage'
import { ProtectedRoute } from './components/ProtectedRoute'
import { AppShell } from './components/AppShell'

export function App() {
  return (
    <BrowserRouter>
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

- [ ] **Step 5: Verificar en el navegador**

```bash
cd frontend && npm run dev
# Tras login → barra de navegación inferior visible
# Desconectar WiFi → banner amarillo aparece
```

- [ ] **Step 6: Commit**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app"
git add frontend/src/components/ frontend/src/App.tsx
git commit -m "feat: add app shell with bottom navigation and offline banner"
```

---

## Task 11: Pantallas de Equipos y Jugadores

**Files:**
- Create: `frontend/src/api/teams.ts`
- Create: `frontend/src/api/players.ts`
- Modify: `frontend/src/pages/TeamsPage.tsx`
- Modify: `frontend/src/pages/TeamDetailPage.tsx`
- Modify: `frontend/src/pages/PlayerFormPage.tsx`

- [ ] **Step 1: Crear src/api/teams.ts**

```typescript
import { api } from './client'

export interface Team {
  id: number
  name: string
  category: string
  gender: 'masculino' | 'femenino'
  season: string
  is_active: boolean
  coaches: { id: number; name: string; email: string }[]
}

export interface TeamCreate {
  name: string
  category: string
  gender: 'masculino' | 'femenino'
  season: string
}

export const getTeams = () => api.get<Team[]>('/teams')
export const getTeam = (id: number) => api.get<Team>(`/teams/${id}`)
export const createTeam = (data: TeamCreate) => api.post<Team>('/teams', data)
export const updateTeam = (id: number, data: Partial<TeamCreate>) => api.put<Team>(`/teams/${id}`, data)
export const deleteTeam = (id: number) => api.delete<void>(`/teams/${id}`)
```

- [ ] **Step 2: Crear src/api/players.ts**

```typescript
import { api } from './client'

export interface Player {
  id: number
  name: string
  number: number
  position: string | null
  birthdate: string | null
  photo_url: string | null
  is_active: boolean
  team_id: number
}

export interface PlayerCreate {
  name: string
  number: number
  position?: string
  birthdate?: string
}

export const getPlayers = (teamId: number) => api.get<Player[]>(`/teams/${teamId}/players`)
export const createPlayer = (teamId: number, data: PlayerCreate) =>
  api.post<Player>(`/teams/${teamId}/players`, data)
export const updatePlayer = (teamId: number, playerId: number, data: Partial<PlayerCreate>) =>
  api.put<Player>(`/teams/${teamId}/players/${playerId}`, data)
export const deletePlayer = (teamId: number, playerId: number) =>
  api.delete<void>(`/teams/${teamId}/players/${playerId}`)
```

- [ ] **Step 3: Implementar TeamsPage.tsx**

```typescript
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getTeams, createTeam, type Team, type TeamCreate } from '../api/teams'
import { useAuthStore } from '../store/auth'

export function TeamsPage() {
  const [teams, setTeams] = useState<Team[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const isAdmin = useAuthStore((s) => s.isAdmin())
  const navigate = useNavigate()

  useEffect(() => {
    getTeams().then(setTeams).finally(() => setLoading(false))
  }, [])

  async function handleCreate(data: TeamCreate) {
    const team = await createTeam(data)
    setTeams((prev) => [...prev, team])
    setShowForm(false)
  }

  if (loading) return <div className="p-4 text-center text-gray-500">Cargando equipos...</div>

  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold text-gray-900">Equipos</h1>
        {isAdmin && (
          <button
            onClick={() => setShowForm(true)}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium"
          >
            + Nuevo equipo
          </button>
        )}
      </div>

      {showForm && <TeamForm onSubmit={handleCreate} onCancel={() => setShowForm(false)} />}

      <div className="space-y-3">
        {teams.map((team) => (
          <button
            key={team.id}
            onClick={() => navigate(`/teams/${team.id}`)}
            className="w-full bg-white rounded-xl p-4 text-left shadow-sm border border-gray-100 flex items-center justify-between"
          >
            <div>
              <p className="font-semibold text-gray-900">{team.name}</p>
              <p className="text-sm text-gray-500">
                {team.category} · {team.gender} · {team.season}
              </p>
            </div>
            <span className="text-gray-400">›</span>
          </button>
        ))}
        {teams.length === 0 && (
          <p className="text-center text-gray-400 py-8">No hay equipos todavía</p>
        )}
      </div>
    </div>
  )
}

function TeamForm({ onSubmit, onCancel }: { onSubmit: (d: TeamCreate) => void; onCancel: () => void }) {
  const [name, setName] = useState('')
  const [category, setCategory] = useState('')
  const [gender, setGender] = useState<'masculino' | 'femenino'>('masculino')
  const [season, setSeason] = useState('2024-25')

  return (
    <div className="bg-white rounded-xl p-4 mb-4 shadow-sm border border-blue-200 space-y-3">
      <h2 className="font-semibold text-gray-900">Nuevo equipo</h2>
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre del equipo"
        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
      <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Categoría (cadete, infantil...)"
        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
      <div className="flex gap-2">
        {(['masculino', 'femenino'] as const).map((g) => (
          <button key={g} onClick={() => setGender(g)}
            className={`flex-1 py-2 rounded-lg text-sm font-medium ${gender === g ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'}`}>
            {g}
          </button>
        ))}
      </div>
      <input value={season} onChange={(e) => setSeason(e.target.value)} placeholder="Temporada (2024-25)"
        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
      <div className="flex gap-2">
        <button onClick={onCancel} className="flex-1 py-2 rounded-lg bg-gray-100 text-gray-700 text-sm font-medium">Cancelar</button>
        <button onClick={() => onSubmit({ name, category, gender, season })}
          disabled={!name || !category}
          className="flex-1 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium disabled:opacity-50">
          Crear equipo
        </button>
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Implementar TeamDetailPage.tsx**

```typescript
import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getTeam, type Team } from '../api/teams'
import { getPlayers, deletePlayer, type Player } from '../api/players'
import { useAuthStore } from '../store/auth'

export function TeamDetailPage() {
  const { teamId } = useParams<{ teamId: string }>()
  const [team, setTeam] = useState<Team | null>(null)
  const [players, setPlayers] = useState<Player[]>([])
  const [loading, setLoading] = useState(true)
  const isAdmin = useAuthStore((s) => s.isAdmin())
  const navigate = useNavigate()
  const id = Number(teamId)

  useEffect(() => {
    Promise.all([getTeam(id), getPlayers(id)])
      .then(([t, p]) => { setTeam(t); setPlayers(p) })
      .finally(() => setLoading(false))
  }, [id])

  async function handleDeletePlayer(playerId: number) {
    await deletePlayer(id, playerId)
    setPlayers((prev) => prev.filter((p) => p.id !== playerId))
  }

  if (loading) return <div className="p-4 text-center text-gray-500">Cargando...</div>
  if (!team) return <div className="p-4 text-center text-red-500">Equipo no encontrado</div>

  return (
    <div className="p-4">
      <div className="flex items-center gap-3 mb-4">
        <button onClick={() => navigate('/teams')} className="text-blue-600 text-lg">←</button>
        <div>
          <h1 className="text-xl font-bold text-gray-900">{team.name}</h1>
          <p className="text-sm text-gray-500">{team.category} · {team.gender} · {team.season}</p>
        </div>
      </div>

      <div className="flex items-center justify-between mb-3">
        <h2 className="font-semibold text-gray-700">Jugadores ({players.length})</h2>
        <button
          onClick={() => navigate(`/teams/${id}/players/new`)}
          className="bg-blue-600 text-white px-3 py-1.5 rounded-lg text-sm font-medium"
        >
          + Añadir
        </button>
      </div>

      <div className="space-y-2">
        {players.map((player) => (
          <div key={player.id} className="bg-white rounded-xl p-3 flex items-center gap-3 shadow-sm border border-gray-100">
            <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
              {player.number}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-gray-900 truncate">{player.name}</p>
              <p className="text-xs text-gray-500">{player.position ?? 'Sin posición'}</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => navigate(`/teams/${id}/players/${player.id}/edit`)}
                className="text-blue-600 text-sm px-2 py-1">Editar</button>
              <button onClick={() => handleDeletePlayer(player.id)}
                className="text-red-500 text-sm px-2 py-1">Baja</button>
            </div>
          </div>
        ))}
        {players.length === 0 && (
          <p className="text-center text-gray-400 py-6">No hay jugadores en este equipo</p>
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 5: Implementar PlayerFormPage.tsx**

```typescript
import { useEffect, useState, FormEvent } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getPlayers, createPlayer, updatePlayer, type PlayerCreate } from '../api/players'

export function PlayerFormPage() {
  const { teamId, playerId } = useParams<{ teamId: string; playerId?: string }>()
  const navigate = useNavigate()
  const tId = Number(teamId)
  const isEdit = Boolean(playerId)

  const [name, setName] = useState('')
  const [number, setNumber] = useState('')
  const [position, setPosition] = useState('')
  const [birthdate, setBirthdate] = useState('')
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
        }
      })
    }
  }, [isEdit, playerId, tId])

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

- [ ] **Step 6: Probar el flujo completo en el navegador**

```bash
# Con backend y frontend arrancados:
# 1. Login con admin → redirige al Dashboard
# 2. Ir a Equipos → crear un equipo
# 3. Entrar al equipo → añadir jugadores
# 4. Editar y dar de baja jugadores
```

- [ ] **Step 7: Commit**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app"
git add frontend/src/
git commit -m "feat: implement teams and players screens"
```

---

## Task 12: Dashboard y pantalla de configuración (admin)

**Files:**
- Modify: `frontend/src/pages/DashboardPage.tsx`
- Create: `frontend/src/pages/ConfigPage.tsx`
- Modify: `frontend/src/App.tsx`

- [ ] **Step 1: Implementar DashboardPage.tsx**

```typescript
import { useAuthStore } from '../store/auth'

export function DashboardPage() {
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)

  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Hola, {user?.name} 👋</h1>
          <p className="text-sm text-gray-500 capitalize">{user?.role}</p>
        </div>
        <button onClick={logout} className="text-sm text-gray-500 bg-gray-100 px-3 py-1.5 rounded-lg">
          Salir
        </button>
      </div>

      <div className="space-y-3">
        <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
          <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Próximo entrenamiento</p>
          <p className="text-gray-400 text-sm italic">Sin sesiones programadas</p>
        </div>
        <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
          <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Próximo partido</p>
          <p className="text-gray-400 text-sm italic">Sin partidos programados</p>
        </div>
        <div className="bg-blue-50 rounded-xl p-4 border border-blue-100">
          <p className="text-xs text-blue-600 font-semibold uppercase tracking-wide mb-2">Accesos rápidos</p>
          <p className="text-sm text-blue-800">Los módulos de entrenamientos y partidos estarán disponibles en la siguiente versión.</p>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Crear ConfigPage.tsx**

```typescript
import { useNavigate } from 'react-router-dom'

export function ConfigPage() {
  const navigate = useNavigate()

  const sections = [
    { label: 'Equipos y categorías', icon: '👥', to: '/teams' },
    { label: 'Entrenadores', icon: '🧑‍💼', to: '/config/coaches' },
    { label: 'Temporadas', icon: '📅', to: '/config/seasons' },
    { label: 'Etiquetas de ejercicios', icon: '🏷️', to: '/config/concepts' },
  ]

  return (
    <div className="p-4">
      <h1 className="text-xl font-bold text-gray-900 mb-4">Configuración</h1>
      <div className="space-y-2">
        {sections.map(({ label, icon, to }) => (
          <button
            key={to}
            onClick={() => navigate(to)}
            className="w-full bg-white rounded-xl p-4 flex items-center gap-3 shadow-sm border border-gray-100 text-left"
          >
            <span className="text-2xl">{icon}</span>
            <span className="font-medium text-gray-900">{label}</span>
            <span className="ml-auto text-gray-400">›</span>
          </button>
        ))}
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Añadir ruta de configuración en App.tsx**

Añadir dentro de las rutas protegidas (dentro del `<AppShell>`):

```typescript
import { AdminRoute } from './components/ProtectedRoute'
import { ConfigPage } from './pages/ConfigPage'
// ...
<Route path="/config" element={<AdminRoute><ConfigPage /></AdminRoute>} />
```

- [ ] **Step 4: Verificar en el navegador**

```bash
# Login como admin → Dashboard muestra nombre y rol
# Navegar a Config → muestra secciones de configuración
# Login como coach → menú Config no visible
```

- [ ] **Step 5: Ejecutar tests del backend completos**

```bash
cd backend && pytest tests/ -v
# Expected: todos los tests pasan
```

- [ ] **Step 6: Commit final del Plan 1**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app"
git add frontend/src/pages/ frontend/src/App.tsx
git commit -m "feat: add dashboard and admin config screen — Plan 1 complete"
```

---

## Verificación final del Plan 1

Con el Plan 1 completo se puede:

- [x] Arrancar backend (`uvicorn app.main:app --reload`) y frontend (`npm run dev`) de forma independiente
- [x] Login con email/contraseña → JWT almacenado
- [x] Admin ve todos los equipos; entrenador solo los suyos
- [x] CRUD completo de equipos (admin)
- [x] CRUD completo de jugadores con foto opcional
- [x] Asignación de entrenadores a equipos
- [x] Banner offline visible sin conexión
- [x] Navegación inferior con acceso rápido a todas las secciones
- [x] Configuración accesible solo para admin

**Siguiente: Plan 2 — Módulo de entrenamientos** (sesiones, biblioteca de ejercicios con categorías/conceptos/imágenes, asistencia offline)
