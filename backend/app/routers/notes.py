import re
import json
import asyncio
import concurrent.futures
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from pydantic import BaseModel
from slowapi import Limiter
from slowapi.util import get_remote_address
from jose import jwt, JWTError

from .. import schemas, models
from ..database import get_db
from ..config import settings
from ..services.youtube import get_transcript, get_video_info, TranscriptError
from ..services.llm import (
    generate_notes as make_notes,
    answer_question_streamed,
    restyle_notes,
    chunk_transcript,
    _map_chunk,
    _generate_single,
    reduce_notes,
    LLMError,
    MAX_WORKERS,
)
from ..services.embeddings import embed_texts, find_relevant_chunks

router = APIRouter(prefix="/api", tags=["Notes"])
limiter = Limiter(key_func=get_remote_address)
oauth2_scheme_optional = OAuth2PasswordBearer(tokenUrl="login", auto_error=False)

router = APIRouter(prefix="/api", tags=["Notes"])

VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")

# Videos longer than this get the time-range picker on the frontend
LONG_VIDEO_THRESHOLD_SECONDS = 3 * 3600  # 3 hours


# ---------------------------------------------------------------------------
# Video info (duration) — called before generating to decide if range picker needed
# ---------------------------------------------------------------------------

@router.get("/video-info/{video_id}")
def video_info(video_id: str):
    if not VIDEO_ID_RE.match(video_id):
        raise HTTPException(status_code=400, detail="Invalid video ID.")
    try:
        info = get_video_info(video_id)
        info["is_long"] = info["duration_seconds"] > LONG_VIDEO_THRESHOLD_SECONDS
        info["threshold_seconds"] = LONG_VIDEO_THRESHOLD_SECONDS
        return info
    except TranscriptError as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)


# ---------------------------------------------------------------------------
# Generate notes (now handles any video length via map-reduce)
# ---------------------------------------------------------------------------

def _get_optional_user_id(token: Optional[str], db: Session) -> Optional[int]:
    """Extract user_id from JWT if token is present and valid. Returns None otherwise."""
    if not token:
        return None
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[settings.algorithm])
        user_id = payload.get("user_id")
        token_id = payload.get("token_id")
        if not user_id or not token_id:
            return None
        session = db.query(models.UserSession).filter(
            models.UserSession.token_id == token_id,
            models.UserSession.revoked == False,  # noqa
        ).first()
        return int(user_id) if session else None
    except JWTError:
        return None


@router.post("/generate-notes", response_model=schemas.VideoNotes)
@limiter.limit("10/hour")
def generate_notes(
    request: Request,
    req: schemas.GenerateNotesRequest,
    db: Session = Depends(get_db),
    token: Optional[str] = Depends(oauth2_scheme_optional),
):
    if not VIDEO_ID_RE.match(req.video_id):
        raise HTTPException(status_code=400, detail="That is not a valid YouTube video ID.")

    user_id = _get_optional_user_id(token, db)

    cached = (
        db.query(models.Note)
        .join(models.Video, models.Note.video_id == models.Video.id)
        .filter(models.Video.youtube_id == req.video_id)
        .first()
    )
    if cached:
        # Attach user_id if not already set
        if cached.user_id is None and user_id:
            cached.user_id = user_id
            db.commit()
        return cached.content

    try:
        transcript, duration_seconds = get_transcript(
            req.video_id,
            start_seconds=req.start_seconds,
            end_seconds=req.end_seconds,
        )
    except TranscriptError as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)

    try:
        notes = make_notes(transcript)
    except LLMError as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)

    notes.duration_seconds = duration_seconds

    chunks = chunk_transcript(transcript)
    embeddings = embed_texts(chunks)

    try:
        video = models.Video(youtube_id=req.video_id, title=notes.title)
        db.add(video)
        db.flush()
        db.add(models.Note(
            video_id=video.id,
            user_id=user_id,
            content=notes.model_dump(),
            transcript_chunks=chunks,
            chunk_embeddings=embeddings,
        ))
        db.commit()
    except IntegrityError:
        db.rollback()

    return notes


# ---------------------------------------------------------------------------
# Generate notes — streaming progress (SSE)
# ---------------------------------------------------------------------------

def _sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


