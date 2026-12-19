import React, { useState } from 'react';
import { ArrowRight, Check, Copy, Download, Plus, Share2, Smartphone, Trash2 } from 'lucide-react';
import { DIVISIONS } from '../../data/agents';
import { useAgency } from '../../context/AgencyContext';
import { AgentSpec } from '../../types/agency';
import { buildAgentMarkdown, copyText, downloadMarkdownFile, shareContent } from '../../utils/shareAndExport';
import { PWAInstallButton } from '../PWAInstallButton';
import { MarkdownBlock } from './MarkdownBlock';

interface SavedViewProps {
  onOpenStudio: (agent: AgentSpec) => void;
  onInspectAgent: (agent: AgentSpec) => void;
  onOpenBuilder: () => void;
}

export const SavedView: React.FC<SavedViewProps> = ({
  onOpenStudio,
  onInspectAgent,
  onOpenBuilder,
}) => {
  const {
    user,
    savedRuns,
    customAgents,
    deleteAgentRun,
    deleteCustomAgent,
    authLoading,
    signInWithGoogle,
    signInWithGoogleRedirect,
    signOutUser,
  } = useAgency();

  const [subTab, setSubTab] = useState<'runs' | 'custom'>('runs');
  const [expandedRunId, setExpandedRunId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (id: string, text: string) => {
    const ok = await copyText(text);
    if (ok) {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
            Saved Library & Android Sync
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Access saved deliverables, custom agent personas, and offline Android PWA installation.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start">
          <button
            type="button"
            onClick={() => setSubTab('runs')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors min-h-[40px] whitespace-nowrap shrink-0 ${
              subTab === 'runs'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Deliverables ({savedRuns.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('custom')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors min-h-[40px] whitespace-nowrap shrink-0 ${
              subTab === 'custom'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Custom Agents ({customAgents.length})
          </button>
        </div>
      </div>

      {/* Android & Cloud Sync Panel */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Smartphone className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Android Home Screen & Cross-Device Sync</span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            {user
              ? `Synced with Google account (${user.email}). Your custom agents and saved deliverables sync between Android and desktop.`
              : 'Currently stored locally on this device. Sign in with Google to sync across Android and desktop.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <PWAInstallButton variant="inline" />
          {user ? (
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[44px]"
            >
              Sign Out
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={authLoading}
                onClick={() => void signInWithGoogle()}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[44px] disabled:opacity-60"
              >
                {authLoading ? 'Signing in...' : 'Sign in with Google'}
              </button>
              <button
                type="button"
                disabled={authLoading}
                onClick={() => void signInWithGoogleRedirect()}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[44px] disabled:opacity-60"
              >
                Redirect
              </button>
            </div>
          )}
        </div>
      </section>

      {subTab === 'runs' ? (
        savedRuns.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              No saved deliverables yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Run any agent in Studio or Squads and tap Save to keep outputs offline and synced.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {savedRuns.map((run) => {
              const isExpanded = expandedRunId === run.id;
              const divLabel = DIVISIONS.find((d) => d.id === run.division)?.label || run.division;
              return (
                <article
                  key={run.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span>{run.agentName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{divLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{run.mode === 'squad' ? 'Squad Pipeline' : 'Single Agent'}</span>
                      </div>
                      <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100">
                        {run.title}
                      </h2>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setExpandedRunId(isExpanded ? null : run.id)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium min-h-[40px]"
                      >
                        {isExpanded ? 'Collapse' : 'Read Output'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopy(run.id, run.output)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 min-h-[40px] min-w-[40px] flex items-center justify-center"
                        aria-label="Copy output"
                      >
                        {copiedId === run.id ? (
                          <Check className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void shareContent(run.title, run.output)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 min-h-[40px] min-w-[40px] flex items-center justify-center"
                        aria-label="Share output"
                      >
                        <Share2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadMarkdownFile(`${run.title}.md`, run.output)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 min-h-[40px] min-w-[40px] flex items-center justify-center"
                        aria-label="Download Markdown"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteAgentRun(run.id)}
                        className="rounded-lg border border-red-200 dark:border-red-900/60 p-2 text-red-600 dark:text-red-400 min-h-[40px] min-w-[40px] flex items-center justify-center"
                        aria-label="Delete saved output"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        <strong className="text-slate-700 dark:text-slate-300">Brief:</strong> {run.prompt}
                      </div>
                      <MarkdownBlock content={run.output} />
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )
      ) : (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onOpenBuilder}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 text-xs font-semibold min-h-[44px]"
            >
              <Plus className="w-4 h-4" />
              <span>New Custom Agent</span>
            </button>
          </div>

          {customAgents.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                No custom agents created yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Build your own specialist from scratch or use AI Draft to generate a full Markdown persona in seconds.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {customAgents.map((agent) => (
                <article
                  key={agent.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {DIVISIONS.find((d) => d.id === agent.division)?.label || agent.division} · Custom Specialist
                    </div>
                    <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {agent.name}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400">{agent.tagline}</p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onInspectAgent(agent)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium min-h-[40px]"
                      >
                        Spec
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadMarkdownFile(`${agent.id}.md`, buildAgentMarkdown(agent))}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium min-h-[40px]"
                      >
                        Export .md
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteCustomAgent(agent.id)}
                        className="rounded-lg border border-red-200 dark:border-red-900/60 p-2 text-red-600 dark:text-red-400 min-h-[40px] min-w-[40px] flex items-center justify-center"
                        aria-label={`Delete ${agent.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenStudio(agent)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-3.5 py-2 text-xs font-semibold min-h-[40px]"
                    >
                      <span>Run</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
