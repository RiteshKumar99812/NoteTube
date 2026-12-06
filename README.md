# NoteTube

I watch a lot of lectures on YouTube and I'm really bad at taking notes while watching. I'd pause every two minutes, write half a sentence, lose track of where I was, and end up rewatching the whole thing. So I built this.

You paste a YouTube link and it gives you study notes: a short summary, the main concepts (each with a timestamp that opens the video at that exact second), a small glossary, and some questions to test yourself with. You can also chat with the lecture and ask it things.

![screenshot](image.png)

## What it does

- Takes any YouTube link: normal links, youtu.be, shorts, embeds, or just the 11 character video ID
- Shows you the thumbnail first so you know it picked the right video
- Generates the notes: TL;DR, key concepts, glossary, revision questions (try answering first, then reveal)
- Long videos work too. The transcript gets split into chunks, each chunk is summarised separately, and then everything is merged into one set of notes
- Shows real progress while it works (fetching transcript, segment 3 of 8, merging...) instead of a spinner
- You can pick a time range if you only care about part of a video
- Chat panel: ask questions about the lecture and the answer streams back
- Restyle the notes: Cornell, executive brief, exam prep, mind map, or "explain it simply"
- Export as Markdown or PDF
- Notes are saved, so opening the same video again is instant

There's also a proper account system, because I wanted to learn how that part works: email OTP verification, password reset, sessions you can revoke, an email alert when someone signs in from a new device, and a captcha after a few failed logins.

## Stack

- Frontend: React, TypeScript, Tailwind, Vite
- Backend: FastAPI, SQLAlchemy, PostgreSQL, Alembic for migrations
- LLM: Groq (`openai/gpt-oss-120b`) for notes and chat
- Embeddings: Gemini, used to find the right parts of the transcript when you ask a question
- Transcripts: `youtube-transcript-api`, with Supadata as a fallback
- Emails: Resend, or plain SMTP if that's not set up

## Running it locally

You need Node 20+, Python, and PostgreSQL.

**Backend**

```
cd backend
python -m venv venv
source venv/bin/activate        # on Windows: .\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Create a database called `NoteTube` in Postgres, then copy `.env.example` to `.env` and fill it in. The ones you really need are the database details, `SECRET_KEY`, and `GROQ_API_KEY`. Everything else (Gemini, email, Supadata, reCAPTCHA) is optional, but some features won't work without it.

```
alembic upgrade head
uvicorn app.main:app --reload --port 8001
```

**Frontend**

From the project root:

```
npm install
npm run dev
```

Open http://localhost:5173. If your backend isn't on port 8001, make a `.env` file in the root with `VITE_API_URL=http://localhost:YOUR_PORT`.

## How the notes get made

1. The video ID comes in and I check the database. If notes already exist, I just return them.
2. If not, I fetch the transcript with timestamps.
3. Short video: one LLM call. Long video: split into chunks of roughly 32k characters with a bit of overlap so ideas don't get cut in half, summarise each chunk, then merge the summaries.
4. The result is checked against a Pydantic schema, because the model sometimes returns broken JSON.
5. The transcript chunks get embedded so the chat can pull up the relevant parts later.
6. Everything is saved to Postgres.

## Things that aren't great yet

- The deployed version still has some bugs I'm working on
- YouTube blocks transcript requests from most cloud servers, so on a host you basically need the Supadata key
- Chat quality drops a lot without the Gemini key, since there's nothing to search the transcript with
- Only English and Hindi captions are supported
- Video notes are shared by video, so if someone generates notes for a clip, that's what everyone gets for that video
- No tests yet

## Ideas for later

- Better error messages
- More export options
- Keyboard shortcuts
- Tests

## Feedback

If something breaks or you have an idea, open an issue. I haven't added a license yet.
