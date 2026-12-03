import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status, Request
from fastapi.responses import HTMLResponse
from sqlalchemy import or_
from sqlalchemy.orm import Session
from fastapi.security.oauth2 import OAuth2PasswordRequestForm
from pydantic import BaseModel
from slowapi import Limiter
from slowapi.util import get_remote_address

from ..database import get_db
from .. import schemas, models, utils, oauth2
from ..config import settings
from ..services.recaptcha import verify_recaptcha, recaptcha_enabled
from ..services.email import send_new_device_alert
from ..services.geocode import reverse_geocode

router = APIRouter(tags=["authentication"])
limiter = Limiter(key_func=get_remote_address)


class LoginRequest(BaseModel):
    username: str
    password: str
    device_name: str | None = None
    user_agent: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    recaptcha_token: str | None = None


def _norm_phone(p: str) -> str:
    return p.replace(" ", "").replace("-", "")


async def _do_login(
    identifier: str,
    password: str,
    db: Session,
    request: Request,
    device_name: str | None,
    user_agent: str | None,
    latitude: float | None,
    longitude: float | None,
) -> dict:
    identifier = identifier.strip()
    phone_query = _norm_phone(identifier) if identifier.lstrip("+").isdigit() else None
    filters = [models.User.email == identifier]
    if phone_query:
        filters.append(models.User.phone_number == phone_query)

    user = db.query(models.User).filter(or_(*filters)).first()

    if not user or not utils.verify_password(password, user.password):
        if user:
            user.failed_login_attempts = (user.failed_login_attempts or 0) + 1
            db.commit()
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid credentials.")

    if not user.email_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Please verify your email before signing in.",
            headers={"X-Requires-Verification": "true"},
        )

    user.failed_login_attempts = 0

    # Check if there were existing active sessions (new-device scenario)
    had_existing_session = db.query(models.UserSession).filter(
        models.UserSession.user_id == user.id,
        models.UserSession.revoked == False,  # noqa: E712
    ).first() is not None

    # Revoke all existing sessions
    db.query(models.UserSession).filter(
        models.UserSession.user_id == user.id,
        models.UserSession.revoked == False,  # noqa: E712
    ).update(
        {"revoked": True, "revoked_reason": "signed_in_elsewhere"},
        synchronize_session=False,
    )

    ip = request.headers.get("X-Forwarded-For", request.client.host if request.client else "Unknown")

    if device_name:
        user.last_device_name = device_name
    if latitude is not None:
        user.last_latitude = latitude
    if longitude is not None:
        user.last_longitude = longitude

    # Reverse geocode for the alert email
    location_str = "Unknown location"
    if latitude is not None and longitude is not None:
        location_str = await reverse_geocode(latitude, longitude)

    token_id = str(uuid.uuid4())
    revoke_secret = str(uuid.uuid4())

    session = models.UserSession(
        user_id=user.id,
        token_id=token_id,
        device_name=device_name or user_agent or "Unknown device",
        user_agent=user_agent or request.headers.get("User-Agent"),
        ip_address=ip,
        latitude=latitude,
        longitude=longitude,
        revoke_secret=revoke_secret,
    )
    db.add(session)
    db.commit()
    db.refresh(session)

    # Send new-device security alert email (async, don't block login)
    if had_existing_session:
        try:
            revoke_url = f"{settings.FRONTEND_URL}/revoke-session?secret={revoke_secret}"
            send_new_device_alert(
                to_email=user.email,
                user_name=user.name or user.email.split("@")[0],
                device_name=device_name or user_agent or "Unknown device",
                location=location_str,
                ip_address=ip,
                revoke_url=revoke_url,
            )
        except Exception:
            pass  # Never block login over an alert email failure

    access_token = oauth2.create_access_token(
        data={"user_id": user.id, "token_id": token_id}
    )

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user_name": user.name or user.email.split("@")[0],
        "user_email": user.email,
        "user_phone": user.phone_number,
        "requires_captcha": False,
    }


# ---------------------------------------------------------------------------
# OAuth2 form endpoint (Swagger / simple clients)
# ---------------------------------------------------------------------------

