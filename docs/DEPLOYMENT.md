# Guía de despliegue — EDO App

## Arquitectura en producción

```
Internet → Nginx (reverse proxy + static files)
              ├── / → dist/ (React SPA, archivos estáticos)
              ├── /api/* → FastAPI (uvicorn, puerto 8000)
              └── /uploads/* → FastAPI (StaticFiles)
```

El frontend compilado se sirve como archivos estáticos desde Nginx. El backend FastAPI corre como servicio systemd detrás del proxy.

---

## Requisitos del servidor

- Ubuntu 22.04 / Debian 12 (o similar)
- Python 3.11+
- Node.js 20+ (solo para el build del frontend, no necesario en producción)
- PostgreSQL 15+
- Nginx
- Certificado SSL (Let's Encrypt recomendado)

---

## 1. Preparar la base de datos (PostgreSQL)

```bash
sudo -u postgres psql
```

```sql
CREATE USER edoapp WITH PASSWORD 'contraseña_segura';
CREATE DATABASE edodb OWNER edoapp;
\q
```

---

## 2. Variables de entorno del backend

Crear `/opt/edoapp/backend/.env`:

```env
DATABASE_URL=postgresql://edoapp:contraseña_segura@localhost/edodb
SECRET_KEY=genera_una_clave_aleatoria_de_32_chars_minimo
ACCESS_TOKEN_EXPIRE_MINUTES=60
UPLOAD_DIR=/opt/edoapp/uploads
```

Generar `SECRET_KEY`:
```bash
python3 -c "import secrets; print(secrets.token_hex(32))"
```

---

## 3. Desplegar el backend

```bash
# Copiar código
sudo mkdir -p /opt/edoapp/backend
sudo rsync -av backend/ /opt/edoapp/backend/

# Entorno virtual
cd /opt/edoapp/backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# Directorio de uploads
sudo mkdir -p /opt/edoapp/uploads
sudo chown www-data:www-data /opt/edoapp/uploads

# Ejecutar migraciones
DATABASE_URL=postgresql://edoapp:contraseña_segura@localhost/edodb \
alembic upgrade head
```

### Servicio systemd

Crear `/etc/systemd/system/edoapp.service`:

```ini
[Unit]
Description=EDO App Backend
After=network.target postgresql.service

[Service]
Type=exec
User=www-data
WorkingDirectory=/opt/edoapp/backend
EnvironmentFile=/opt/edoapp/backend/.env
ExecStart=/opt/edoapp/backend/venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 2
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable edoapp
sudo systemctl start edoapp
sudo systemctl status edoapp
```

---

## 4. Compilar el frontend

En la máquina de desarrollo (o en CI):

```bash
cd frontend
npm ci
npm run build
# Genera frontend/dist/
```

Copiar `dist/` al servidor:

```bash
sudo mkdir -p /opt/edoapp/www
sudo rsync -av frontend/dist/ /opt/edoapp/www/
sudo chown -R www-data:www-data /opt/edoapp/www
```

---

## 5. Configurar Nginx

Crear `/etc/nginx/sites-available/edoapp`:

```nginx
server {
    listen 80;
    server_name tudominio.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name tudominio.com;

    ssl_certificate     /etc/letsencrypt/live/tudominio.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/tudominio.com/privkey.pem;

    # Frontend (SPA)
    root /opt/edoapp/www;
    index index.html;

    # Archivos de imágenes subidas
    location /uploads/ {
        proxy_pass http://127.0.0.1:8000/uploads/;
        proxy_set_header Host $host;
    }

    # API backend
    location /api/ {
        rewrite ^/api/(.*) /$1 break;
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Service Worker — no cachear
    location = /sw.js {
        add_header Cache-Control "no-cache, no-store, must-revalidate";
        try_files $uri =404;
    }

    # SPA fallback — todas las rutas van al index.html
    location / {
        try_files $uri $uri/ /index.html;
        add_header Cache-Control "no-cache" always;
    }

    # Assets compilados — cachear agresivamente (tienen hash en el nombre)
    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # PWA icons
    location ~* \.(png|ico|svg|webmanifest)$ {
        expires 7d;
        add_header Cache-Control "public";
    }

    client_max_body_size 10M;
}
```

```bash
sudo ln -s /etc/nginx/sites-available/edoapp /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

### SSL con Let's Encrypt

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d tudominio.com
```

---

## 6. CORS en producción

Actualizar `backend/app/main.py` para permitir el dominio de producción:

```python
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://tudominio.com",
        # "http://localhost:5173",  # eliminar en producción
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
```

---

## 7. Crear el primer administrador

```bash
cd /opt/edoapp/backend
source venv/bin/activate
source .env

python3 -c "
from app.database import SessionLocal
from app.models.user import User, UserRole
from app.security import hash_password
db = SessionLocal()
db.add(User(
    email='admin@tuclub.com',
    password_hash=hash_password('cambiar_esta_contraseña'),
    name='Administrador',
    role=UserRole.admin
))
db.commit()
print('Admin creado')
"
```

---

## 8. Actualizaciones

Para desplegar una nueva versión:

```bash
# 1. Compilar frontend
cd frontend && npm ci && npm run build

# 2. Subir al servidor
rsync -av frontend/dist/ usuario@servidor:/opt/edoapp/www/

# 3. Actualizar backend
rsync -av backend/ usuario@servidor:/opt/edoapp/backend/
ssh usuario@servidor "
  cd /opt/edoapp/backend
  source venv/bin/activate
  pip install -r requirements.txt
  source .env && alembic upgrade head
  sudo systemctl restart edoapp
"
```

---

## 9. Backups

### Base de datos (PostgreSQL)

```bash
# Backup
pg_dump -U edoapp edodb > backup_$(date +%Y%m%d).sql

# Restaurar
psql -U edoapp edodb < backup_YYYYMMDD.sql
```

### Uploads (imágenes de jugadores y ejercicios)

```bash
tar -czf uploads_$(date +%Y%m%d).tar.gz /opt/edoapp/uploads/
```

---

## 10. Verificación post-despliegue

```bash
# Backend responde
curl https://tudominio.com/api/health

# Frontend carga
curl -I https://tudominio.com/

# Service Worker se sirve sin caché
curl -I https://tudominio.com/sw.js

# Manifest PWA
curl https://tudominio.com/manifest.json
```

Esperado: `/api/health` devuelve `{"status":"ok"}`, `sw.js` tiene `Cache-Control: no-cache`.
