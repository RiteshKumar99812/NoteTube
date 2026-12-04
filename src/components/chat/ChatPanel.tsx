import React, { useState, useRef, useEffect } from 'react';
import { X, Send, Bot, User, Sparkles, RefreshCw, Wand2 } from 'lucide-react';
import type { VideoNotes } from '../../types/notes';
import { friendlyError } from '../../utils/errors';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8001';

const TEMPLATES = [
  { id: 'cornell',   label: 'Cornell Notes',   desc: 'Cue questions + notes + summary' },
  { id: 'executive', label: 'Executive Brief', desc: 'Ultra-concise, key insights only' },
  { id: 'exam_prep', label: 'Exam Prep',       desc: 'More questions, flashcard glossary' },
  { id: 'mindmap',   label: 'Mind Map',        desc: 'Hierarchical outline structure' },
  { id: 'simple',    label: 'Simple English',  desc: 'No jargon, beginner-friendly' },
  { id: 'custom',    label: 'Custom…',         desc: 'Tell me exactly what you want' },
];

const RESTYLE_TRIGGERS: Record<string, string> = {
  'cornell': 'cornell',
  'executive brief': 'executive',
  'executive': 'executive',
  'exam prep': 'exam_prep',
  'exam': 'exam_prep',
  'mind map': 'mindmap',
  'mindmap': 'mindmap',
  'simple': 'simple',
  'beginner': 'simple',
};

function detectRestyleIntent(text: string): string | null {
  const lower = text.toLowerCase();
  for (const [trigger, id] of Object.entries(RESTYLE_TRIGGERS)) {
    if (lower.includes(trigger)) return id;
  }
  if (lower.includes('reformat') || lower.includes('restyle') || lower.includes('template') || lower.includes('format')) {
    return 'custom';
  }
  return null;
}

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
  isGenerating?: boolean;
  onNotesRestyled: (newNotes: VideoNotes) => void;
  onInstructionSet: (instruction: string) => void;
}

