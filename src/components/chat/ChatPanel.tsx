import React, { useState, useRef, useEffect } from 'react';
import { X, Send, Bot, User, Sparkles, RefreshCw } from 'lucide-react';
import type { VideoNotes } from '../../types/notes';
import { friendlyError } from '../../utils/errors';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8000';

// ---------------------------------------------------------------------------
// Templates
// ---------------------------------------------------------------------------

const TEMPLATES = [
  { id: 'cornell',    label: 'Cornell Notes',   desc: 'Cue questions + notes + summary' },
  { id: 'executive',  label: 'Executive Brief', desc: 'Ultra-concise, key insights only' },
  { id: 'exam_prep',  label: 'Exam Prep',       desc: 'More questions, flashcard glossary' },
  { id: 'mindmap',    label: 'Mind Map',        desc: 'Hierarchical outline structure' },
  { id: 'simple',     label: 'Simple English',  desc: 'No jargon, beginner-friendly' },
  { id: 'custom',     label: 'Custom…',         desc: 'Tell me exactly what you want' },
];

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  streaming?: boolean;
}

interface ChatPanelProps {
  isOpen: boolean;
  onClose: () => void;
  videoId: string | null;
  notes: VideoNotes | null;
  onNotesRestyled: (newNotes: VideoNotes) => void;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export const ChatPanel: React.FC<ChatPanelProps> = ({
  isOpen,
  onClose,
  videoId,
  notes,
  onNotesRestyled,
}) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [tab, setTab] = useState<'chat' | 'restyle'>('chat');
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [customInstruction, setCustomInstruction] = useState('');
  const [restyling, setRestyling] = useState(false);
  const [restyleError, setRestyleError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (isOpen && messages.length === 0 && notes) {
      setMessages([{
        id: 'welcome',
        role: 'assistant',
        content: `Hi! I've read the notes for **${notes.title}**. Ask me anything about the lecture — I'll answer from the transcript. You can also switch to the **Restyle** tab to reformat the notes in a different style.`,
      }]);
    }
  }, [isOpen, notes]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Reset when video changes
  useEffect(() => {
    setMessages([]);
    setRestyleError(null);
  }, [videoId]);

