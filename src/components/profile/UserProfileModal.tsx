import React, { useState, useEffect, useRef, useMemo } from 'react';
import { X, Award, BookOpen, Clock, CheckCircle2, Save, Camera, Trash2, Phone, Laptop, MapPin } from 'lucide-react';
import { getProfile, saveProfile, type UserProfile } from '../../services/profile';
import type { SavedNoteRecord } from '../../types/notes';
import { getDeviceName, getToken } from '../../services/auth';

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  savedNotes: SavedNoteRecord[];
  currentUser: { name: string; email: string; phone?: string; latitude?: number; longitude?: number };
  onNameChange?: (newName: string) => void;
}

function formatDuration(totalSeconds: number): string {
  if (totalSeconds <= 0) return '0 min';
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.round((totalSeconds % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${Math.max(minutes, 1)} min`;
}

/** Fallback duration: end of the last timestamped concept, if no backend duration. */
function estimateDuration(record: SavedNoteRecord): number {
  if (record.durationSeconds && record.durationSeconds > 0) return record.durationSeconds;
  if (record.notes.duration_seconds && record.notes.duration_seconds > 0) {
    return record.notes.duration_seconds;
  }
  const stamps = (record.notes.key_concepts || [])
    .map((c) => c.timestamp || '')
    .filter(Boolean);
  const toSeconds = (ts: string) => {
    const parts = ts.split(':').map((p) => parseInt(p, 10) || 0);
    return parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : (parts[0] || 0) * 60 + (parts[1] || 0);
  };
  return stamps.length ? toSeconds(stamps[stamps.length - 1]) : 0;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  onClose,
  savedNotes,
  currentUser,
  onNameChange,
}) => {
  const savedNotesCount = savedNotes.length;
  const totalStudySeconds = useMemo(
    () => savedNotes.reduce((sum, r) => sum + estimateDuration(r), 0),
    [savedNotes]
  );
  const quizCount = useMemo(
    () => savedNotes.reduce((sum, r) => sum + (r.notes.revision_questions?.length || 0), 0),
    [savedNotes]
  );

  // Device information
  const [deviceName] = useState(() => getDeviceName());
  const [sessions, setSessions] = useState<
    { id: number; device_name: string | null; created_at: string | null; is_current: boolean; revoked: boolean }[]
  >([]);

  useEffect(() => {
    if (!isOpen) return;
    const token = getToken();
    if (!token) return;
    const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8000';
    fetch(`${API_BASE}/users/me/sessions`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) setSessions(data);
      })
      .catch(() => {});
  }, [isOpen]);
  const [profile, setProfile] = useState<UserProfile>(() => getProfile(currentUser.email));
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Reload profile whenever the modal opens or user changes
  useEffect(() => {
    if (isOpen) {
      const p = getProfile(currentUser.email);
      // Seed name from login if not yet set in profile
      if (!p.name && currentUser.name) {
        p.name = currentUser.name;
      }
      setProfile(p);
    }
  }, [isOpen, currentUser.email, currentUser.name]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarError(null);

    if (!file.type.startsWith('image/')) {
      setAvatarError('Please upload an image file.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setAvatarError('Image must be under 2 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      setProfile((prev) => ({ ...prev, avatarDataUrl: dataUrl }));
    };
    reader.readAsDataURL(file);
    // Reset so the same file can be re-selected if needed
    e.target.value = '';
  };

  const handleRemoveAvatar = () => {
    setProfile((prev) => ({ ...prev, avatarDataUrl: null }));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const toSave: UserProfile = { ...profile, email: currentUser.email };
    saveProfile(toSave);
    if (onNameChange && toSave.name) onNameChange(toSave.name);
    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 900);
  };

  const initials = (profile.name || currentUser.name || currentUser.email)
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto overflow-x-hidden flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-neutral-900/40 transition-opacity animate-in fade-in duration-200"
        onClick={onClose}
      />

      <div className="relative bg-white border border-neutral-200 rounded-3xl shadow-2xl max-w-lg w-full p-6 sm:p-8 z-10 animate-in zoom-in-95 duration-200">

        {/* Header */}
        <div className="flex items-start justify-between pb-5 border-b border-neutral-200">
          <div className="flex items-center gap-3.5">

            {/* Avatar */}
            <div className="relative group">
              <div className="w-14 h-14 rounded-full overflow-hidden bg-neutral-900 text-white font-bold text-sm flex items-center justify-center shadow-xs ring-2 ring-neutral-200">
                {profile.avatarDataUrl ? (
                  <img src={profile.avatarDataUrl} alt="Profile" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-lg">{initials}</span>
                )}
              </div>
              {/* Upload overlay */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute inset-0 rounded-full bg-neutral-900/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer"
                title="Change photo"
              >
                <Camera className="w-4 h-4 text-white" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarUpload}
              />
            </div>

            <div>
              <h3 className="font-editorial text-2xl font-bold text-neutral-900 leading-tight">
                {profile.name || currentUser.name || 'Your Profile'}
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">{currentUser.email}</p>
              {currentUser.phone && (
                <p className="text-xs text-neutral-500 mt-0.5 flex items-center gap-1">
                  <Phone className="w-3 h-3" />
                  {currentUser.phone}
                </p>
              )}
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-full text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Avatar actions */}
        <div className="flex items-center gap-2 mt-3">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded-full border border-neutral-200 transition-all cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            {profile.avatarDataUrl ? 'Change Photo' : 'Upload Photo'}
          </button>
          {profile.avatarDataUrl && (
            <button
              type="button"
              onClick={handleRemoveAvatar}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-full border border-red-200 transition-all cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove
            </button>
          )}
          {avatarError && <span className="text-xs text-red-600">{avatarError}</span>}
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-2.5 my-5 text-center">
          <div className="bg-neutral-50 p-3 rounded-2xl border border-neutral-200">
            <BookOpen className="w-4 h-4 text-red-600 mx-auto mb-1" />
            <span className="text-lg font-bold text-neutral-900 block leading-tight">{savedNotesCount}</span>
            <span className="text-xs text-neutral-500 block mt-0.5">Saved Notes</span>
          </div>
          <div className="bg-neutral-50 p-3 rounded-2xl border border-neutral-200">
            <Clock className="w-4 h-4 text-[#0F766E] mx-auto mb-1" />
            <span className="text-lg font-bold text-neutral-900 block leading-tight">{formatDuration(totalStudySeconds)}</span>
            <span className="text-xs text-neutral-500 block mt-0.5">Study Time</span>
          </div>
          <div className="bg-neutral-50 p-3 rounded-2xl border border-neutral-200">
            <Award className="w-4 h-4 text-[#D97706] mx-auto mb-1" />
            <span className="text-lg font-bold text-neutral-900 block leading-tight">{quizCount}</span>
            <span className="text-xs text-neutral-500 block mt-0.5">Quiz Questions</span>
          </div>
        </div>

        {/* Current device + recent sessions */}
        <div className="mb-5 space-y-2">
          <p className="text-xs font-bold text-neutral-700 uppercase tracking-wider">This Device</p>
          <div className="flex items-center gap-2 bg-neutral-50 border border-neutral-200 rounded-xl px-3.5 py-2.5">
            <Laptop className="w-4 h-4 text-neutral-500 shrink-0" />
            <span className="text-xs font-medium text-neutral-800 flex-1">{deviceName}</span>
            <span className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full font-semibold">Active</span>
          </div>
          {sessions.filter(s => !s.is_current && !s.revoked).length > 0 && (
            <div className="space-y-1">
              <p className="text-[11px] text-neutral-500 font-medium">Other recent sessions</p>
              {sessions.filter(s => !s.is_current && !s.revoked).slice(0, 3).map(s => (
                <div key={s.id} className="flex items-center gap-2 bg-neutral-50 border border-neutral-200 rounded-xl px-3.5 py-2">
                  <Laptop className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                  <span className="text-xs text-neutral-600 flex-1">{s.device_name || 'Unknown device'}</span>
                  <span className="text-[10px] text-neutral-400">{s.created_at ? new Date(s.created_at).toLocaleDateString() : ''}</span>
                </div>
              ))}
            </div>
          )}
          {currentUser.latitude != null && (
            <div className="flex items-center gap-2 text-xs text-neutral-500 mt-1">
              <MapPin className="w-3.5 h-3.5" />
              <span>{currentUser.latitude.toFixed(4)}°, {currentUser.longitude?.toFixed(4)}°</span>
            </div>
          )}
        </div>

        {/* Form */}
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-neutral-700 mb-1.5 uppercase tracking-wider">
              Display Name
            </label>
            <input
              type="text"
              value={profile.name}
              onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))}
              placeholder="Your full name"
              className="w-full px-4 py-2.5 rounded-xl border border-neutral-300 focus:border-neutral-900 focus:outline-none text-sm font-sans bg-neutral-50 focus:bg-white transition-all"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-700 mb-1.5 uppercase tracking-wider">
              Focus Area / Specialization
            </label>
            <input
              type="text"
              value={profile.role}
              onChange={(e) => setProfile((p) => ({ ...p, role: e.target.value }))}
              placeholder="e.g. Computer Science, Medicine, Finance..."
              className="w-full px-4 py-2.5 rounded-xl border border-neutral-300 focus:border-neutral-900 focus:outline-none text-sm font-sans bg-neutral-50 focus:bg-white transition-all"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-700 mb-1.5 uppercase tracking-wider">
              Institution / Organization
            </label>
            <input
              type="text"
              value={profile.institution}
              onChange={(e) => setProfile((p) => ({ ...p, institution: e.target.value }))}
              placeholder="e.g. MIT, Self-Learner, Google..."
              className="w-full px-4 py-2.5 rounded-xl border border-neutral-300 focus:border-neutral-900 focus:outline-none text-sm font-sans bg-neutral-50 focus:bg-white transition-all"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-700 mb-1.5 uppercase tracking-wider">
              Default Export Format
            </label>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setProfile((p) => ({ ...p, defaultExport: 'pdf' }))}
                className={`flex-1 py-2.5 rounded-xl border font-bold text-xs transition-all cursor-pointer ${
                  profile.defaultExport === 'pdf'
                    ? 'bg-red-600 text-white border-red-700 shadow-xs'
                    : 'bg-neutral-50 text-neutral-700 border-neutral-300 hover:bg-neutral-100'
                }`}
              >
                PDF
              </button>
              <button
                type="button"
                onClick={() => setProfile((p) => ({ ...p, defaultExport: 'md' }))}
                className={`flex-1 py-2.5 rounded-xl border font-bold text-xs transition-all cursor-pointer ${
                  profile.defaultExport === 'md'
                    ? 'bg-[#1E293B] text-white border-slate-900 shadow-xs'
                    : 'bg-neutral-50 text-neutral-700 border-neutral-300 hover:bg-neutral-100'
                }`}
              >
                Markdown (.md)
              </button>
            </div>
          </div>

          <div className="pt-4 flex items-center justify-between border-t border-neutral-200">
            <span className="text-[11px] text-neutral-400">Stored privately on this device</span>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white font-bold text-xs transition-all cursor-pointer btn-spring shadow-xs"
            >
              {savedSuccess ? (
                <><CheckCircle2 className="w-4 h-4 text-emerald-400" /><span>Saved!</span></>
              ) : (
                <><Save className="w-4 h-4" /><span>Save Profile</span></>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
