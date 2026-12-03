import type { SavedNoteRecord } from '../types/notes';

const STORAGE_KEY_PREFIX = 'notetube_notes_v1_';



function storageKey(userEmail?: string | null): string {
  if (!userEmail) return `${STORAGE_KEY_PREFIX}guest`;
  return `${STORAGE_KEY_PREFIX}${userEmail.toLowerCase().trim()}`;
}

export function getSavedNotes(userEmail?: string | null): SavedNoteRecord[] {
  try {
    const raw = localStorage.getItem(storageKey(userEmail));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

export function saveNoteRecord(record: SavedNoteRecord, userEmail?: string | null): SavedNoteRecord[] {
  try {
    const existing = getSavedNotes(userEmail);
    
    const filtered = existing.filter((item) => item.videoId !== record.videoId);
    const updated = [record, ...filtered];
    localStorage.setItem(storageKey(userEmail), JSON.stringify(updated));
    return updated;
  } catch {
    return getSavedNotes(userEmail);
  }
}

export function deleteSavedNoteRecord(id: string, userEmail?: string | null): SavedNoteRecord[] {
  try {
    const existing = getSavedNotes(userEmail);
    const updated = existing.filter((item) => item.id !== id);
    localStorage.setItem(storageKey(userEmail), JSON.stringify(updated));
    return updated;
  } catch {
    return getSavedNotes(userEmail);
  }
}

export function clearAllSavedNotes(userEmail?: string | null): void {
  try {
    localStorage.removeItem(storageKey(userEmail));
  } catch {}
}
