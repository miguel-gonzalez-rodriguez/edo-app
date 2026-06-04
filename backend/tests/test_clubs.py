def test_get_club_unauthenticated(client):
    resp = client.get("/clubs/me")
    assert resp.status_code == 401


def test_get_club_returns_none_when_empty(client, admin_token):
    resp = client.get("/clubs/me", headers={"Authorization": f"Bearer {admin_token}"})
    assert resp.status_code == 200
    assert resp.json() is None


def test_admin_can_update_club(client, admin_token):
    resp = client.put(
        "/clubs/me",
        json={"name": "CB Ejemplo", "active_season": "2024-25"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["name"] == "CB Ejemplo"
    assert resp.json()["active_season"] == "2024-25"


def test_coach_cannot_update_club(client, coach_token):
    resp = client.put(
        "/clubs/me",
        json={"name": "CB Ejemplo"},
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 403
