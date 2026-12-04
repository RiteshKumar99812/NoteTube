import httpx
from youtube_transcript_api import (
    YouTubeTranscriptApi,
    TranscriptsDisabled,
    NoTranscriptFound,
    VideoUnavailable,
)
from ..config import settings


class TranscriptError(Exception):
    def __init__(self, status_code: int, message: str):
        self.status_code = status_code
        self.message = message


def format_ts(seconds: float) -> str:
    s = int(seconds)
    h, rem = divmod(s, 3600)
    m, sec = divmod(rem, 60)
    return f"{h}:{m:02d}:{sec:02d}" if h else f"{m:02d}:{sec:02d}"


def _fetch_via_supadata(video_id: str) -> list[dict]:
    url = f"https://api.supadata.ai/v1/youtube/transcript"
    headers = {"x-api-key": settings.SUPADATA_API_KEY}
    params = {"videoId": video_id, "text": "false"}
    try:
        with httpx.Client(timeout=30) as client:
            r = client.get(url, headers=headers, params=params)
        if r.status_code == 404:
            raise TranscriptError(404, "No captions found for this video.")
        if r.status_code == 403:
            raise TranscriptError(404, "This video is unavailable or private.")
        if not r.is_success:
            raise TranscriptError(502, f"Transcript service error ({r.status_code}).")
        data = r.json()
        segments = data.get("content", [])
        if not segments:
            raise TranscriptError(404, "No captions found for this video.")
        return segments
    except TranscriptError:
        raise
    except Exception as e:
        raise TranscriptError(502, f"Could not fetch transcript: {e}")


def _fetch_via_library(video_id: str) -> list[dict]:
    try:
        fetched = YouTubeTranscriptApi().fetch(video_id, languages=["en", "hi"])
        return [{"offset": s.start * 1000, "duration": s.duration * 1000, "text": s.text} for s in fetched]
    except TranscriptsDisabled:
        raise TranscriptError(404, "This video has captions turned off.")
    except NoTranscriptFound:
        raise TranscriptError(404, "No English or Hindi captions found for this video.")
    except VideoUnavailable:
        raise TranscriptError(404, "Video is unavailable or private.")
    except Exception as e:
        raise TranscriptError(502, f"Could not fetch transcript: {e}")


def _fetch_segments(video_id: str) -> list[dict]:
    if settings.SUPADATA_API_KEY:
        return _fetch_via_supadata(video_id)
    return _fetch_via_library(video_id)


def get_video_info(video_id: str) -> dict:
    segments = _fetch_segments(video_id)
    if not segments:
        return {"duration_seconds": 0}
    last = segments[-1]
    offset_ms = last.get("offset", 0)
    dur_ms = last.get("duration", 0)
    return {"duration_seconds": int((offset_ms + dur_ms) / 1000)}


def get_transcript(
    video_id: str,
    start_seconds: int | None = None,
    end_seconds: int | None = None,
) -> tuple[str, int]:
    segments = _fetch_segments(video_id)

    full_duration = 0
    if segments:
        last = segments[-1]
        full_duration = int((last.get("offset", 0) + last.get("duration", 0)) / 1000)

    if start_seconds is not None or end_seconds is not None:
        s_start = (start_seconds or 0) * 1000
        s_end = (end_seconds or full_duration) * 1000
        segments = [s for s in segments if s.get("offset", 0) >= s_start and s.get("offset", 0) < s_end]
        clip_duration = (s_end - s_start) // 1000
    else:
        clip_duration = full_duration

    lines = []
    for s in segments:
        ts = format_ts(s.get("offset", 0) / 1000)
        lines.append(f"[{ts}] {s.get('text', '')}")

    return "\n".join(lines), clip_duration
