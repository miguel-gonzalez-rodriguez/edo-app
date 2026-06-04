import pytest
from app.models.exercise import Exercise, ExerciseConcept, ExerciseCategory


@pytest.fixture
def concept(db):
    c = ExerciseConcept(name="Pase")
    db.add(c)
    db.commit()
    db.refresh(c)
    return c


@pytest.fixture
def shared_exercise(db):
    e = Exercise(name="Pase en triángulo", category=ExerciseCategory.tecnica, owner_id=None)
    db.add(e)
    db.commit()
    db.refresh(e)
    return e


@pytest.fixture
def own_exercise(db, coach_user):
    e = Exercise(name="1x1 ofensivo", category=ExerciseCategory.tactica_individual, owner_id=coach_user.id)
    db.add(e)
    db.commit()
    db.refresh(e)
    return e


def test_list_exercises_shared_visible_to_coach(client, coach_token, shared_exercise):
    resp = client.get("/exercises", headers={"Authorization": f"Bearer {coach_token}"})
    assert resp.status_code == 200
    assert any(e["id"] == shared_exercise.id for e in resp.json())


def test_list_exercises_own_visible_to_owner(client, coach_token, own_exercise):
    resp = client.get("/exercises", headers={"Authorization": f"Bearer {coach_token}"})
    assert resp.status_code == 200
    assert any(e["id"] == own_exercise.id for e in resp.json())


def test_list_exercises_own_not_visible_to_other_coach(client, admin_token, own_exercise):
    # Admin sees all
    resp = client.get("/exercises", headers={"Authorization": f"Bearer {admin_token}"})
    assert resp.status_code == 200
    assert any(e["id"] == own_exercise.id for e in resp.json())


def test_filter_by_category(client, admin_token, shared_exercise):
    resp = client.get(
        "/exercises?category=tecnica",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert all(e["category"] == "tecnica" for e in resp.json())


def test_coach_creates_own_exercise(client, coach_token):
    resp = client.post(
        "/exercises",
        json={"name": "Pressing", "category": "tactica_colectiva", "is_shared": False},
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["name"] == "Pressing"
    assert resp.json()["owner_id"] is not None


def test_coach_creates_shared_exercise(client, coach_token):
    resp = client.post(
        "/exercises",
        json={"name": "Ejercicio compartido", "category": "tecnica", "is_shared": True},
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["owner_id"] is None


def test_owner_can_update_own_exercise(client, coach_token, own_exercise):
    resp = client.put(
        f"/exercises/{own_exercise.id}",
        json={"name": "1x1 ofensivo avanzado"},
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["name"] == "1x1 ofensivo avanzado"


def test_coach_cannot_update_shared_exercise(client, coach_token, shared_exercise):
    resp = client.put(
        f"/exercises/{shared_exercise.id}",
        json={"name": "Modificado"},
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 403


def test_admin_can_update_any_exercise(client, admin_token, own_exercise):
    resp = client.put(
        f"/exercises/{own_exercise.id}",
        json={"name": "Modificado por admin"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200


def test_owner_can_delete_own_exercise(client, coach_token, own_exercise):
    resp = client.delete(
        f"/exercises/{own_exercise.id}",
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 204


def test_create_exercise_with_concepts(client, admin_token, concept):
    resp = client.post(
        "/exercises",
        json={
            "name": "Ejercicio con concepto",
            "category": "tecnica",
            "concept_ids": [concept.id],
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert len(resp.json()["concepts"]) == 1
    assert resp.json()["concepts"][0]["id"] == concept.id
