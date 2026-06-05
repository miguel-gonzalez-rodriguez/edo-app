# EDO App — Especificación de diseño

**Fecha:** 2026-06-04
**Proyecto:** Aplicación web de gestión de entrenamientos de baloncesto para club
**Despliegue objetivo:** CubePath

---

## 1. Resumen

Aplicación web PWA (Progressive Web App) para la gestión integral de un club de baloncesto. Permite a los entrenadores planificar sesiones de entrenamiento, registrar asistencia, gestionar sus equipos y capturar estadísticas de partido en tiempo real desde el móvil. El administrador del club tiene visión global de todos los equipos.

---

## 2. Arquitectura

### Stack tecnológico

| Capa | Tecnología |
|---|---|
| Frontend | React 18 + Vite, construido como PWA (Workbox) |
| Backend | FastAPI (Python) — API REST con autenticación JWT |
| Base de datos | PostgreSQL |
| Servidor web | Nginx (sirve el frontend estático + proxy a FastAPI) |

### Diagrama de despliegue

```
[Móvil / navegador del entrenador]
          ↕ HTTPS
     [Nginx en CubePath]
    /                  \
[Ficheros estáticos]  [/api/* → FastAPI]
  React PWA                   ↓
                        [PostgreSQL]
```

Despliegue en CubePath como proceso único en un VPS: Nginx sirve el build estático de React y actúa como proxy para las peticiones `/api/*` hacia FastAPI, que corre como servicio en segundo plano (systemd o Docker).

### Capacidad offline (PWA)

La app se instala en el móvil del entrenador y funciona sin conexión en el pabellón. Las operaciones críticas se guardan en **IndexedDB** y se sincronizan automáticamente al recuperar conexión.

| Operación | Comportamiento offline |
|---|---|
| Pasar lista de asistencia | Cola en IndexedDB → sync al reconectar |
| Registrar stats de partido en vivo | Cola en IndexedDB → sync al reconectar |
| Subir imágenes de ejercicios | Cola en IndexedDB → upload al reconectar |
| Consultar equipo / jugadores / ejercicios | Caché del último acceso con conexión |

La UI muestra un **banner amarillo** cuando no hay conexión y un indicador de "N acciones pendientes de sincronizar". En caso de conflicto (dos dispositivos editan el mismo partido), prevalece la acción con timestamp más reciente.

---

## 3. Roles y permisos

### Administrador del club
- Gestiona equipos, categorías, temporadas y jugadores
- Crea cuentas de entrenador y asigna equipos
- Ve estadísticas de todos los equipos del club
- Administra la biblioteca de ejercicios compartida y las etiquetas de conceptos

### Entrenador
- Accede únicamente a los equipos que tiene asignados
- Planifica sesiones de entrenamiento y pasa lista
- Registra estadísticas de partido en vivo y post-partido
- Crea ejercicios propios (visibles solo para él) o ejercicios en la biblioteca compartida del club (visibles para todos los entrenadores; el admin puede editar o eliminar cualquiera)

### Autenticación
Email + contraseña. JWT con refresco automático. Sin registro público — el admin crea las cuentas.

---

## 4. Modelo de datos

### Club
- `name`, `logo_url`, `active_season`

### Team
- `name`, `category` (benjamín / alevín / infantil / cadete / juvenil / senior / ...), `gender` (masculino / femenino), `season`, `coach_id` → User

### Player
- `name`, `number` (dorsal), `position` (base / escolta / alero / ala-pívot / pívot), `birthdate`, `photo_url`, `team_id` → Team

### User
- `email`, `password_hash`, `role` (admin / coach), `assigned_teams[]` → Team

### Exercise
- `name`, `description`, `duration_min` (duración estimada en minutos)
- `category`: `técnica` | `táctica_individual` | `táctica_colectiva` | `juego_colectivo`
- `concepts[]`: etiquetas (bote, pase, tiro, finalización, 1x1, juego sin balón, contraataque, ...) — lista ampliable por el admin
- `images[]`: URLs de imágenes/diagramas asociados
- `owner_id` → User (null si es de la biblioteca compartida del club)

### TrainingSession
- `team_id` → Team, `date`, `duration_min`, `objectives` (texto libre)
- `exercises[]`: lista ordenada de Exercise con orden arrastrable
- `attendance[]`: PlayerTrainingAttendance

### PlayerTrainingAttendance
- `session_id`, `player_id`, `present` (boolean), `notes`

### Match
- `team_id` → Team, `date`, `opponent` (nombre del equipo rival), `location` (local / visitante), `score_us`, `score_them`

### PlayerMatchStats
- `match_id`, `player_id`
- **Tiros de campo:** `fg2_made`, `fg2_attempted`, `fg3_made`, `fg3_attempted`
- **Tiros libres:** `ft_made`, `ft_attempted`
- **Zonas de tiro:** registro por zona (ver sección 5.3)
- `rebounds_off`, `rebounds_def`, `assists`, `steals`, `blocks`, `turnovers`, `fouls`, `minutes_played`

### ShotZoneRecord
- `stat_id` → PlayerMatchStats, `shot_zone` (ver zonas definidas), `made` (boolean), `shot_type` (2pts / 3pts)

---

## 5. Módulos de la aplicación

### 5.1 Navegación

Barra de navegación inferior con 5 pestañas. El entrenador ve solo sus equipos; el admin tiene acceso adicional a Configuración.

