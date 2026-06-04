import pytest
from app.models.exercise import ExerciseConcept


@pytest.fixture
def concept(db):
    c = ExerciseConcept(name="Pase")
    db.add(c)
    db.commit()
    db.refresh(c)
    return c


def test_list_concepts(client, admin_token, concept):
    resp = client.get("/concepts", headers={"Authorization": f"Bearer {admin_token}"})
    assert resp.status_code == 200
    assert any(c["name"] == "Pase" for c in resp.json())


def test_list_concepts_requires_auth(client):
    resp = client.get("/concepts")
    assert resp.status_code == 401


def test_admin_can_create_concept(client, admin_token):
    resp = client.post(
        "/concepts",
        json={"name": "Bote"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["name"] == "Bote"


def test_coach_cannot_create_concept(client, coach_token):
    resp = client.post(
        "/concepts",
        json={"name": "Contraataque"},
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 403


def test_admin_can_delete_concept(client, admin_token, concept):
    resp = client.delete(
        f"/concepts/{concept.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 204


def test_coach_cannot_delete_concept(client, coach_token, concept):
    resp = client.delete(
        f"/concepts/{concept.id}",
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 403


def test_duplicate_concept_name_fails(client, admin_token, concept):
    resp = client.post(
        "/concepts",
        json={"name": "Pase"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 400
