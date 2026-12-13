import React, { useState } from 'react';
import { ArrowRight, Check, Copy, Download, Pin, Share2, Smartphone, Trash2, X } from 'lucide-react';
import { DIVISIONS } from '../../data/agents';
import { AgentSpec } from '../../types/agency';
import { buildAgentMarkdown, copyText, downloadMarkdownFile, shareContent } from '../../utils/shareAndExport';

interface AgentDetailSheetProps {
  agent: AgentSpec | null;
  isPinned: boolean;
  onClose: () => void;
  onTogglePin: (agentId: string) => void;
  onLaunchStudio: (agent: AgentSpec, starterPrompt?: string) => void;
  onDeleteCustom?: (agentId: string) => void;
}

export const AgentDetailSheet: React.FC<AgentDetailSheetProps> = ({
  agent,
  isPinned,
  onClose,
  onTogglePin,
  onLaunchStudio,
  onDeleteCustom,
}) => {
  const [copiedSpec, setCopiedSpec] = useState(false);
  const [showRawSpec, setShowRawSpec] = useState(false);

  if (!agent) return null;

  const divisionMeta = DIVISIONS.find((d) => d.id === agent.division);
  const fullMarkdown = buildAgentMarkdown(agent);

  const handleCopySpec = async () => {
    const ok = await copyText(fullMarkdown);
    if (ok) {
      setCopiedSpec(true);
      setTimeout(() => setCopiedSpec(false), 1800);
    }
  };

  const handleShareSpec = async () => {
    await shareContent(`${agent.name} — Wayline Agent Spec`, fullMarkdown);
  };

  const handleDownloadSpec = () => {
    downloadMarkdownFile(`${agent.id}.md`, fullMarkdown);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-950/60 backdrop-blur-sm md:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="agent-sheet-title"
      onClick={onClose}
    >
      <div
        className="w-full md:max-w-2xl max-h-[90vh] flex flex-col rounded-t-3xl md:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pt-3 md:hidden flex justify-center">
          <span className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Header */}
        <div className="px-5 sm:px-6 pt-4 pb-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{divisionMeta?.label || agent.division}</span>
              <span aria-hidden="true">·</span>
              <span>{agent.isCustom ? 'Custom Specialist' : 'Core Roster'}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{agent.deliverables.length} deliverables</span>
            </div>
            <h2
              id="agent-sheet-title"
              className="mt-1 font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100"
            >
              {agent.name}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{agent.tagline}</p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onTogglePin(agent.id)}
              aria-label={isPinned ? 'Unpin agent' : 'Pin agent'}
              className={`rounded-lg border px-2.5 py-2 min-h-[44px] min-w-[44px] flex items-center justify-center transition-colors ${
                isPinned
                  ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Pin className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close agent spec"
              className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Identity & Personality
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {agent.personality}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
              <Smartphone className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>Android & Mobile Readiness</span>
            </div>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{agent.androidHighlight}</p>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Operating Process
            </h3>
            <ol className="mt-2 space-y-2">
              {agent.processes.map((step, idx) => (
                <li key={idx} className="flex items-start gap-3 text-sm text-slate-700 dark:text-slate-300">
                  <span className="font-mono text-xs font-semibold text-blue-600 dark:text-blue-400 pt-0.5 tabular-nums">
                    0{idx + 1}.
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Proven Deliverables (Tap to Run)
            </h3>
            <div className="mt-2 space-y-2.5">
              {agent.deliverables.map((deliv) => (
                <button
                  key={deliv.id}
                  type="button"
                  onClick={() => onLaunchStudio(agent, deliv.promptTemplate)}
                  className="w-full text-left rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 hover:border-blue-500 dark:hover:border-blue-500 transition-colors flex items-center justify-between gap-3 min-h-[56px]"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {deliv.title}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {deliv.description}
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Portable Markdown Spec (AGENT.md)
              </h3>
              <button
                type="button"
                onClick={() => setShowRawSpec((prev) => !prev)}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline min-h-[36px] px-2"
              >
                {showRawSpec ? 'Hide Spec' : 'Preview Spec'}
              </button>
            </div>

            {showRawSpec && (
              <pre className="mt-2 max-h-56 overflow-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 p-3.5 font-mono text-xs text-slate-200 leading-relaxed whitespace-pre-wrap">
                {fullMarkdown}
              </pre>
            )}

            <div className="mt-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleCopySpec()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[44px]"
              >
                {copiedSpec ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedSpec ? 'Copied' : 'Copy .md'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleShareSpec()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[44px]"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadSpec}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[44px]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download .md</span>
              </button>

              {agent.isCustom && onDeleteCustom && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteCustom(agent.id);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900/60 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 min-h-[44px]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Sticky Thumb-Zone Action Footer */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <button
            type="button"
            onClick={() => onLaunchStudio(agent)}
            className="w-full h-12 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <span>Open {agent.name} in Studio</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
