# Guía de despliegue gratuito — EDO App

Esta guía despliega la app **gratis, en internet**, usando tres servicios gratuitos:

```
Internet
  │
  ├── Vercel (frontend, React/Vite compilado, PWA)
  │       │  llama a
  │       ▼
  ├── Render (backend, FastAPI, plan gratuito Web Service)
  │       │  conecta con
  │       ▼
  └── Supabase (PostgreSQL gratuito)
```

Frontend y backend viven en dominios distintos, así que hace falta configurar
CORS en el backend y la URL de la API en el frontend — ambos ya están
preparados por variables de entorno en el código.

## Limitaciones del plan gratuito (léelas antes de empezar)

- **Cold start del backend**: Render "duerme" el servicio tras ~15 minutos sin
  tráfico. La primera petición tras la pausa tarda 30-50 segundos en
  responder (las siguientes van normales hasta que vuelva a dormirse).
- **Fotos e imágenes no persistentes**: el disco de Render (plan gratuito) es
  efímero — las fotos de jugadores y las imágenes de ejercicios subidas se
  **pierden** cada vez que el servicio se reinicia o se hace un redeploy. Para
  un club pequeño en un despliegue gratuito es un compromiso razonable; si
  más adelante quieres persistencia real, la solución es mover las subidas a
  un almacenamiento tipo Cloudflare R2 (S3-compatible, también con capa
  gratuita) — no cubierto en esta guía.
- **Base de datos**: el proyecto gratuito de Supabase se pausa automáticamente
  tras 1 semana sin actividad — basta con entrar al dashboard de Supabase y
  reactivarlo (un clic) si eso pasa; los datos no se pierden.

Nada de esto impide usar la app en producción para un club — solo hay que
saber qué esperar.

---

## Requisitos previos

