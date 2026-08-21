# Gestión de jugadores: sección propia, historial de equipos y traspasos

## Contexto

Hoy los jugadores solo se gestionan desde dentro de un equipo
(`TeamDetailPage` → alta/edición/baja), y `Player.team_id` apunta siempre a
un único equipo actual sin ningún historial de a qué equipo perteneció en
temporadas anteriores. El modelo de "temporada" es, además, muy simple: cada
fila de `Team` tiene un campo `season` de texto libre — no existe una
entidad `Season` independiente ni relación formal entre temporadas.

Se necesita una sección propia para ver y gestionar jugadores de todo el
club (no solo de un equipo), poder editarlos, y poder trasladarlos de
equipo — dentro de la misma temporada o al cambiar de temporada — dejando
un historial consultable de por qué equipos ha pasado cada jugador.

## Alcance

Dentro de este spec:
- Nueva entidad de historial de equipo por jugador (`PlayerTeamHistory`),
  construida solo hacia adelante desde el momento en que se despliegue esta
  funcionalidad (sin backfill retroactivo de temporadas pasadas).
- Endpoint para trasladar a un jugador a otro equipo (solo admin), que
  actualiza su equipo actual y registra el cambio en el historial.
- Endpoint para consultar el historial de equipos de un jugador.
- Nueva página `PlayersPage` en la navegación principal: listado de todos
  los jugadores activos del club, con filtros y alta de jugador nuevo.
- Pestaña/bloque nuevo en la ficha del jugador (`PlayerDetailPage`) con su
  historial de equipos y, solo para admin, el control para trasladarlo.

Fuera de alcance:
- Entidad `Season` formal o cambios al modelo actual de temporada como
  texto libre en `Team` — se sigue usando tal cual.
- Backfill o edición retroactiva del historial de equipos (fechas pasadas
  a mano) — se deja para una iteración futura si hace falta.
- Que un entrenador (no admin) pueda trasladar jugadores — solo admin.
- Cambios al flujo de alta/edición/baja ya existente dentro de
  `TeamDetailPage` — sigue funcionando igual, sin tocar.
- Deducir automáticamente el "equipo actual" a partir del historial en
  cada lectura — `Player.team_id` sigue siendo la fuente de verdad para
  "equipo actual" (como hoy); el endpoint de traslado simplemente
  actualiza ambos (campo y historial) en la misma operación.

## 1. Backend — historial de equipos

Nueva tabla `player_team_history`, relación 1-a-muchos con `players`
(`ondelete="CASCADE"`):

- `id`
- `player_id` (FK)
- `team_id` (FK a `teams`, `ondelete="SET NULL"` — si se borra un equipo,
  el historial no debe desaparecer, solo perder la referencia)
- `start_date` (Date, requerido)
- `created_by_id` (FK a `users`, `ondelete="SET NULL"`, quién hizo el
  traslado)

La fecha de fin de cada periodo **no se almacena**: se calcula al leer el
historial completo de un jugador, como el `start_date` del siguiente
registro cronológico (o "actualidad" si es el último). Esto evita
inconsistencias entre `end_date` y el `start_date` del periodo siguiente.

### Creación del primer registro

Al crear un jugador (`POST` de alta, tanto desde `TeamDetailPage` como
desde la nueva sección "Jugadores"), se crea automáticamente su primer
registro de historial: `team_id` = el equipo elegido en el alta,
`start_date` = fecha de creación (hoy).

### Traslado de equipo

Nuevo endpoint `POST /players/{player_id}/transfer`:
- Body: `{ team_id: int, date?: date }` (`date` por defecto: hoy).
- Valida que el jugador exista y esté activo, y que el equipo destino
  exista y esté activo.
- Actualiza `Player.team_id` al nuevo equipo.
- Crea un nuevo registro en `player_team_history` con ese `team_id` y
  `start_date` (no se toca ni se cierra el registro anterior — su fin se
  deduce automáticamente al leer, como se explica arriba).
- Rechaza (422) si `date` es anterior al `start_date` del último registro
  de historial del jugador (evita traslados con fecha "hacia atrás" que
  romperían el orden cronológico, dado que no hay edición retroactiva en
  esta versión).
- Permiso: **solo admin** (`require_admin`), no basta con ser coach del
  equipo origen ni del equipo destino.

### Consulta de historial

Nuevo endpoint `GET /players/{player_id}/team-history`:
- Devuelve la lista de periodos, ordenada cronológicamente (más reciente
  primero), cada uno con `team_id`, `team_name`, `start_date`, y
  `end_date` (calculado, `null` si es el periodo actual).
- Permiso: igual que el resto de la ficha del jugador — admin, o coach del
  equipo actual del jugador (mismo criterio ya usado por
  `GET /players/{player_id}/attendance-summary`).

