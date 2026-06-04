import pytest
from app.models.team import Team, TeamGender


@pytest.fixture
def team(db):
    t = Team(name="Cadete Masculino", category="cadete", gender=TeamGender.masculino, season="2024-25")
    db.add(t)
    db.commit()
    db.refresh(t)
    return t


def test_list_teams(client, admin_token, team):
    resp = client.get("/teams", headers={"Authorization": f"Bearer {admin_token}"})
    assert resp.status_code == 200
    assert len(resp.json()) == 1
    assert resp.json()[0]["name"] == "Cadete Masculino"


def test_coach_sees_only_assigned_teams(client, coach_token, coach_user, team, db):
    # El entrenador no tiene equipos asignados → lista vacía
    resp = client.get("/teams", headers={"Authorization": f"Bearer {coach_token}"})
    assert resp.status_code == 200
    assert resp.json() == []


def test_admin_creates_team(client, admin_token):
    resp = client.post(
        "/teams",
        json={"name": "Infantil Femenino", "category": "infantil", "gender": "femenino", "season": "2024-25"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["name"] == "Infantil Femenino"


def test_coach_cannot_create_team(client, coach_token):
    resp = client.post(
        "/teams",
        json={"name": "X", "category": "cadete", "gender": "masculino", "season": "2024-25"},
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 403


def test_update_team(client, admin_token, team):
    resp = client.put(
        f"/teams/{team.id}",
        json={"name": "Cadete Masculino A"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["name"] == "Cadete Masculino A"


def test_delete_team(client, admin_token, team, db):
    team_id = team.id
    resp = client.delete(f"/teams/{team_id}", headers={"Authorization": f"Bearer {admin_token}"})
    assert resp.status_code == 204
    db.expire_all()
    assert db.get(Team, team_id) is None


def test_assign_coach_to_team(client, admin_token, team, coach_user):
    resp = client.post(
        f"/teams/{team.id}/coaches/{coach_user.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert any(c["id"] == coach_user.id for c in resp.json()["coaches"])


def test_remove_coach_from_team(client, admin_token, team, coach_user, db):
    from app.models.team import Team
    from app.models.user import User
    team_obj = db.get(Team, team.id)
    coach = db.get(User, coach_user.id)
    team_obj.coaches.append(coach)
    db.commit()

    resp = client.delete(
        f"/teams/{team.id}/coaches/{coach_user.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert not any(c["id"] == coach_user.id for c in resp.json()["coaches"])


def test_remove_coach_user_not_found(client, admin_token, team):
    resp = client.delete(
        f"/teams/{team.id}/coaches/9999",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 404


def test_assign_admin_as_coach_fails(client, admin_token, team, admin_user):
    resp = client.post(
        f"/teams/{team.id}/coaches/{admin_user.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 400
