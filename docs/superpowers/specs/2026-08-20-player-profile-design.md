# Ficha de jugador/a: datos personales, mediciones físicas y evaluaciones técnicas

## Contexto

Actualmente `Player` (backend) solo guarda: nombre, dorsal, posición, fecha de
nacimiento, foto y estado activo. No existe una página de "ficha" del
jugador/a: tocar un jugador/a en `TeamDetailPage` lleva directo al formulario
de edición (`PlayerFormPage`). Las estadísticas viven aparte, en
`PlayerStatsPage`.

Se necesita ampliar la información del jugador/a con:
1. Datos personales/de contacto adicionales (no cambian a menudo).
2. Mediciones físicas con historial (cambian con el tiempo, se quiere ver
   evolución).
3. Evaluaciones técnicas con historial (texto libre + puntuación general).

Y una nueva pantalla ("ficha") que agrupe todo esto junto con el acceso a las
estadísticas ya existentes.

## Alcance

Dentro de este spec:
- Nuevos campos personales en `Player`.
- Nuevas entidades `PlayerMeasurement` y `PlayerEvaluation` con historial.
- Nueva página `PlayerDetailPage` con pestañas.
- Cambios de navegación en `TeamDetailPage`.
- Endpoints backend y tests correspondientes.

Fuera de alcance:
- Cambios al módulo de "conceptos" (config-concepts) — las evaluaciones
  técnicas usan texto libre, no conceptos configurables.
- Exportación/impresión de la ficha.
- Notificaciones a padres/madres.
- Soporte offline para mediciones/evaluaciones (a diferencia de asistencia y
  partidos, estas acciones no son "en vivo" durante un evento sin conexión,
  así que no se contempla cola offline para ellas en esta primera versión).

## 1. Datos personales

Se añaden campos opcionales al modelo `Player` existente:

- `dni` (str, opcional)
- `phone` (str, opcional) — teléfono del propio jugador/a
- `email` (str, opcional) — email del propio jugador/a
- `address` (str, opcional)
- `father_name` (str, opcional)
- `father_phone` (str, opcional)
- `father_email` (str, opcional)
- `mother_name` (str, opcional)
- `mother_phone` (str, opcional)
- `mother_email` (str, opcional)

Todos nullable, sin validación de formato estricta más allá de tipo texto
(no se valida formato de email/teléfono en esta primera versión, igual que
el resto de campos de texto del proyecto).

Se editan en `PlayerFormPage` (formulario existente, ampliado con estos
campos en una sección "Datos de contacto" separada de los campos actuales).
Mismos permisos que ya existen para editar un jugador/a (admin, o
entrenador/a del equipo).

## 2. Mediciones físicas (historial)

Nueva tabla `player_measurements`, relación 1-a-muchos con `players`
(`ondelete="CASCADE"`):

- `id`
- `player_id` (FK)
- `date` (Date, requerido, por defecto la fecha de creación)
- `height_cm` (Float, opcional)
- `wingspan_cm` (Float, opcional)
- `weight_kg` (Float, opcional)
- `shoe_size` (Float, opcional — admite tallas como 42.5)
- `created_by_id` (FK a `users`, quién registró la medición)

Un registro puede tener solo alguno de los cuatro valores rellenos (no todos
obligatorios), pero siempre lleva fecha.

### UI — pestaña "Mediciones" de la ficha

- Lista cronológica, más reciente primero: fecha + valores registrados ese
  día.
- Botón "Añadir medición" → formulario simple (fecha + los 4 campos,
  todos opcionales salvo fecha).
- Editar/eliminar un registro individual.
- Si hay ≥ 2 registros con `height_cm` o `weight_kg`, mostrar un gráfico de
  líneas simple (eje X = fecha, eje Y = valor) para altura y para peso,
  usando la librería de gráficos que ya use el proyecto para estadísticas
  (revisar en fase de implementación qué usa `TeamStatsPage`/`PlayerStatsPage`
  y reutilizarla en vez de añadir una dependencia nueva).

## 3. Evaluaciones técnicas (historial)

Nueva tabla `player_evaluations`, relación 1-a-muchos con `players`
(`ondelete="CASCADE"`):

- `id`
- `player_id` (FK)
- `date` (Date, requerido, por defecto la fecha de creación)
- `score` (Integer, requerido, rango 1–5)
- `notes` (Text, opcional — texto libre del entrenador/a)
- `created_by_id` (FK a `users`, quién la registró)

