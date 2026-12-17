from conftest import DEFAULT_PASSWORD


def test_register_login_me_and_duplicate(client, make_user):
    p = make_user("patient")
    me = client.get("/auth/me", headers=p["headers"])
    assert me.status_code == 200
    body = me.json()
    assert body["email"] == p["email"]
    assert body["role"] == "patient"
    assert "hashed_password" not in body
    assert p["password"] not in me.text

    # duplicate email
    dup = client.post(
        "/auth/register",
        json={"email": p["email"], "password": DEFAULT_PASSWORD, "full_name": "Dup User", "role": "patient"},
    )
    assert dup.status_code == 409

    # wrong password
    bad = client.post("/auth/login", json={"email": p["email"], "password": "WrongPassword1!"})
    assert bad.status_code == 401
    assert "detail" in bad.json()


def test_register_validation(client):
    # public registration cannot create admin
    r = client.post(
        "/auth/register",
        json={"email": "evil@test.local", "password": DEFAULT_PASSWORD, "full_name": "Evil", "role": "admin"},
    )
    assert r.status_code == 422

    # short password rejected
    r = client.post(
        "/auth/register",
        json={"email": "short@test.local", "password": "short", "full_name": "Short", "role": "patient"},
    )
    assert r.status_code == 422

    # invalid email rejected
    r = client.post(
        "/auth/register",
        json={"email": "not-an-email", "password": DEFAULT_PASSWORD, "full_name": "Bad Email", "role": "patient"},
    )
    assert r.status_code == 422


def test_refresh_rotation_and_logout_invalidation(client, make_user):
    p = make_user("patient")
    old_access = p["token"]
    old_refresh = p["refresh_token"]

    r = client.post("/auth/refresh", json={"refresh_token": old_refresh})
    assert r.status_code == 200, r.text
    new_tokens = r.json()
    assert new_tokens["access_token"] != old_access
    assert new_tokens["refresh_token"] != old_refresh

    # refresh token reuse is rejected (rotation)
    reuse = client.post("/auth/refresh", json={"refresh_token": old_refresh})
    assert reuse.status_code == 401

    # logout with new access token and new refresh token
    new_access = new_tokens["access_token"]
    r = client.post(
        "/auth/logout",
        headers={"Authorization": f"Bearer {new_access}"},
        json={"refresh_token": new_tokens["refresh_token"]},
    )
    assert r.status_code == 200

    # access token is now denied
    me = client.get("/auth/me", headers={"Authorization": f"Bearer {new_access}"})
    assert me.status_code == 401

    # refresh token is revoked
    r = client.post("/auth/refresh", json={"refresh_token": new_tokens["refresh_token"]})
    assert r.status_code == 401


def test_unauthenticated_and_role_protection(client, make_user):
    assert client.get("/auth/me").status_code == 401
    assert client.get("/patients/me").status_code == 401
    assert client.get("/records").status_code == 401

    patient = make_user("patient")
    doctor = make_user("doctor")

    # patient cannot use doctor endpoints
    r = client.post(
        "/consents/request",
        headers=patient["headers"],
        json={"patient_id": patient["id"], "category": "general", "purpose": "treatment"},
    )
    assert r.status_code == 403
    r = client.post(
        "/emergency/request",
        headers=patient["headers"],
        json={"patient_id": patient["id"], "reason": "I am not a doctor"},
    )
    assert r.status_code == 403

    # doctor cannot use patient-only profile endpoint
    assert client.get("/patients/me", headers=doctor["headers"]).status_code == 403

    # doctor cannot upload records
    r = client.post(
        "/records/upload",
        headers=doctor["headers"],
        data={"title": "X", "category": "general"},
        files={"file": ("x.pdf", b"%PDF-1.4\n%%EOF\n", "application/pdf")},
    )
    assert r.status_code == 403
