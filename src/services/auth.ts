const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8001';
const TOKEN_KEY = 'notetube_token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

export type Result =
  | { ok: true; name?: string; email?: string; phone?: string }
  | { ok: false; error: string; needsVerification?: boolean; needsCaptcha?: boolean; needsLocation?: boolean };

function readError(body: unknown, fallback: string): string {
  const detail = (body as { detail?: unknown })?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail[0]?.msg) return detail[0].msg;
  return fallback;
}

export interface DeviceContext {
  device_name: string;
  user_agent: string;
  latitude?: number;
  longitude?: number;
}

export function getDeviceName(): string {
  const ua = navigator.userAgent;
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const platform = nav.userAgentData?.platform;
  let browser = 'Browser';
  if (ua.includes('Edg/')) browser = 'Edge';
  else if (ua.includes('OPR/') || ua.includes('Opera')) browser = 'Opera';
  else if (ua.includes('Chrome/') && !ua.includes('Chromium')) browser = 'Chrome';
  else if (ua.includes('Firefox/')) browser = 'Firefox';
  else if (ua.includes('Safari/') && !ua.includes('Chrome')) browser = 'Safari';
  const os = platform || (ua.includes('Windows') ? 'Windows' : ua.includes('Mac') ? 'macOS' : ua.includes('Android') ? 'Android' : ua.includes('iPhone') ? 'iPhone' : 'Linux');
  return `${browser} on ${os}`;
}

export type LocationResult =
  | { ok: true; latitude: number; longitude: number }
  | { ok: false; reason: 'denied' | 'unavailable' };

export function getLocation(): Promise<LocationResult> {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) return resolve({ ok: false, reason: 'unavailable' });
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ ok: true, latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      (err) => resolve({ ok: false, reason: err.code === 1 ? 'denied' : 'unavailable' }),
      { timeout: 15000, maximumAge: 600000 }
    );
  });
}

export async function buildDeviceContext(): Promise<
  | { ok: true; device_name: string; user_agent: string; latitude: number; longitude: number }
  | { ok: false; reason: 'denied' | 'unavailable' }
> {
  const loc = await getLocation();
  if (!loc.ok) return loc;
  return { ok: true, device_name: getDeviceName(), user_agent: navigator.userAgent, latitude: loc.latitude, longitude: loc.longitude };
}

export async function login(identifier: string, password: string, recaptchaToken?: string): Promise<Result> {
  try {
    const device = await buildDeviceContext();
    if (!device.ok) return { ok: false, error: 'location_denied', needsLocation: true };
    const res = await fetch(`${API_BASE}/login/client`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: identifier, password, recaptcha_token: recaptchaToken, device_name: device.device_name, user_agent: device.user_agent, latitude: device.latitude, longitude: device.longitude }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: readError(body, 'Login failed.'), needsVerification: body.detail === 'Please verify your email before signing in.', needsCaptcha: res.status === 428 };
    localStorage.setItem(TOKEN_KEY, body.access_token);
    return { ok: true, name: body.user_name, email: body.user_email, phone: body.user_phone };
  } catch {
    return { ok: false, error: 'Cannot reach the server. Is the backend running?' };
  }
}

export async function signup(name: string, email: string, password: string, phone: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}/users/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password, phone_number: phone }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: readError(body, 'Signup failed.') };
    return { ok: true };
  } catch {
    return { ok: false, error: 'Cannot reach the server. Is the backend running?' };
  }
}

export async function resendOtp(email: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}/users/resend-otp`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: readError(body, 'Could not send code.') };
    return { ok: true };
  } catch {
    return { ok: false, error: 'Cannot reach the server. Is the backend running?' };
  }
}

export async function verifyOtp(email: string, code: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}/users/verify-email`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, code }) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: readError(body, 'Invalid or expired code.') };
    return { ok: true };
  } catch {
    return { ok: false, error: 'Cannot reach the server. Is the backend running?' };
  }
}

export async function isSessionValid(): Promise<boolean> {
  const token = getToken();
  if (!token) return false;
  try {
    const res = await fetch(`${API_BASE}/users/me/profile`, { headers: { Authorization: `Bearer ${token}` } });
    return res.ok;
  } catch {
    return true;
  }
}

export async function forgotPassword(email: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}/users/forgot-password`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: readError(body, 'Could not send reset code.') };
    return { ok: true };
  } catch {
    return { ok: false, error: 'Cannot reach the server.' };
  }
}

export async function resetPassword(email: string, code: string, newPassword: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}/users/reset-password`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, code, new_password: newPassword }) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: readError(body, 'Password reset failed.') };
    return { ok: true };
  } catch {
    return { ok: false, error: 'Cannot reach the server.' };
  }
}
