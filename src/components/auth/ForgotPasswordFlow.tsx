import React, { useState, useRef, useEffect } from 'react';
import { ArrowRight, RefreshCw, Eye, EyeOff, CheckCircle2 } from 'lucide-react';
import { forgotPassword, resetPassword } from '../../services/auth';
import { friendlyError } from '../../utils/errors';

interface ForgotPasswordFlowProps {
  onBack: () => void;
  onDone: () => void; // redirect to login
}

export const ForgotPasswordFlow: React.FC<ForgotPasswordFlowProps> = ({ onBack, onDone }) => {
  const [step, setStep] = useState<'email' | 'code' | 'password' | 'done'>('email');
  const [email, setEmail] = useState('');
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const inputsRef = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = setInterval(() => setResendCooldown(c => c - 1), 1000);
    return () => clearInterval(id);
  }, [resendCooldown]);

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || loading) return;
    setLoading(true); setError(null);
    const r = await forgotPassword(email.trim());
    setLoading(false);
    if (!r.ok) { setError(friendlyError(r.error || '')); return; }
    setStep('code');
    setResendCooldown(60);
  };

  const handleDigit = (idx: number, val: string) => {
    const single = val.replace(/\D/g, '').slice(-1);
    const next = [...digits]; next[idx] = single; setDigits(next); setError(null);
    if (single && idx < 5) inputsRef.current[idx + 1]?.focus();
    if (!single && idx > 0) inputsRef.current[idx - 1]?.focus();
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const p = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (p.length === 6) { setDigits(p.split('')); inputsRef.current[5]?.focus(); }
    e.preventDefault();
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) inputsRef.current[idx - 1]?.focus();
  };

  const handleVerifyCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (digits.join('').length < 6) return;
    setStep('password');
  };

  const handleResend = async () => {
    if (resendCooldown > 0) return;
    setLoading(true);
    await forgotPassword(email.trim());
    setLoading(false);
    setResendCooldown(60);
    setDigits(['', '', '', '', '', '']);
    inputsRef.current[0]?.focus();
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 6 || loading) return;
    setLoading(true); setError(null);
    const r = await resetPassword(email.trim(), digits.join(''), newPassword);
    setLoading(false);
    if (!r.ok) { setError(friendlyError(r.error || '')); return; }
    setStep('done');
    setTimeout(onDone, 2000);
  };

  return (
    <div className="space-y-4">
      <div className="text-center mb-4">
        <h2 className="font-editorial text-2xl font-bold text-neutral-900">
          {step === 'email' && 'Reset password'}
          {step === 'code' && 'Check your email'}
          {step === 'password' && 'New password'}
          {step === 'done' && 'Password updated!'}
        </h2>
        <p className="text-xs text-neutral-500 mt-1">
          {step === 'email' && "We'll send a 6-digit code to your email."}
          {step === 'code' && `Code sent to ${email}`}
          {step === 'password' && 'Choose a new password (at least 6 characters).'}
          {step === 'done' && 'Redirecting to sign in...'}
        </p>
      </div>

      {step === 'done' && (
        <div className="text-center py-4">
          <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-2" />
          <p className="text-sm text-neutral-600">Your password has been updated.</p>
        </div>
      )}

      {step === 'email' && (
        <form onSubmit={handleSendCode} className="space-y-3">
          <input
            type="email" value={email} onChange={e => setEmail(e.target.value)}
            placeholder="your@email.com" required autoFocus
            className="w-full px-3.5 py-2.5 text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:outline-none focus:border-neutral-900 focus:bg-white transition-all text-neutral-900"
          />
          {error && <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2">{error}</p>}
          <button type="submit" disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-bold cursor-pointer">
            {loading ? 'Sending...' : 'Send reset code'}
            {!loading && <ArrowRight className="w-4 h-4" />}
          </button>
        </form>
      )}

      {step === 'code' && (
        <form onSubmit={handleVerifyCode} className="space-y-4">
          <div className="flex justify-center gap-2" onPaste={handlePaste}>
            {digits.map((d, i) => (
              <input key={i} ref={el => { inputsRef.current[i] = el; }}
                type="text" inputMode="numeric" maxLength={1} value={d}
                onChange={e => handleDigit(i, e.target.value)}
                onKeyDown={e => handleKeyDown(i, e)}
                className="w-10 h-12 text-center text-xl font-bold rounded-xl border border-neutral-300 bg-neutral-50 focus:border-neutral-900 focus:outline-none"
              />
            ))}
          </div>
          {error && <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2 text-center">{error}</p>}
          <button type="submit" disabled={digits.join('').length < 6}
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-sm font-bold cursor-pointer">
            Continue <ArrowRight className="w-4 h-4" />
          </button>
          <div className="text-center">
            {resendCooldown > 0
              ? <p className="text-xs text-neutral-400">Resend in {resendCooldown}s</p>
              : <button type="button" onClick={handleResend} className="text-xs text-neutral-500 hover:text-neutral-900 inline-flex items-center gap-1 cursor-pointer">
                  <RefreshCw className="w-3 h-3" /> Resend code
                </button>}
          </div>
        </form>
      )}

      {step === 'password' && (
        <form onSubmit={handleReset} className="space-y-3">
          <div className="relative">
            <input type={showPassword ? 'text' : 'password'} value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              placeholder="New password (min 6 chars)" required minLength={6} autoFocus
              className="w-full px-3.5 py-2.5 pr-10 text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:outline-none focus:border-neutral-900 focus:bg-white transition-all text-neutral-900"
            />
            <button type="button" onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer">
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          {error && <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2">{error}</p>}
          <button type="submit" disabled={loading || newPassword.length < 6}
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-bold cursor-pointer">
            {loading ? 'Updating...' : 'Update password'}
            {!loading && <ArrowRight className="w-4 h-4" />}
          </button>
        </form>
      )}

      {step !== 'done' && (
        <div className="text-center">
          <button onClick={onBack} className="text-xs text-neutral-400 hover:text-neutral-700 cursor-pointer">
            ← Back to sign in
          </button>
        </div>
      )}
    </div>
  );
};
