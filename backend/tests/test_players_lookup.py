import datetime
import pytest
from app.models.team import Team, TeamGender
from app.models.player import Player
from app.models.training import TrainingSession, PlayerTrainingAttendance


@pytest.fixture
def team_a(db):
    t = Team(name="Cadete A", category="cadete", gender=TeamGender.masculino, season="2024-25")
    db.add(t)
    db.commit()
    db.refresh(t)
    return t


@pytest.fixture
def team_b(db):
    t = Team(name="Infantil B", category="infantil", gender=TeamGender.femenino, season="2024-25")
    db.add(t)
    db.commit()
    db.refresh(t)
    return t


@pytest.fixture
def player_a(db, team_a):
    p = Player(name="Ana Ruiz", number=5, team_id=team_a.id)
    db.add(p)
    db.commit()
    db.refresh(p)
    return p


@pytest.fixture
def player_b(db, team_b):
    p = Player(name="Ana López", number=8, team_id=team_b.id)
    db.add(p)
    db.commit()
    db.refresh(p)
    return p


def test_search_players_across_teams(client, admin_token, player_a, player_b):
    resp = client.get(
        "/players/search?q=Ana",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    names = {r["name"] for r in resp.json()}
    assert names == {"Ana Ruiz", "Ana López"}
    team_names = {r["team_name"] for r in resp.json()}
    assert team_names == {"Cadete A", "Infantil B"}


def test_search_players_filters_by_query(client, admin_token, player_a, player_b):
    resp = client.get(
        "/players/search?q=Ruiz",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert len(resp.json()) == 1
    assert resp.json()[0]["name"] == "Ana Ruiz"


def test_search_players_empty_query_returns_empty(client, admin_token, player_a):
    resp = client.get(
        "/players/search",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert resp.json() == []


def test_search_players_excludes_inactive_team(client, admin_token, db, player_a, team_b, player_b):
    team_b.is_active = False
    db.commit()
    resp = client.get(
        "/players/search?q=Ana",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    names = {r["name"] for r in resp.json()}
    assert names == {"Ana Ruiz"}


def test_coach_can_search_players_of_unassigned_team(client, coach_token, player_a):
    resp = client.get(
        "/players/search?q=Ana",
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 200
    assert len(resp.json()) == 1


def test_attendance_summary_aggregates_across_teams(client, admin_token, db, player_a, team_a, team_b):
    session_a = TrainingSession(team_id=team_a.id, date=datetime.date(2024, 10, 1))
    session_b = TrainingSession(team_id=team_b.id, date=datetime.date(2024, 10, 2))
    db.add_all([session_a, session_b])
    db.commit()
    db.refresh(session_a)
    db.refresh(session_b)
    db.add_all([
        PlayerTrainingAttendance(session_id=session_a.id, player_id=player_a.id, present=True),
        PlayerTrainingAttendance(session_id=session_b.id, player_id=player_a.id, present=False),
    ])
    db.commit()

    resp = client.get(
        f"/players/{player_a.id}/attendance-summary",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert resp.json() == {"attended": 1, "total": 2}


def test_attendance_summary_player_not_found(client, admin_token):
    resp = client.get(
        "/players/999999/attendance-summary",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 404


def test_coach_cannot_view_attendance_summary_of_unassigned_player(client, coach_token, player_a):
    resp = client.get(
        f"/players/{player_a.id}/attendance-summary",
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 403


def test_transfer_player_updates_team_and_creates_history(client, admin_token, db, player_a, team_b):
    resp = client.post(
        f"/players/{player_a.id}/transfer",
        json={"team_id": team_b.id},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["team_id"] == team_b.id

    from app.models.player import PlayerTeamHistory
    history = (
        db.query(PlayerTeamHistory)
        .filter(PlayerTeamHistory.player_id == player_a.id)
        .order_by(PlayerTeamHistory.id)
        .all()
    )
    assert len(history) == 2
    assert history[0].team_id == player_a.team_id  # synthesized origin row (Cadete A)
    assert history[1].team_id == team_b.id


def test_transfer_player_first_ever_preserves_origin_team_in_history(client, admin_token, player_a, team_a, team_b):
    resp = client.post(
        f"/players/{player_a.id}/transfer",
        json={"team_id": team_b.id, "date": "2026-02-01"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200

    resp = client.get(
        f"/players/{player_a.id}/team-history",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert len(body) == 2
    assert body[0]["team_name"] == "Infantil B"
    assert body[0]["end_date"] is None
    assert body[1]["team_name"] == "Cadete A"
    assert body[1]["end_date"] == "2026-02-01"


def test_transfer_player_with_explicit_date(client, admin_token, player_a, team_b):
    resp = client.post(
        f"/players/{player_a.id}/transfer",
        json={"team_id": team_b.id, "date": "2026-01-15"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200


def test_transfer_player_rejects_date_before_last_history(client, admin_token, player_a, team_b):
    client.post(
        f"/players/{player_a.id}/transfer",
        json={"team_id": team_b.id, "date": "2026-01-15"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    resp = client.post(
        f"/players/{player_a.id}/transfer",
        json={"team_id": team_b.id, "date": "2026-01-01"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 422


def test_transfer_player_rejects_inactive_team(client, admin_token, db, player_a, team_b):
    team_b.is_active = False
    db.commit()
    resp = client.post(
        f"/players/{player_a.id}/transfer",
        json={"team_id": team_b.id},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 404


def test_transfer_player_not_found(client, admin_token, team_b):
    resp = client.post(
        "/players/999999/transfer",
        json={"team_id": team_b.id},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 404


def test_coach_cannot_transfer_player_even_if_coaches_the_team(client, coach_token, coach_user, db, player_a, team_a, team_b):
    from app.models.user import User
    from app.models.team import Team as TeamModel
    coach = db.get(User, coach_user.id)
    team_obj = db.get(TeamModel, team_a.id)
    team_obj.coaches.append(coach)
    db.commit()
    resp = client.post(
        f"/players/{player_a.id}/transfer",
        json={"team_id": team_b.id},
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 403


def test_team_history_orders_most_recent_first_with_computed_end_dates(client, admin_token, db, player_a, team_a, team_b):
    from app.models.player import PlayerTeamHistory
    db.add(PlayerTeamHistory(player_id=player_a.id, team_id=team_a.id, start_date=datetime.date(2025, 9, 1)))
    db.commit()
    client.post(
        f"/players/{player_a.id}/transfer",
        json={"team_id": team_b.id, "date": "2026-02-01"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )

    resp = client.get(
        f"/players/{player_a.id}/team-history",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert len(body) == 2
    assert body[0]["team_name"] == "Infantil B"
    assert body[0]["end_date"] is None
    assert body[1]["team_name"] == "Cadete A"
    assert body[1]["end_date"] == "2026-02-01"


def test_team_history_synthesizes_entry_when_no_history_rows_exist(client, admin_token, player_a, team_a):
    resp = client.get(
        f"/players/{player_a.id}/team-history",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert len(body) == 1
    assert body[0]["team_id"] == team_a.id
    assert body[0]["team_name"] == "Cadete A"
    assert body[0]["start_date"] is None
    assert body[0]["end_date"] is None


def test_team_history_player_not_found(client, admin_token):
    resp = client.get(
        "/players/999999/team-history",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 404


def test_coach_cannot_view_team_history_of_unassigned_player(client, coach_token, player_a):
    resp = client.get(
        f"/players/{player_a.id}/team-history",
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 403


def test_list_all_players_across_teams(client, admin_token, player_a, player_b):
    resp = client.get("/players/all", headers={"Authorization": f"Bearer {admin_token}"})
    assert resp.status_code == 200
    names = {r["name"] for r in resp.json()}
    assert names == {"Ana Ruiz", "Ana López"}


def test_list_all_players_excludes_inactive_team(client, admin_token, db, player_a, player_b, team_b):
    team_b.is_active = False
    db.commit()
    resp = client.get("/players/all", headers={"Authorization": f"Bearer {admin_token}"})
    assert resp.status_code == 200
    names = {r["name"] for r in resp.json()}
    assert names == {"Ana Ruiz"}


def test_create_player_with_team_in_body(client, admin_token, team_a, db):
    resp = client.post(
        "/players",
        json={"name": "Nuevo Jugador", "number": 30, "team_id": team_a.id},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["team_id"] == team_a.id

    from app.models.player import PlayerTeamHistory
    history = db.query(PlayerTeamHistory).filter(
        PlayerTeamHistory.player_id == resp.json()["id"]
    ).all()
    assert len(history) == 1
    assert history[0].team_id == team_a.id


def test_create_player_with_team_rejects_inactive_team(client, admin_token, db, team_a):
    team_a.is_active = False
    db.commit()
    resp = client.post(
        "/players",
        json={"name": "Nuevo Jugador", "number": 30, "team_id": team_a.id},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 404


def test_coach_cannot_create_player_for_unassigned_team(client, coach_token, team_a):
    resp = client.post(
        "/players",
        json={"name": "Nuevo Jugador", "number": 30, "team_id": team_a.id},
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 403
