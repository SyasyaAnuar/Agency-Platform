import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Download,
  FileText,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Share2,
  Smartphone,
} from 'lucide-react';
import { DIVISIONS } from '../../data/agents';
import { useAgency } from '../../context/AgencyContext';
import { AgentSpec, ChatTurn } from '../../types/agency';
import { runAgentChat } from '../../utils/aiClient';
import { copyText, downloadMarkdownFile, shareContent } from '../../utils/shareAndExport';
import { MarkdownBlock } from './MarkdownBlock';

interface StudioViewProps {
  activeAgent: AgentSpec;
  initialPrompt?: string;
  onSelectAgent: (agent: AgentSpec) => void;
  onInspectAgent: (agent: AgentSpec) => void;
  onClearInitialPrompt: () => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const StudioView: React.FC<StudioViewProps> = ({
  activeAgent,
  initialPrompt,
  onSelectAgent,
  onInspectAgent,
  onClearInitialPrompt,
}) => {
  const { allAgents, pinnedAgentIds, saveAgentRun } = useAgency();

  const [sessions, setSessions] = useState<Record<string, ChatTurn[]>>({});
  const [input, setInput] = useState('');
  const [mobileCompact, setMobileCompact] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [listening, setListening] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const supportsSpeech = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const win = window as unknown as {
      SpeechRecognition?: unknown;
      webkitSpeechRecognition?: unknown;
    };
    return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
  }, []);

  useEffect(() => {
    if (initialPrompt) {
      setInput(initialPrompt);
      onClearInitialPrompt();
    }
  }, [initialPrompt, onClearInitialPrompt]);

  const turns = sessions[activeAgent.id] || [];
  const divisionLabel = DIVISIONS.find((d) => d.id === activeAgent.division)?.label || activeAgent.division;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns.length, loading]);

  const sortedRoster = useMemo(() => {
    const pinnedSet = new Set(pinnedAgentIds);
    return [...allAgents].sort((a, b) => {
      const aPin = pinnedSet.has(a.id) ? 0 : 1;
      const bPin = pinnedSet.has(b.id) ? 0 : 1;
      return aPin - bPin;
    });
  }, [allAgents, pinnedAgentIds]);

  const handleSend = async (overridePrompt?: string) => {
    const text = (overridePrompt ?? input).trim();
    if (!text || loading) return;

    const userTurn: ChatTurn = {
      id: `u_${Date.now()}`,
      role: 'user',
      text,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...turns, userTurn];
    setSessions((prev) => ({ ...prev, [activeAgent.id]: nextHistory }));
    if (!overridePrompt) setInput('');
    setError(null);
    setLoading(true);

    try {
      const reply = await runAgentChat({
        agentName: activeAgent.name,
        systemPrompt: activeAgent.systemPrompt,
        history: turns,
        message: text,
        mobileCompact,
      });

      const agentTurn: ChatTurn = {
        id: `a_${Date.now()}`,
        role: 'agent',
        text: reply || 'No response generated.',
        timestamp: new Date().toISOString(),
      };
      setSessions((prev) => ({
        ...prev,
        [activeAgent.id]: [...nextHistory, agentTurn],
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Gemini agent service.');
    } finally {
      setLoading(false);
    }
  };

  const toggleDictation = () => {
    if (!supportsSpeech) return;
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) return;

    const recognition = new SpeechCtor();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const handleCopyTurn = async (turnId: string, text: string) => {
    const ok = await copyText(text);
    if (ok) {
      setCopiedId(turnId);
      setTimeout(() => setCopiedId(null), 1600);
    }
  };

  const handleSaveTurn = async (turn: ChatTurn, index: number) => {
    const prevUserTurn = [...turns]
      .slice(0, index)
      .reverse()
      .find((t) => t.role === 'user');
    const promptText = prevUserTurn?.text || `${activeAgent.name} deliverable`;
    const title = promptText.slice(0, 72) + (promptText.length > 72 ? '...' : '');

    await saveAgentRun({
      agentId: activeAgent.id,
      agentName: activeAgent.name,
      division: activeAgent.division,
      title,
      prompt: promptText,
      output: turn.text,
      mode: 'single',
    });
    setSavedIds((prev) => ({ ...prev, [turn.id]: true }));
  };

  const handleResetChat = () => {
    setSessions((prev) => ({ ...prev, [activeAgent.id]: [] }));
    setError(null);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[270px_1fr] gap-6 items-start">
      {/* Desktop Left Agent Rail */}
      <aside className="hidden lg:flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden max-h-[calc(100vh-12rem)] sticky top-20">
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Agent Roster
          </span>
          <span className="text-xs font-mono text-slate-400 tabular-nums">{allAgents.length}</span>
        </div>
        <div className="overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
          {sortedRoster.map((agent) => {
            const isSelected = agent.id === activeAgent.id;
            const isPinned = pinnedAgentIds.includes(agent.id);
            return (
              <button
                key={agent.id}
                type="button"
                onClick={() => onSelectAgent(agent)}
                className={`w-full text-left px-4 py-3 transition-colors ${
                  isSelected
                    ? 'bg-blue-50/80 dark:bg-blue-950/40'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-sm font-semibold truncate ${
                      isSelected ? 'text-blue-600 dark:text-blue-400' : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {agent.name}
                  </span>
                  {isPinned && (
                    <span className="text-[11px] text-slate-400 shrink-0">Pinned</span>
                  )}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {DIVISIONS.find((d) => d.id === agent.division)?.label || agent.division}
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Main Studio Column */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col min-h-[68vh]">
        {/* Active Agent Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{divisionLabel}</span>
              <span aria-hidden="true">·</span>
              <span>Live Studio</span>
            </div>
            <div className="flex items-center gap-2">
              <select
                aria-label="Switch active agent"
                value={activeAgent.id}
                onChange={(e) => {
                  const found = allAgents.find((a) => a.id === e.target.value);
                  if (found) onSelectAgent(found);
                }}
                className="lg:hidden w-full max-w-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-display text-base font-bold text-slate-900 dark:text-slate-100 min-h-[44px]"
              >
                {sortedRoster.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              <h2 className="hidden lg:block font-display text-xl font-bold text-slate-900 dark:text-slate-100 truncate">
                {activeAgent.name}
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">{activeAgent.tagline}</p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobileCompact((prev) => !prev)}
              aria-pressed={mobileCompact}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors min-h-[44px] whitespace-nowrap shrink-0 ${
                mobileCompact
                  ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Mobile Format</span>
            </button>

            <button
              type="button"
              onClick={() => onInspectAgent(activeAgent)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[44px] whitespace-nowrap shrink-0"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Spec</span>
            </button>

            {turns.length > 0 && (
              <button
                type="button"
                onClick={handleResetChat}
                aria-label="Reset session"
                className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[44px] min-w-[44px]"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* One-Tap Deliverable Starters */}
        <div className="px-4 sm:px-6 py-3 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-950/40">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
            One-Tap Deliverable Starters
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap">
            {activeAgent.deliverables.map((deliv) => (
              <button
                key={deliv.id}
                type="button"
                onClick={() => setInput(deliv.promptTemplate)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-blue-500 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              >
                {deliv.title}
              </button>
            ))}
          </div>
        </div>

        {/* Conversation Feed */}
        <div className="flex-1 px-4 sm:px-6 py-5 space-y-5 overflow-y-auto">
          {turns.length === 0 ? (
            <div className="py-8 max-w-xl mx-auto text-center space-y-3">
              <p className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Ready to run {activeAgent.name}
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {activeAgent.personality}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tap a starter above or dictate/type your brief below. Every deliverable can be shared straight to Android apps or saved to your library.
              </p>
            </div>
          ) : (
            turns.map((turn, idx) => (
              <div
                key={turn.id}
                className={
                  turn.role === 'user'
                    ? 'ml-auto max-w-2xl rounded-2xl bg-slate-900 dark:bg-slate-800 text-white px-4 py-3 text-sm leading-relaxed'
                    : 'rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 sm:p-5 space-y-4'
                }
              >
                {turn.role === 'user' ? (
                  <p className="whitespace-pre-wrap">{turn.text}</p>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {activeAgent.name}
                      </span>
                      <span>Deliverable Output</span>
                    </div>

                    <MarkdownBlock content={turn.text} />

                    <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleSaveTurn(turn, idx)}
                        disabled={Boolean(savedIds[turn.id])}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 min-h-[40px]"
                      >
                        {savedIds[turn.id] ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Saved</span>
                          </>
                        ) : (
                          <>
                            <Bookmark className="w-3.5 h-3.5" />
                            <span>Save</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleCopyTurn(turn.id, turn.text)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
                      >
                        {copiedId === turn.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedId === turn.id ? 'Copied' : 'Copy'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void shareContent(`${activeAgent.name} Deliverable`, turn.text)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Share</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => downloadMarkdownFile(`${activeAgent.id}-output.md`, turn.text)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>.md</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))
          )}

          {loading && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 flex items-center gap-3 text-sm text-slate-600 dark:text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
              <span>{activeAgent.name} is preparing your deliverable...</span>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs sm:text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div ref={endRef} />
        </div>

        {/* Thumb-Friendly Bottom Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="p-3 sm:p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-b-2xl"
        >
          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && window.innerWidth >= 768) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder={`Ask ${activeAgent.name} for a deliverable...`}
              aria-label="Prompt input"
              className="flex-1 resize-none rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />

            {supportsSpeech && (
              <button
                type="button"
                onClick={toggleDictation}
                aria-label={listening ? 'Stop voice dictation' : 'Start voice dictation'}
                className={`rounded-xl border min-h-[48px] min-w-[48px] flex items-center justify-center transition-colors shrink-0 ${
                  listening
                    ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-600'
                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
            )}

            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Run agent"
              className="rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-4 min-h-[48px] flex items-center justify-center gap-2 text-sm font-semibold transition-colors shrink-0"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span className="hidden sm:inline">Run</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};
