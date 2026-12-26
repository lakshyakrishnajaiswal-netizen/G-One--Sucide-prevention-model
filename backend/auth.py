"""Passwords, login tokens and the two roles."""
import hashlib
import secrets
import time

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

import database

SESSION_SECONDS = 8 * 60 * 60
ROUNDS = 600_000
bearer = HTTPBearer(auto_error=False)


def hash_password(password: str, salt: str | None = None) -> str:
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(errors="replace"), bytes.fromhex(salt), ROUNDS)
    return f"{salt}${digest.hex()}"


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def start_session(user) -> dict:
    token = secrets.token_urlsafe(32)
    with database.connect() as conn:
        conn.execute("INSERT INTO sessions VALUES (?, ?, ?)",
                     (_token_hash(token), user["id"], int(time.time()) + SESSION_SECONDS))
    return {"token": token, "role": user["role"], "name": user["name"], "patient_id": user["patient_id"]}


def login(email: str, password: str) -> dict:
    with database.connect() as conn:
        user = conn.execute("SELECT * FROM users WHERE email = ?", (email.strip().lower(),)).fetchone()
    # seeded demo patients have no password, so they cannot log in
    if user and user["password_hash"]:
        salt = user["password_hash"].split("$")[0]
        if secrets.compare_digest(hash_password(password, salt), user["password_hash"]):
            return start_session(user)
    time.sleep(1)  # slows down password guessing
    raise HTTPException(401, "Wrong email or password")


def current_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)):
    user = None
    if credentials:
        with database.connect() as conn:
            user = conn.execute(
                "SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id "
                "WHERE token_hash = ? AND expires > ?",
                (_token_hash(credentials.credentials), int(time.time()))).fetchone()
    if not user:
        raise HTTPException(401, "Log in first", headers={"WWW-Authenticate": "Bearer"})
    return user


def doctor(user=Depends(current_user)):
    if user["role"] != "doctor":
        raise HTTPException(403, "Doctors only")
    return user


def patient(user=Depends(current_user)):
    if user["role"] != "patient":
        raise HTTPException(403, "Patients only")
    return user
