from youtube_transcript_api import (
    YouTubeTranscriptApi,
    TranscriptsDisabled,
    NoTranscriptFound,
    VideoUnavailable,
)


class TranscriptError(Exception):
    def __init__(self, status_code: int, message: str):
        self.status_code = status_code
        self.message = message


def format_ts(seconds: float) -> str:
    s = int(seconds)
    h, rem = divmod(s, 3600)
    m, sec = divmod(rem, 60)
    return f"{h}:{m:02d}:{sec:02d}" if h else f"{m:02d}:{sec:02d}"


def _fetch_segments(video_id: str):
    """Fetch raw transcript segments. Raises TranscriptError on failure."""
    try:
        fetched = YouTubeTranscriptApi().fetch(video_id, languages=["en", "hi"])
        return list(fetched)
    except TranscriptsDisabled:
        raise TranscriptError(404, "This video has captions turned off.")
    except NoTranscriptFound:
        raise TranscriptError(404, "No English or Hindi captions found for this video.")
    except VideoUnavailable:
        raise TranscriptError(404, "Video is unavailable or private.")
    except Exception as e:
        raise TranscriptError(502, f"Could not fetch transcript: {e}")


def get_video_info(video_id: str) -> dict:
    """Return basic video metadata without building the full transcript text.
    Returns: { duration_seconds: int }
    """
    segments = _fetch_segments(video_id)
    if not segments:
        return {"duration_seconds": 0}
    last = segments[-1]
    return {"duration_seconds": int(last.start + last.duration)}


def get_transcript(
    video_id: str,
    start_seconds: int | None = None,
    end_seconds: int | None = None,
) -> tuple[str, int]:
    """Return (transcript text, clip duration in seconds).

    If start_seconds / end_seconds are provided, only segments within
    that window are included.  The clip duration is end - start
    (or the full video duration if no range is given).
    """
    segments = _fetch_segments(video_id)

    full_duration = 0
    if segments:
        last = segments[-1]
        full_duration = int(last.start + last.duration)

    # Apply time-range filter
    if start_seconds is not None or end_seconds is not None:
        s_start = start_seconds or 0
        s_end   = end_seconds   or full_duration
        segments = [
            s for s in segments
            if s.start >= s_start and s.start < s_end
        ]
        clip_duration = s_end - s_start
    else:
        clip_duration = full_duration

    text = "\n".join(f"[{format_ts(s.start)}] {s.text}" for s in segments)
    return text, clip_duration
