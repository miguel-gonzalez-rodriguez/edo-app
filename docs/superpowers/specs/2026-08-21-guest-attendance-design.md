# Asistencia con jugadores invitados de otros equipos

## Contexto

Actualmente la asistencia a una sesión de entrenamiento
(`PlayerTrainingAttendance`) solo se rellena, en pantalla, con los
jugadores activos del equipo dueño de la sesión (`GET
/teams/{team_id}/sessions/{session_id}/attendance` crea automáticamente un
registro por cada jugador activo de ese equipo). El modelo de datos no
impide técnicamente asociar la asistencia a un jugador de otro equipo
(`PlayerTrainingAttendance.player_id` no valida que el jugador pertenezca
al equipo de la sesión), pero no existe forma en la interfaz de añadir a
alguien así, ni de que ese entreno cuente en las estadísticas del
jugador.

Además, la pantalla de asistencia (`AttendancePage.tsx`) actualmente
muestra "Jugador #{id}" en vez del nombre real — el schema `AttendanceRead`
no incluye el nombre. Se corrige como parte de este trabajo, ya que es
necesario para poder mostrar con sentido a los invitados junto a su
equipo de origen.

La aplicación es de un solo club (no hay multi-tenencia — `Club` es una
entidad de configuración única, sin `club_id` en otros modelos), así que
"cualquier equipo del club" equivale a todos los equipos activos de la
instalación.

## Alcance

Dentro de este spec:
- Buscar y añadir como invitado a un jugador de cualquier equipo activo
  del club, desde la pantalla de asistencia de una sesión.
- Quitar a un invitado de la asistencia de esa sesión.
- Mostrar nombres reales (no solo IDs) en la pantalla de asistencia,
  distinguiendo visualmente a los invitados con su equipo de origen.
- Que el total de "entrenos realizados" en la ficha del jugador incluya
  las sesiones de cualquier equipo en las que conste su asistencia
  (como titular de su equipo o como invitado en otro).

Fuera de alcance:
- Soporte offline para añadir/quitar invitados (sí se mantiene el
  offline ya existente para guardar presente/ausente por lotes). Añadir
  o quitar un invitado requiere conexión; si no hay conexión, el botón
  "+ Añadir invitado" se deshabilita.
- Cambios a `TeamStatsPage` (la vista de equipo con el % de asistencia
  de su plantilla) — sigue siendo una métrica por equipo, sin mezclar
  invitados de otros equipos en ese cálculo.
- Límite al número de invitados por sesión, o restricciones de
  categoría/edad al elegir invitado (cualquier jugador activo del club
  puede añadirse).
- Notificar al entrenador del equipo de origen del invitado.

## 1. Backend — búsqueda de jugadores de cualquier equipo

Nuevo endpoint `GET /players/search?q=<texto>`, **no anidado** bajo
`/teams/{team_id}` (su propósito es cruzar equipos):

- Devuelve jugadores con `is_active = true` de cualquier equipo activo,
  cuyo nombre contenga `q` (case-insensitive, `ilike`). Si `q` está vacío
  o ausente, devuelve una lista vacía (evita listar todo el club de
  golpe; se espera que el frontend solo llame con texto ya escrito).
- Cada resultado incluye: `id`, `name`, `number`, `team_id`, `team_name`.
- Accesible para cualquier usuario autenticado (`get_current_user`), sin
  restricción de "equipo que entreno" — es una búsqueda de solo lectura
  con datos ya visibles en otras partes de la app (nombre, dorsal,
  equipo), pensada específicamente para elegir un invitado.
- Límite de resultados: 20, ordenados por nombre.

## 2. Backend — añadir/quitar invitado en una sesión

Dos endpoints nuevos bajo el router de `training.py`, junto a los ya
existentes `GET`/`PUT` de `/attendance`:

- `POST /teams/{team_id}/sessions/{session_id}/attendance/{player_id}`
  — crea un registro `PlayerTrainingAttendance(session_id, player_id,
  present=False)` si no existe ya uno para ese jugador en esa sesión (si
  ya existe, devuelve el existente sin duplicar — respeta el
  `UniqueConstraint` ya presente en el modelo). Valida que el jugador
  exista y esté activo (404 si no). No exige que `player.team_id ==
  team_id`. Devuelve la lista de asistencia actualizada
  (`List[AttendanceRead]`), igual que el `GET`/`PUT` existentes.
- `DELETE /teams/{team_id}/sessions/{session_id}/attendance/{player_id}`
  — elimina el registro de asistencia de ese jugador en esa sesión, si
  existe (404 si no hay registro). Devuelve 204.

Permisos: ambos reutilizan `_check_team_access(team_id, ...)` — se
valida acceso al equipo **dueño de la sesión** (admin, o coach de ese
equipo), no al equipo del jugador invitado.

Nota de diseño: quitar a un jugador del propio equipo con el `DELETE`
es técnicamente posible pero no tiene efecto útil, ya que el próximo
`GET /attendance` recrea automáticamente el registro (ausente) para
todo jugador activo del equipo. Por eso el botón de quitar en la UI
solo se muestra en la sección de invitados (ver punto 4).

## 3. Backend — nombres reales y resumen de asistencia total

