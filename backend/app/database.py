import os
from urllib.parse import quote_plus
from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from .config import settings

# Railway and Render inject DATABASE_URL; local dev uses individual settings
database_url = os.environ.get("DATABASE_URL")
if database_url:
    # Railway uses postgres:// or postgresql:// — SQLAlchemy needs psycopg2 driver
    if database_url.startswith("postgres://"):
        database_url = database_url.replace("postgres://", "postgresql+psycopg2://", 1)
    elif database_url.startswith("postgresql://"):
        database_url = database_url.replace("postgresql://", "postgresql+psycopg2://", 1)
    SQLALCHEMY_DATABASE_URL = database_url
else:
    SQLALCHEMY_DATABASE_URL = (
        f"postgresql+psycopg2://{settings.database_username}:"
        f"{quote_plus(settings.database_password)}@"
        f"{settings.database_hostname}:{settings.database_port}/"
        f"{settings.database_name}"
    )

engine = create_engine(SQLALCHEMY_DATABASE_URL, echo=False)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
