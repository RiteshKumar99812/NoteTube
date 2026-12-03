import React, { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, Loader } from 'lucide-react';

/**
 * Handles the /revoke-session?secret=xxx deep link from security alert emails.
 * The actual revocation is done server-side by the GET /revoke-session endpoint
 * which returns an HTML page. This component just redirects there so the
 * backend handles it, then brings the user back to the app.
 */
export const RevokeSessionPage: React.FC = () => {
  const [status, setStatus] = useState<'loading' | 'done' | 'error'>('loading');
  const [message, setMessage] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const secret = params.get('secret');

    if (!secret) {
      setStatus('error');
      setMessage('Invalid link. No session secret found.');
      return;
    }

    const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8000';
    fetch(`${API_BASE}/revoke-session?secret=${encodeURIComponent(secret)}`)
      .then(async (res) => {
        // The backend returns HTML — we just check if it succeeded
        if (res.ok) {
          setStatus('done');
          setMessage('That session has been signed out. If you don\'t recognise this activity, please change your password.');
        } else {
          setStatus('error');
          setMessage('Invalid or already used link.');
        }
      })
      .catch(() => {
        setStatus('error');
        setMessage('Could not reach the server. Please try again later.');
      });
  }, []);

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#ECEEF2]">
      <header className="w-full bg-white border-b border-neutral-200 px-6 py-4 flex items-center">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-red-600 flex items-center justify-center text-white">
            <svg className="w-4 h-4 fill-current ml-0.5" viewBox="0 0 24 24">
              <path d="M19.615 3.184c-3.604-.246-11.631-.245-15.23 0-3.897.266-4.356 2.62-4.385 8.816.029 6.185.484 8.549 4.385 8.816 3.6.245 11.626.246 15.23 0 3.897-.266 4.356-2.62 4.385-8.816-.029-6.185-.484-8.549-4.385-8.816zm-10.615 12.816v-8l8 3.993-8 4.007z" />
            </svg>
          </div>
          <span className="font-editorial text-2xl font-bold text-neutral-900">NoteTube</span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4">
        <div className="bg-white border border-neutral-200 rounded-3xl p-8 shadow-sm max-w-md w-full text-center">
          {status === 'loading' && (
            <>
              <Loader className="w-12 h-12 text-neutral-400 animate-spin mx-auto mb-4" />
              <h2 className="font-editorial text-xl font-bold text-neutral-900">Revoking session...</h2>
            </>
          )}
          {status === 'done' && (
            <>
              <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-4" />
              <h2 className="font-editorial text-xl font-bold text-neutral-900 mb-2">Session signed out</h2>
              <p className="text-sm text-neutral-500 mb-6">{message}</p>
              <a
                href="/"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-neutral-900 hover:bg-neutral-700 text-white text-sm font-bold transition-all"
              >
                Back to NoteTube
              </a>
            </>
          )}
          {status === 'error' && (
            <>
              <XCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
              <h2 className="font-editorial text-xl font-bold text-neutral-900 mb-2">Something went wrong</h2>
              <p className="text-sm text-neutral-500 mb-6">{message}</p>
              <a
                href="/"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-neutral-900 hover:bg-neutral-700 text-white text-sm font-bold transition-all"
              >
                Back to NoteTube
              </a>
            </>
          )}
        </div>
      </main>

      <footer className="w-full bg-white border-t border-neutral-200 py-4 px-6 text-center text-xs text-neutral-500">
        NoteTube Security
      </footer>
    </div>
  );
};
