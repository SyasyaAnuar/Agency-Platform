import React, { useState } from 'react';
import { Loader2, Sparkles, X } from 'lucide-react';
import { DIVISIONS } from '../../data/agents';
import { useAgency } from '../../context/AgencyContext';
import { AgentSpec, DivisionId } from '../../types/agency';
import { draftCustomAgent } from '../../utils/aiClient';

interface AgentBuilderModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (agent: AgentSpec) => void;
}

export const AgentBuilderModal: React.FC<AgentBuilderModalProps> = ({ open, onClose, onCreated }) => {
  const { createCustomAgent } = useAgency();

  const [ideaPrompt, setIdeaPrompt] = useState('');
  const [drafting, setDrafting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [division, setDivision] = useState<DivisionId>('engineering');
  const [tagline, setTagline] = useState('');
  const [personality, setPersonality] = useState('');
  const [processesText, setProcessesText] = useState(
    'Clarify mobile and desktop constraints.\nOutline concrete steps and trade-offs.\nDeliver copy-ready output.'
  );
  const [deliverableTitle, setDeliverableTitle] = useState('Structured Action Plan');
  const [deliverablePrompt, setDeliverablePrompt] = useState(
    'Create a practical plan for [describe your goal or blocker].'
  );
  const [androidHighlight, setAndroidHighlight] = useState(
    'Outputs concise sections designed for fast mobile review and one-tap sharing.'
  );
  const [systemPrompt, setSystemPrompt] = useState('');

  if (!open) return null;

  const handleAiDraft = async () => {
    if (!ideaPrompt.trim()) {
      setError('Describe the specialist agent you want in 1 sentence first.');
      return;
    }
    setError(null);
    setDrafting(true);
    try {
      const drafted = await draftCustomAgent({ idea: ideaPrompt, division });
      setName(drafted.name || '');
      setDivision(drafted.division || division);
      setTagline(drafted.tagline || '');
      setPersonality(drafted.personality || '');
      setProcessesText((drafted.processes || []).join('\n'));
      setDeliverableTitle(drafted.deliverableTitle || 'Actionable Brief');
      setDeliverablePrompt(drafted.deliverablePrompt || '');
      setAndroidHighlight(drafted.androidHighlight || '');
      setSystemPrompt(drafted.systemPrompt || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to draft agent specification.');
    } finally {
      setDrafting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !tagline.trim()) {
      setError('Please enter at least an agent name and tagline.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const processes = processesText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

      const created = await createCustomAgent({
        name,
        division,
        tagline,
        personality,
        processes,
        deliverableTitle,
        deliverablePrompt,
        androidHighlight,
        systemPrompt,
      });
      onCreated(created);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save custom agent.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-950/60 backdrop-blur-sm md:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="builder-title"
      onClick={onClose}
    >
      <div
        className="w-full md:max-w-2xl max-h-[92vh] flex flex-col rounded-t-3xl md:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pt-3 md:hidden flex justify-center">
          <span className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        <div className="px-5 sm:px-6 pt-4 pb-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 id="builder-title" className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
              Create Specialist Agent
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Build a custom persona synced across Android & desktop, or draft one with AI.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close builder"
            className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
          {/* Quick AI Draft Helper */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-3">
            <label htmlFor="ai-idea" className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
              Quick Draft from 1-Sentence Idea
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="ai-idea"
                type="text"
                value={ideaPrompt}
                onChange={(e) => setIdeaPrompt(e.target.value)}
                placeholder="e.g. Play Store ASO strategist for indie Android utility apps"
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 min-h-[44px]"
              />
              <button
                type="button"
                disabled={drafting}
                onClick={() => void handleAiDraft()}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-4 py-2.5 text-xs font-semibold hover:opacity-90 disabled:opacity-50 min-h-[44px] whitespace-nowrap shrink-0"
              >
                {drafting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>{drafting ? 'Drafting...' : 'Draft Spec'}</span>
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="agent-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Agent Name
              </label>
              <input
                id="agent-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Play Store ASO Strategist"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm min-h-[44px]"
              />
            </div>

            <div>
              <label htmlFor="agent-division" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Division
              </label>
              <select
                id="agent-division"
                value={division}
                onChange={(e) => setDivision(e.target.value as DivisionId)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm min-h-[44px]"
              >
                {DIVISIONS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="agent-tagline" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Tagline
            </label>
            <input
              id="agent-tagline"
              type="text"
              required
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="One sharp sentence describing what this expert delivers."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm min-h-[44px]"
            />
          </div>

          <div>
            <label htmlFor="agent-personality" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Personality & Principles
            </label>
            <textarea
              id="agent-personality"
              rows={2}
              value={personality}
              onChange={(e) => setPersonality(e.target.value)}
              placeholder="Tone, standards, and operating posture."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="agent-processes" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Workflow Steps (one per line)
            </label>
            <textarea
              id="agent-processes"
              rows={3}
              value={processesText}
              onChange={(e) => setProcessesText(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="deliv-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Starter Deliverable Title
              </label>
              <input
                id="deliv-title"
                type="text"
                value={deliverableTitle}
                onChange={(e) => setDeliverableTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm min-h-[44px]"
              />
            </div>

            <div>
              <label htmlFor="android-note" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Android Suitability Note
              </label>
              <input
                id="android-note"
                type="text"
                value={androidHighlight}
                onChange={(e) => setAndroidHighlight(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm min-h-[44px]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="deliv-prompt" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              One-Tap Starter Prompt Template
            </label>
            <input
              id="deliv-prompt"
              type="text"
              value={deliverablePrompt}
              onChange={(e) => setDeliverablePrompt(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm min-h-[44px]"
            />
          </div>

          <div>
            <label htmlFor="sys-prompt" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              System Instruction (Optional override)
            </label>
            <textarea
              id="sys-prompt"
              rows={3}
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              placeholder="Leave blank to auto-build from Personality & Workflow Steps above."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono text-xs"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 text-sm font-semibold disabled:opacity-50 min-h-[44px]"
            >
              {saving ? 'Saving...' : 'Save Agent'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
