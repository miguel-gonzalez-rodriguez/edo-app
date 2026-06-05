import datetime
import pytest

from app.models.team import Team, TeamGender
from app.models.player import Player
from app.models.match import Match


@pytest.fixture
def team(db):
    t = Team(
        name="Cadete Masc",
        category="cadete",
        gender=TeamGender.masculino,
        season="2024-25",
    )
    db.add(t)
    db.commit()
    db.refresh(t)
    return t


@pytest.fixture
def players(db, team):
    p1 = Player(name="García", number=4, team_id=team.id)
    p2 = Player(name="López", number=7, team_id=team.id)
    db.add_all([p1, p2])
    db.commit()
    db.refresh(p1)
    db.refresh(p2)
    return [p1, p2]


@pytest.fixture
def match(db, team):
    m = Match(
        team_id=team.id,
        opponent="CB Rivales",
        date=datetime.date(2026, 6, 5),
    )
    db.add(m)
    db.commit()
    db.refresh(m)
    return m


# ── CRUD partidos ──────────────────────────────────────────────────────────────

def test_list_matches(client, admin_token, match, team):
    resp = client.get(
        f"/teams/{team.id}/matches",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert len(resp.json()) == 1
    assert resp.json()[0]["opponent"] == "CB Rivales"


def test_create_match(client, admin_token, team):
    resp = client.post(
        f"/teams/{team.id}/matches",
        json={"opponent": "CB Ejemplo", "date": "2026-06-10"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["opponent"] == "CB Ejemplo"
    assert resp.json()["date"] == "2026-06-10"


def test_get_match_detail(client, admin_token, match, team):
    resp = client.get(
        f"/teams/{team.id}/matches/{match.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["id"] == match.id
    assert "stats" in resp.json()
    assert "shot_attempts" in resp.json()
    assert "events" in resp.json()


def test_update_match_score(client, admin_token, match, team):
    resp = client.patch(
        f"/teams/{team.id}/matches/{match.id}",
        json={"score_us": 72, "score_them": 68},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["score_us"] == 72
    assert resp.json()["score_them"] == 68


def test_delete_match(client, admin_token, match, team, db):
    match_id = match.id
    resp = client.delete(
        f"/teams/{team.id}/matches/{match_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 204
    db.expire_all()
    assert db.get(Match, match_id) is None


# ── Tiros: regla de zona ───────────────────────────────────────────────────────

def test_record_shot_t2_paint(client, admin_token, match, team, players):
    resp = client.post(
        f"/teams/{team.id}/matches/{match.id}/shots",
        json={
            "player_id": players[0].id,
            "shot_type": "two_point",
            "zone": "paint_center",
            "made": True,
            "quarter": 1,
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["made"] is True
    assert resp.json()["zone"] == "paint_center"


def test_record_shot_t3_wing(client, admin_token, match, team, players):
    resp = client.post(
        f"/teams/{team.id}/matches/{match.id}/shots",
        json={
            "player_id": players[0].id,
            "shot_type": "three_point",
            "zone": "three_left",
            "made": False,
            "quarter": 2,
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["zone"] == "three_left"


def test_record_shot_t3_corner(client, admin_token, match, team, players):
    resp = client.post(
        f"/teams/{team.id}/matches/{match.id}/shots",
        json={
            "player_id": players[0].id,
            "shot_type": "three_point",
            "zone": "corner_left",
            "made": True,
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201


def test_record_free_throw_no_zone(client, admin_token, match, team, players):
    resp = client.post(
        f"/teams/{team.id}/matches/{match.id}/shots",
        json={
            "player_id": players[0].id,
            "shot_type": "free_throw",
            "made": True,
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["zone"] is None


def test_t2_with_triple_zone_rejected(client, admin_token, match, team, players):
    resp = client.post(
        f"/teams/{team.id}/matches/{match.id}/shots",
        json={
            "player_id": players[0].id,
            "shot_type": "two_point",
            "zone": "three_center",
            "made": True,
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 422


def test_t3_with_paint_zone_rejected(client, admin_token, match, team, players):
    resp = client.post(
        f"/teams/{team.id}/matches/{match.id}/shots",
        json={
            "player_id": players[0].id,
            "shot_type": "three_point",
            "zone": "paint_left",
            "made": False,
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 422


def test_free_throw_with_zone_rejected(client, admin_token, match, team, players):
    resp = client.post(
        f"/teams/{team.id}/matches/{match.id}/shots",
        json={
            "player_id": players[0].id,
            "shot_type": "free_throw",
            "zone": "paint_center",
            "made": True,
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 422


def test_delete_shot(client, admin_token, match, team, players, db):
    from app.models.match import ShotAttempt, ShotType, ShotZone
    shot = ShotAttempt(
        match_id=match.id,
        player_id=players[0].id,
        shot_type=ShotType.two_point,
        zone=ShotZone.mid_left,
        made=False,
    )
    db.add(shot)
    db.commit()
    db.refresh(shot)
    resp = client.delete(
        f"/teams/{team.id}/matches/{match.id}/shots/{shot.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 204


# ── Eventos no-tiro ────────────────────────────────────────────────────────────

def test_record_event_rebound(client, admin_token, match, team, players):
    resp = client.post(
        f"/teams/{team.id}/matches/{match.id}/events",
        json={"player_id": players[0].id, "event_type": "rebound", "quarter": 3},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["event_type"] == "rebound"


def test_delete_event(client, admin_token, match, team, players, db):
    from app.models.match import MatchEvent, EventType
    ev = MatchEvent(
        match_id=match.id,
        player_id=players[0].id,
        event_type=EventType.assist,
    )
    db.add(ev)
    db.commit()
    db.refresh(ev)
    resp = client.delete(
        f"/teams/{team.id}/matches/{match.id}/events/{ev.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 204


# ── Stats agregadas ────────────────────────────────────────────────────────────

def test_match_stats_calculation(client, admin_token, match, team, players, db):
    from app.models.match import ShotAttempt, ShotType, ShotZone, MatchEvent, EventType

    # Jugador 0: T2 anotado (2 pts), T3 anotado (3 pts), TL anotado (1 pt), rebote
    shots = [
        ShotAttempt(match_id=match.id, player_id=players[0].id,
                    shot_type=ShotType.two_point, zone=ShotZone.paint_center, made=True),
        ShotAttempt(match_id=match.id, player_id=players[0].id,
                    shot_type=ShotType.three_point, zone=ShotZone.three_left, made=True),
        ShotAttempt(match_id=match.id, player_id=players[0].id,
                    shot_type=ShotType.free_throw, made=True),
    ]
    event = MatchEvent(
        match_id=match.id, player_id=players[0].id, event_type=EventType.rebound
    )
    db.add_all(shots + [event])
    db.commit()

    resp = client.get(
        f"/teams/{team.id}/matches/{match.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    stats = resp.json()["stats"]
    player_stats = next(s for s in stats if s["player_id"] == players[0].id)
    assert player_stats["points"] == 6   # 2 + 3 + 1
    assert player_stats["fg_made"] == 2
    assert player_stats["fg_attempted"] == 2
    assert player_stats["three_made"] == 1
    assert player_stats["ft_made"] == 1
    assert player_stats["rebounds"] == 1
