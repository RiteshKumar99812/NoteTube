"""LLM service — map-reduce pipeline for any-length transcripts.

Flow:
  1. Split transcript into ~6 000-token chunks (≈ 24 000 chars) with overlap
  2. Map: call LLM on each chunk in parallel → mini summary JSON
  3. Reduce: merge all mini summaries into the final VideoNotes JSON
"""

import json
import concurrent.futures
from groq import Groq
from ..config import settings
from ..schemas import VideoNotes

client = Groq(api_key=settings.GROQ_API_KEY)

                                                                             
                      
                                                                             

CHARS_PER_CHUNK = 32_000
CHUNK_OVERLAP   = 2_000
MAX_WORKERS     = 2

                                                                             
         
                                                                             

MAP_SYSTEM = """You are an expert academic note-taker processing ONE SEGMENT of a longer lecture.
Extract the key information from this segment only.

Respond with ONLY valid JSON — no markdown, no code fences:
{
  "segment_title": "string — topic of this segment",
  "summary": "string — 2-3 sentence summary of this segment",
  "key_concepts": [
    {
      "heading": "string — concept name",
      "timestamp": "string — MM:SS or H:MM:SS when this starts (copy exactly from transcript)",
      "bullets": ["string — 2-4 bullet points"]
    }
  ],
  "glossary": [{"term": "string", "definition": "string — 1 sentence"}],
  "quiz_questions": [{"question": "string", "answer": "string — 2 sentences"}]
}

Rules:
- key_concepts: 2-5 per segment, in order
- glossary: 1-4 important terms only
- quiz_questions: 2-3 per segment
- Timestamps must be copied EXACTLY from the transcript
- Return ONLY the JSON object"""

MAP_USER = """Process this lecture transcript segment. Return only the JSON.

SEGMENT:
{chunk}"""

REDUCE_SYSTEM = """You are an expert academic note-taker. You will receive a series of segment summaries
from a full lecture. Merge them into one complete, well-structured study guide.

Respond with ONLY valid JSON — no markdown, no code fences:
{
  "title": "string — full lecture title",
  "tldr": "string — 3-4 sentence summary of the entire lecture",
  "key_concepts": [
    {
      "heading": "string",
      "timestamp": "string — earliest timestamp for this concept",
      "bullets": ["string — 3-5 bullets combining info from all segments"]
    }
  ],
  "glossary": [{"term": "string", "definition": "string"}],
  "revision_questions": [{"question": "string", "answer": "string — 2-3 sentences"}]
}

Rules:
- key_concepts: 6-12 total, deduplicated and in chronological order
- glossary: 6-10 unique terms
- revision_questions: 6-10 questions covering the whole lecture
- Keep the best timestamps from the segments
- Return ONLY the JSON object"""

REDUCE_USER = """Merge these lecture segment summaries into one complete study guide. Return only the JSON.

SEGMENT SUMMARIES:
{summaries}"""

CHAT_SYSTEM = """You are a helpful study assistant for NoteTube. You answer questions about a lecture
based on the provided transcript excerpts and notes.

Be concise but thorough. If the answer isn't in the provided context, say so clearly.
Format your response in plain text — no markdown headers, keep it conversational."""

STYLE_SYSTEM = """You are an expert note formatter. You will reformat lecture notes according to
the user's requested style/template. Keep all the same information but restructure the presentation.

Respond with ONLY valid JSON matching the same schema as the input notes — no markdown, no code fences."""

                                                                             
        
                                                                             

class LLMError(Exception):
    def __init__(self, status_code: int, message: str):
        self.status_code = status_code
        self.message = message

def _friendly_llm_error(e: Exception) -> LLMError:
    """Translate raw Groq/LLM exceptions into user-friendly messages."""
    msg = str(e).lower()
    if "rate_limit" in msg or "tpm" in msg or "tokens per minute" in msg or "429" in msg:
        return LLMError(429, "We're processing too many requests right now. Please wait 30 seconds and try again.")
    if "request too large" in msg or "413" in msg or "context" in msg or "max_tokens" in msg:
        return LLMError(413, "This video section is too long for the AI to process. Try selecting a shorter time range.")
    if "invalid_api_key" in msg or "401" in msg:
        return LLMError(401, "The AI service API key is invalid. Please check the backend configuration.")
    return LLMError(502, "The AI service is having trouble right now. Please try again in a moment.")

                                                                             
                   
                                                                             

