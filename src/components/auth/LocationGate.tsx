import React, { useState } from 'react';
import { MapPin, ArrowRight } from 'lucide-react';

interface LocationGateProps {
  onGranted: (coords: { latitude: number; longitude: number }) => void;
}

export const LocationGate: React.FC<LocationGateProps> = ({ onGranted }) => {
  const [requesting, setRequesting] = useState(false);
  const [denied, setDenied] = useState(false);

  const isChrome = navigator.userAgent.includes('Chrome') && !navigator.userAgent.includes('Edg');
  const isFirefox = navigator.userAgent.includes('Firefox');
  const isSafari = navigator.userAgent.includes('Safari') && !navigator.userAgent.includes('Chrome');

  const handleRequest = () => {
    setRequesting(true);
    setDenied(false);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setRequesting(false);
        onGranted({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
      },
      () => {
        setRequesting(false);
        setDenied(true);
      },
      { timeout: 15000, maximumAge: 0 }
    );
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#ECEEF2]">
      <header className="w-full bg-white border-b border-neutral-200 px-6 sm:px-10 py-4 flex items-center">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-red-600 flex items-center justify-center text-white">
            <svg className="w-4 h-4 fill-current ml-0.5" viewBox="0 0 24 24">
              <path d="M19.615 3.184c-3.604-.246-11.631-.245-15.23 0-3.897.266-4.356 2.62-4.385 8.816.029 6.185.484 8.549 4.385 8.816 3.6.245 11.626.246 15.23 0 3.897-.266 4.356-2.62 4.385-8.816-.029-6.185-.484-8.549-4.385-8.816zm-10.615 12.816v-8l8 3.993-8 4.007z" />
            </svg>
          </div>
          <span className="font-editorial text-2xl font-bold text-neutral-900">NoteTube</span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="bg-white border border-neutral-200 rounded-3xl p-8 shadow-sm max-w-md w-full text-center">
          <div className="w-16 h-16 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center mx-auto mb-5">
            <MapPin className="w-8 h-8 text-red-600" />
          </div>

          <h2 className="font-editorial text-2xl font-bold text-neutral-900 mb-2">
            Location access required
          </h2>
          <p className="text-sm text-neutral-500 mb-6 leading-relaxed">
            NoteTube uses your location to protect your account — we'll alert you if someone signs in from an unexpected place. We never share or store your exact address.
          </p>

          {!denied ? (
            <button
              onClick={handleRequest}
              disabled={requesting}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-bold tracking-wide transition-all cursor-pointer shadow-md shadow-red-600/30"
            >
              {requesting ? 'Waiting for permission...' : 'Allow location access'}
              {!requesting && <ArrowRight className="w-4 h-4" />}
            </button>
          ) : (
            <div className="space-y-4">
              <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-left">
                <p className="text-sm font-semibold text-amber-900 mb-1">Location was blocked</p>
                <p className="text-xs text-amber-700 leading-relaxed">
                  You've previously denied location access. To allow it, update your browser settings:
                </p>
              </div>

              <div className="bg-neutral-50 border border-neutral-200 rounded-xl px-4 py-3 text-left space-y-2">
                {isChrome && (
                  <div className="text-xs text-neutral-700 space-y-1">
                    <p className="font-semibold">Chrome:</p>
                    <ol className="list-decimal list-inside space-y-0.5 text-neutral-600">
                      <li>Click the 🔒 lock icon in the address bar</li>
                      <li>Click <strong>Site settings</strong></li>
                      <li>Change <strong>Location</strong> to <strong>Allow</strong></li>
                      <li>Reload the page</li>
                    </ol>
                  </div>
                )}
                {isFirefox && (
                  <div className="text-xs text-neutral-700 space-y-1">
                    <p className="font-semibold">Firefox:</p>
                    <ol className="list-decimal list-inside space-y-0.5 text-neutral-600">
                      <li>Click the shield icon in the address bar</li>
                      <li>Click <strong>Connection Secure</strong> → <strong>More Information</strong></li>
                      <li>Go to <strong>Permissions</strong> tab</li>
                      <li>Remove the block on <strong>Access Your Location</strong></li>
                      <li>Reload the page</li>
                    </ol>
                  </div>
                )}
                {isSafari && (
                  <div className="text-xs text-neutral-700 space-y-1">
                    <p className="font-semibold">Safari:</p>
                    <ol className="list-decimal list-inside space-y-0.5 text-neutral-600">
                      <li>Open <strong>Safari</strong> → <strong>Settings for This Website</strong></li>
                      <li>Change <strong>Location</strong> to <strong>Allow</strong></li>
                      <li>Reload the page</li>
                    </ol>
                  </div>
                )}
                {!isChrome && !isFirefox && !isSafari && (
                  <p className="text-xs text-neutral-600">
                    Open your browser's site settings for this page, change Location to Allow, then reload.
                  </p>
                )}
              </div>

              <button
                onClick={handleRequest}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-neutral-900 hover:bg-neutral-700 text-white text-sm font-bold tracking-wide transition-all cursor-pointer"
              >
                Try again
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </main>

      <footer className="w-full bg-white border-t border-neutral-200 py-4 px-6 text-center text-xs text-neutral-500">
        NoteTube • Free Video Lecture Notes &amp; Quizzes
      </footer>
    </div>
  );
};