@router.post("/generate-notes/stream")
@limiter.limit("10/hour")
def generate_notes_stream(
    request: Request,
    req: schemas.GenerateNotesRequest,
    db: Session = Depends(get_db),
    token: Optional[str] = Depends(oauth2_scheme_optional),
):
    """SSE endpoint that emits real progress events while generating notes."""
    if not VIDEO_ID_RE.match(req.video_id):
        raise HTTPException(status_code=400, detail="That is not a valid YouTube video ID.")

    user_id = _get_optional_user_id(token, db)

    def stream():
        # Check cache first
        cached = (
            db.query(models.Note)
            .join(models.Video, models.Note.video_id == models.Video.id)
            .filter(models.Video.youtube_id == req.video_id)
            .first()
        )
        if cached:
            if cached.user_id is None and user_id:
                cached.user_id = user_id
                db.commit()
            yield _sse("progress", {"stage": "cached", "message": "Loading cached notes", "percent": 95})
            yield _sse("done", {"notes": cached.content})
            return

        # Stage 1 — fetch transcript
        yield _sse("progress", {"stage": "transcript", "message": "Fetching video transcript", "percent": 10})
        try:
            transcript, duration_seconds = get_transcript(
                req.video_id,
                start_seconds=req.start_seconds,
                end_seconds=req.end_seconds,
            )
        except TranscriptError as e:
            yield _sse("error", {"message": e.message})
            return

        chunks = chunk_transcript(transcript)
        total_chunks = len(chunks)
        is_long = total_chunks > 1

        if is_long:
            yield _sse("progress", {
                "stage": "chunks",
                "message": f"Long video — processing {total_chunks} segments in parallel",
                "percent": 20,
                "total_chunks": total_chunks,
            })
        else:
            yield _sse("progress", {"stage": "chunks", "message": "Analysing transcript", "percent": 20})

        # Stage 2 — map (parallel chunk processing)
        if is_long:
            segment_summaries = [None] * total_chunks
            completed = [0]

            def process_chunk(i, chunk):
                result = _map_chunk(chunk, i)
                completed[0] += 1
                pct = 20 + int((completed[0] / total_chunks) * 50)
                return i, result, pct

            with concurrent.futures.ThreadPoolExecutor(max_workers=MAX_WORKERS) as pool:
                futures = {pool.submit(process_chunk, i, c): i for i, c in enumerate(chunks)}
                for future in concurrent.futures.as_completed(futures):
                    i, result, pct = future.result()
                    segment_summaries[i] = result
                    yield _sse("progress", {
                        "stage": "map",
                        "message": f"Processed segment {completed[0]}/{total_chunks}",
                        "percent": pct,
                        "chunk_index": i,
                        "total_chunks": total_chunks,
                    })

            # Stage 3 — reduce
            yield _sse("progress", {"stage": "reduce", "message": "Merging all segments into final notes", "percent": 75})
            try:
                notes = reduce_notes(segment_summaries)
            except LLMError as e:
                yield _sse("error", {"message": e.message})
                return
        else:
            # Short video — single call
            yield _sse("progress", {"stage": "generate", "message": "Generating study notes", "percent": 40})
            try:
                notes = _generate_single(transcript)
            except LLMError as e:
                yield _sse("error", {"message": e.message})
                return

        notes.duration_seconds = duration_seconds

        # Stage 4 — embeddings
        yield _sse("progress", {"stage": "embeddings", "message": "Indexing transcript for chat", "percent": 85})
        embeddings = embed_texts(chunks)

        # Stage 5 — save
        yield _sse("progress", {"stage": "saving", "message": "Saving notes", "percent": 93})
        try:
            video = models.Video(youtube_id=req.video_id, title=notes.title)
            db.add(video)
            db.flush()
            db.add(models.Note(
                video_id=video.id,
                user_id=user_id,
                content=notes.model_dump(),
                transcript_chunks=chunks,
                chunk_embeddings=embeddings,
            ))
            db.commit()
        except IntegrityError:
            db.rollback()

        yield _sse("done", {"notes": notes.model_dump()})

    return StreamingResponse(stream(), media_type="text/event-stream")

class ChatRequest(BaseModel):
    question: str
    history: list[dict] = []


@router.post("/chat/{video_id}")
@limiter.limit("30/minute")
def chat(video_id: str, req: ChatRequest, request: Request, db: Session = Depends(get_db)):
    if not VIDEO_ID_RE.match(video_id):
        raise HTTPException(status_code=400, detail="Invalid video ID.")

    note = (
        db.query(models.Note)
        .join(models.Video, models.Note.video_id == models.Video.id)
        .filter(models.Video.youtube_id == video_id)
        .first()
    )
    if not note:
        raise HTTPException(status_code=404, detail="Notes not found for this video. Generate notes first.")

    chunks: list[str] = note.transcript_chunks or []
    embeddings: list[list[float]] | None = note.chunk_embeddings

    if not chunks:
        # Note was cached before chunking was added — do a best-effort answer
        # using just the notes summary as context
        chunks = []

    relevant = find_relevant_chunks(req.question, chunks, embeddings, top_k=4)

    notes_obj = note.content
    notes_summary = f"{notes_obj.get('title', '')}\n{notes_obj.get('tldr', '')}"

    def stream():
        for token in answer_question_streamed(req.question, relevant, notes_summary):
            # SSE format
            yield f"data: {json.dumps({'token': token})}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(stream(), media_type="text/event-stream")


# ---------------------------------------------------------------------------
# Restyle / template regeneration
# ---------------------------------------------------------------------------

class RestyleRequest(BaseModel):
    video_id: str
    template: str        # "cornell" | "executive" | "exam_prep" | "mindmap" | "simple" | "custom"
    custom_instruction: str = ""


@router.post("/restyle", response_model=schemas.VideoNotes)
def restyle(req: RestyleRequest, db: Session = Depends(get_db)):
    if not VIDEO_ID_RE.match(req.video_id):
        raise HTTPException(status_code=400, detail="Invalid video ID.")

    note = (
        db.query(models.Note)
        .join(models.Video, models.Note.video_id == models.Video.id)
        .filter(models.Video.youtube_id == req.video_id)
        .first()
    )
    if not note:
        raise HTTPException(status_code=404, detail="Notes not found. Generate notes first.")

    try:
        current_notes = schemas.VideoNotes.model_validate(note.content)
        restyled = restyle_notes(current_notes, req.template, req.custom_instruction)
    except LLMError as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)

    return restyled
