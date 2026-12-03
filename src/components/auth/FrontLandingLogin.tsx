import { login, signup, clearToken } from '../../services/auth';
import { OtpVerifyScreen } from './OtpVerifyScreen';
import { LocationGate } from './LocationGate';
import { ForgotPasswordFlow } from './ForgotPasswordFlow';
import React, { useState, useEffect } from 'react';
import { ArrowRight, BookOpen, Eye, EyeOff, CheckCircle2 } from 'lucide-react';
import { friendlyError } from '../../utils/errors';

interface FrontLandingLoginProps {
  onLogin: (name: string, email: string, phone?: string) => void;
}

const TYPEWRITER_PHRASES = [
  'Turn YouTube, Coursera & Udemy lectures into structured study notes.',
  'Interactive video timestamps jump directly to exact spoken moments.',
  'Generate self-testing quizzes and active recall flashcards in seconds.',
  'Export publication-grade PDFs and formatted Markdown with one click.',
  'Extract core definitions, key equations, and complete transcripts.',
];

export const FrontLandingLogin: React.FC<FrontLandingLoginProps> = ({ onLogin }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [showLocationGate, setShowLocationGate] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);

  const [phraseIndex, setPhraseIndex] = useState(0);
  const [displayText, setDisplayText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  // Clear any stale auth state on mount
  useEffect(() => {
    clearToken();
    try {
      sessionStorage.removeItem('notetube_user');
    } catch {}
  }, []);

  useEffect(() => {
    const currentPhrase = TYPEWRITER_PHRASES[phraseIndex];
    let timeout: ReturnType<typeof setTimeout>;

    if (!isDeleting && displayText === currentPhrase) {
      timeout = setTimeout(() => setIsDeleting(true), 2400);
    } else if (isDeleting && displayText === '') {
      setIsDeleting(false);
      setPhraseIndex((prev) => (prev + 1) % TYPEWRITER_PHRASES.length);
    } else {
      const delta = isDeleting ? 25 : 55;
      timeout = setTimeout(() => {
        setDisplayText((prev) =>
          isDeleting
            ? currentPhrase.substring(0, prev.length - 1)
            : currentPhrase.substring(0, prev.length + 1)
        );
      }, delta);
    }

    return () => clearTimeout(timeout);
  }, [displayText, isDeleting, phraseIndex]);

  const triggerTransitionLogin = (targetName: string, targetEmail: string, targetPhone?: string) => {
    // Login already succeeded at this point — go straight in, no fake delay
    onLogin(targetName, targetEmail, targetPhone);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    setAuthError(null);
    setIsSubmitting(true);

    const submitResult =
      mode === 'signup'
        ? await signup(name.trim() || email.split('@')[0], email.trim(), password, phone.trim())
        : await login(email.trim(), password);

    setIsSubmitting(false);

    if (!submitResult.ok) {
      if ('needsLocation' in submitResult && submitResult.needsLocation) {
        setIsSubmitting(false);
        setShowLocationGate(true);
        return;
      }
      if ('needsVerification' in submitResult && submitResult.needsVerification) {
        setPendingVerificationEmail(email.trim());
        return;
      }
      setAuthError(friendlyError(submitResult.error || 'Something went wrong.'));
      return;
    }

    if (mode === 'signup') {
      // signup succeeded — show OTP verification
      setPendingVerificationEmail(email.trim());
      return;
    }

    // login succeeded — submitResult has name/email/phone
    const loginResult = submitResult as { ok: true; name?: string; email?: string; phone?: string };
    triggerTransitionLogin(
      loginResult.name || name.trim() || email.split('@')[0],
      loginResult.email || email.trim(),
      loginResult.phone
    );
  };

  const switchMode = () => {
    setMode(mode === 'login' ? 'signup' : 'login');
    setAuthError(null);
    setName('');
    setEmail('');
    setPhone('');
    setPassword('');
  };

  if (showForgotPassword) {
    return (
      <div className="min-h-screen flex flex-col justify-between bg-[#ECEEF2]">
        <header className="w-full bg-white border-b border-neutral-200 px-6 sm:px-10 py-4 flex items-center">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-red-600 flex items-center justify-center text-white">
              <svg className="w-4 h-4 fill-current ml-0.5" viewBox="0 0 24 24"><path d="M19.615 3.184c-3.604-.246-11.631-.245-15.23 0-3.897.266-4.356 2.62-4.385 8.816.029 6.185.484 8.549 4.385 8.816 3.6.245 11.626.246 15.23 0 3.897-.266 4.356-2.62 4.385-8.816-.029-6.185-.484-8.549-4.385-8.816zm-10.615 12.816v-8l8 3.993-8 4.007z" /></svg>
            </div>
            <span className="font-editorial text-2xl font-bold text-neutral-900">NoteTube</span>
          </div>
        </header>
        <main className="flex-1 flex items-center justify-center px-4 py-10">
          <div className="bg-white border border-neutral-200 rounded-3xl p-6 sm:p-7 shadow-sm w-full max-w-sm">
            <ForgotPasswordFlow
              onBack={() => setShowForgotPassword(false)}
              onDone={() => { setShowForgotPassword(false); setMode('login'); }}
            />
          </div>
        </main>
        <footer className="w-full bg-white border-t border-neutral-200 py-4 px-6 text-center text-xs text-neutral-500">
          NoteTube • Free Video Lecture Notes &amp; Quizzes
        </footer>
      </div>
    );
  }

  if (showLocationGate) {
    return (
      <LocationGate
        onGranted={() => {
          setShowLocationGate(false);
          // Re-submit — location will be fetched fresh inside login()
          handleSubmit(new Event('submit') as unknown as React.FormEvent);
        }}
      />
    );
  }

  if (pendingVerificationEmail) {
    return (
      <div className="min-h-screen flex flex-col justify-between bg-[#ECEEF2] text-[#0F172A] relative overflow-hidden">
        <header className="w-full bg-white border-b border-neutral-200 px-6 sm:px-10 py-4 flex items-center z-10">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-red-600 flex items-center justify-center text-white shadow-xs">
              <svg className="w-4 h-4 fill-current ml-0.5" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M19.615 3.184c-3.604-.246-11.631-.245-15.23 0-3.897.266-4.356 2.62-4.385 8.816.029 6.185.484 8.549 4.385 8.816 3.6.245 11.626.246 15.23 0 3.897-.266 4.356-2.62 4.385-8.816-.029-6.185-.484-8.549-4.385-8.816zm-10.615 12.816v-8l8 3.993-8 4.007z" />
              </svg>
            </div>
            <span className="font-editorial text-2xl font-bold text-neutral-900 tracking-tight leading-none">NoteTube</span>
          </div>
        </header>
        <main className="flex-1 flex items-center justify-center px-4 py-10">
          <OtpVerifyScreen
            email={pendingVerificationEmail}
            password={password}
            onVerified={(name, email, phone) => triggerTransitionLogin(name, email, phone)}
            onBack={() => { setPendingVerificationEmail(null); setAuthError(null); }}
          />
        </main>
        <footer className="w-full bg-white border-t border-neutral-200 py-4 px-6 text-center text-xs text-neutral-500">
          <span>NoteTube • Free Video Lecture Notes &amp; Quizzes</span>
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#ECEEF2] text-[#0F172A] relative overflow-hidden">
      <header className="w-full bg-white border-b border-neutral-200 px-6 sm:px-10 py-4 flex items-center justify-between z-10">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-red-600 flex items-center justify-center text-white shadow-xs">
            <svg className="w-4 h-4 fill-current ml-0.5" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M19.615 3.184c-3.604-.246-11.631-.245-15.23 0-3.897.266-4.356 2.62-4.385 8.816.029 6.185.484 8.549 4.385 8.816 3.6.245 11.626.246 15.23 0 3.897-.266 4.356-2.62 4.385-8.816-.029-6.185-.484-8.549-4.385-8.816zm-10.615 12.816v-8l8 3.993-8 4.007z" />
            </svg>
          </div>
          <div className="flex flex-col">
            <span className="font-editorial text-2xl font-bold text-neutral-900 tracking-tight leading-none">NoteTube</span>
            <span className="text-[11px] text-neutral-500 font-medium mt-0.5 hidden sm:block">Video to Study Notes</span>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8 py-10 relative z-10">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">

          {/* Left side — marketing */}
          <div className="lg:col-span-7 space-y-5 text-left">
            <div>
              <span className="text-xs font-bold tracking-wider uppercase text-red-600 block mb-1.5">Lecture Study Studio</span>
              <h1 className="font-editorial text-3xl sm:text-4xl lg:text-[44px] font-normal tracking-tight text-neutral-900 leading-[1.2]">
                Turn video lectures into{' '}
                <span className="italic font-normal underline decoration-red-600 decoration-2 underline-offset-6">solid study notes.</span>
              </h1>
              <p className="mt-3 text-xs sm:text-sm text-neutral-600 leading-relaxed max-w-xl">
                Paste links from YouTube, Coursera, Udemy, and edX. Generate full study notes, timestamped chapters, and active recall practice quizzes.
              </p>
            </div>

            <div className="bg-neutral-950 text-neutral-100 rounded-2xl border border-neutral-800 shadow-xl overflow-hidden font-mono">
              <div className="px-4 py-2.5 bg-neutral-900/90 border-b border-neutral-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" />
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                  <span className="ml-2 text-[11px] text-neutral-400 font-sans font-medium">notetube-synthesizer • live</span>
                </div>
                <span className="text-[10px] font-bold tracking-wider text-emerald-400 bg-emerald-950/60 border border-emerald-800/60 px-2 py-0.5 rounded-full">ENGINE READY</span>
              </div>
              <div className="p-4 sm:p-5 space-y-3.5">
                <div className="flex items-start gap-2.5 min-h-[58px] text-sm sm:text-base font-sans text-neutral-100 leading-relaxed">
                  <span className="text-red-500 font-mono text-sm select-none font-bold shrink-0 mt-0.5">&gt;</span>
                  <p className="flex-1 font-medium">
                    {displayText}
                    <span className="inline-block w-2 h-4.5 bg-red-500 ml-1 translate-y-0.5 animate-pulse" />
                  </p>
                </div>
                <div className="pt-3 border-t border-neutral-800 grid grid-cols-3 gap-2 text-[11px] font-sans text-neutral-300">
                  {['Timestamp Markers', 'Recall Quizzes', 'PDF & MD Export'].map((f) => (
                    <div key={f} className="flex items-center gap-1.5 bg-neutral-900/70 p-2 rounded-lg border border-neutral-800">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="truncate">{f}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs text-neutral-600 font-medium">
              <span className="font-bold text-neutral-900">Supported:</span>
              {['YouTube', 'Coursera', 'Udemy', 'edX'].map((p) => (
                <span key={p} className="px-2.5 py-1 rounded-lg bg-white border border-neutral-200 shadow-2xs font-semibold">{p}</span>
              ))}
            </div>
          </div>

          {/* Right side — auth form */}
          <div className="lg:col-span-5 w-full">
            <div className="bg-white border border-neutral-200 rounded-3xl p-6 sm:p-7 shadow-sm relative overflow-hidden">
              <>
                  <div className="text-center mb-5">
                    <div className="w-11 h-11 rounded-2xl bg-red-50 text-red-600 border border-red-200 flex items-center justify-center mx-auto mb-2.5 shadow-2xs">
                      <BookOpen className="w-5 h-5" />
                    </div>
                    <h2 className="font-editorial text-2xl font-bold text-neutral-900 tracking-tight">
                      {mode === 'login' ? 'Sign in to NoteTube' : 'Create your account'}
                    </h2>
                    <p className="text-xs text-neutral-500 mt-1">
                      {mode === 'login' ? 'Access your notes, summaries, and quizzes.' : 'Free forever. No credit card needed.'}
                    </p>
                  </div>

                  <form onSubmit={handleSubmit} className="space-y-3">
                    {mode === 'signup' && (
                      <div>
                        <label className="block text-xs font-semibold text-neutral-700 mb-1">Your Name</label>
                        <input
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="John Smith"
                          className="w-full px-3.5 py-2.5 text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:outline-none focus:border-neutral-900 focus:bg-white transition-all text-neutral-900 font-medium"
                          required
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        {mode === 'login' ? 'Email or Phone Number' : 'Email Address'}
                      </label>
                      <input
                        type={mode === 'login' ? 'text' : 'email'}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={mode === 'login' ? 'name@example.com or +91...' : 'name@example.com'}
                        autoComplete={mode === 'login' ? 'username' : 'off'}
                        className="w-full px-3.5 py-2.5 text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:outline-none focus:border-neutral-900 focus:bg-white transition-all text-neutral-900 font-medium"
                        required
                      />
                    </div>

                    {mode === 'signup' && (
                      <div>
                        <label className="block text-xs font-semibold text-neutral-700 mb-1">
                          Phone Number
                        </label>
                        <input
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+91 98765 43210"
                          autoComplete="tel"
                          className="w-full px-3.5 py-2.5 text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:outline-none focus:border-neutral-900 focus:bg-white transition-all text-neutral-900 font-medium"
                          required
                          pattern="^\+?[0-9\s\-]{7,16}$"
                          title="Enter a valid phone number (7-16 digits, optional + prefix)"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">Password</label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={mode === 'signup' ? 'At least 6 characters' : '••••••••'}
                          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                          className="w-full px-3.5 py-2.5 pr-10 text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:outline-none focus:border-neutral-900 focus:bg-white transition-all text-neutral-900 font-medium"
                          required
                          minLength={mode === 'signup' ? 6 : undefined}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                          tabIndex={-1}
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {authError && (
                      <div className="text-xs text-red-700 font-medium bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
                        {authError}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full mt-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-bold tracking-wide transition-all duration-200 cursor-pointer shadow-md shadow-red-600/30 btn-spring"
                    >
                      <span>
                        {isSubmitting
                          ? 'Please wait...'
                          : mode === 'signup'
                            ? 'Create Account'
                            : 'Sign In'}
                      </span>
                      {!isSubmitting && <ArrowRight className="w-4 h-4" />}
                    </button>
                  </form>

                  <div className="mt-4 text-center space-y-2">
                    <button
                      type="button"
                      onClick={switchMode}
                      className="text-xs text-neutral-500 hover:text-neutral-900 transition-colors cursor-pointer block w-full"
                    >
                      {mode === 'login'
                        ? <>Don't have an account? <span className="font-bold text-neutral-900">Create one free</span></>
                        : <>Already have an account? <span className="font-bold text-neutral-900">Sign in</span></>}
                    </button>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => setShowForgotPassword(true)}
                        className="text-xs text-neutral-400 hover:text-red-600 transition-colors cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                </>
            </div>
          </div>

        </div>
      </main>

      <footer className="w-full bg-white border-t border-neutral-200 py-4 px-6 text-center text-xs text-neutral-500">
        <span>NoteTube • Free Video Lecture Notes & Quizzes</span>
      </footer>
    </div>
  );
};