def chunk_transcript(transcript: str) -> list[str]:
    """Split transcript into overlapping chunks by character count."""
    if len(transcript) <= CHARS_PER_CHUNK:
        return [transcript]

    chunks = []
    start = 0
    while start < len(transcript):
        end = start + CHARS_PER_CHUNK
                                                                             
        if end < len(transcript):
            newline = transcript.rfind('\n', start + CHARS_PER_CHUNK - 500, end)
            if newline != -1:
                end = newline
        chunks.append(transcript[start:end])
        start = end - CHUNK_OVERLAP
        if start >= len(transcript):
            break

    return chunks

                                                                             
                                         
                                                                             

import time

def _map_chunk(chunk: str, index: int) -> dict:
    for attempt in range(3):
        try:
            response = client.chat.completions.create(
                model=settings.GROQ_MAP_MODEL,
                messages=[
                    {"role": "system", "content": MAP_SYSTEM},
                    {"role": "user",   "content": MAP_USER.format(chunk=chunk)},
                ],
                temperature=0.2,
                max_tokens=2048,
                response_format={"type": "json_object"},
            )
            text = response.choices[0].message.content or ""
            return json.loads(text)
        except Exception as e:
            msg = str(e).lower()
            if "rate_limit" in msg or "429" in msg or "tpm" in msg:
                wait = 20 * (attempt + 1)
                print(f"[LLM] Rate limited on chunk {index}, waiting {wait}s...")
                time.sleep(wait)
                continue
            print(f"[LLM] Chunk {index} failed: {e}")
            break
    return {
        "segment_title": f"Segment {index + 1}",
        "summary": "",
        "key_concepts": [],
        "glossary": [],
        "quiz_questions": [],
    }

def map_chunks(chunks: list[str]) -> list[dict]:
    if len(chunks) > 6:
        results = []
        for i, chunk in enumerate(chunks):
            print(f"[LLM] Processing chunk {i+1}/{len(chunks)}")
            results.append(_map_chunk(chunk, i))
            if i < len(chunks) - 1:
                time.sleep(10)
        return results
    with concurrent.futures.ThreadPoolExecutor(max_workers=MAX_WORKERS) as pool:
        futures = {pool.submit(_map_chunk, chunk, i): i for i, chunk in enumerate(chunks)}
        results = [None] * len(chunks)
        for future in concurrent.futures.as_completed(futures):
            idx = futures[future]
            results[idx] = future.result()
    return results

                                                                             
                                                     
                                                                             

def reduce_notes(segment_summaries: list[dict], custom_instruction: str | None = None) -> VideoNotes:
    summaries_text = json.dumps(segment_summaries, indent=2)
    system = REDUCE_SYSTEM + (f"\n\nAdditional style instruction from user: {custom_instruction}" if custom_instruction else "")

    try:
        response = client.chat.completions.create(
            model=settings.GROQ_REDUCE_MODEL,
            messages=[
                {"role": "system", "content": system},
                {"role": "user",   "content": REDUCE_USER.format(summaries=summaries_text)},
            ],
            temperature=0.3,
            max_tokens=4096,
            response_format={"type": "json_object"},
        )
        text = response.choices[0].message.content or ""
        data = json.loads(text)
        return VideoNotes.model_validate(data)
    except LLMError:
        raise
    except json.JSONDecodeError:
        raise LLMError(502, "The AI returned an unexpected response. Please try again.")
    except Exception as e:
        raise _friendly_llm_error(e)

                                                                             
                    
                                                                             

def generate_notes(transcript: str, custom_instruction: str | None = None) -> VideoNotes:
    chunks = chunk_transcript(transcript)
    if len(chunks) == 1:
        return _generate_single(transcript, custom_instruction)
    segment_summaries = map_chunks(chunks)
    return reduce_notes(segment_summaries, custom_instruction)