- El repositorio en GitHub (ya lo está: `github.com/miguel-gonzalez-rodriguez/edo-app`).
- Una cuenta gratuita en [Supabase](https://supabase.com), [Render](https://render.com)
  y [Vercel](https://vercel.com) — las tres permiten registrarte con tu cuenta
  de GitHub, sin tarjeta.

---

## 1. Base de datos (Supabase)

1. Entra en [supabase.com](https://supabase.com) → **New project**.
2. Elige un nombre (ej. `edo-app`), una contraseña para la base de datos
   (guárdala) y una región cercana (ej. `eu-central-1`).
3. Espera ~2 minutos a que se aprovisione.
4. Ve a **Project Settings → Database → Connection string** y copia la que
   pone **URI** (modo *Session pooler* recomendado para evitar problemas con
   conexiones concurrentes en el plan gratuito). Tendrá esta forma:

   ```
   postgresql://postgres.xxxxxxxxxxxx:[TU-PASSWORD]@aws-0-eu-central-1.pooler.supabase.com:5432/postgres
   ```

   Sustituye `[TU-PASSWORD]` por la contraseña del paso 2. Guarda esta URL
   completa — es tu `DATABASE_URL`.

---

## 2. Backend (Render)

1. Entra en [render.com](https://render.com) → **New → Web Service**.
2. Conecta tu cuenta de GitHub y elige el repositorio `edo-app`.
3. Configura:
   - **Name**: `edo-app-backend` (o el que prefieras — su URL será
     `https://edo-app-backend.onrender.com`).
   - **Root Directory**: `backend`
   - **Runtime**: `Python 3`
   - **Build Command**:
     ```bash
     pip install -r requirements.txt && alembic upgrade head
     ```
   - **Start Command**:
     ```bash
     uvicorn app.main:app --host 0.0.0.0 --port $PORT
     ```
   - **Instance Type**: **Free**
4. En **Environment Variables**, añade:

   | Key | Value |
   |---|---|
   | `DATABASE_URL` | la cadena de conexión de Supabase (paso 1) |
   | `SECRET_KEY` | una cadena aleatoria larga — genera una con `python3 -c "import secrets; print(secrets.token_hex(32))"` en tu terminal |
   | `ACCESS_TOKEN_EXPIRE_MINUTES` | `60` |
   | `UPLOAD_DIR` | `./uploads` |
   | `CORS_ORIGINS` | de momento pon `http://localhost:5173` — lo cambiaremos en el paso 4 cuando tengas la URL de Vercel |

5. Pulsa **Create Web Service**. El primer despliegue tarda unos minutos
   (instala dependencias y ejecuta las migraciones de Alembic contra
   Supabase). Cuando termine, visita `https://tu-servicio.onrender.com/health`
   — debería responder `{"status":"ok"}`.

> Nota: como el `Build Command` ya ejecuta `alembic upgrade head`, cada
> redeploy futuro (al hacer `git push`) aplica automáticamente las
> migraciones pendientes.

---

## 3. Frontend (Vercel)

1. Entra en [vercel.com](https://vercel.com) → **Add New → Project**.
2. Importa el mismo repositorio `edo-app`.
3. Configura:
   - **Root Directory**: `frontend`
   - **Framework Preset**: Vite (debería detectarse solo)
   - **Build Command**: `npm run build` (por defecto)
   - **Output Directory**: `dist` (por defecto)
4. En **Environment Variables**, añade:

   | Key | Value |
   |---|---|
   | `VITE_API_URL` | `https://edo-app-backend.onrender.com/api` (usa la URL real de tu servicio de Render del paso 2, con `/api` al final) |

5. Pulsa **Deploy**. En un par de minutos tendrás tu URL, algo como
   `https://edo-app-xxxx.vercel.app`.

---

## 4. Conectar frontend y backend (CORS)

Vuelve a Render → tu servicio → **Environment** → edita `CORS_ORIGINS` con la
URL real de Vercel del paso anterior (sin barra final):

```
CORS_ORIGINS=https://edo-app-xxxx.vercel.app
```

Guarda — Render redesplegará automáticamente con la nueva variable. Si más
adelante añades un dominio propio en Vercel, añádelo aquí también separado
por comas: `CORS_ORIGINS=https://edo-app-xxxx.vercel.app,https://tudominio.com`.

---

## 5. Crear el primer usuario admin

La app no tiene registro público — el primer admin se crea a mano una vez,
directamente contra la base de datos de Supabase.

1. En Render, ve a tu servicio backend → pestaña **Shell** (abre una consola
   dentro del propio servicio desplegado, con el mismo entorno/variables).
2. Ejecuta:

   ```bash
   python3 -c "
   from app.database import SessionLocal
   from app.models.user import User, UserRole
   from app.security import hash_password

   db = SessionLocal()
   admin = User(
       email='tu-email@ejemplo.com',
       password_hash=hash_password('una-contraseña-segura'),
       name='Admin',
       role=UserRole.admin,
   )
   db.add(admin)
   db.commit()
   print('Admin creado:', admin.id)
   "
   ```

3. Cambia el email y la contraseña por los tuyos. Ya puedes entrar en tu
   URL de Vercel con esas credenciales.

---

## 6. Probar que todo funciona

1. Abre tu URL de Vercel.
2. Si el backend llevaba dormido, la primera pantalla puede tardar unos
   segundos — es el cold start, no un error.
3. Inicia sesión con el admin del paso 5.
4. Crea un equipo, un jugador, sube una foto — confirma que las llamadas a
   `/api/*` y la imagen subida cargan correctamente (si algo falla aquí,
   casi siempre es `CORS_ORIGINS` o `VITE_API_URL` mal escritos — revisa que
   no tengan barra final ni typos).

---

## Actualizar la app tras cambios futuros

Tanto Render como Vercel están conectados a tu rama `main` de GitHub: un
`git push` a `main` dispara un redeploy automático en ambos. No hace falta
ningún paso manual adicional salvo que cambies variables de entorno.

---

## Resumen de variables de entorno

**Backend (Render):**
```env
DATABASE_URL=postgresql://...supabase...
SECRET_KEY=...
ACCESS_TOKEN_EXPIRE_MINUTES=60
UPLOAD_DIR=./uploads
CORS_ORIGINS=https://tu-app.vercel.app
```

**Frontend (Vercel):**
```env
VITE_API_URL=https://tu-backend.onrender.com/api
```