## 2. Backend — listado de todos los jugadores y alta sin equipo en la URL

- Nuevo endpoint `GET /players/all`, separado de `GET /players/search`
  (que mantiene su comportamiento actual sin cambios: query vacía →
  `[]`, límite de 20 resultados, pensado para el buscador de invitados).
  `GET /players/all` devuelve todos los jugadores activos del club con su
  nombre, dorsal, `team_id` y nombre de equipo — mismo shape que
  `PlayerSearchResult`, reutilizable. Sin límite de resultados (se espera
  usar para el listado principal de la nueva sección, no un buscador).
- Nuevo endpoint `POST /players` (no anidado bajo `/teams/{team_id}`):
  crea un jugador dado un `team_id` explícito en el body (en vez de en la
  URL), reutilizando la misma lógica de validación/creación que
  `POST /teams/{team_id}/players` ya tiene. Mismo permiso: admin, o coach
  del equipo elegido.
- Ambos endpoints viven en el router `players_lookup.py` ya creado para
  funcionalidad cross-equipo (mismo prefijo `/players`), no en el router
  `players.py` anidado bajo equipo.

## 3. Frontend — nueva página `PlayersPage`

- Nueva ruta `/players`, nuevo icono en `BottomNav` (6º para coach, 7º
  para admin — junto a Inicio/Equipos/Entrenos/Partidos/Stats/Config).
- Listado de todos los jugadores activos del club (foto, nombre, dorsal,
  equipo actual), con:
  - Buscador por nombre (filtrado en cliente, dado el tamaño esperado del
    club).
  - Filtro por equipo y por categoría (desplegables poblados a partir de
    los equipos existentes).
- Botón "+ Nuevo jugador": abre un formulario igual al ya existente
  (`PlayerFormPage`), pero con un selector de equipo destino visible
  (actualmente ese formulario asume `teamId` en la URL; se adapta para
  poder crearse también sin equipo en la URL, mostrando el selector en
  ese caso).
- Tocar un jugador navega a la ficha ya existente (`PlayerDetailPage`),
  sin cambios en sus pestañas actuales (Datos, Mediciones, Evaluaciones,
  Stats).

## 4. Frontend — historial y traslado en la ficha del jugador

- Nueva pestaña **"Equipo"** en `PlayerDetailPage` (junto a Datos,
  Mediciones, Evaluaciones, Stats), mostrando:
  - Lista del historial de equipos (equipo, "desde—hasta" o "desde—
    actualidad"), más reciente primero.
  - Si el usuario es admin: botón "Cambiar de equipo", que abre un
    selector de equipo destino (de cualquier equipo activo del club) y
    confirma el traslado con la fecha de hoy por defecto (sin selector de
    fecha en esta versión — usa la fecha actual, consistente con "solo
    hacia adelante").
  - Si el usuario es coach (no admin): la pestaña muestra el historial en
    solo lectura, sin el botón de traslado.

## Testing

- Backend: tests para el endpoint de traslado (traslado exitoso, crea
  entrada de historial, actualiza `Player.team_id`, rechaza fecha anterior
  al último registro, rechaza equipo inactivo, rechaza si el usuario no es
  admin aunque sea coach del equipo); para el endpoint de historial
  (orden cronológico correcto, `end_date` calculado correctamente incluido
  el caso de un solo registro); para el listado completo de jugadores
  (incluye jugadores de todos los equipos, excluye inactivos); para el
  alta de jugador sin equipo en la URL (creación exitosa, crea el primer
  registro de historial, control de permisos por el equipo elegido en el
  body).
- Frontend: tests de `PlayersPage` (listado, filtros por equipo/categoría,
  buscador, botón de alta), de la pestaña "Equipo" en `PlayerDetailPage`
  (listado de historial, botón de traslado visible solo para admin,
  formulario de traslado), y de `PlayerFormPage` adaptado (funciona tanto
  con `teamId` en la URL como con selector de equipo cuando no lo hay).

## Decisiones ya cerradas (no reabrir en el plan)

- Historial de equipos: solo `team_id` + `start_date`; `end_date` se
  deduce, no se almacena.
- Historial construido solo hacia adelante desde ahora, sin backfill ni
  edición retroactiva.
- Solo admin puede trasladar a un jugador de equipo.
- Nueva sección "Jugadores" en la navegación principal (no dentro de
  Configuración), como 6º/7º icono de la barra inferior.
- El listado de "Jugadores" muestra todo el club por defecto, con
  filtros — no agrupado obligatoriamente por equipo.
- Se añade "+ Nuevo jugador" también desde la sección general, además del
  flujo ya existente dentro de un equipo (ambos coexisten).
- `TeamDetailPage` no cambia.
