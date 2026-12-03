import json
from groq import Groq
from ..config import settings
from ..schemas import VideoNotes

client = Groq(api_key=settings.GROQ_API_KEY)

SYSTEM_PROMPT = """You are an expert academic note-taker. You convert lecture transcripts into structured study notes.

You MUST respond with ONLY valid JSON matching this exact schema — no extra text, no markdown, no code fences:

{
  "title": "string — clear descriptive title of the lecture",
  "tldr": "string — 2-3 sentence executive summary",
  "key_concepts": [
    {
      "heading": "string — topic name",
      "timestamp": "string — MM:SS timestamp from transcript where this topic starts",
      "bullets": ["string — 3-5 detailed bullet points per concept"]
    }
  ],
  "glossary": [
    {
      "term": "string — important term",
      "definition": "string — clear 1-2 sentence definition"
    }
  ],
  "revision_questions": [
    {
      "question": "string — test question",
      "answer": "string — complete 2-3 sentence answer"
    }
  ]
}

Rules:
- key_concepts: cover all major topics in order, 4-8 concepts minimum
- glossary: 5-8 important terms
- revision_questions: 5-7 questions mixing conceptual, application and analysis
- Use ONLY information from the transcript
- Timestamps must be copied exactly from the transcript (format: MM:SS or H:MM:SS)
- Return ONLY the JSON object, nothing else"""

USER_PROMPT = """Convert this lecture transcript into structured study notes. Return only the JSON.

TRANSCRIPT:
{transcript}"""


class LLMError(Exception):
    def __init__(self, status_code: int, message: str):
        self.status_code = status_code
        self.message = message


def generate_notes(transcript: str) -> VideoNotes:
    try:
        response = client.chat.completions.create(
            model=settings.GROQ_MODEL,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": USER_PROMPT.format(transcript=transcript)},
            ],
            temperature=0.3,
            max_tokens=4096,
            response_format={"type": "json_object"},
        )

        text = response.choices[0].message.content
        if not text:
            raise LLMError(502, "Groq returned an empty response.")

        data = json.loads(text)
        return VideoNotes.model_validate(data)

    except LLMError:
        raise
    except json.JSONDecodeError as e:
        raise LLMError(502, f"Invalid JSON from LLM: {e}")
    except Exception as e:
        raise LLMError(502, f"Note generation failed: {e}")
