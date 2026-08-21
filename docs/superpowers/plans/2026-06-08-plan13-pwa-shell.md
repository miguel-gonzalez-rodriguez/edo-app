# PWA Shell — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Convertir la app en una PWA instalable con Service Worker (Workbox) e iconos PNG correctos.

**Architecture:** Se instala `vite-plugin-pwa` que genera el SW automáticamente en build. Los iconos se generan desde `public/favicon.svg` con `@vite-pwa/assets-generator`. El banner offline y el contador de pendientes en Dashboard **ya están implementados** — no requieren cambios.

**Tech Stack:** React 18 + Vite, vite-plugin-pwa, Workbox, @vite-pwa/assets-generator.

---

## Ficheros

**Modificados:**
- `frontend/package.json` — añadir `vite-plugin-pwa` devDependency
- `frontend/vite.config.ts` — añadir `VitePWA(...)` al array de plugins
- `frontend/public/manifest.json` — actualizar referencias de iconos
- `frontend/index.html` — añadir `<link rel="apple-touch-icon">`

**Creados (generados, no escritos a mano):**
- `frontend/public/pwa-64x64.png`
- `frontend/public/pwa-192x192.png`
- `frontend/public/pwa-512x512.png`
- `frontend/public/maskable-icon-512x512.png`
- `frontend/public/apple-touch-icon-180x180.png`

**Sin cambios:**
- `frontend/src/components/AppShell.tsx` — ya monta `<OfflineBanner />`
- `frontend/src/pages/DashboardPage.tsx` — ya muestra el contador de pendientes
- `frontend/src/components/OfflineBanner.tsx` — ya implementado

---

## Contexto: estado actual de los ficheros a modificar

```typescript
// frontend/vite.config.ts (estado actual)
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: { environment: 'jsdom', setupFiles: ['./src/test-setup.ts'], globals: true },
  server: {
    proxy: {
      '/api': { target: 'http://localhost:8000', rewrite: (p) => p.replace(/^\/api/, '') },
      '/uploads': { target: 'http://localhost:8000' },
    },
  },
})
```

```json
// frontend/public/manifest.json (estado actual)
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

---

## Task 1: Instalar y configurar vite-plugin-pwa

**Files:**
- Modify: `frontend/package.json` (via npm install)
- Modify: `frontend/vite.config.ts`

- [ ] **Step 1: Instalar el paquete**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app/frontend"
npm install -D vite-plugin-pwa
```

Esperado: se añade `"vite-plugin-pwa"` en `devDependencies` de `package.json`.

- [ ] **Step 2: Reemplazar el contenido de `frontend/vite.config.ts`**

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
            urlPattern: /\/api\//,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'api-cache',
              networkTimeoutSeconds: 3,
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /\/uploads\//,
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

Notas:
- `manifest: false` — el plugin no sobreescribe el `manifest.json` manual de `public/`
- `registerType: 'autoUpdate'` — el SW se actualiza sin prompt al usuario
- `devOptions: { enabled: false }` — SW deshabilitado en dev (no interfiere con HMR)

- [ ] **Step 3: Verificar que el build genera el Service Worker**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app/frontend"
npm run build 2>&1 | tail -20
ls dist/sw.js dist/workbox-*.js 2>/dev/null
```

Esperado: `dist/sw.js` y al menos un `dist/workbox-*.js` existen.

- [ ] **Step 4: Verificar que los tests siguen pasando**

```bash
npx vitest run 2>&1 | tail -8
```

Esperado: todos los tests pasan (76+).

- [ ] **Step 5: TypeScript**

```bash
npx tsc --noEmit 2>&1 | head -10
```

Esperado: sin errores.

- [ ] **Step 6: Commit**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app"
git add frontend/package.json frontend/package-lock.json frontend/vite.config.ts
git commit -m "feat: add vite-plugin-pwa with Workbox NetworkFirst/CacheFirst strategies"
```

---

## Task 2: Generar iconos PNG y actualizar manifest

**Files:**
- Create: `frontend/public/pwa-64x64.png`, `pwa-192x192.png`, `pwa-512x512.png`, `maskable-icon-512x512.png`, `apple-touch-icon-180x180.png`
- Modify: `frontend/public/manifest.json`
- Modify: `frontend/index.html`

- [ ] **Step 1: Generar los iconos PNG desde el SVG de la app**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app/frontend"
npx @vite-pwa/assets-generator --preset minimal public/favicon.svg
```

Esperado: se crean en `public/`:
- `pwa-64x64.png`
- `pwa-192x192.png`
- `pwa-512x512.png`
- `maskable-icon-512x512.png`
- `apple-touch-icon-180x180.png`

Verificar:

```bash
ls public/pwa-*.png public/maskable-*.png public/apple-touch-icon-*.png
```

- [ ] **Step 2: Actualizar `frontend/public/manifest.json`**

Reemplazar el contenido completo con:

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
    { "src": "/pwa-64x64.png",              "sizes": "64x64",   "type": "image/png" },
    { "src": "/pwa-192x192.png",            "sizes": "192x192", "type": "image/png" },
    { "src": "/pwa-512x512.png",            "sizes": "512x512", "type": "image/png" },
    { "src": "/maskable-icon-512x512.png",  "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}
```

- [ ] **Step 3: Añadir apple-touch-icon a `frontend/index.html`**

Añadir esta línea dentro del `<head>`, después del `<link rel="manifest">`:

```html
<link rel="apple-touch-icon" href="/apple-touch-icon-180x180.png" />
```

El `index.html` resultante tendrá:

```html
<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
    <meta name="theme-color" content="#1e40af" />
    <link rel="manifest" href="/manifest.json" />
    <link rel="apple-touch-icon" href="/apple-touch-icon-180x180.png" />
    <title>EDO App</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 4: Verificar que el build incluye los iconos**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app/frontend"
npm run build 2>&1 | grep -i "warning\|error" | head -10
ls dist/pwa-192x192.png dist/pwa-512x512.png
```

Esperado: archivos PNG presentes en `dist/`, sin errores de build.

- [ ] **Step 5: Tests y TypeScript**

```bash
npx vitest run 2>&1 | tail -6 && npx tsc --noEmit 2>&1 | head -5
```

Esperado: todos pasan, sin errores de TypeScript.

- [ ] **Step 6: Commit**

```bash
cd "/Users/miguel/Proyectos Claude/edo_app"
git add frontend/public/pwa-64x64.png frontend/public/pwa-192x192.png \
        frontend/public/pwa-512x512.png frontend/public/maskable-icon-512x512.png \
        frontend/public/apple-touch-icon-180x180.png \
        frontend/public/manifest.json frontend/index.html
git commit -m "feat: add PWA icons and update manifest with correct icon paths"
```