@router.post("/login", response_model=schemas.Token)
@limiter.limit("10/minute")
async def login_form(
    request: Request,
    user_credentials: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    user = db.query(models.User).filter(
        or_(
            models.User.email == user_credentials.username.strip(),
            models.User.phone_number == _norm_phone(user_credentials.username.strip()),
        )
    ).first()

    if recaptcha_enabled() and user and (user.failed_login_attempts or 0) >= settings.RECAPTCHA_REQUIRED_AFTER_FAILED:
        raise HTTPException(
            status_code=status.HTTP_428_PRECONDITION_REQUIRED,
            detail="Too many failed attempts. Please complete the CAPTCHA via the app.",
            headers={"X-Requires-Captcha": "true"},
        )

    return await _do_login(
        identifier=user_credentials.username,
        password=user_credentials.password,
        db=db, request=request,
        device_name=None,
        user_agent=request.headers.get("User-Agent"),
        latitude=None, longitude=None,
    )


# ---------------------------------------------------------------------------
# Rich JSON endpoint (React frontend)
# ---------------------------------------------------------------------------

@router.post("/login/client", response_model=schemas.Token)
@limiter.limit("10/minute")
async def login_client(
    request: Request,
    body: LoginRequest,
    db: Session = Depends(get_db),
):
    identifier = body.username.strip()
    phone_query = _norm_phone(identifier) if identifier.lstrip("+").isdigit() else None
    filters = [models.User.email == identifier]
    if phone_query:
        filters.append(models.User.phone_number == phone_query)
    user = db.query(models.User).filter(or_(*filters)).first()

    if recaptcha_enabled() and user and (user.failed_login_attempts or 0) >= settings.RECAPTCHA_REQUIRED_AFTER_FAILED:
        ok = await verify_recaptcha(body.recaptcha_token)
        if not ok:
            raise HTTPException(
                status_code=status.HTTP_428_PRECONDITION_REQUIRED,
                detail="CAPTCHA verification failed. Please try again.",
                headers={"X-Requires-Captcha": "true"},
            )

    return await _do_login(
        identifier=body.username,
        password=body.password,
        db=db, request=request,
        device_name=body.device_name,
        user_agent=body.user_agent or request.headers.get("User-Agent"),
        latitude=body.latitude,
        longitude=body.longitude,
    )


# ---------------------------------------------------------------------------
# "Wasn't me" revoke endpoint — linked from the security alert email
# ---------------------------------------------------------------------------

@router.get("/revoke-session")
def revoke_session_by_secret(secret: str, db: Session = Depends(get_db)):
    session = db.query(models.UserSession).filter(
        models.UserSession.revoke_secret == secret
    ).first()

    if not session:
        return HTMLResponse(content=_revoke_html("Invalid or already used link.", success=False))

    if session.revoked:
        return HTMLResponse(content=_revoke_html("This session was already signed out.", success=True))

    session.revoked = True
    session.revoked_reason = "owner_revoked"
    db.commit()

    return HTMLResponse(content=_revoke_html(
        "Done. That session has been signed out. If you don't recognise this activity, change your password.",
        success=True,
    ))


def _revoke_html(message: str, success: bool) -> str:
    color = "#16a34a" if success else "#dc2626"
    icon = "✓" if success else "✗"
    return f"""<!DOCTYPE html>
<html><head><title>NoteTube — Session Revoked</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{{font-family:Arial,sans-serif;background:#f9fafb;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}}
.card{{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:40px 32px;max-width:420px;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,.1)}}
.icon{{font-size:48px;color:{color};margin-bottom:16px}}
h2{{color:#111;margin:0 0 8px;font-size:22px}}
p{{color:#6b7280;font-size:14px;margin:0 0 24px}}
a{{display:inline-block;background:#111;color:#fff;padding:10px 24px;border-radius:8px;text-decoration:none;font-size:14px;font-weight:600}}</style>
</head><body><div class="card">
<div class="icon">{icon}</div>
<h2>NoteTube Security</h2>
<p>{message}</p>
<a href="{settings.FRONTEND_URL}">Back to NoteTube</a>
</div></body></html>"""
