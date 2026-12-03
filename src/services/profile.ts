export interface UserProfile {
  name: string;
  email: string;
  role: string;
  institution: string;
  defaultExport: 'pdf' | 'md';
  avatarDataUrl: string | null; // base64 image
}

const PROFILE_KEY_PREFIX = 'notetube_profile_v1_';

function profileKey(email: string): string {
  return `${PROFILE_KEY_PREFIX}${email.toLowerCase().trim()}`;
}

export function getProfile(email: string): UserProfile {
  try {
    const raw = localStorage.getItem(profileKey(email));
    if (raw) return JSON.parse(raw) as UserProfile;
  } catch {}
  // Default for new users
  return {
    name: '',
    email,
    role: '',
    institution: '',
    defaultExport: 'pdf',
    avatarDataUrl: null,
  };
}

export function saveProfile(profile: UserProfile): void {
  try {
    localStorage.setItem(profileKey(profile.email), JSON.stringify(profile));
  } catch {}
}
