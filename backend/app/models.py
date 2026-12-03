from sqlalchemy import Column , Integer , String , Boolean , ForeignKey , text, Float
from sqlalchemy.sql.sqltypes import TIMESTAMP
from sqlalchemy.orm import relationship
from sqlalchemy.sql.expression import text
from .database import Base

from sqlalchemy.dialects.postgresql import JSONB

class PendingSignup(Base):
  """Holds signup data until the user verifies their email OTP.
  Row is deleted and copied to users on successful verification."""
  __tablename__ = "pending_signups"

  id = Column(Integer, primary_key = True, nullable = False)
  email = Column(String, nullable = False, unique = True, index = True)
  hashed_password = Column(String, nullable = False)
  name = Column(String, nullable = True)
  phone_number = Column(String, nullable = True, unique = True, index = True)
  otp_hash = Column(String, nullable = False)
  otp_expires_at = Column(TIMESTAMP(timezone = True), nullable = False)
  otp_last_sent_at = Column(TIMESTAMP(timezone = True), nullable = False)
  created_at = Column(TIMESTAMP(timezone = True), nullable = False, server_default = text('now()'))

class User(Base):
  __tablename__ = "users"
  id = Column(Integer , primary_key = True , nullable = False )
  email = Column(String ,nullable = False ,unique = True )
  password = Column(String, nullable = False)
  name = Column(String, nullable = True)
  created_at = Column(TIMESTAMP(timezone = True) , nullable = False , server_default = text('now()'))
  phone_number = Column(String , nullable = True, unique=True, index=True)

  # email verification — account is only created after OTP confirmed
  email_verified = Column(Boolean, nullable = False, server_default = text('true'))

  # security
  failed_login_attempts = Column(Integer, nullable = False, server_default = text('0'))

  # last known location, updated at login when the browser grants permission
  last_latitude = Column(Float, nullable = True)
  last_longitude = Column(Float, nullable = True)
  last_device_name = Column(String, nullable = True)

  # password reset
  reset_otp_hash = Column(String, nullable = True)
  reset_otp_expires_at = Column(TIMESTAMP(timezone = True), nullable = True)


class UserSession(Base):
  __tablename__ = "user_sessions"

  id = Column(Integer, primary_key = True, nullable = False)
  user_id = Column(Integer, ForeignKey("users.id", ondelete = "CASCADE"), nullable = False, index = True)
  token_id = Column(String, nullable = False, unique = True, index = True)
  device_name = Column(String, nullable = True)
  user_agent = Column(String, nullable = True)
  ip_address = Column(String, nullable = True)
  latitude = Column(Float, nullable = True)
  longitude = Column(Float, nullable = True)
  created_at = Column(TIMESTAMP(timezone = True), nullable = False, server_default = text('now()'))
  last_active_at = Column(TIMESTAMP(timezone = True), nullable = False, server_default = text('now()'))
  revoked = Column(Boolean, nullable = False, server_default = text('false'))
  revoked_reason = Column(String, nullable = True)
  revoke_secret = Column(String, nullable = True, unique = True, index = True)

class Video(Base):
    __tablename__ = "videos"

    id = Column(Integer, primary_key=True, nullable=False)
    youtube_id = Column(String, unique=True, nullable=False, index=True)
    title = Column(String, nullable=False)
    created_at = Column(TIMESTAMP(timezone=True), nullable=False,
                        server_default=text("now()"))


class Note(Base):
    __tablename__ = "notes"

    id = Column(Integer, primary_key=True, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    video_id = Column(Integer, ForeignKey("videos.id", ondelete="CASCADE"),
                      nullable=False, unique=True)
    content = Column(JSONB, nullable=False)
    transcript_chunks = Column(JSONB, nullable=True)
    chunk_embeddings = Column(JSONB, nullable=True)
    created_at = Column(TIMESTAMP(timezone=True), nullable=False,
                        server_default=text("now()"))
    video = relationship("Video", backref="note", lazy="joined")