export const ChatPanel: React.FC<ChatPanelProps> = ({
  isOpen,
  onClose,
  videoId,
  notes,
  isGenerating = false,
  onNotesRestyled,
  onInstructionSet,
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

  const hasNotes = !!notes;
  const hasVideo = !!videoId;
  const isPreGenMode = hasVideo && !hasNotes && !isGenerating;
  const isGeneratingMode = isGenerating && !hasNotes;

  useEffect(() => {
    if (isOpen && messages.length === 0) {
      if (hasNotes && notes) {
        setMessages([{
          id: 'welcome',
          role: 'assistant',
          content: `Notes ready for **${notes.title.slice(0, 50)}**. Ask me anything, or switch to Restyle to change the format.`,
        }]);
      } else if (isPreGenMode) {
        setMessages([{
          id: 'pre-gen',
          role: 'assistant',
          content: `Video detected! Tell me how you'd like the notes formatted before I generate them — e.g. "Make it Cornell notes", "Focus on exam prep", or "Keep it very concise". Or just click Generate and I'll use the default format.`,
        }]);
      }
    }
  }, [isOpen, hasNotes, isPreGenMode]);

  useEffect(() => {
    if (isGeneratingMode && messages.length > 0) {
      const last = messages[messages.length - 1];
      if (last.role !== 'assistant' || !last.content.includes('generating')) {
        setMessages(prev => [...prev, {
          id: 'generating',
          role: 'assistant',
          content: 'Generating your notes now… I\'ll be ready to answer questions once they\'re done.',
        }]);
      }
    }
  }, [isGeneratingMode]);

  useEffect(() => {
    if (hasNotes && notes && messages.some(m => m.id === 'generating')) {
      setMessages(prev => prev.filter(m => m.id !== 'generating').concat({
        id: 'notes-ready',
        role: 'assistant',
        content: `Notes are ready! Ask me anything about **${notes.title.slice(0, 50)}**, or use the Restyle tab to reformat them.`,
      }));
    }
  }, [hasNotes]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    setMessages([]);
    setRestyleError(null);
    setSelectedTemplate('');
    setCustomInstruction('');
  }, [videoId]);

  const sendMessage = async () => {
    if (!input.trim() || sending) return;
    const text = input.trim();

    if (isPreGenMode) {
      const userMsg: Message = { id: Date.now().toString(), role: 'user', content: text };
      setMessages(prev => [...prev, userMsg, {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: `Got it! I'll apply that style when generating: "${text}". Click Generate Notes now.`,
      }]);
      onInstructionSet(text);
      setInput('');
      return;
    }

    if (!videoId || !hasNotes) {
      setInput('');
      return;
    }

    const restyleId = detectRestyleIntent(text);
    if (restyleId) {
      const userMsg: Message = { id: Date.now().toString(), role: 'user', content: text };
      setMessages(prev => [...prev, userMsg]);
      setInput('');
      await triggerRestyle(restyleId === 'custom' ? text : restyleId, restyleId === 'custom' ? text : '');
      return;
    }

    const userMsg: Message = { id: Date.now().toString(), role: 'user', content: text };
    const assistantId = (Date.now() + 1).toString();
    setMessages(prev => [...prev, userMsg, { id: assistantId, role: 'assistant', content: '', streaming: true }]);
    setInput('');
    setSending(true);

    try {
      const res = await fetch(`${API_BASE}/api/chat/${videoId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: text }),
      });

      if (!res.ok || !res.body) throw new Error(`Server error ${res.status}`);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let full = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        for (const line of decoder.decode(value).split('\n')) {
          if (!line.startsWith('data: ')) continue;
          const data = line.slice(6);
          if (data === '[DONE]') break;
          try {
            const parsed = JSON.parse(data);
            if (parsed.token) {
              full += parsed.token;
              setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, content: full } : m));
            }
          } catch {}
        }
      }
      setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, streaming: false } : m));
    } catch (err) {
      setMessages(prev => prev.map(m =>
        m.id === assistantId ? { ...m, content: friendlyError(err instanceof Error ? err.message : ''), streaming: false } : m
      ));
    } finally {
      setSending(false);
    }
  };

  const triggerRestyle = async (templateId: string, customText: string) => {
    if (!videoId) return;
    setRestyling(true);
    setRestyleError(null);
    const assistantId = Date.now().toString();
    setMessages(prev => [...prev, { id: assistantId, role: 'assistant', content: '', streaming: true }]);

    try {
      const res = await fetch(`${API_BASE}/api/restyle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ video_id: videoId, template: templateId, custom_instruction: customText }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Restyle failed');
      onNotesRestyled(data);
      setMessages(prev => prev.map(m =>
        m.id === assistantId ? { ...m, content: `Done! Notes reformatted as **${TEMPLATES.find(t => t.id === templateId)?.label || 'custom style'}**.`, streaming: false } : m
      ));
    } catch (err: unknown) {
      const msg = friendlyError(err instanceof Error ? err.message : '');
      setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, content: msg, streaming: false } : m));
    } finally {
      setRestyling(false);
    }
  };

  const handleRestyle = () => {
    if (!selectedTemplate || restyling) return;
    if (selectedTemplate === 'custom' && !customInstruction.trim()) return;
    triggerRestyle(selectedTemplate, customInstruction);
    setTab('chat');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  };

  if (!isOpen) return null;

  const inputPlaceholder = isPreGenMode
    ? 'Describe how you want the notes (e.g. "Cornell notes, focus on formulas")…'
    : isGeneratingMode
    ? 'Notes are generating, please wait…'
    : !hasNotes
    ? 'Paste a video URL first…'
    : 'Ask anything about this lecture, or say "make it Cornell notes"…';

  return (
    <>
      <div className="fixed inset-0 bg-neutral-900/30 z-30 lg:hidden" onClick={onClose} />

      <div className="fixed right-0 top-0 h-full w-full sm:w-96 bg-white border-l border-neutral-200 shadow-2xl z-40 flex flex-col animate-in slide-in-from-right duration-200">

        <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-200 shrink-0 bg-white">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-red-50 border border-red-200 flex items-center justify-center">
              <Bot className="w-4 h-4 text-red-600" />
            </div>
            <div>
              <p className="text-sm font-bold text-neutral-900">Notes Assistant</p>
              <p className="text-[10px] text-neutral-400 leading-none">
                {isGeneratingMode ? '⏳ Generating notes…' : hasNotes && notes ? notes.title.slice(0, 36) + (notes.title.length > 36 ? '…' : '') : isPreGenMode ? '✅ Video detected — set style' : 'Paste a video URL to start'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-colors cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex border-b border-neutral-200 shrink-0">
          {(['chat', 'restyle'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`flex-1 py-2.5 text-xs font-bold tracking-wide uppercase transition-colors cursor-pointer ${tab === t ? 'text-red-600 border-b-2 border-red-600' : 'text-neutral-400 hover:text-neutral-700'}`}>
              {t === 'chat' ? '💬 Chat' : '✨ Restyle'}
            </button>
          ))}
        </div>

        {tab === 'chat' && (
          <>
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
              {isPreGenMode && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5 text-xs text-amber-800 font-medium">
                  <Wand2 className="w-3.5 h-3.5 inline mr-1" />
                  Tell me your style preference before generating — it will shape the whole output.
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
                    ${msg.role === 'user' ? 'bg-neutral-900 text-white rounded-br-sm' : 'bg-neutral-50 border border-neutral-200 text-neutral-800 rounded-bl-sm'}`}>
                    {msg.content || (msg.streaming && (
                      <span className="inline-flex gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-neutral-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                        <span className="w-1.5 h-1.5 rounded-full bg-neutral-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                        <span className="w-1.5 h-1.5 rounded-full bg-neutral-400 animate-bounce" style={{ animationDelay: '300ms' }} />
                      </span>
                    ))}
                    {msg.streaming && msg.content && <span className="inline-block w-0.5 h-4 bg-neutral-400 ml-0.5 animate-pulse align-middle" />}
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

            {hasNotes && messages.length <= 2 && (
              <div className="px-4 pb-2 flex flex-wrap gap-1.5 shrink-0">
                {['Summarise the main idea', 'What are the key terms?', 'Make it Cornell notes', 'Give me 3 exam tips'].map(q => (
                  <button key={q} onClick={() => { setInput(q); inputRef.current?.focus(); }}
                    className="text-xs px-2.5 py-1.5 rounded-full bg-neutral-50 border border-neutral-200 text-neutral-600 hover:bg-neutral-100 transition-colors cursor-pointer">
                    {q}
                  </button>
                ))}
              </div>
            )}

            {isPreGenMode && (
              <div className="px-4 pb-2 flex flex-wrap gap-1.5 shrink-0">
                {['Cornell notes', 'Exam prep', 'Executive brief', 'Very concise', 'Beginner-friendly'].map(q => (
                  <button key={q} onClick={() => { setInput(q); inputRef.current?.focus(); }}
                    className="text-xs px-2.5 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 transition-colors cursor-pointer">
                    {q}
                  </button>
                ))}
              </div>
            )}

            <div className="px-4 py-3 border-t border-neutral-200 shrink-0">
              <div className="flex gap-2 items-end">
                <textarea ref={inputRef} value={input} onChange={e => setInput(e.target.value)} onKeyDown={handleKeyDown}
                  disabled={isGeneratingMode || (!hasVideo)}
                  placeholder={inputPlaceholder} rows={1}
                  className="flex-1 resize-none px-3.5 py-2.5 text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:outline-none focus:border-neutral-900 focus:bg-white transition-all text-neutral-900 disabled:opacity-50 max-h-32 overflow-y-auto"
                  style={{ lineHeight: '1.5' }}
                  onInput={e => { const el = e.currentTarget; el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 128) + 'px'; }}
                />
                <button onClick={sendMessage} disabled={!input.trim() || sending || isGeneratingMode || !hasVideo}
                  className="w-9 h-9 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed text-white flex items-center justify-center transition-all shrink-0 cursor-pointer">
                  <Send className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[10px] text-neutral-400 mt-1.5">
                {isPreGenMode ? 'Describe your style → click Generate' : 'Enter to send · say "Cornell notes" to restyle'}
              </p>
            </div>
          </>
        )}

        {tab === 'restyle' && (
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
            {!hasNotes ? (
              <p className="text-sm text-neutral-400 text-center py-8">
                {isPreGenMode ? 'Use the Chat tab to set your style before generating.' : 'Generate notes first.'}
              </p>
            ) : (
              <>
                <div>
                  <p className="text-xs font-bold text-neutral-700 uppercase tracking-wider mb-2">Choose a template</p>
                  <div className="space-y-2">
                    {TEMPLATES.map(t => (
                      <button key={t.id} onClick={() => setSelectedTemplate(t.id)}
                        className={`w-full text-left px-3.5 py-3 rounded-xl border transition-all cursor-pointer ${selectedTemplate === t.id ? 'border-red-500 bg-red-50' : 'border-neutral-200 bg-neutral-50 hover:border-neutral-300 hover:bg-white'}`}>
                        <div className="flex items-center justify-between">
                          <span className={`text-sm font-semibold ${selectedTemplate === t.id ? 'text-red-700' : 'text-neutral-900'}`}>{t.label}</span>
                          {selectedTemplate === t.id && <span className="w-4 h-4 rounded-full bg-red-600 flex items-center justify-center"><span className="text-white text-[10px]">✓</span></span>}
                        </div>
                        <p className="text-xs text-neutral-500 mt-0.5">{t.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>
                {selectedTemplate === 'custom' && (
                  <div>
                    <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1.5">Your instructions</label>
                    <textarea value={customInstruction} onChange={e => setCustomInstruction(e.target.value)}
                      placeholder="e.g. 1-page cheat sheet, numbered lists, add a 'Common mistakes' section…"
                      rows={4} className="w-full px-3.5 py-2.5 text-sm bg-neutral-50 border border-neutral-300 rounded-xl focus:outline-none focus:border-neutral-900 focus:bg-white transition-all resize-none" />
                  </div>
                )}
                {restyleError && <div className="bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5 text-xs text-red-700">{restyleError}</div>}
                <button onClick={handleRestyle} disabled={!selectedTemplate || restyling || (selectedTemplate === 'custom' && !customInstruction.trim())}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-bold transition-all cursor-pointer">
                  {restyling ? <><RefreshCw className="w-4 h-4 animate-spin" /> Restyling…</> : <><Sparkles className="w-4 h-4" /> Apply Template</>}
                </button>
                <p className="text-xs text-neutral-400 text-center">Original notes stay cached — you can regenerate anytime.</p>
              </>
            )}
          </div>
        )}
      </div>
    </>
  );
};
