# Plan 3 — Módulo de Partidos

**Fecha:** 2026-06-05
**Rama:** main
**Depende de:** Plan 2 (módulo de entrenamiento)

---

## 1. Resumen

Módulo para registrar estadísticas de partido, tanto en tiempo real desde el móvil como en diferido. Cada entrenador puede crear partidos para su equipo, registrar acciones (tiros, rebotes, asistencias…) y consultar el historial de resultados.

---

## 2. Modelos de datos

### 2.1 Match

```python
class Match(Base):
    __tablename__ = "matches"

    id: Mapped[int] = mapped_column(primary_key=True)
    team_id: Mapped[int] = mapped_column(ForeignKey("teams.id", ondelete="CASCADE"))
    opponent: Mapped[str] = mapped_column(String(120))
    date: Mapped[date] = mapped_column(Date)
    location: Mapped[Optional[str]] = mapped_column(String(200))
    score_us: Mapped[Optional[int]] = mapped_column(Integer)
    score_them: Mapped[Optional[int]] = mapped_column(Integer)
    notes: Mapped[Optional[str]] = mapped_column(Text)

    team: Mapped["Team"] = relationship(viewonly=True)
    events: Mapped[List["MatchEvent"]] = relationship(
        back_populates="match", cascade="all, delete-orphan"
    )
    shot_attempts: Mapped[List["ShotAttempt"]] = relationship(
        back_populates="match", cascade="all, delete-orphan"
    )
```

### 2.2 MatchEvent (acciones no-tiro)

Registra rebotes, asistencias, robos, pérdidas, tapones y faltas.

```python
class EventType(str, enum.Enum):
    rebound   = "rebound"
    assist    = "assist"
    steal     = "steal"
    turnover  = "turnover"
    block     = "block"
    foul      = "foul"

class MatchEvent(Base):
    __tablename__ = "match_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    match_id: Mapped[int] = mapped_column(ForeignKey("matches.id", ondelete="CASCADE"))
    player_id: Mapped[int] = mapped_column(ForeignKey("players.id", ondelete="CASCADE"))
    event_type: Mapped[EventType] = mapped_column(SAEnum(EventType, native_enum=False))
    quarter: Mapped[Optional[int]] = mapped_column(Integer)      # 1-4, None si post-partido
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())

    match: Mapped["Match"] = relationship(back_populates="events")
    player: Mapped["Player"] = relationship(viewonly=True)
```

### 2.3 ShotAttempt (tiros)

Tabla separada para tiros porque llevan zona y tipo, lo que permite mapas de calor futuros.

```python
class ShotType(str, enum.Enum):
    two_point  = "two_point"   # T2
    three_point = "three_point" # T3
    free_throw  = "free_throw"  # TL

class ShotZone(str, enum.Enum):
    # Pintura
    paint_left    = "paint_left"
    paint_center  = "paint_center"
    paint_right   = "paint_right"
    # Media distancia
    mid_left      = "mid_left"
    mid_center    = "mid_center"
    mid_right     = "mid_right"
    # Triple ala
    three_left    = "three_left"
    three_center  = "three_center"
    three_right   = "three_right"
    # Esquinas
    corner_left   = "corner_left"
    corner_right  = "corner_right"

class ShotAttempt(Base):
    __tablename__ = "shot_attempts"

    id: Mapped[int] = mapped_column(primary_key=True)
    match_id: Mapped[int] = mapped_column(ForeignKey("matches.id", ondelete="CASCADE"))
    player_id: Mapped[int] = mapped_column(ForeignKey("players.id", ondelete="CASCADE"))
    shot_type: Mapped[ShotType] = mapped_column(SAEnum(ShotType, native_enum=False))
    zone: Mapped[Optional[ShotZone]] = mapped_column(SAEnum(ShotZone, native_enum=False))
    # zone es None únicamente para TL (tiro libre)
    made: Mapped[bool] = mapped_column(Boolean, server_default=sa.text("false"))
    quarter: Mapped[Optional[int]] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())

    match: Mapped["Match"] = relationship(back_populates="shot_attempts")
    player: Mapped["Player"] = relationship(viewonly=True)
```

**Regla de zona:**
- `two_point` → zona en pintura o media distancia (obligatorio)
- `three_point` → zona triple ala, esquina izq/der o triple centro (obligatorio)
- `free_throw` → `zone = None` siempre

---

## 3. API

