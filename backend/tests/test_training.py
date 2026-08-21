import datetime
import pytest
from app.models.team import Team, TeamGender
from app.models.player import Player
from app.models.exercise import Exercise, ExerciseCategory
from app.models.training import TrainingSession


@pytest.fixture
def team(db):
    t = Team(name="Cadete Masc", category="cadete", gender=TeamGender.masculino, season="2024-25")
    db.add(t)
    db.commit()
    db.refresh(t)
    return t


@pytest.fixture
def players(db, team):
    p1 = Player(name="Jugador 1", number=4, team_id=team.id)
    p2 = Player(name="Jugador 2", number=7, team_id=team.id)
    db.add_all([p1, p2])
    db.commit()
    db.refresh(p1)
    db.refresh(p2)
    return [p1, p2]


@pytest.fixture
def exercise(db):
    e = Exercise(name="Pase en triángulo", category=ExerciseCategory.tecnica, owner_id=None)
    db.add(e)
    db.commit()
    db.refresh(e)
    return e


@pytest.fixture
def session(db, team):
    s = TrainingSession(
        team_id=team.id,
        date=datetime.date(2024, 10, 15),
        duration_min=90,
        objectives="Mejorar el pase",
    )
    db.add(s)
    db.commit()
    db.refresh(s)
    return s


def test_list_sessions_for_team(client, admin_token, session, team):
    resp = client.get(
        f"/teams/{team.id}/sessions",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert len(resp.json()) == 1
    assert resp.json()[0]["objectives"] == "Mejorar el pase"


def test_create_session(client, admin_token, team):
    resp = client.post(
        f"/teams/{team.id}/sessions",
        json={"date": "2024-11-01", "duration_min": 60, "objectives": "Defensa"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["date"] == "2024-11-01"
    assert resp.json()["duration_min"] == 60


def test_get_session_detail(client, admin_token, session, team):
    resp = client.get(
        f"/teams/{team.id}/sessions/{session.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["id"] == session.id


def test_update_session(client, admin_token, session, team):
    resp = client.put(
        f"/teams/{team.id}/sessions/{session.id}",
        json={"objectives": "Actualizado"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["objectives"] == "Actualizado"


def test_delete_session(client, admin_token, session, team, db):
    session_id = session.id
    resp = client.delete(
        f"/teams/{team.id}/sessions/{session_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 204
    db.expire_all()
    assert db.get(TrainingSession, session_id) is None


def test_add_exercise_to_session(client, admin_token, session, team, exercise):
    resp = client.post(
        f"/teams/{team.id}/sessions/{session.id}/exercises",
        json={"exercise_id": exercise.id},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert len(resp.json()["exercises"]) == 1
    assert resp.json()["exercises"][0]["exercise"]["id"] == exercise.id


def test_remove_exercise_from_session(client, admin_token, session, team, exercise, db):
    from app.models.training import SessionExercise
    se = SessionExercise(session_id=session.id, exercise_id=exercise.id, order=0)
    db.add(se)
    db.commit()
    db.refresh(se)
    resp = client.delete(
        f"/teams/{team.id}/sessions/{session.id}/exercises/{se.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert len(resp.json()["exercises"]) == 0


def test_get_attendance_creates_records(client, admin_token, session, team, players):
    resp = client.get(
        f"/teams/{team.id}/sessions/{session.id}/attendance",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert len(resp.json()) == len(players)
    assert all(not r["present"] for r in resp.json())


def test_save_attendance(client, admin_token, session, team, players):
    records = [{"player_id": p.id, "present": True} for p in players]
    resp = client.put(
        f"/teams/{team.id}/sessions/{session.id}/attendance",
        json={"records": records},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert all(r["present"] for r in resp.json())


def test_coach_cannot_access_unassigned_team_sessions(client, coach_token, team):
    resp = client.get(
        f"/teams/{team.id}/sessions",
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 403


def test_attendance_includes_player_name_number_and_team(client, admin_token, session, team, players):
    resp = client.get(
        f"/teams/{team.id}/sessions/{session.id}/attendance",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    body = resp.json()
    by_id = {r["player_id"]: r for r in body}
    assert by_id[players[0].id]["player_name"] == "Jugador 1"
    assert by_id[players[0].id]["player_number"] == 4
    assert by_id[players[0].id]["player_team_id"] == team.id
    assert by_id[players[1].id]["player_name"] == "Jugador 2"


@pytest.fixture
def other_team(db):
    t = Team(name="Infantil 2012", category="infantil", gender=TeamGender.masculino, season="2024-25")
    db.add(t)
    db.commit()
    db.refresh(t)
    return t


@pytest.fixture
def guest_player(db, other_team):
    p = Player(name="Invitado", number=99, team_id=other_team.id)
    db.add(p)
    db.commit()
    db.refresh(p)
    return p


def test_add_guest_attendance(client, admin_token, session, team, guest_player):
    resp = client.post(
        f"/teams/{team.id}/sessions/{session.id}/attendance/{guest_player.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    guest_record = next(r for r in resp.json() if r["player_id"] == guest_player.id)
    assert guest_record["present"] is False
    assert guest_record["player_team_id"] == guest_player.team_id
    assert guest_record["player_team_id"] != team.id


def test_add_guest_attendance_is_idempotent(client, admin_token, session, team, guest_player):
    client.post(
        f"/teams/{team.id}/sessions/{session.id}/attendance/{guest_player.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    resp = client.post(
        f"/teams/{team.id}/sessions/{session.id}/attendance/{guest_player.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    guest_records = [r for r in resp.json() if r["player_id"] == guest_player.id]
    assert len(guest_records) == 1


def test_add_guest_attendance_player_not_found(client, admin_token, session, team):
    resp = client.post(
        f"/teams/{team.id}/sessions/{session.id}/attendance/999999",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 404


def test_remove_guest_attendance(client, admin_token, session, team, guest_player, db):
    from app.models.training import PlayerTrainingAttendance
    client.post(
        f"/teams/{team.id}/sessions/{session.id}/attendance/{guest_player.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    resp = client.delete(
        f"/teams/{team.id}/sessions/{session.id}/attendance/{guest_player.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 204
    db.expire_all()
    remaining = (
        db.query(PlayerTrainingAttendance)
        .filter(
            PlayerTrainingAttendance.session_id == session.id,
            PlayerTrainingAttendance.player_id == guest_player.id,
        )
        .all()
    )
    assert remaining == []


def test_remove_attendance_not_found(client, admin_token, session, team):
    resp = client.delete(
        f"/teams/{team.id}/sessions/{session.id}/attendance/999999",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 404


def test_coach_cannot_add_guest_to_unassigned_team_session(client, coach_token, session, team, guest_player):
    resp = client.post(
        f"/teams/{team.id}/sessions/{session.id}/attendance/{guest_player.id}",
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 403