def _generate_single(transcript: str, custom_instruction: str | None = None) -> VideoNotes:
    base_system = """You are an expert academic note-taker. Convert this lecture transcript into structured study notes.
Respond with ONLY valid JSON — no markdown, no code fences:
{
  "title": "string",
  "tldr": "string — 2-3 sentence summary",
  "key_concepts": [{"heading": "string", "timestamp": "string", "bullets": ["string"]}],
  "glossary": [{"term": "string", "definition": "string"}],
  "revision_questions": [{"question": "string", "answer": "string"}]
}
Rules: 4-8 key_concepts, 5-8 glossary terms, 5-7 questions. Timestamps copied exactly from transcript."""
    SYSTEM = base_system + (f"\n\nAdditional style instruction from user: {custom_instruction}" if custom_instruction else "")

    try:
        response = client.chat.completions.create(
            model=settings.GROQ_MODEL,
            messages=[
                {"role": "system", "content": SYSTEM},
                {"role": "user",   "content": f"Convert this transcript to study notes. Return only JSON.\n\nTRANSCRIPT:\n{transcript}"},
            ],
            temperature=0.3,
            max_tokens=4096,
            response_format={"type": "json_object"},
        )
        text = response.choices[0].message.content or ""
        data = json.loads(text)
        return VideoNotes.model_validate(data)
    except LLMError:
        raise
    except json.JSONDecodeError:
        raise LLMError(502, "The AI returned an unexpected response. Please try again.")
    except Exception as e:
        raise _friendly_llm_error(e)

                                                                             
                   
                                                                             

def answer_question_streamed(question: str, context_chunks: list[str], notes_summary: str):
    """Streaming version — yields text chunks."""
    context = "\n\n---\n\n".join(context_chunks)
    messages = [
        {"role": "system", "content": CHAT_SYSTEM},
        {"role": "user", "content": (
            f"Here are relevant excerpts from the lecture transcript:\n\n{context}\n\n"
            f"Lecture summary:\n{notes_summary}\n\n"
            f"Question: {question}"
        )},
    ]
    try:
        stream = client.chat.completions.create(
            model=settings.GROQ_MODEL,
            messages=messages,
            temperature=0.4,
            max_tokens=1024,
            stream=True,
        )
        for chunk in stream:
            delta = chunk.choices[0].delta.content
            if delta:
                yield delta
    except Exception as e:
        err = _friendly_llm_error(e)
        yield f"\n\n_{err.message}_"

                                                                             
                    
                                                                             

TEMPLATES = {
    "cornell": "Restructure as Cornell Notes: cue questions on the left column concept, detailed notes as bullets, a summary paragraph at the end.",
    "executive": "Make this an executive brief: very concise, focus on actionable insights and key decisions. Keep TL;DR under 2 sentences. Reduce bullets to the absolute essentials.",
    "exam_prep": "Restructure for exam preparation: maximize the number of quiz questions (10-15), create flashcard-style glossary entries, add difficulty levels (easy/medium/hard) to each question.",
    "mindmap": "Restructure as a hierarchical mind-map outline: each key_concept is a main branch, bullets become sub-branches. Keep it concise — max 3 words per bullet.",
    "simple": "Simplify everything: short sentences, no jargon, explain every concept as if the reader has no prior knowledge.",
}

def restyle_notes(notes: VideoNotes, template: str, custom_instruction: str = "") -> VideoNotes:
    """Regenerate notes in a different style/template."""
    instruction = TEMPLATES.get(template, "") or custom_instruction
    if not instruction:
        raise LLMError(400, "No template or custom instruction provided.")

    system = f"{STYLE_SYSTEM}\n\nStyle instruction: {instruction}"
    notes_json = json.dumps(notes.model_dump(), indent=2)

    try:
        response = client.chat.completions.create(
            model=settings.GROQ_MODEL,
            messages=[
                {"role": "system", "content": system},
                {"role": "user",   "content": f"Reformat these notes according to the style instruction. Return only JSON.\n\nNOTES:\n{notes_json}"},
            ],
            temperature=0.3,
            max_tokens=4096,
            response_format={"type": "json_object"},
        )
        text = response.choices[0].message.content or ""
        data = json.loads(text)
                                                 
        data["duration_seconds"] = notes.duration_seconds
        return VideoNotes.model_validate(data)
    except LLMError:
        raise
    except json.JSONDecodeError:
        raise LLMError(502, "The AI returned an unexpected response. Please try again.")
    except Exception as e:
        raise _friendly_llm_error(e)