- `AttendanceRead` (en `schemas/training.py`) gana tres campos:
  `player_name: str`, `player_number: int`, `player_team_id: int`. Se
  rellenan en los tres endpoints que devuelven `AttendanceRead`
  (`get_attendance`, `save_attendance`, y los dos nuevos) leyendo la
  relación `attendance.player` ya existente en el modelo.
- Nuevo endpoint `GET /players/{player_id}/attendance-summary` (no
  anidado bajo `/teams/{team_id}`, ya que agrega across equipos):
  devuelve `{ attended: int, total: int }`, contando **todos** los
  registros `PlayerTrainingAttendance` de ese jugador en cualquier
  sesión de cualquier equipo (`attended` = con `present = true`, `total`
  = todos los registros). Permiso: se busca el jugador, se obtiene su
  `team_id` propio, y se aplica `_check_team_access` sobre ese equipo
  (admin, o coach del equipo del jugador) — el mismo criterio que ya
  protege el resto de su ficha, aunque las sesiones agregadas puedan
  pertenecer a otros equipos.

## 4. Frontend — `AttendancePage`

- La lista de asistencia se divide en dos bloques:
  - **"Jugadores del equipo"** — los registros donde `player_team_id ===
    teamId` (el equipo de la sesión). Comportamiento igual que ahora
    (toggle presente/ausente), pero mostrando `player_name` en vez de
    "Jugador #{id}".
  - **"Invitados"** — los registros donde `player_team_id !== teamId`.
    Mismo toggle presente/ausente, más un botón "✕" en cada fila que
    llama al `DELETE` y quita al invitado de la lista (con confirmación
    simple, ya que borra el registro de asistencia). Se muestra
    `player_name` junto con el nombre de su equipo de origen (para lo
    cual el frontend necesita el nombre del equipo; ver nota de datos
    más abajo).
  - Si no hay invitados, la sección "Invitados" no se muestra (no un
    bloque vacío).
- Botón **"+ Añadir invitado"** encima de la sección de invitados (o
  debajo de la lista, antes del botón "Guardar lista"): al pulsarlo,
  abre un campo de búsqueda; conforme se escribe (con *debounce*,
  p. ej. 300 ms, y mínimo 2 caracteres), se llama a `GET
  /players/search?q=...` y se listan resultados con nombre + equipo de
  origen. Al elegir uno, se llama al `POST` de añadir invitado y se
  añade su fila a "Invitados" (as `present: false` inicialmente, igual
  que el resto).
- Si `!navigator.onLine`, el botón "+ Añadir invitado" se deshabilita
  con el mismo aviso de "sin conexión" ya presente en la página.
- Nota de datos: `AttendanceRead` no incluye el nombre del equipo del
  jugador (solo `player_team_id`), y `player_team_id` para invitados no
  es el `teamId` de la sesión, así que el frontend no lo conoce
  localmente. Para resolverlo con el menor cambio posible, el resultado
  de `GET /players/search` (que sí incluye `team_name`) se usa para
  poblar un mapa `team_id → team_name` en el estado de la página,
  cacheando el nombre de equipo de cualquier invitado recién añadido.
  Si la página se recarga con invitados ya guardados de una sesión
  anterior (sin haber pasado por el buscador en esta carga), se muestra
  el `player_team_id` como respaldo mientras no se conozca el nombre
  (aceptable: es un caso poco frecuente — normalmente se añade y guarda
  en la misma visita).

## 5. Frontend — ficha del jugador (`PlayerStatsPanel`)

- El bloque "Asistencia entrenamientos" dentro de `PlayerStatsPanel.tsx`
  deja de usar `attendanceByPlayer` (de `useTeamStats`, limitado al
  equipo actual) y en su lugar llama a `GET
  /players/{playerId}/attendance-summary`, mostrando
  `${attended} / ${total}` con el mismo estilo que ya existe.
- `TeamStatsPage` no cambia — sigue mostrando el % de asistencia de la
  plantilla del equipo tal cual, sin mezclar invitados.

## Testing

- Backend: tests para `GET /players/search` (resultados de varios
  equipos, filtrado por texto, vacío sin query, límite de resultados);
  para `POST`/`DELETE` de asistencia de invitado (crear sin duplicar si
  ya existe, idempotencia del unique constraint, 404 con jugador
  inexistente/inactivo, control de permisos sobre el equipo de la
  sesión); para `GET /players/{id}/attendance-summary` (agrega across
  equipos, control de permisos sobre el equipo del jugador); y que
  `AttendanceRead` incluya los tres campos nuevos en los cuatro
  endpoints que lo devuelven.
- Frontend: tests de `AttendancePage` (separación en dos secciones,
  nombres reales, buscador con debounce, añadir invitado, quitar
  invitado, deshabilitado sin conexión) y de `PlayerStatsPanel` (usa el
  nuevo endpoint de resumen en vez de `attendanceByPlayer`).

## Decisiones ya cerradas (no reabrir en el plan)

- Búsqueda de invitados: cualquier equipo activo del club, sin
  restricción a "equipos que entreno".
- Total de entrenos en la ficha: una sola cifra combinada (equipo
  propio + invitado en otros), no desglosada.
- Distinción visual: sección separada "Invitados" con nombre del equipo
  de origen, no solo una etiqueta junto al nombre.
- Añadir/quitar invitado requiere conexión (no offline en esta
  iteración).
- `TeamStatsPage` no se toca.
