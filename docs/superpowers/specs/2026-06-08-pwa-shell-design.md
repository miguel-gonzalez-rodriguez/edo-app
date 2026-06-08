# PWA Shell — Spec

**Fecha:** 2026-06-08
**Referencia spec principal:** `docs/superpowers/specs/2026-06-04-edo-app-design.md` §2 (Capacidad offline), §5.2 (Dashboard)

---

## Objetivo

Convertir la app en una PWA instalable con soporte offline básico: Service Worker con Workbox, iconos PNG, banner offline visible en toda la app, y contador de acciones pendientes en el Dashboard.

---

## Estado actual

**Ya implementado:**
- `OfflineBanner` component — existe pero **no está montado** en ningún sitio
- `useOfflineStore` — cola de asistencia con Zustand + localStorage persistente
- `useSyncOffline` + sync automático en `App.tsx`
- `AttendancePage` guarda en cola si offline
- `manifest.json` con nombre, short_name, theme_color, referencias a iconos
- `index.html` enlaza el manifest y tiene `theme-color` meta

**Faltan (alcance de este spec):**
- `vite-plugin-pwa` — sin él no hay SW ni instalación
- Iconos PNG (`icon-192.png`, `icon-512.png`) — el manifest los referencia pero no existen
- `OfflineBanner` montado en `AppShell`
- Contador de pendientes en `DashboardPage`

---

## Cambios necesarios

### 1. Instalar y configurar vite-plugin-pwa

```bash
cd frontend
npm install -D vite-plugin-pwa
```

Actualizar `frontend/vite.config.ts`:

```typescript
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      devOptions: { enabled: false },
      manifest: false,
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        runtimeCaching: [
          {
            urlPattern: /^https?:\/\/.*\/api\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'api-cache',
              networkTimeoutSeconds: 3,
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https?:\/\/.*\/uploads\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'uploads-cache',
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    globals: true,
  },
  server: {
    proxy: {
      '/api': { target: 'http://localhost:8000', rewrite: (p) => p.replace(/^\/api/, '') },
      '/uploads': { target: 'http://localhost:8000' },
    },
  },
})
```

`manifest: false` indica al plugin que no sobreescriba el `manifest.json` existente en `public/` — se mantiene el manual.

`registerType: 'autoUpdate'` — el SW se actualiza automáticamente al desplegar nueva versión sin prompt al usuario.

`devOptions: { enabled: false }` — SW deshabilitado en dev para no interferir con HMR.

### 2. Generar iconos PNG

Ejecutar una sola vez (no es parte del build):

```bash
cd frontend
npx @vite-pwa/assets-generator --preset minimal public/icons.svg
```

Genera en `public/`:
- `icon-192.png` — icono estándar
- `icon-512.png` — icono high-res
- `apple-touch-icon.png` — icono iOS (180×180)

Los archivos generados se commitean como assets estáticos.

Actualizar `manifest.json` para incluir el apple-touch-icon:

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
    { "src": "/icon-512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "/apple-touch-icon.png", "sizes": "180x180", "type": "image/png" }
  ]
}
```

### 3. Montar OfflineBanner en AppShell

`frontend/src/components/AppShell.tsx` — añadir `<OfflineBanner />` justo dentro del contenedor raíz, antes del contenido de página. El banner tiene `position: fixed` así que no afecta el layout.

```tsx
import { OfflineBanner } from './OfflineBanner'

// Dentro del return de AppShell, antes del contenido:
<OfflineBanner />
```

### 4. Contador de pendientes en DashboardPage

`frontend/src/pages/DashboardPage.tsx` — leer `pendingAttendance` del store y mostrar un indicador cuando hay items en cola:

```tsx
import { useOfflineStore } from '../store/offline'

// Dentro del componente:
const pendingCount = useOfflineStore((s) => s.pendingAttendance.length)

// En el JSX, después del OfflineBanner (si aplica):
{pendingCount > 0 && (
  <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-3 mb-4 text-sm text-yellow-800 flex items-center gap-2">
    <span>⏳</span>
    <span>{pendingCount} {pendingCount === 1 ? 'acción pendiente' : 'acciones pendientes'} de sincronizar</span>
  </div>
)}
```

---

## Ficheros

| Fichero | Cambio |
|---------|--------|
| `frontend/package.json` | Añadir `vite-plugin-pwa` devDependency |
| `frontend/vite.config.ts` | Añadir `VitePWA(...)` al array de plugins |
| `frontend/public/manifest.json` | Añadir entrada `apple-touch-icon.png` |
| `frontend/public/icon-192.png` | Generado con assets-generator |
| `frontend/public/icon-512.png` | Generado con assets-generator |
| `frontend/public/apple-touch-icon.png` | Generado con assets-generator |
| `frontend/src/components/AppShell.tsx` | Montar `<OfflineBanner />` |
| `frontend/src/pages/DashboardPage.tsx` | Añadir contador de pendientes |

Sin cambios de backend. Sin nuevos componentes.

---

## Tests

Los componentes visuales (OfflineBanner, contador) ya tienen cobertura indirecta. Se añaden dos tests unitarios:

**`DashboardPage.test.tsx`** — tests nuevos:
- Muestra el contador cuando `pendingAttendance.length > 0`
- No muestra el contador cuando la cola está vacía

`vite-plugin-pwa` y el SW no se testean unitariamente — el SW solo actúa en producción (build).

---

## Fuera de alcance

- Cola offline para stats de LiveMatch (Sub-proyecto B)
- Cola offline para imágenes de ejercicios (Sub-proyecto B)
- Prompt de instalación personalizado ("Añadir a pantalla de inicio")
- Notificaciones push
