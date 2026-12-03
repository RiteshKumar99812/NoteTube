import React, { useState, useEffect, useRef } from 'react';
import { X, Award, BookOpen, Clock, CheckCircle2, Save, Camera, Trash2 } from 'lucide-react';
import { getProfile, saveProfile, type UserProfile } from '../../services/profile';

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  savedNotesCount: number;
  currentUser: { name: string; email: string };
  onNameChange?: (newName: string) => void;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  onClose,
  savedNotesCount,
  currentUser,
  onNameChange,
}) => {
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
            <span className="text-lg font-bold text-neutral-900 block leading-tight">{savedNotesCount * 14} min</span>
            <span className="text-xs text-neutral-500 block mt-0.5">Study Time</span>
          </div>
          <div className="bg-neutral-50 p-3 rounded-2xl border border-neutral-200">
            <Award className="w-4 h-4 text-[#D97706] mx-auto mb-1" />
            <span className="text-lg font-bold text-neutral-900 block leading-tight">{savedNotesCount * 4}</span>
            <span className="text-xs text-neutral-500 block mt-0.5">Quiz Questions</span>
          </div>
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