### UI — pestaña "Evaluaciones" de la ficha

- Lista cronológica, más reciente primero: fecha, puntuación (representada
  como 1–5 estrellas) y texto de la nota.
- Botón "Añadir evaluación" → formulario (fecha, puntuación 1-5 mediante
  selector de estrellas, notas en textarea).
- Editar/eliminar una evaluación individual.

## 4. Nueva página: Ficha de jugador/a

Nueva ruta `/teams/:teamId/players/:playerId` → `PlayerDetailPage.tsx`.

Cabecera: foto, nombre, dorsal, posición (igual que la fila actual en
`TeamDetailPage`), y botón "✎ Editar datos básicos" que navega a
`/teams/:teamId/players/:playerId/edit` (formulario existente, ya ampliado
con los datos personales del punto 1).

Cuatro pestañas:
1. **Datos** — vista de solo lectura de los datos personales/contacto
   (los de la sección 1). Editar sigue haciéndose desde "Editar datos
   básicos", no inline en esta pestaña.
2. **Mediciones** — sección 2.
3. **Evaluaciones** — sección 3.
4. **Stats** — enlaza/embebe la `PlayerStatsPage` ya existente
   (`/stats/teams/:teamId/players/:playerId`); no se duplica lógica, solo se
   referencia la página actual (redirect o iframe lógico según convenga en
   implementación — decidir en el plan si conviene renderizar el componente
   existente directamente dentro de la pestaña).

### Cambio de navegación en `TeamDetailPage`

El `onClick` de cada fila de jugador/a pasa de navegar a
`/teams/${id}/players/${player.id}/edit` a navegar a
`/teams/${id}/players/${player.id}` (la nueva ficha). El botón de eliminar
jugador/a se mantiene donde está.

## 5. Backend — endpoints

Bajo el router de jugadores existente (`backend/app/routers/players.py`, o
nuevos routers `measurements.py` / `evaluations.py` montados con el mismo
prefijo `/teams/{team_id}/players/{player_id}`), reutilizando
`_check_team_access` para permisos (admin siempre; entrenador/a solo si el
equipo está entre sus equipos asignados — mismo criterio que el resto de
endpoints de jugador/a, sin restricción adicional para los datos sensibles):

- `GET /teams/{team_id}/players/{player_id}/measurements`
- `POST /teams/{team_id}/players/{player_id}/measurements`
- `PUT /teams/{team_id}/players/{player_id}/measurements/{measurement_id}`
- `DELETE /teams/{team_id}/players/{player_id}/measurements/{measurement_id}`
- `GET /teams/{team_id}/players/{player_id}/evaluations`
- `POST /teams/{team_id}/players/{player_id}/evaluations`
- `PUT /teams/{team_id}/players/{player_id}/evaluations/{evaluation_id}`
- `DELETE /teams/{team_id}/players/{player_id}/evaluations/{evaluation_id}`

`PlayerCreate`, `PlayerUpdate` y `PlayerRead` se amplían con los campos de
la sección 1. Se añade una migración Alembic con las dos tablas nuevas y las
columnas nuevas en `players`.

## 6. Testing

- Backend (pytest, junto a `backend/tests/test_players.py` o nuevos
  `test_player_measurements.py` / `test_player_evaluations.py`): CRUD
  completo de mediciones y evaluaciones, control de permisos (admin/coach
  del equipo/coach de otro equipo → 403), validación de rango de `score`
  (1-5), y que `PlayerRead` incluye los nuevos campos personales.
- Frontend (Vitest): tests de `PlayerDetailPage` (renderizado de pestañas,
  navegación entre ellas, listado de mediciones/evaluaciones), test de que
  `TeamDetailPage` navega a la ficha en vez de al formulario de edición, y
  test de que `PlayerFormPage` incluye y guarda los nuevos campos
  personales.

## Decisiones ya cerradas (no reabrir en el plan)

- Historial con fecha para mediciones (no solo el valor actual).
- Evaluaciones = texto libre + puntuación general 1–5 (no desglose por
  concepto).
- Ficha nueva con pestañas, accesible tocando al jugador/a desde el equipo.
- Mismos permisos que ya existen para gestionar jugadores/as (sin
  restricción extra por dato sensible).
- Gráfico de evolución incluido desde la primera versión.
