def test_login_success(client, admin_user):
    resp = client.post("/auth/login", data={"username": "admin@club.com", "password": "admin123"})
    assert resp.status_code == 200
    assert "access_token" in resp.json()


def test_login_wrong_password(client, admin_user):
    resp = client.post("/auth/login", data={"username": "admin@club.com", "password": "wrong"})
    assert resp.status_code == 401


def test_me_returns_current_user(client, admin_token):
    resp = client.get("/auth/me", headers={"Authorization": f"Bearer {admin_token}"})
    assert resp.status_code == 200
    assert resp.json()["email"] == "admin@club.com"
    assert resp.json()["role"] == "admin"


def test_create_user_requires_admin(client, coach_token):
    resp = client.post(
        "/auth/users",
        json={"email": "new@club.com", "password": "pass123", "name": "Nuevo"},
        headers={"Authorization": f"Bearer {coach_token}"},
    )
    assert resp.status_code == 403


def test_admin_can_create_user(client, admin_token):
    resp = client.post(
        "/auth/users",
        json={"email": "nuevo@club.com", "password": "pass123", "name": "Nuevo Coach"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201
    assert resp.json()["email"] == "nuevo@club.com"
