import hashlib
import hashlib
import random
import string
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import status, HTTPException, Depends, APIRouter, Request
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from jose import jwt
from slowapi import Limiter
from slowapi.util import get_remote_address

from .. import models, schemas, utils, oauth2
from ..database import get_db
from ..config import settings
from ..services.email import send_otp_email

router = APIRouter(prefix="/users", tags=["Users"])
limiter = Limiter(key_func=get_remote_address)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _norm_phone(phone: str) -> str:
    return phone.replace(" ", "").replace("-", "")


def _make_otp() -> str:
    return "".join(random.choices(string.digits, k=6))


def _hash_otp(otp: str) -> str:
    return hashlib.sha256(otp.encode()).hexdigest()


# ---------------------------------------------------------------------------
# 1. Register — saves ONLY to pending_signups, emails OTP
# ---------------------------------------------------------------------------

@router.post("/", status_code=status.HTTP_201_CREATED)
@limiter.limit("5/minute")
def create_user(request: Request, user: schemas.UserCreate, db: Session = Depends(get_db)):
    phone = _norm_phone(user.phone_number)

    # Check real users table
    if db.query(models.User).filter(models.User.email == user.email).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT,
                            detail="An account with this email already exists.")
    if db.query(models.User).filter(models.User.phone_number == phone).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT,
                            detail="An account with this phone number already exists.")

    otp = _make_otp()
    now = datetime.now(timezone.utc)

    # Upsert into pending_signups (replace if already pending)
    pending = db.query(models.PendingSignup).filter(
        models.PendingSignup.email == user.email
    ).first()

    if pending:
        # Resend: update OTP and credentials
        pending.hashed_password = utils.Hash(user.password)
        pending.name = user.name
        pending.phone_number = phone
        pending.otp_hash = _hash_otp(otp)
        pending.otp_expires_at = now + timedelta(minutes=settings.OTP_EXPIRE_MINUTES)
        pending.otp_last_sent_at = now
    else:
        # Check pending table for duplicate phone too
        if db.query(models.PendingSignup).filter(
            models.PendingSignup.phone_number == phone
        ).first():
            raise HTTPException(status_code=status.HTTP_409_CONFLICT,
                                detail="An account with this phone number already exists.")

        pending = models.PendingSignup(
            email=user.email,
            hashed_password=utils.Hash(user.password),
            name=user.name,
            phone_number=phone,
            otp_hash=_hash_otp(otp),
            otp_expires_at=now + timedelta(minutes=settings.OTP_EXPIRE_MINUTES),
            otp_last_sent_at=now,
        )
        db.add(pending)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT,
                            detail="An account with this email or phone number already exists.")

    send_otp_email(user.email, otp)
    return {"message": "Verification code sent to your email.", "email": user.email}


# ---------------------------------------------------------------------------
# 2. Resend OTP
# ---------------------------------------------------------------------------

@router.post("/resend-otp", status_code=status.HTTP_200_OK)
def resend_otp(req: schemas.OtpRequest, db: Session = Depends(get_db)):
    pending = db.query(models.PendingSignup).filter(
        models.PendingSignup.email == req.email
    ).first()

    if not pending:
        # Also handle verified users who somehow land here
        return {"message": "If that email is pending verification, a code has been sent."}

    now = datetime.now(timezone.utc)
    last = pending.otp_last_sent_at
    if last:
        if last.tzinfo is None:
            last = last.replace(tzinfo=timezone.utc)
        elapsed = (now - last).total_seconds()
        if elapsed < settings.OTP_RESEND_SECONDS:
            wait = int(settings.OTP_RESEND_SECONDS - elapsed)
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Please wait {wait}s before requesting a new code.",
            )

    otp = _make_otp()
    pending.otp_hash = _hash_otp(otp)
    pending.otp_expires_at = now + timedelta(minutes=settings.OTP_EXPIRE_MINUTES)
    pending.otp_last_sent_at = now
    db.commit()

    send_otp_email(pending.email, otp)
    return {"message": "If that email is pending verification, a code has been sent."}


# ---------------------------------------------------------------------------
# 3. Verify OTP → create real user account
# ---------------------------------------------------------------------------

@router.post("/verify-email", status_code=status.HTTP_200_OK)
def verify_email(req: schemas.OtpVerify, db: Session = Depends(get_db)):
    pending = db.query(models.PendingSignup).filter(
        models.PendingSignup.email == req.email
    ).first()

    if not pending:
        # Already verified?
        if db.query(models.User).filter(models.User.email == req.email).first():
            return {"message": "Email already verified. Please sign in."}
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND,
                            detail="No pending signup for this email. Please sign up first.")

    exp = pending.otp_expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if datetime.now(timezone.utc) > exp:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST,
                            detail="Code has expired. Please request a new one.")

    if _hash_otp(req.code) != pending.otp_hash:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST,
                            detail="Invalid code. Please try again.")

    # Move from pending to real users
    # Double-check uniqueness one more time (edge case: parallel signups)
    if db.query(models.User).filter(models.User.email == pending.email).first():
        db.delete(pending)
        db.commit()
        return {"message": "Email already verified. Please sign in."}

    new_user = models.User(
        email=pending.email,
        password=pending.hashed_password,
        name=pending.name,
        phone_number=pending.phone_number,
        email_verified=True,
        failed_login_attempts=0,
    )
    db.add(new_user)
    db.delete(pending)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT,
                            detail="An account with this email or phone already exists.")

    return {"message": "Email verified successfully."}


