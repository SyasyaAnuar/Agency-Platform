import React, { useMemo, useState } from 'react';
import { ArrowRight, Bookmark, Check, Copy, Download, Loader2, Play, Share2 } from 'lucide-react';
import { SQUAD_PRESETS } from '../../data/squads';
import { useAgency } from '../../context/AgencyContext';
import { runSquadStep } from '../../utils/aiClient';
import { copyText, downloadMarkdownFile, shareContent } from '../../utils/shareAndExport';
import { MarkdownBlock } from './MarkdownBlock';

interface StepResult {
  agentId: string;
  agentName: string;
  output: string;
}

export const SquadsView: React.FC = () => {
  const { allAgents, saveAgentRun } = useAgency();

  const [selectedPresetId, setSelectedPresetId] = useState<string>(SQUAD_PRESETS[0].id);
  const [customSlotIds, setCustomSlotIds] = useState<[string, string, string]>([
    'android-architect',
    'mobile-thumb-crafter',
    'reality-checker',
  ]);
  const [brief, setBrief] = useState<string>(SQUAD_PRESETS[0].sampleBrief);
  const [running, setRunning] = useState(false);
  const [activeStepIdx, setActiveStepIdx] = useState<number | null>(null);
  const [results, setResults] = useState<StepResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [savedBundle, setSavedBundle] = useState(false);
  const [copiedBundle, setCopiedBundle] = useState(false);

  const isCustomMode = selectedPresetId === 'custom';

  const activeSquadAgents = useMemo(() => {
    const ids = isCustomMode
      ? customSlotIds
      : SQUAD_PRESETS.find((p) => p.id === selectedPresetId)?.agentIds || SQUAD_PRESETS[0].agentIds;

    return ids
      .map((id) => allAgents.find((a) => a.id === id))
      .filter((a): a is NonNullable<typeof a> => Boolean(a));
  }, [allAgents, customSlotIds, isCustomMode, selectedPresetId]);

  const handleSelectPreset = (presetId: string) => {
    setSelectedPresetId(presetId);
    setResults([]);
    setSavedBundle(false);
    setError(null);
    if (presetId !== 'custom') {
      const preset = SQUAD_PRESETS.find((p) => p.id === presetId);
      if (preset) {
        setBrief(preset.sampleBrief);
      }
    }
  };

  const handleRunSquad = async () => {
    if (!brief.trim() || activeSquadAgents.length === 0 || running) return;
    setRunning(true);
    setError(null);
    setResults([]);
    setSavedBundle(false);

    const accumulated: StepResult[] = [];
    try {
      for (let i = 0; i < activeSquadAgents.length; i += 1) {
        const agent = activeSquadAgents[i];
        setActiveStepIdx(i);
        const output = await runSquadStep({
          agentName: agent.name,
          systemPrompt: agent.systemPrompt,
          brief: brief.trim(),
          stepIndex: i,
          totalSteps: activeSquadAgents.length,
          priorOutputs: accumulated.map((r) => ({ agentName: r.agentName, output: r.output })),
        });
        const stepRes: StepResult = { agentId: agent.id, agentName: agent.name, output };
        accumulated.push(stepRes);
        setResults([...accumulated]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Squad pipeline failed during execution.');
    } finally {
      setActiveStepIdx(null);
      setRunning(false);
    }
  };

  const combinedMarkdown = useMemo(() => {
    if (results.length === 0) return '';
    return `# Squad Pipeline Output\n\n**Brief:** ${brief.trim()}\n\n${results
      .map((r, idx) => `## Step ${idx + 1}: ${r.agentName}\n\n${r.output}`)
      .join('\n\n---\n\n')}`;
  }, [brief, results]);

  const handleSaveSquadRun = async () => {
    if (!combinedMarkdown || savedBundle) return;
    const leadAgent = activeSquadAgents[0];
    await saveAgentRun({
      agentId: activeSquadAgents.map((a) => a.id).join('+'),
      agentName: activeSquadAgents.map((a) => a.name).join(' -> '),
      division: leadAgent?.division || 'engineering',
      title: `Squad: ${brief.trim().slice(0, 64)}`,
      prompt: brief.trim(),
      output: combinedMarkdown,
      mode: 'squad',
    });
    setSavedBundle(true);
  };

  const handleCopyAll = async () => {
    const ok = await copyText(combinedMarkdown);
    if (ok) {
      setCopiedBundle(true);
      setTimeout(() => setCopiedBundle(false), 1800);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
          Multi-Agent Squads
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Chain three specialized experts sequentially from one brief—architecture, polish, and reality check in one tap.
        </p>
      </div>

      {/* Squad Selector Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {SQUAD_PRESETS.map((preset) => {
          const active = selectedPresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleSelectPreset(preset.id)}
              className={`text-left rounded-xl border p-4 transition-colors min-h-[44px] flex flex-col justify-between gap-2 ${
                active
                  ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="space-y-1">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {preset.name}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                  {preset.summary}
                </div>
              </div>
              <div className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                {preset.targetUseCase}
              </div>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => handleSelectPreset('custom')}
          className={`text-left rounded-xl border p-4 transition-colors min-h-[44px] flex flex-col justify-between gap-2 ${
            isCustomMode
              ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="space-y-1">
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Custom 3-Agent Squad
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Pick any three specialists from the roster to chain your own workflow.
            </div>
          </div>
          <div className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
            Flexible handoff
          </div>
        </button>
      </div>

      {/* Active Handoff Chain + Brief Form */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
        {isCustomMode ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {([0, 1, 2] as const).map((slotIdx) => (
              <div key={slotIdx}>
                <label
                  htmlFor={`slot-${slotIdx}`}
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  Step 0{slotIdx + 1} Specialist
                </label>
                <select
                  id={`slot-${slotIdx}`}
                  value={customSlotIds[slotIdx]}
                  onChange={(e) => {
                    const next = [...customSlotIds] as [string, string, string];
                    next[slotIdx] = e.target.value;
                    setCustomSlotIds(next);
                  }}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm min-h-[44px]"
                >
                  {allAgents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
            {activeSquadAgents.map((agent, idx) => (
              <React.Fragment key={agent.id}>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  0{idx + 1}. {agent.name}
                </span>
                {idx < activeSquadAgents.length - 1 && (
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
              </React.Fragment>
            ))}
          </div>
        )}

        <div className="space-y-2">
          <label htmlFor="squad-brief" className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Project Brief
          </label>
          <textarea
            id="squad-brief"
            rows={3}
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            placeholder="Describe your product, feature, or launch goal..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3.5 text-sm text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Each specialist builds directly on the previous handoff.
          </span>
          <button
            type="button"
            disabled={running || !brief.trim()}
            onClick={() => void handleRunSquad()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-5 py-2.5 text-sm font-semibold min-h-[48px] whitespace-nowrap shrink-0"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            <span>
              {running && activeStepIdx !== null
                ? `Running Step ${activeStepIdx + 1}/${activeSquadAgents.length}...`
                : 'Run Squad Pipeline'}
            </span>
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs sm:text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}
      </section>

      {/* Pipeline Results */}
      {results.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Pipeline Deliverables
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleSaveSquadRun()}
                disabled={savedBundle}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium min-h-[44px]"
              >
                {savedBundle ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Bookmark className="w-3.5 h-3.5" />}
                <span>{savedBundle ? 'Saved to Library' : 'Save Pipeline'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopyAll()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium min-h-[44px]"
              >
                {copiedBundle ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedBundle ? 'Copied' : 'Copy All'}</span>
              </button>

              <button
                type="button"
                onClick={() => void shareContent('Wayline Squad Pipeline Output', combinedMarkdown)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium min-h-[44px]"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </button>

              <button
                type="button"
                onClick={() => downloadMarkdownFile('squad-pipeline.md', combinedMarkdown)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium min-h-[44px]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>.md</span>
              </button>
            </div>
          </div>

          <div className="space-y-4">
            {results.map((res, idx) => (
              <article
                key={res.agentId + idx}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    <span className="font-mono text-blue-600 dark:text-blue-400 mr-2 tabular-nums">
                      0{idx + 1}.
                    </span>
                    {res.agentName}
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">Handoff Complete</span>
                </div>
                <MarkdownBlock content={res.output} />
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
