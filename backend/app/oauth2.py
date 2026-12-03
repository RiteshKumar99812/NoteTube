from jose import JWTError, jwt
from datetime import datetime, timedelta, timezone
from . import schemas, database, models
from sqlalchemy.orm import Session
from fastapi.security import OAuth2PasswordBearer
from fastapi import Depends, status, HTTPException
from .config import settings
import uuid

oauth2_scheme = OAuth2PasswordBearer(tokenUrl='login')
SECRET_KEY = settings.secret_key
ALGORITHM = settings.algorithm
ACCESS_TOKEN_EXPIRE_MINUTES = settings.access_token_expire_minutes


def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})

    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt


def verify_access_token(token: str, credentials_exception):
    try:
        decoded_token = jwt.decode(token, SECRET_KEY, algorithms=ALGORITHM)
        id: str = str(decoded_token.get("user_id"))
        token_id: str = str(decoded_token.get("token_id"))

        if not id or not token_id:
            raise credentials_exception
        token_data = schemas.TokenData(id=id, token_id=token_id)
    except JWTError:
        raise credentials_exception

    return token_data


def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(database.get_db)):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail='could not validate credentials',
        headers={'WWW-Authenticate': "Bearer"},
    )
    token_datas = verify_access_token(token, credentials_exception)

    # The token is only valid while its session is alive. A login from
    # another device revokes this session, which logs the old device out.
    session = (
        db.query(models.UserSession)
        .filter(models.UserSession.token_id == token_datas.token_id)
        .first()
    )
    if not session or session.revoked:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail='Session revoked. You were signed in from another device.',
            headers={'WWW-Authenticate': "Bearer"},
        )

    # touch last activity
    session.last_active_at = datetime.now(timezone.utc)
    db.commit()

    user = db.query(models.User).filter(models.User.id == token_datas.id).first()
    if not user:
        raise credentials_exception
    return user
