import datetime
import pytest
from app.models.team import Team, TeamGender
from app.models.player import Player


@pytest.fixture
def team(db):
    t = Team(name="Cadete Masc", category="cadete", gender=TeamGender.masculino, season="2024-25")
    db.add(t)
    db.commit()
    db.refresh(t)
    return t


@pytest.fixture
def player(db, team):
    p = Player(name="Carlos García", number=7, position="base", team_id=team.id)
    db.add(p)
    db.commit()
    db.refresh(p)
    return p


def test_list_players(client, admin_token, player, team):
    resp = client.get(f"/teams/{team.id}/players", headers={"Authorization": f"Bearer {admin_token}"})
    assert resp.status_code == 200
    assert len(resp.json()) == 1
    assert resp.json()[0]["name"] == "Carlos García"


def test_create_player(client, admin_token, team):
    resp = client.post(
        f"/teams/{team.id}/players",
        json={"name": "Pedro López", "number": 12, "position": "alero"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["name"] == "Pedro López"
    assert resp.json()["number"] == 12


def test_update_player(client, admin_token, player, team):
    resp = client.put(
        f"/teams/{team.id}/players/{player.id}",
        json={"number": 9},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["number"] == 9


def test_delete_player(client, admin_token, player, team, db):
    player_id = player.id
    resp = client.delete(
        f"/teams/{team.id}/players/{player_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 204
    db.expire_all()
    assert db.get(Player, player_id) is None


def test_coach_can_list_players_of_assigned_team(client, coach_token, coach_user, team, player, db):
    from app.models.user import User
    from app.models.team import Team as TeamModel
    coach = db.get(User, coach_user.id)
    team_obj = db.get(TeamModel, team.id)
    team_obj.coaches.append(coach)
    db.commit()
    resp = client.get(f"/teams/{team.id}/players", headers={"Authorization": f"Bearer {coach_token}"})
    assert resp.status_code == 200
    assert len(resp.json()) == 1


def test_coach_cannot_access_unassigned_team_players(client, coach_token, team):
    resp = client.get(f"/teams/{team.id}/players", headers={"Authorization": f"Bearer {coach_token}"})
    assert resp.status_code == 403
    # Pin down the actual JSON body: HTTPException(status_code=403) with no
    # explicit detail gets Starlette's auto-filled status phrase, not an
    # empty body. The frontend depends on this exact shape to distinguish
    # "access denied" from a genuine not-found.
    assert resp.json() == {"detail": "Forbidden"}


def test_create_player_with_personal_data(client, admin_token, team):
    resp = client.post(
        f"/teams/{team.id}/players",
        json={
            "name": "Ana Ruiz", "number": 5, "position": "escolta",
            "dni": "12345678A", "phone": "600111222", "email": "ana@example.com",
            "address": "Calle Mayor 1", "father_name": "Luis Ruiz",
            "father_phone": "600333444", "father_email": "luis@example.com",
            "mother_name": "Marta Gómez", "mother_phone": "600555666",
            "mother_email": "marta@example.com",
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    body = resp.json()
    assert body["dni"] == "12345678A"
    assert body["father_name"] == "Luis Ruiz"
    assert body["mother_email"] == "marta@example.com"


def test_update_player_personal_data(client, admin_token, player, team):
    resp = client.put(
        f"/teams/{team.id}/players/{player.id}",
        json={"phone": "699000111"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["phone"] == "699000111"


def test_create_and_list_measurements(client, admin_token, player, team):
    resp = client.post(
        f"/teams/{team.id}/players/{player.id}/measurements",
        json={"date": "2026-01-15", "height_cm": 170.5, "weight_kg": 62.0},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["height_cm"] == 170.5
    assert resp.json()["player_id"] == player.id

    resp = client.get(
        f"/teams/{team.id}/players/{player.id}/measurements",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert len(resp.json()) == 1


def test_create_measurement_defaults_date_to_today(client, admin_token, player, team):
    resp = client.post(
        f"/teams/{team.id}/players/{player.id}/measurements",
        json={"weight_kg": 60.0},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["date"] is not None


def test_update_and_delete_measurement(client, admin_token, player, team, db):
    from app.models.player import PlayerMeasurement
    resp = client.post(
        f"/teams/{team.id}/players/{player.id}/measurements",
        json={"date": "2026-01-15", "height_cm": 170.0},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    measurement_id = resp.json()["id"]

    resp = client.put(
        f"/teams/{team.id}/players/{player.id}/measurements/{measurement_id}",
        json={"height_cm": 172.0},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["height_cm"] == 172.0

    resp = client.delete(
        f"/teams/{team.id}/players/{player.id}/measurements/{measurement_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 204
    db.expire_all()
    assert db.get(PlayerMeasurement, measurement_id) is None


def test_coach_cannot_add_measurement_for_unassigned_team(client, coach_token, player, team):
    resp = client.post(
        f"/teams/{team.id}/players/{player.id}/measurements",
        json={"height_cm": 170.0},
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 403


def test_create_and_list_evaluations(client, admin_token, player, team):
    resp = client.post(
        f"/teams/{team.id}/players/{player.id}/evaluations",
        json={"date": "2026-02-01", "score": 4, "notes": "Buena progresión en el tiro"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["score"] == 4
    assert resp.json()["notes"] == "Buena progresión en el tiro"

    resp = client.get(
        f"/teams/{team.id}/players/{player.id}/evaluations",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert len(resp.json()) == 1


def test_create_evaluation_rejects_score_out_of_range(client, admin_token, player, team):
    resp = client.post(
        f"/teams/{team.id}/players/{player.id}/evaluations",
        json={"score": 6},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 422


def test_create_player_creates_initial_team_history(client, admin_token, team, db):
    resp = client.post(
        f"/teams/{team.id}/players",
        json={"name": "Nuevo Jugador", "number": 21},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    player_id = resp.json()["id"]

    from app.models.player import PlayerTeamHistory
    history = db.query(PlayerTeamHistory).filter(PlayerTeamHistory.player_id == player_id).all()
    assert len(history) == 1
    assert history[0].team_id == team.id
    assert history[0].start_date == datetime.date.today()


def test_update_and_delete_evaluation(client, admin_token, player, team, db):
    from app.models.player import PlayerEvaluation
    resp = client.post(
        f"/teams/{team.id}/players/{player.id}/evaluations",
        json={"score": 3},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    evaluation_id = resp.json()["id"]

    resp = client.put(
        f"/teams/{team.id}/players/{player.id}/evaluations/{evaluation_id}",
        json={"score": 5, "notes": "Mejoró mucho"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["score"] == 5
    assert resp.json()["notes"] == "Mejoró mucho"

    resp = client.delete(
        f"/teams/{team.id}/players/{player.id}/evaluations/{evaluation_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 204
    db.expire_all()
    assert db.get(PlayerEvaluation, evaluation_id) is None
