import type { VideoNotes, GenerateNotesRequest } from '../types/notes';
import { SAMPLE_NOTES } from '../data/sampleNotes';
import { getToken } from './auth';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8001';
export const BACKEND_API_URL = `${API_BASE}/api/generate-notes`;

export interface ApiError {
  isNetworkError: boolean;
  status?: number;
  message: string;
}

export async function generateNotesFromApi(
  videoId: string,
  signal?: AbortSignal
): Promise<{ data?: VideoNotes; error?: ApiError }> {
  const payload: GenerateNotesRequest = { video_id: videoId };

  // 90 second timeout — LLM can take a while on long videos
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 90_000);
  const effectiveSignal = signal ?? controller.signal;

  try {
    const token = getToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const response = await fetch(BACKEND_API_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: effectiveSignal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      let errorDetail = `Server error ${response.status}`;
      try {
        const errorJson = await response.json();
        if (errorJson?.detail || errorJson?.message) {
          errorDetail = errorJson.detail || errorJson.message;
        }
      } catch {}
      return { error: { isNetworkError: false, status: response.status, message: errorDetail } };
    }

    const data: VideoNotes = await response.json();
    return { data };

  } catch (err: unknown) {
    clearTimeout(timeoutId);

    if (err instanceof Error && err.name === 'AbortError') {
      return { error: { isNetworkError: false, message: 'Request timed out after 90 seconds. Try a shorter video.' } };
    }

    const message = err instanceof Error ? err.message : 'Could not connect to backend at http://localhost:8000';
    return { error: { isNetworkError: true, message } };
  }
}

export async function generateMockNotes(
  videoId: string,
  simulatedDelayMs: number = 1000
): Promise<VideoNotes> {
  if (simulatedDelayMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, simulatedDelayMs));
  }

  const matchedSample = SAMPLE_NOTES.find((item) => item.videoId === videoId);
  if (matchedSample) return matchedSample.notes;

  return {
    title: `Lecture Notes (${videoId})`,
    tldr: `Study notes for video ${videoId}.`,
    key_concepts: [],
    glossary: [],
    revision_questions: [],
  };
}

export interface ServerNoteItem {
  note_id: number;
  video_id: string;
  title: string;
  duration_seconds?: number;
  created_at?: string;
}

export async function fetchMyNotes(page = 1): Promise<ServerNoteItem[]> {
  const token = getToken();
  if (!token) return [];
  try {
    const res = await fetch(`${API_BASE}/users/me/notes?page=${page}&limit=50`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return [];
    return await res.json();
  } catch {
    return [];
  }
}

export async function deleteServerNote(noteId: number): Promise<boolean> {
  const token = getToken();
  if (!token) return false;
  try {
    const res = await fetch(`${API_BASE}/users/me/notes/${noteId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    return res.ok || res.status === 204;
  } catch {
    return false;
  }
}
