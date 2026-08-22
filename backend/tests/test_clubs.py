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


def test_admin_can_set_season_before_club_has_a_name(client, admin_token):
    # This is the real-world path: SeasonsPage only ever sends `active_season`,
    # never `name` — so the first save, when no club row exists yet, must not
    # crash trying to insert a club with name=None (clubs.name is NOT NULL).
    resp = client.put(
        "/clubs/me",
        json={"active_season": "2026-27"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["active_season"] == "2026-27"
    assert resp.json()["name"]


def test_coach_cannot_update_club(client, coach_token):
    resp = client.put(
        "/clubs/me",
        json={"name": "CB Ejemplo"},
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 403
