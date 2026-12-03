"""Embedding service using Gemini text-embedding-004.
Falls back to a simple TF-IDF-style keyword search if no API key is configured."""

import numpy as np
from ..config import settings

_gemini_client = None

def _get_client():
    global _gemini_client
    if _gemini_client is None and settings.GEMINI_API_KEY:
        from google import genai
        _gemini_client = genai.Client(api_key=settings.GEMINI_API_KEY)
    return _gemini_client


def embed_texts(texts: list[str]) -> list[list[float]] | None:
    """Embed a list of texts. Returns None if Gemini not configured."""
    client = _get_client()
    if not client:
        return None
    try:
        result = client.models.embed_content(
            model="models/gemini-embedding-001",
            contents=texts,
        )
        return [e.values for e in result.embeddings]
    except Exception as e:
        print(f"[embeddings] Gemini embed failed: {e}")
        return None


def embed_query(text: str) -> list[float] | None:
    """Embed a single query string."""
    result = embed_texts([text])
    return result[0] if result else None


def cosine_similarity(a: list[float], b: list[float]) -> float:
    va = np.array(a, dtype=np.float32)
    vb = np.array(b, dtype=np.float32)
    denom = np.linalg.norm(va) * np.linalg.norm(vb)
    return float(np.dot(va, vb) / denom) if denom > 0 else 0.0


def find_relevant_chunks(
    query: str,
    chunks: list[str],
    embeddings: list[list[float]] | None,
    top_k: int = 4,
) -> list[str]:
    """Return the top-k most relevant chunks for a query.

    If embeddings are available, uses cosine similarity.
    Otherwise falls back to keyword overlap scoring."""
    if not chunks:
        return []

    if embeddings:
        query_vec = embed_query(query)
        if query_vec:
            scores = [(cosine_similarity(query_vec, emb), i) for i, emb in enumerate(embeddings)]
            scores.sort(reverse=True)
            return [chunks[i] for _, i in scores[:top_k]]

    # Keyword fallback
    q_words = set(query.lower().split())
    scored = []
    for i, chunk in enumerate(chunks):
        chunk_words = set(chunk.lower().split())
        scored.append((len(q_words & chunk_words), i))
    scored.sort(reverse=True)
    return [chunks[i] for _, i in scored[:top_k]]