| Pestaña | Entrenador | Admin |
|---|---|---|
| Inicio (Dashboard) | ✓ | ✓ |
| Plantilla / Equipos | ✓ (sus equipos) | ✓ (todos) |
| Entrenamientos | ✓ | ✓ |
| Partidos | ✓ | ✓ |
| Estadísticas | ✓ | ✓ |
| Configuración | — | ✓ |

### 5.2 Dashboard

- Próxima sesión de entrenamiento (fecha, hora, equipo)
- Próximo partido (fecha, rival)
- Últimas estadísticas registradas
- Indicador de estado offline y acciones pendientes de sync

### 5.3 Módulo Partidos — registro de stats en vivo

Flujo de 3 pasos por cada acción:

**Paso 1 — Seleccionar jugador**
Grid con los jugadores en pista (5 activos + banquillo). Muestra dorsal, nombre y stats acumuladas en el partido.

**Paso 2 — Seleccionar acción**

*Tiros:*
- Tiro de 2 pts
- Tiro de 3 pts
- Tiro libre

Para tiros de campo y libres → **Paso 2b:** Anotado / Fallado

Para tiros de campo → **Paso 2c:** Zona en la pista (imagen interactiva de media pista con zonas superpuestas)

**Zonas definidas:**
- Zona restringida (bajo el aro)
- Zona media izquierda
- Zona media derecha
- Zona media centro
- Esquina izquierda 3pts
- Esquina derecha 3pts
- Ala izquierda 3pts
- Ala derecha 3pts
- Frontal 3pts

*Otras acciones (un solo toque):*
Rebote · Asistencia · Robo · Tapón · Pérdida · Falta

**Historial visible** de las últimas acciones con botón de deshacer la última.

**Modo post-partido:** edición manual de totales por jugador, con opción de añadir o corregir acciones.

El marcador (puntuación propia / rival) se actualiza automáticamente al registrar tiros anotados.

### 5.4 Módulo Estadísticas

**Ficha de jugador:**
1. Asistencia a entrenamientos de la temporada (N / total · %) — destacado en primer lugar
2. Estadísticas medias por partido (pts, reb, ast, rob, tap, pérd)
3. Mapa de eficiencia de tiro por zona sobre imagen real de media pista, con 5 niveles de color:
   - Verde oscuro: >70%
   - Verde claro: 55–70%
   - Amarillo: 40–55%
   - Naranja: 25–40%
   - Rojo: <25%
4. Gráfico de evolución de puntos en los últimos partidos

**Vista equipo:**
- Ranking de anotadores, reboteadores y asistentes
- Totales del equipo: partidos, victorias/derrotas, pts anotados/recibidos por partido, % asistencia entrenos
- Filtros: temporada completa / último mes / últimos N partidos

**Vista admin — resumen del club:**
- Listado de todos los equipos con resultado de la temporada y actividad reciente

### 5.5 Módulo Entrenamientos

- Crear sesión: equipo, fecha, duración, objetivos (texto libre)
- Añadir ejercicios desde la biblioteca con búsqueda por categoría y conceptos
- Reordenar ejercicios (drag & drop)
- Pasar lista de asistencia: un toque por jugador (presente / ausente), con nota opcional — funciona offline

### 5.6 Módulo Ejercicios (Biblioteca)

Cada ejercicio contiene:
- Nombre y descripción
- Duración estimada
- **Categoría** (una): técnica · táctica individual · táctica colectiva · juego colectivo
- **Conceptos** (etiquetas, varios): bote · pase · tiro · finalización · 1x1 · juego sin balón · contraataque · ... (lista gestionada por el admin, ampliable)
- **Imágenes** (una o varias): fotos o diagramas subidos al servidor, cacheados offline

Ejercicios propios del entrenador (visibles solo para él) y ejercicios compartidos del club (visibles para todos, gestionados por el admin).

Filtros de búsqueda: por categoría, por uno o varios conceptos.

### 5.7 Módulo Configuración (solo admin)

- Gestión de equipos y categorías
- Gestión de usuarios (entrenadores) y asignación de equipos
- Gestión de temporadas
- Gestión de etiquetas de conceptos de ejercicios

---

## 6. Gestión de partidos

- Crear partido: equipo, fecha, rival (nombre libre), local/visitante
- Estado: pendiente → en curso → finalizado
- En curso: modo stats en vivo (sección 5.3)
- Finalizado: resultado editable, stats editables en modo post-partido
- Historial de partidos con resultado y acceso a stats completas

---

## 7. Imagen de la pista

El archivo `media_pista.jpg` es la imagen oficial de media pista que se usa en:
- Selector de zona de tiro durante el registro en vivo
- Mapa de eficiencia de tiro en la ficha de jugador

La imagen se distribuye con la aplicación (asset estático del frontend).

---

## 8. Consideraciones de UX móvil

- Diseño mobile-first; los botones de acción son suficientemente grandes para tocar con el pulgar en el pabellón
- El flujo de registro de stats está optimizado para mínimo número de toques (2-3 por acción)
- La navegación inferior permite acceder a cualquier sección con una mano
- Feedback visual inmediato tras cada acción registrada (confirmación + opción de deshacer)
- Estado offline siempre visible en la UI

---

## 9. Fuera de alcance (v1)

- Clasificaciones de liga / competición externa (solo se registra rival y resultado)
- Acceso para jugadores o familias
- Vídeo de partidos o entrenamientos
- Chat o mensajería interna
- Exportación a PDF / Excel de estadísticas