Prefijo: `/teams/{team_id}/matches`

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/` | Lista de partidos del equipo (orden desc por fecha) |
| POST | `/` | Crear partido (requiere coach del equipo o admin) |
| GET | `/{match_id}` | Detalle + stats agregadas por jugador |
| PATCH | `/{match_id}` | Actualizar marcador, rival, notas |
| DELETE | `/{match_id}` | Eliminar partido (requiere admin) |
| POST | `/{match_id}/shots` | Registrar tiro (valida regla de zona) |
| DELETE | `/{match_id}/shots/{shot_id}` | Eliminar tiro (corrección de errores) |
| POST | `/{match_id}/events` | Registrar evento no-tiro |
| DELETE | `/{match_id}/events/{event_id}` | Eliminar evento |
| GET | `/{match_id}/stats` | Stats agregadas: puntos, FG%, triples%, TL%, reb, ast, rob, pér, tap, fal por jugador |

### Respuesta GET `/{match_id}` (resumen)

```json
{
  "id": 1,
  "opponent": "CB Rivales",
  "date": "2026-06-05",
  "score_us": 72,
  "score_them": 68,
  "stats": [
    {
      "player_id": 3,
      "player_name": "García",
      "points": 18,
      "fg_made": 6, "fg_attempted": 12,
      "three_made": 2, "three_attempted": 4,
      "ft_made": 2, "ft_attempted": 2,
      "rebounds": 5, "assists": 3,
      "steals": 1, "turnovers": 2,
      "blocks": 0, "fouls": 3
    }
  ]
}
```

---

## 4. Frontend

### 4.1 Rutas

| Ruta | Componente | Descripción |
|------|-----------|-------------|
| `/matches` | `MatchesPage` | Lista de partidos del equipo seleccionado |
| `/matches/new` | `NewMatchPage` | Formulario: rival, fecha, sede |
| `/matches/:matchId` | `MatchDetailPage` | Marcador, stats por jugador, acciones del partido |
| `/matches/:matchId/live` | `LiveMatchPage` | Flujo de registro en vivo |

### 4.2 ZonePicker — 11 zonas

Componente que muestra la imagen de media pista con zonas clicables en SVG superpuesto.

**Zonas (SVG `viewBox="0 0 775 665"`, arco radio=319, canasta en (390,60)):**

| ID | Color | Path SVG |
|----|-------|---------|
| `paint_left` | rosa | `M 275,15 L 352,15 L 352,295 L 275,295 Z` |
| `paint_center` | rosa oscuro | `M 352,15 L 428,15 L 428,295 L 352,295 Z` |
| `paint_right` | rosa | `M 428,15 L 505,15 L 505,295 L 428,295 Z` |
| `mid_left` | amarillo | `M 78,15 L 275,15 L 275,358 A 319,319 0 0,1 78,126 Z` |
| `mid_center` | amarillo oscuro | `M 275,295 L 505,295 L 505,358 A 319,319 0 0,1 275,358 Z` |
| `mid_right` | amarillo | `M 697,15 L 505,15 L 505,358 A 319,319 0 0,0 697,126 Z` |
| `three_left` | azul | `M 15,126 L 78,126 A 319,319 0 0,0 275,358 L 275,640 L 15,640 Z` |
| `three_center` | azul oscuro | `M 275,358 A 319,319 0 0,1 505,358 L 505,640 L 275,640 Z` |
| `three_right` | azul | `M 762,126 L 697,126 A 319,319 0 0,1 505,358 L 505,640 L 762,640 Z` |
| `corner_left` | púrpura | `M 15,15 L 78,15 L 78,126 L 15,126 Z` |
| `corner_right` | púrpura | `M 697,15 L 762,15 L 762,126 L 697,126 Z` |

**Visibilidad por tipo de tiro:**
- `two_point` → solo zonas de pintura y media distancia
- `three_point` → solo zonas de triple ala, centro y esquinas
- `free_throw` → ZonePicker oculto

### 4.3 Flujo de registro en vivo (`LiveMatchPage`)

Paso a paso guiado — cada paso filtra el siguiente:

```
Estado: { step: 'player' | 'action' | 'zone' | 'result', player?, action?, zone? }

1. PLAYER  → lista de jugadores del equipo, toca para seleccionar
2. ACTION  → botones: T2 · T3 · TL · Rebote · Asistencia · Robo · Pérdida · Tapón · Falta
             Si acción sin zona/resultado (rebote, ast…) → guarda directamente → vuelve a PLAYER
3. ZONE    → ZonePicker (solo si T2 o T3)
4. RESULT  → ✓ Anotado / ✗ Fallado  (T2, T3 y TL)
             Guarda → vuelve a PLAYER
```

Header fijo con marcador (editable inline) y cuarto actual.

### 4.4 MatchDetailPage

- Marcador editable (score_us / score_them + quarter)
- Tabla de stats agregadas por jugador
- Botón "Registrar en vivo" → navega a `LiveMatchPage`
- Lista de últimas acciones (log) con botón de borrado para corrección rápida

### 4.5 MatchesPage

Lista cronológica inversa: fecha · rival · resultado (W/L/–). Botón "Nuevo partido".

---

## 5. Tests

### Backend (pytest + SQLite StaticPool)

| Test | Descripción |
|------|-------------|
| `test_create_match` | POST crea partido, devuelve 201 |
| `test_list_matches` | GET lista partidos del equipo |
| `test_record_shot_t2_valid` | T2 con zona pintura → 201 |
| `test_record_shot_t3_valid` | T3 con zona triple → 201 |
| `test_record_shot_zone_rule_violation` | T2 con zona triple → 422 |
| `test_record_free_throw_no_zone` | TL sin zona → 201 |
| `test_record_free_throw_with_zone` | TL con zona → 422 |
| `test_record_event` | Rebote → 201 |
| `test_delete_shot` | DELETE tiro → 204 |
| `test_match_stats` | GET stats devuelve puntos y porcentajes correctos |

### Frontend (Vitest)

| Test | Descripción |
|------|-------------|
| `ZonePicker` | 11 zonas renderizadas, click selecciona zona correcta |
| `ZonePicker` | Solo zonas T2 visibles cuando `shotType="two_point"` |
| `ZonePicker` | Solo zonas T3 visibles cuando `shotType="three_point"` |
| `LiveMatchPage` | Flujo completo: player → T2 → zona → anotado → limpia estado |
| `LiveMatchPage` | Acción "Rebote" salta zona/resultado y guarda directamente |

---

## 6. Migración Alembic

Nueva revisión con `down_revision` apuntando a la migración de training/exercises.

Tablas creadas:
- `matches`
- `match_events` (con índice en `match_id, player_id`)
- `shot_attempts` (con índice en `match_id, player_id`)

Enums como `VARCHAR` (`native_enum=False`) para compatibilidad con SQLite en tests.
