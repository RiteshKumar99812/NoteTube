import React, { useState, useEffect, useRef } from 'react';
import { CheckCircle2, ArrowRight, RefreshCw } from 'lucide-react';
import { verifyOtp, resendOtp, login } from '../../services/auth';
import { friendlyError } from '../../utils/errors';

interface OtpVerifyScreenProps {
  email: string;
  /** The user's password, when known, so we can log them straight in after verification. */
  password?: string;
  onVerified: (name: string, email: string, phone?: string) => void;
  onBack: () => void;
}

export const OtpVerifyScreen: React.FC<OtpVerifyScreenProps> = ({
  email,
  password: knownPassword,
  onVerified,
  onBack,
}) => {
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(60);
  const [resending, setResending] = useState(false);
  const inputsRef = useRef<(HTMLInputElement | null)[]>([]);

  // Password needed to auto-login after verify
  const [password, setPassword] = useState('');
  const [needPassword, setNeedPassword] = useState(false);

  // Countdown timer for resend
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = setInterval(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearInterval(id);
  }, [resendCooldown]);

  const code = digits.join('');

  const handleDigit = (idx: number, val: string) => {
    const single = val.replace(/\D/g, '').slice(-1);
    const next = [...digits];
    next[idx] = single;
    setDigits(next);
    setError(null);
    if (single && idx < 5) inputsRef.current[idx + 1]?.focus();
    if (!single && idx > 0) inputsRef.current[idx - 1]?.focus();
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pasted.length === 6) {
      setDigits(pasted.split(''));
      inputsRef.current[5]?.focus();
    }
    e.preventDefault();
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      inputsRef.current[idx - 1]?.focus();
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || code.length < 6) return;
    setSubmitting(true);
    setError(null);

    const result = await verifyOtp(email, code);
    if (!result.ok) {
      setError(friendlyError(result.error || 'Invalid code.'));
      setSubmitting(false);
      return;
    }

    setSuccess(true);
    setSubmitting(false);

    // If we already have the password, log in automatically
    if (knownPassword) {
      const loginResult = await login(email, knownPassword);
      if (loginResult.ok) {
        onVerified(loginResult.name || '', loginResult.email || email, loginResult.phone);
        return;
      }
      setError(friendlyError(loginResult.error || 'Login failed after verification.'));
      setSuccess(false);
      setNeedPassword(true);
      return;
    }

    setNeedPassword(true);
  };

  const handleAutoLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const result = await login(email, password);
    setSubmitting(false);
    if (!result.ok) {
      setError(friendlyError(result.error || 'Login failed after verification.'));
      return;
    }
    onVerified(result.name || '', result.email || email, result.phone);
  };

  const handleResend = async () => {
    if (resendCooldown > 0 || resending) return;
    setResending(true);
    const r = await resendOtp(email);
    setResending(false);
    if (!r.ok) {
      setError(friendlyError(r.error || 'Could not resend.'));
    } else {
      setResendCooldown(60);
      setDigits(['', '', '', '', '', '']);
      setError(null);
      inputsRef.current[0]?.focus();
    }
  };

  if (success && needPassword) {
    return (
      <div className="bg-white border border-neutral-200 rounded-3xl p-6 sm:p-7 shadow-sm w-full max-w-sm mx-auto">
        <div className="text-center mb-5">
          <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center mx-auto mb-2.5">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <h2 className="font-editorial text-2xl font-bold text-neutral-900">Email verified!</h2>
          <p className="text-xs text-neutral-500 mt-1">Enter your password to sign in.</p>
        </div>
        <form onSubmit={handleAutoLogin} className="space-y-3">
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Your password"
            autoFocus
            required
            className="w-full px-3.5 py-2.5 text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:outline-none focus:border-neutral-900 focus:bg-white transition-all text-neutral-900 font-medium"
          />
          {error && (
            <p className="text-xs text-red-700 font-medium bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">{error}</p>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-bold tracking-wide transition-all cursor-pointer shadow-md shadow-red-600/30"
          >
            {submitting ? 'Signing in...' : 'Continue'}
            {!submitting && <ArrowRight className="w-4 h-4" />}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="bg-white border border-neutral-200 rounded-3xl p-6 sm:p-7 shadow-sm w-full max-w-sm mx-auto">
      <div className="text-center mb-5">
        <div className="w-11 h-11 rounded-2xl bg-red-50 text-red-600 border border-red-200 flex items-center justify-center mx-auto mb-2.5">
          <span className="text-lg">✉️</span>
        </div>
        <h2 className="font-editorial text-2xl font-bold text-neutral-900">Check your email</h2>
        <p className="text-xs text-neutral-500 mt-1 leading-relaxed">
          We sent a 6-digit code to <span className="font-semibold text-neutral-700">{email}</span>
        </p>
      </div>

      <form onSubmit={handleVerify} className="space-y-4">
        {/* OTP inputs */}
        <div className="flex items-center justify-center gap-2" onPaste={handlePaste}>
          {digits.map((d, i) => (
            <input
              key={i}
              ref={(el) => { inputsRef.current[i] = el; }}
              type="text"
              inputMode="numeric"
              maxLength={1}
              value={d}
              onChange={(e) => handleDigit(i, e.target.value)}
              onKeyDown={(e) => handleKeyDown(i, e)}
              className={`w-11 h-13 text-center text-xl font-bold rounded-xl border transition-all focus:outline-none
                ${error ? 'border-red-400 bg-red-50' : 'border-neutral-300 bg-neutral-50 focus:border-neutral-900 focus:bg-white'}`}
            />
          ))}
        </div>

        {error && (
          <p className="text-xs text-red-700 font-medium bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5 text-center">{error}</p>
        )}

        <button
          type="submit"
          disabled={submitting || code.length < 6}
          className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-bold tracking-wide transition-all cursor-pointer shadow-md shadow-red-600/30"
        >
          {submitting ? 'Verifying...' : 'Verify Email'}
          {!submitting && <ArrowRight className="w-4 h-4" />}
        </button>
      </form>

      {/* Resend */}
      <div className="mt-4 text-center">
        {resendCooldown > 0 ? (
          <p className="text-xs text-neutral-400">Resend code in {resendCooldown}s</p>
        ) : (
          <button
            onClick={handleResend}
            disabled={resending}
            className="text-xs text-neutral-500 hover:text-neutral-900 transition-colors inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${resending ? 'animate-spin' : ''}`} />
            Resend code
          </button>
        )}
      </div>

      <div className="mt-3 text-center">
        <button
          onClick={onBack}
          className="text-xs text-neutral-400 hover:text-neutral-700 transition-colors cursor-pointer"
        >
          ← Back to sign up
        </button>
      </div>
    </div>
  );
};