# ---------------------------------------------------------------------------
# 4. Profile and sessions
# ---------------------------------------------------------------------------

@router.get("/{id}", response_model=schemas.UserOut)
def get_user(
    id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(oauth2.get_current_user),
):
    user = db.query(models.User).filter(models.User.id == id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND,
                            detail=f"User {id} not found.")
    return user


@router.get("/me/profile", response_model=schemas.UserOut)
def get_my_profile(current_user: models.User = Depends(oauth2.get_current_user)):
    return current_user


@router.get("/me/sessions")
def get_my_sessions(
    request: Request,
    current_user: models.User = Depends(oauth2.get_current_user),
    db: Session = Depends(get_db),
):
    auth = request.headers.get("Authorization", "")
    current_token_id = None
    if auth.startswith("Bearer "):
        try:
            decoded = jwt.decode(
                auth.removeprefix("Bearer "),
                settings.secret_key,
                algorithms=[settings.algorithm],
            )
            current_token_id = decoded.get("token_id")
        except Exception:
            pass

    sessions = (
        db.query(models.UserSession)
        .filter(models.UserSession.user_id == current_user.id)
        .order_by(models.UserSession.created_at.desc())
        .limit(10)
        .all()
    )
    return [
        {
            "id": s.id,
            "device_name": s.device_name,
            "ip_address": s.ip_address,
            "latitude": s.latitude,
            "longitude": s.longitude,
            "created_at": s.created_at.isoformat() if s.created_at else None,
            "revoked": s.revoked,
            "is_current": s.token_id == current_token_id and not s.revoked,
        }
        for s in sessions
    ]


# ---------------------------------------------------------------------------
# Password reset
# ---------------------------------------------------------------------------

@router.post("/forgot-password", status_code=status.HTTP_200_OK)
@limiter.limit("3/minute")
def forgot_password(request: Request, req: schemas.ForgotPasswordRequest, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.email == req.email).first()
    # Always return same response to prevent email enumeration
    if not user:
        return {"message": "If that email exists, a reset code has been sent."}

    otp = _make_otp()
    now = datetime.now(timezone.utc)
    user.reset_otp_hash = _hash_otp(otp)
    user.reset_otp_expires_at = now + timedelta(minutes=settings.OTP_EXPIRE_MINUTES)
    db.commit()

    send_otp_email(user.email, otp)
    return {"message": "If that email exists, a reset code has been sent."}


@router.post("/reset-password", status_code=status.HTTP_200_OK)
def reset_password(req: schemas.ResetPasswordRequest, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.email == req.email).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND,
                            detail="User not found.")

    if not user.reset_otp_hash or not user.reset_otp_expires_at:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST,
                            detail="No reset code on record. Please request a new one.")

    exp = user.reset_otp_expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if datetime.now(timezone.utc) > exp:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST,
                            detail="Reset code has expired. Please request a new one.")

    if _hash_otp(req.code) != user.reset_otp_hash:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST,
                            detail="Invalid code. Please try again.")

    user.password = utils.Hash(req.new_password)
    user.reset_otp_hash = None
    user.reset_otp_expires_at = None
    # Revoke all sessions so old devices are logged out
    db.query(models.UserSession).filter(
        models.UserSession.user_id == user.id,
    ).update({"revoked": True, "revoked_reason": "password_reset"}, synchronize_session=False)
    db.commit()
    return {"message": "Password updated. Please sign in with your new password."}


# ---------------------------------------------------------------------------
# Server-side note history
# ---------------------------------------------------------------------------

@router.get("/me/notes")
def get_my_notes(
    page: int = 1,
    limit: int = 20,
    current_user: models.User = Depends(oauth2.get_current_user),
    db: Session = Depends(get_db),
):
    offset = (page - 1) * limit
    notes = (
        db.query(models.Note)
        .join(models.Video, models.Note.video_id == models.Video.id)
        .filter(models.Note.user_id == current_user.id)
        .order_by(models.Note.created_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return [
        {
            "note_id": n.id,
            "video_id": n.video.youtube_id if n.video else None,
            "title": n.content.get("title", "Untitled"),
            "duration_seconds": n.content.get("duration_seconds"),
            "created_at": n.created_at.isoformat() if n.created_at else None,
        }
        for n in notes
    ]


@router.delete("/me/notes/{note_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_my_note(
    note_id: int,
    current_user: models.User = Depends(oauth2.get_current_user),
    db: Session = Depends(get_db),
):
    note = db.query(models.Note).filter(models.Note.id == note_id).first()
    if not note:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Note not found.")
    if note.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not your note.")
    db.delete(note)
    db.commit()
