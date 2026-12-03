# NoteTube Backend - FastAPI + PostgreSQL

This is the backend service for NoteTube, handling user authentication, video transcript fetching, LLM-powered note generation, and database storage.

## Tech Stack

- **Framework**: FastAPI
- **Database**: PostgreSQL
- **ORM**: SQLAlchemy
- **Migrations**: Alembic
- **Auth**: JWT (via python-jose)
- **Password Hashing**: passlib + bcrypt
- **LLM**: Google Gemini API
- **Transcript**: youtube-transcript-api

---

## Setup

### 1. Install PostgreSQL

Download and install PostgreSQL from https://www.postgresql.org/download/

Create a database named `NoteTube`:

```sql
CREATE DATABASE NoteTube;
```

### 2. Create Virtual Environment

```bash
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1  # Windows
source venv/bin/activate      # Mac/Linux
```

### 3. Install Dependencies

```bash
pip install -r requirements.txt
```

### 4. Configure Environment Variables

Create a `.env` file in the `backend/` folder (or update the existing one):

```env
DATABASE_HOSTNAME=localhost
DATABASE_PORT=5432
DATABASE_PASSWORD=your_postgres_password
DATABASE_NAME=NoteTube
DATABASE_USERNAME=postgres

SECRET_KEY=your_secret_key_here
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=120

GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-1.5-flash
```

**Get a Gemini API Key**:
1. Go to https://aistudio.google.com/apikey
2. Create a new API key
3. Paste it in the `.env` file

### 5. Run Database Migrations

```bash
alembic upgrade head
```

This will create the following tables:
- `users` (id, email, password, name, phone_number, created_at)
- `videos` (id, youtube_id, title, created_at)
- `notes` (id, video_id, content (JSONB), created_at)
- `alembic_version` (migration tracking)

### 6. Start the Backend

```bash
uvicorn app.main:app --reload --port 8000
```

The backend will be running at **http://localhost:8000**

---

## API Endpoints

### Authentication

**POST /users/**
- Create a new user account
- Body: `{ "name": "John Doe", "email": "john@example.com", "password": "secret123" }`
- Returns: `{ "id": 1, "email": "john@example.com", "name": "John Doe" }`

**POST /login**
- Login with email and password
- Body (form-urlencoded): `username=john@example.com&password=secret123`
- Returns: `{ "access_token": "...", "token_type": "bearer", "user_name": "John Doe", "user_email": "john@example.com" }`

**GET /users/me/profile** (Protected)
- Get current logged-in user profile
- Header: `Authorization: Bearer <token>`
- Returns: User object

### Notes Generation

**POST /api/generate-notes**
- Generate notes from a YouTube video
- Body: `{ "video_id": "dQw4w9WgXcQ" }`
- Returns: Full `VideoNotes` object with title, TL;DR, key concepts, glossary, quiz questions

---

## Database Schema

### users
```sql
id              INTEGER PRIMARY KEY
email           VARCHAR UNIQUE NOT NULL
password        VARCHAR NOT NULL
name            VARCHAR
phone_number    VARCHAR
created_at      TIMESTAMP DEFAULT NOW()
```

### videos
```sql
id              INTEGER PRIMARY KEY
youtube_id      VARCHAR UNIQUE NOT NULL (indexed)
title           VARCHAR NOT NULL
created_at      TIMESTAMP DEFAULT NOW()
```

### notes
```sql
id              INTEGER PRIMARY KEY
video_id        INTEGER UNIQUE REFERENCES videos(id) ON DELETE CASCADE
content         JSONB NOT NULL
created_at      TIMESTAMP DEFAULT NOW()
```

---

## How Note Generation Works

1. **Client Request**: Frontend sends `{ "video_id": "xyz123" }` to `/api/generate-notes`
2. **Cache Check**: Backend checks if notes already exist for this video in the database
3. **Transcript Fetch**: If not cached, fetch transcript using `youtube-transcript-api`
4. **LLM Processing**: Send transcript to Gemini with structured JSON schema
5. **Validation**: Parse and validate response with Pydantic
6. **Storage**: Save video and notes to PostgreSQL as JSONB
7. **Response**: Return structured notes to frontend

---

## Security

- Passwords are hashed using **bcrypt** before storage
- JWT tokens expire after **120 minutes** (configurable)
- CORS is enabled for `localhost:5173` (frontend)
- Database credentials stored in `.env` (never committed to git)

---

## Development

**Run migrations after model changes:**

```bash
alembic revision --autogenerate -m "description"
alembic upgrade head
```

**Check migration status:**

```bash
alembic current
alembic history
```

**Downgrade migration:**

```bash
alembic downgrade -1
```

---

## Troubleshooting

### "Could not connect to database"
- Ensure PostgreSQL is running
- Check `.env` credentials
- Test connection: `psql -U postgres -d NoteTube`

### "Invalid Gemini API Key"
- Get a new key from https://aistudio.google.com/apikey
- Ensure the model is `gemini-1.5-flash` (not `gemini-3.5-flash`)

### "Transcript not available"
- Video must have English or Hindi captions enabled
- Private/age-restricted videos won't work
- Some videos block transcript access

---

## Production Deployment

For production:
1. Set `ACCESS_TOKEN_EXPIRE_MINUTES=60` for shorter sessions
2. Use a strong `SECRET_KEY` (generate with `openssl rand -hex 32`)
3. Disable SQLAlchemy `echo=True` in `database.py`
4. Use environment-specific database (not localhost)
5. Enable HTTPS and restrict CORS origins
6. Use Gunicorn + Uvicorn workers: `gunicorn app.main:app -w 4 -k uvicorn.workers.UvicornWorker`

---

## License

Part of the NoteTube project. See main repository README.