  const sendMessage = async () => {
    if (!input.trim() || sending || !videoId) return;

    const userMsg: Message = { id: Date.now().toString(), role: 'user', content: input.trim() };
    const assistantId = (Date.now() + 1).toString();
    const assistantMsg: Message = { id: assistantId, role: 'assistant', content: '', streaming: true };

    setMessages(prev => [...prev, userMsg, assistantMsg]);
    setInput('');
    setSending(true);

    try {
      const res = await fetch(`${API_BASE}/api/chat/${videoId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: userMsg.content }),
      });

      if (!res.ok || !res.body) {
        throw new Error(`Server error ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let full = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const text = decoder.decode(value);
        const lines = text.split('\n');
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const data = line.slice(6);
          if (data === '[DONE]') break;
          try {
            const parsed = JSON.parse(data);
            if (parsed.token) {
              full += parsed.token;
              setMessages(prev => prev.map(m =>
                m.id === assistantId ? { ...m, content: full } : m
              ));
            }
          } catch {}
        }
      }
      setMessages(prev => prev.map(m =>
        m.id === assistantId ? { ...m, streaming: false } : m
      ));
    } catch (err) {
      setMessages(prev => prev.map(m =>
        m.id === assistantId
          ? { ...m, content: friendlyError(err instanceof Error ? err.message : ''), streaming: false }
          : m
      ));
    } finally {
      setSending(false);
    }
  };

  const handleRestyle = async () => {
    if (!videoId || !selectedTemplate || restyling) return;
    if (selectedTemplate === 'custom' && !customInstruction.trim()) return;

    setRestyling(true);
    setRestyleError(null);

    try {
      const res = await fetch(`${API_BASE}/api/restyle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          video_id: videoId,
          template: selectedTemplate,
          custom_instruction: customInstruction,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Restyle failed');
      onNotesRestyled(data);
      setTab('chat');
      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        role: 'assistant',
        content: `Done! I've reformatted the notes as **${TEMPLATES.find(t => t.id === selectedTemplate)?.label}**. The notes panel has been updated.`,
      }]);
    } catch (err: unknown) {
      setRestyleError(friendlyError(err instanceof Error ? err.message : ''));
    } finally {
      setRestyling(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop (mobile) */}
      <div
        className="fixed inset-0 bg-neutral-900/30 z-30 lg:hidden"
        onClick={onClose}
      />

      {/* Panel */}
      <div className="fixed right-0 top-0 h-full w-full max-w-sm bg-white border-l border-neutral-200 shadow-2xl z-40 flex flex-col animate-in slide-in-from-right duration-200">

        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-200 shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-red-50 border border-red-200 flex items-center justify-center">
              <Bot className="w-4 h-4 text-red-600" />
            </div>
            <div>
              <p className="text-sm font-bold text-neutral-900">Notes Assistant</p>
              <p className="text-[10px] text-neutral-400 leading-none">
                {notes?.title ? notes.title.slice(0, 32) + (notes.title.length > 32 ? '…' : '') : 'No notes loaded'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-colors cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-neutral-200 shrink-0">
          {(['chat', 'restyle'] as const).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 py-2.5 text-xs font-bold tracking-wide uppercase transition-colors cursor-pointer
                ${tab === t ? 'text-red-600 border-b-2 border-red-600' : 'text-neutral-400 hover:text-neutral-700'}`}
            >
              {t === 'chat' ? '💬 Chat' : '✨ Restyle'}
            </button>
          ))}
        </div>

        {/* Chat tab */}
        {tab === 'chat' && (
          <>
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
              {!videoId && (
                <div className="text-center py-8 text-neutral-400 text-sm">
                  Generate notes for a video first to start chatting.
                </div>
              )}
              {messages.map(msg => (
                <div key={msg.id} className={`flex gap-2.5 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  {msg.role === 'assistant' && (
                    <div className="w-6 h-6 rounded-full bg-red-50 border border-red-200 flex items-center justify-center shrink-0 mt-0.5">
                      <Bot className="w-3.5 h-3.5 text-red-600" />
                    </div>
                  )}
                  <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed
                    ${msg.role === 'user'
                      ? 'bg-neutral-900 text-white rounded-br-sm'
                      : 'bg-neutral-50 border border-neutral-200 text-neutral-800 rounded-bl-sm'
                    }`}>
                    {msg.content || (msg.streaming && (
                      <span className="inline-flex gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-neutral-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                        <span className="w-1.5 h-1.5 rounded-full bg-neutral-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                        <span className="w-1.5 h-1.5 rounded-full bg-neutral-400 animate-bounce" style={{ animationDelay: '300ms' }} />
                      </span>
                    ))}
                    {msg.streaming && msg.content && (
                      <span className="inline-block w-0.5 h-4 bg-neutral-400 ml-0.5 animate-pulse align-middle" />
                    )}
                  </div>
                  {msg.role === 'user' && (
                    <div className="w-6 h-6 rounded-full bg-neutral-900 flex items-center justify-center shrink-0 mt-0.5">
                      <User className="w-3.5 h-3.5 text-white" />
                    </div>
                  )}
                </div>
              ))}
              <div ref={bottomRef} />
            </div>

            {/* Suggested questions */}
            {messages.length <= 1 && videoId && notes && (
              <div className="px-4 pb-2 flex flex-wrap gap-1.5 shrink-0">
                {[
                  `Summarise the main idea`,
                  `What are the key terms?`,
                  `Give me 3 exam tips`,
                ].map(q => (
                  <button
                    key={q}
                    onClick={() => { setInput(q); inputRef.current?.focus(); }}
                    className="text-xs px-2.5 py-1.5 rounded-full bg-neutral-50 border border-neutral-200 text-neutral-600 hover:bg-neutral-100 hover:border-neutral-300 transition-colors cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {/* Input */}
            <div className="px-4 py-3 border-t border-neutral-200 shrink-0">
              <div className="flex gap-2 items-end">
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  disabled={!videoId || sending}
                  placeholder={videoId ? 'Ask anything about this lecture…' : 'Generate notes first'}
                  rows={1}
                  className="flex-1 resize-none px-3.5 py-2.5 text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:outline-none focus:border-neutral-900 focus:bg-white transition-all text-neutral-900 disabled:opacity-50 max-h-32 overflow-y-auto"
                  style={{ lineHeight: '1.5' }}
                  onInput={e => {
                    const el = e.currentTarget;
                    el.style.height = 'auto';
                    el.style.height = Math.min(el.scrollHeight, 128) + 'px';
                  }}
                />
                <button
                  onClick={sendMessage}
                  disabled={!input.trim() || sending || !videoId}
                  className="w-9 h-9 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed text-white flex items-center justify-center transition-all shrink-0 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[10px] text-neutral-400 mt-1.5">Enter to send · Shift+Enter for new line</p>
            </div>
          </>
        )}

        {/* Restyle tab */}
        {tab === 'restyle' && (
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
            {!videoId ? (
              <p className="text-sm text-neutral-400 text-center py-8">Generate notes for a video first.</p>
            ) : (
              <>
                <div>
                  <p className="text-xs font-bold text-neutral-700 uppercase tracking-wider mb-2">Choose a template</p>
                  <div className="space-y-2">
                    {TEMPLATES.map(t => (
                      <button
                        key={t.id}
                        onClick={() => setSelectedTemplate(t.id)}
                        className={`w-full text-left px-3.5 py-3 rounded-xl border transition-all cursor-pointer
                          ${selectedTemplate === t.id
                            ? 'border-red-500 bg-red-50'
                            : 'border-neutral-200 bg-neutral-50 hover:border-neutral-300 hover:bg-white'
                          }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className={`text-sm font-semibold ${selectedTemplate === t.id ? 'text-red-700' : 'text-neutral-900'}`}>
                            {t.label}
                          </span>
                          {selectedTemplate === t.id && (
                            <span className="w-4 h-4 rounded-full bg-red-600 flex items-center justify-center">
                              <span className="text-white text-[10px]">✓</span>
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-neutral-500 mt-0.5">{t.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>

                {selectedTemplate === 'custom' && (
                  <div>
                    <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1.5">
                      Your instructions
                    </label>
                    <textarea
                      value={customInstruction}
                      onChange={e => setCustomInstruction(e.target.value)}
                      placeholder="e.g. Format as a 1-page cheat sheet with boxes, use numbered lists instead of bullets, add a 'Common mistakes' section…"
                      rows={4}
                      className="w-full px-3.5 py-2.5 text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:outline-none focus:border-neutral-900 focus:bg-white transition-all resize-none"
                    />
                  </div>
                )}

                {restyleError && (
                  <div className="bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5 text-xs text-red-700">
                    {restyleError}
                  </div>
                )}

                <button
                  onClick={handleRestyle}
                  disabled={!selectedTemplate || restyling || (selectedTemplate === 'custom' && !customInstruction.trim())}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-bold transition-all cursor-pointer shadow-sm shadow-red-600/30"
                >
                  {restyling ? (
                    <><RefreshCw className="w-4 h-4 animate-spin" /> Restyling…</>
                  ) : (
                    <><Sparkles className="w-4 h-4" /> Apply Template</>
                  )}
                </button>

                <p className="text-xs text-neutral-400 text-center">
                  This regenerates the notes — your original is still cached and can be regenerated anytime.
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </>
  );
};
