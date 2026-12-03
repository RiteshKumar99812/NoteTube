import React from 'react';
import { CheckCircle2, Loader } from 'lucide-react';
import type { VideoNotes } from '../types/notes';
import { friendlyError } from '../utils/errors';
import { getToken } from '../services/auth';

// ---------------------------------------------------------------------------
// Real progress stages that map to backend SSE events
// ---------------------------------------------------------------------------

export interface ProgressEvent {
  stage: string;
  message: string;
  percent: number;
  total_chunks?: number;
  chunk_index?: number;
}

const STAGE_LABELS: Record<string, string> = {
  transcript:  'Fetching transcript',
  chunks:      'Analysing content',
  map:         'Processing segments',
  reduce:      'Merging segments',
  generate:    'Generating notes',
  embeddings:  'Indexing for chat',
  saving:      'Saving',
  cached:      'Loading cached notes',
};

// ---------------------------------------------------------------------------
// Hook — connect to the SSE stream and return live progress + final notes
// ---------------------------------------------------------------------------

export function useNoteGeneration(
  videoId: string | null,
  startSeconds: number | undefined,
  endSeconds: number | undefined,
  onDone: (notes: VideoNotes) => void,
  onError: (msg: string) => void
) {
  const [events, setEvents] = React.useState<ProgressEvent[]>([]);
  const [percent, setPercent] = React.useState(0);
  const [currentMessage, setCurrentMessage] = React.useState('Starting…');

  React.useEffect(() => {
    if (!videoId) return;

    const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8000';
    setEvents([]);
    setPercent(0);
    setCurrentMessage('Connecting…');

    let cancelled = false;

    fetch(`${API_BASE}/api/generate-notes/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
      },
      body: JSON.stringify({
        video_id: videoId,
        ...(startSeconds != null ? { start_seconds: startSeconds } : {}),
        ...(endSeconds   != null ? { end_seconds:   endSeconds   } : {}),
      }),
    }).then(async (res) => {
      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({ detail: 'Server error' }));
        if (!cancelled) onError(err.detail || 'Failed to generate notes');
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (!cancelled) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n\n');
        buffer = lines.pop() ?? '';

        for (const block of lines) {
          const eventLine = block.split('\n').find(l => l.startsWith('event: '));
          const dataLine  = block.split('\n').find(l => l.startsWith('data: '));
          if (!eventLine || !dataLine) continue;

          const event = eventLine.slice(7).trim();
          const data = JSON.parse(dataLine.slice(6));

          if (event === 'progress') {
            const ev: ProgressEvent = data;
            setEvents(prev => [...prev, ev]);
            setPercent(ev.percent);
            setCurrentMessage(ev.message);
          } else if (event === 'done') {
            if (!cancelled) onDone(data.notes as VideoNotes);
          } else if (event === 'error') {
            if (!cancelled) onError(friendlyError(data.message || ''));
          }
        }
      }
    }).catch((err) => {
      if (!cancelled) onError(friendlyError(err.message || 'Network error'));
    });

    return () => { cancelled = true; };
  }, [videoId, startSeconds, endSeconds]);

  return { events, percent, currentMessage };
}

// ---------------------------------------------------------------------------
// Visual component
// ---------------------------------------------------------------------------

interface LoadingSkeletonProps {
  videoId: string;
  startSeconds?: number;
  endSeconds?: number;
  onDone: (notes: VideoNotes) => void;
  onError: (msg: string) => void;
}

export const LoadingSkeleton: React.FC<LoadingSkeletonProps> = ({ videoId, startSeconds, endSeconds, onDone, onError }) => {
  const { events, percent, currentMessage } = useNoteGeneration(videoId, startSeconds, endSeconds, onDone, onError);

  // Collect unique completed stages
  const completedStages = [...new Set(events.map(e => e.stage))];
  const isLongVideo = events.some(e => e.stage === 'map' || e.stage === 'reduce');
  const totalChunks = events.find(e => e.total_chunks != null)?.total_chunks ?? 0;
  const processedChunks = events.filter(e => e.stage === 'map').length;

  const displayStages = isLongVideo
    ? ['transcript', 'chunks', 'map', 'reduce', 'embeddings', 'saving']
    : ['transcript', 'chunks', 'generate', 'embeddings', 'saving'];

  return (
    <div className="max-w-4xl mx-auto px-4 pb-16 animate-in fade-in duration-300">
      <div className="mb-8 bg-white/95 backdrop-blur-md border border-neutral-200/90 rounded-2xl p-6 shadow-md">

        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-red-50 border border-red-200/60 flex items-center justify-center">
              <Loader className="w-5 h-5 text-red-600 animate-spin" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-red-600">
                Synthesizing Study Notes
              </p>
              <h3 className="text-base sm:text-lg font-bold text-neutral-900 mt-0.5 transition-all duration-300">
                {currentMessage}
              </h3>
            </div>
          </div>
          <div className="text-right">
            <span className="text-xl font-mono font-bold text-neutral-900">{percent}%</span>
            <p className="text-[11px] text-neutral-400 font-medium">Complete</p>
          </div>
        </div>

        {/* Progress bar */}
        <div className="w-full bg-neutral-100 rounded-full h-2.5 overflow-hidden mb-5">
          <div
            className="h-full bg-red-600 rounded-full transition-all duration-500 ease-out"
            style={{ width: `${percent}%` }}
          />
        </div>

        {/* Long video chunk counter */}
        {isLongVideo && totalChunks > 0 && (
          <div className="mb-4 text-xs text-neutral-500 font-medium">
            Segments processed: <span className="font-bold text-neutral-800">{processedChunks}</span> / {totalChunks}
          </div>
        )}

        {/* Stage pills */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-neutral-100">
          {displayStages.map((stage) => {
            const done = completedStages.includes(stage);
            const active = !done && currentMessage === (STAGE_LABELS[stage] ?? stage);
            return (
              <div
                key={stage}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all duration-300
                  ${done
                    ? 'bg-red-50 border-red-200 text-red-700'
                    : active
                    ? 'bg-neutral-100 border-neutral-300 text-neutral-700 animate-pulse'
                    : 'bg-neutral-50 border-neutral-200 text-neutral-400'}`}
              >
                {done
                  ? <CheckCircle2 className="w-3 h-3" />
                  : <span className="w-1.5 h-1.5 rounded-full bg-current" />}
                {STAGE_LABELS[stage] ?? stage}
              </div>
            );
          })}
        </div>
      </div>

      {/* Skeleton content */}
      <div className="bg-white border border-neutral-200 rounded-2xl p-8 sm:p-12 shadow-xs space-y-8 animate-pulse">
        <div className="space-y-3 pb-6 border-b border-neutral-100">
          <div className="h-4 w-32 bg-neutral-200 rounded-full" />
          <div className="h-9 w-3/4 bg-neutral-200 rounded-xl" />
          <div className="h-4 w-48 bg-neutral-100 rounded-full" />
        </div>
        <div className="p-6 rounded-xl bg-neutral-50/70 border border-neutral-200/80 space-y-3">
          <div className="h-4 w-28 bg-neutral-200 rounded-full" />
          <div className="space-y-2">
            <div className="h-3.5 w-full bg-neutral-200 rounded-full" />
            <div className="h-3.5 w-5/6 bg-neutral-200 rounded-full" />
            <div className="h-3.5 w-4/6 bg-neutral-200 rounded-full" />
          </div>
        </div>
        <div className="space-y-6 pt-4">
          <div className="h-6 w-56 bg-neutral-200 rounded-full" />
          {[1, 2].map((i) => (
            <div key={i} className="p-6 rounded-xl border border-neutral-200 space-y-4">
              <div className="flex justify-between items-center">
                <div className="h-5 w-1/3 bg-neutral-200 rounded-lg" />
                <div className="h-5 w-16 bg-neutral-100 rounded-full" />
              </div>
              <div className="space-y-2.5 pl-4">
                <div className="h-3.5 w-full bg-neutral-100 rounded-full" />
                <div className="h-3.5 w-11/12 bg-neutral-100 rounded-full" />
                <div className="h-3.5 w-4/5 bg-neutral-100 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
