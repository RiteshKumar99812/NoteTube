const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8000';
const TOKEN_KEY = 'notetube_token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

type Result = { ok: true; name?: string; email?: string } | { ok: false; error: string };

function readError(body: unknown, fallback: string): string {
  const detail = (body as { detail?: unknown })?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail[0]?.msg) return detail[0].msg;
  return fallback;
}

export async function login(email: string, password: string): Promise<Result> {
  try {
    const res = await fetch(`${API_BASE}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ username: email, password }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: readError(body, 'Login failed.') };
    localStorage.setItem(TOKEN_KEY, body.access_token);
    return { ok: true, name: body.user_name, email: body.user_email };
  } catch {
    return { ok: false, error: 'Cannot reach the server. Is the backend running?' };
  }
}

export async function signup(name: string, email: string, password: string): Promise<Result> {
  try {
    const res = await fetch(`${API_BASE}/users/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: readError(body, 'Signup failed.') };
    return login(email, password);
  } catch {
    return { ok: false, error: 'Cannot reach the server. Is the backend running?' };
  }
}
