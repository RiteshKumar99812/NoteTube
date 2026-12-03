import React, { useState } from 'react';
import { Clock, ArrowRight, Scissors } from 'lucide-react';

interface TimeRangePickerProps {
  durationSeconds: number;
  onConfirm: (startSeconds: number, endSeconds: number) => void;
  onSkip: () => void; // process full video anyway
}

function parseTime(input: string): number | null {
  const clean = input.trim();
  // Formats: "1:30:00", "90:00", "5400", "1h30m", "90m"
  if (/^\d+$/.test(clean)) return parseInt(clean);

  const hms = clean.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/);
  if (hms) {
    const h = parseInt(hms[1]);
    const m = parseInt(hms[2]);
    const s = hms[3] ? parseInt(hms[3]) : 0;
    if (hms[3]) return h * 3600 + m * 60 + s; // H:MM:SS
    return h * 60 + m;                          // MM:SS
  }

  const human = clean.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i);
  if (human && clean.length > 0) {
    return (parseInt(human[1] || '0') * 3600) +
           (parseInt(human[2] || '0') * 60) +
            parseInt(human[3] || '0');
  }
  return null;
}

function formatDuration(s: number): string {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

function toHMS(s: number): string {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}`;
  return `${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}`;
}

// Preset sections for common long video patterns
function getPresets(duration: number) {
  const h = duration / 3600;
  if (h >= 8) return [
    { label: 'First 2 hours',  start: 0,              end: 7200 },
    { label: 'Hours 2–4',      start: 7200,            end: 14400 },
    { label: 'Hours 4–6',      start: 14400,           end: 21600 },
    { label: 'Last 2 hours',   start: duration - 7200, end: duration },
  ];
  if (h >= 5) return [
    { label: 'First half',     start: 0,              end: Math.floor(duration / 2) },
    { label: 'Second half',    start: Math.floor(duration / 2), end: duration },
    { label: 'First 2 hours',  start: 0,              end: 7200 },
  ];
  return [
    { label: 'First half',     start: 0,              end: Math.floor(duration / 2) },
    { label: 'Second half',    start: Math.floor(duration / 2), end: duration },
    { label: 'First 90 min',   start: 0,              end: 5400 },
  ];
}

export const TimeRangePicker: React.FC<TimeRangePickerProps> = ({
  durationSeconds,
  onConfirm,
  onSkip,
}) => {
  const [startInput, setStartInput] = useState('0:00');
  const [endInput, setEndInput] = useState(toHMS(durationSeconds));
  const [error, setError] = useState<string | null>(null);

  const presets = getPresets(durationSeconds);

  const applyPreset = (start: number, end: number) => {
    setStartInput(toHMS(start));
    setEndInput(toHMS(Math.min(end, durationSeconds)));
    setError(null);
  };

  const handleConfirm = () => {
    const start = parseTime(startInput);
    const end = parseTime(endInput);

    if (start === null) { setError('Invalid start time. Use format like 1:30:00 or 90m.'); return; }
    if (end === null)   { setError('Invalid end time. Use format like 2:00:00 or 2h.'); return; }
    if (start >= end)   { setError('Start time must be before end time.'); return; }
    if (end > durationSeconds) { setError(`End time exceeds video length (${toHMS(durationSeconds)}).`); return; }
    if (end - start < 60) { setError('Selected range is too short (minimum 1 minute).'); return; }

    setError(null);
    onConfirm(start, end);
  };

  const startSecs = parseTime(startInput) ?? 0;
  const endSecs   = parseTime(endInput)   ?? durationSeconds;
  const rangeDuration = Math.max(0, endSecs - startSecs);

  return (
    <div className="mt-5 max-w-xl mx-auto bg-white rounded-2xl border border-amber-200 shadow-sm p-5 text-left animate-in fade-in slide-in-from-bottom-2 duration-300">
      {/* Header */}
      <div className="flex items-start gap-3 mb-4">
        <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
          <Scissors className="w-4 h-4 text-amber-600" />
        </div>
        <div>
          <p className="text-sm font-bold text-neutral-900">Long video detected</p>
          <p className="text-xs text-neutral-500 mt-0.5">
            This video is <span className="font-semibold text-neutral-700">{formatDuration(durationSeconds)}</span> long.
            Pick a section to generate notes for, or process the whole thing.
          </p>
        </div>
      </div>

      {/* Quick presets */}
      <div className="mb-4">
        <p className="text-xs font-semibold text-neutral-500 uppercase tracking-wider mb-2">Quick select</p>
        <div className="flex flex-wrap gap-2">
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => applyPreset(p.start, p.end)}
              className="text-xs px-3 py-1.5 rounded-full bg-neutral-50 border border-neutral-200 text-neutral-700 hover:bg-amber-50 hover:border-amber-300 hover:text-amber-800 transition-all cursor-pointer font-medium"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Custom range inputs */}
      <div className="flex items-center gap-3 mb-3">
        <div className="flex-1">
          <label className="block text-xs font-semibold text-neutral-600 mb-1">From</label>
          <div className="flex items-center gap-2 px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl focus-within:border-neutral-900 transition-colors">
            <Clock className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
            <input
              type="text"
              value={startInput}
              onChange={(e) => { setStartInput(e.target.value); setError(null); }}
              placeholder="0:00"
              className="bg-transparent text-sm font-mono text-neutral-900 focus:outline-none w-full"
            />
          </div>
        </div>
        <ArrowRight className="w-4 h-4 text-neutral-400 mt-5 shrink-0" />
        <div className="flex-1">
          <label className="block text-xs font-semibold text-neutral-600 mb-1">To</label>
          <div className="flex items-center gap-2 px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl focus-within:border-neutral-900 transition-colors">
            <Clock className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
            <input
              type="text"
              value={endInput}
              onChange={(e) => { setEndInput(e.target.value); setError(null); }}
              placeholder={toHMS(durationSeconds)}
              className="bg-transparent text-sm font-mono text-neutral-900 focus:outline-none w-full"
            />
          </div>
        </div>
      </div>

      {/* Range preview */}
      {rangeDuration > 0 && !error && (
        <p className="text-xs text-neutral-500 mb-3">
          Selected: <span className="font-semibold text-neutral-700">{formatDuration(rangeDuration)}</span>
          {' '}of content ({toHMS(startSecs)} → {toHMS(Math.min(endSecs, durationSeconds))})
        </p>
      )}

      {error && (
        <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3">{error}</p>
      )}

      <p className="text-[11px] text-neutral-400 mb-3">
        Format: <code className="bg-neutral-100 px-1 rounded">1:30:00</code> or <code className="bg-neutral-100 px-1 rounded">1h30m</code> or <code className="bg-neutral-100 px-1 rounded">5400</code> (seconds)
      </p>

      {/* Actions */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleConfirm}
          className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold transition-all cursor-pointer shadow-sm shadow-red-600/30"
        >
          <Scissors className="w-3.5 h-3.5" />
          Generate for this section
        </button>
        <button
          type="button"
          onClick={onSkip}
          className="px-4 py-2.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-sm font-semibold transition-all cursor-pointer border border-neutral-200"
        >
          Full video
        </button>
      </div>
    </div>
  );
};
