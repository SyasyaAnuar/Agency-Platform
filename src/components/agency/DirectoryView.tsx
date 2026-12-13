import React, { useMemo, useState } from 'react';
import { ArrowRight, Pin, Plus, Search, Smartphone, Users } from 'lucide-react';
import { DIVISIONS } from '../../data/agents';
import { useAgency } from '../../context/AgencyContext';
import { AgentSpec, DivisionId } from '../../types/agency';

interface DirectoryViewProps {
  onSelectAgentForStudio: (agent: AgentSpec, starterPrompt?: string) => void;
  onInspectAgent: (agent: AgentSpec) => void;
  onOpenBuilder: () => void;
  onOpenSquads: () => void;
}

export const DirectoryView: React.FC<DirectoryViewProps> = ({
  onSelectAgentForStudio,
  onInspectAgent,
  onOpenBuilder,
  onOpenSquads,
}) => {
  const { allAgents, pinnedAgentIds, togglePinAgent, language } = useAgency();
  const [selectedDivision, setSelectedDivision] = useState<'all' | 'pinned' | DivisionId>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const divisionCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    allAgents.forEach((a) => {
      counts[a.division] = (counts[a.division] || 0) + 1;
    });
    return counts;
  }, [allAgents]);

  const filteredAgents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allAgents.filter((agent) => {
      if (selectedDivision === 'pinned' && !pinnedAgentIds.includes(agent.id)) {
        return false;
      }
      if (
        selectedDivision !== 'all' &&
        selectedDivision !== 'pinned' &&
        agent.division !== selectedDivision
      ) {
        return false;
      }
      if (!q) return true;
      return (
        agent.name.toLowerCase().includes(q) ||
        agent.tagline.toLowerCase().includes(q) ||
        agent.division.toLowerCase().includes(q) ||
        agent.deliverables.some((d) => d.title.toLowerCase().includes(q))
      );
    });
  }, [allAgents, pinnedAgentIds, searchQuery, selectedDivision]);

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-6 items-stretch">
          <div className="flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {language === 'ms' ? `${allAgents.length} Ejen Pakar` : `${allAgents.length} Specialized Agents`}
                </span>
                <span aria-hidden="true">·</span>
                <span>{language === 'ms' ? `${DIVISIONS.length} Bahagian` : `${DIVISIONS.length} Divisions`}</span>
                <span aria-hidden="true">·</span>
                <span>Android &amp; Desktop PWA</span>
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
                {language === 'ms'
                  ? 'Agensi pakar AI lengkap di hujung jari anda.'
                  : 'A complete AI agency at your fingertips.'}
              </h1>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
                {language === 'ms'
                  ? 'Daripada pakar pembangun sistem dan peguam kontrak hingga strategi pemasaran, kewangan & operasi perniagaan. Jalankan mana-mana ejen atau rantaikan skuad pelbagai pakar terus dari telefon anda.'
                  : 'From frontend wizards and Android architects to marketing strategists and operations leads. Run any expert live on your phone, chain multi-agent squads, or export portable Markdown specs.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onOpenSquads}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors min-h-[44px] whitespace-nowrap shrink-0"
              >
                <Users className="w-4 h-4" />
                <span>{language === 'ms' ? 'Jalankan Skuad AI' : 'Run a Multi-Agent Squad'}</span>
              </button>
              <button
                type="button"
                onClick={onOpenBuilder}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 transition-colors min-h-[44px] whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{language === 'ms' ? 'Bina Ejen Sendiri' : 'Create Custom Agent'}</span>
              </button>
            </div>
          </div>

          {/* Android Ergonomics Summary Card */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-5 flex flex-col justify-between space-y-4">
            <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Smartphone className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>{language === 'ms' ? 'Direka untuk Android & Telefon' : 'Built for Android & Mobile Use'}</span>
            </div>
            <ul className="space-y-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              <li className="flex items-start gap-2">
                <span className="font-mono text-blue-600 dark:text-blue-400 font-semibold">01.</span>
                <span>
                  {language === 'ms'
                    ? 'Butang mula pantas tanpa perlu menaip panjang di telefon.'
                    : 'One-tap deliverable starters eliminate long mobile typing.'}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-mono text-blue-600 dark:text-blue-400 font-semibold">02.</span>
                <span>
                  {language === 'ms'
                    ? 'Kongsi terus ke WhatsApp, Slack, atau Google Docs dengan satu ketikan.'
                    : 'Native Android Share Sheet sends outputs straight to WhatsApp, Slack, or Docs.'}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-mono text-blue-600 dark:text-blue-400 font-semibold">03.</span>
                <span>
                  {language === 'ms'
                    ? 'Segerak awan antara telefon dan komputer secara automatik.'
                    : 'Installable offline-capable PWA with Google cloud sync across phone and PC.'}
                </span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Search & Division Filter Bar */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                language === 'ms'
                  ? 'Cari ejen, bahagian atau tugasan...'
                  : 'Search agents, divisions, or deliverables...'
              }
              aria-label={language === 'ms' ? 'Cari ejen' : 'Search agents'}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 min-h-[44px]"
            />
          </div>

          <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            {language === 'ms'
              ? `Menunjukkan ${filteredAgents.length} daripada ${allAgents.length} ejen`
              : `Showing ${filteredAgents.length} of ${allAgents.length} agents`}
          </div>
        </div>

        {/* Horizontal scrollable filter bar on mobile, wrapping cleanly on desktop */}
        <div
          role="tablist"
          aria-label="Filter agents by division"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedDivision === 'all'}
            onClick={() => setSelectedDivision('all')}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
              selectedDivision === 'all'
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {language === 'ms' ? `Semua (${allAgents.length})` : `All (${allAgents.length})`}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={selectedDivision === 'pinned'}
            onClick={() => setSelectedDivision('pinned')}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
              selectedDivision === 'pinned'
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {language === 'ms' ? `Dipin (${pinnedAgentIds.length})` : `Pinned (${pinnedAgentIds.length})`}
          </button>

          {DIVISIONS.map((div) => {
            const count = divisionCounts[div.id] || 0;
            if (count === 0) return null;
            const active = selectedDivision === div.id;
            return (
              <button
                key={div.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedDivision(div.id)}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {div.label} ({count})
              </button>
            );
          })}
        </div>
      </section>

      {/* Agent Grid */}
      {filteredAgents.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No agents matched your filter.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Clear your search query or create a custom specialist for this workflow.
          </p>
          <div className="pt-2 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedDivision('all');
              }}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold min-h-[44px]"
            >
              Reset Filter
            </button>
            <button
              type="button"
              onClick={onOpenBuilder}
              className="rounded-lg bg-blue-600 text-white px-4 py-2 text-xs font-semibold min-h-[44px]"
            >
              New Custom Agent
            </button>
          </div>
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredAgents.map((agent) => {
            const divMeta = DIVISIONS.find((d) => d.id === agent.division);
            const isPinned = pinnedAgentIds.includes(agent.id);

            return (
              <article
                key={agent.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                      <span>{divMeta?.label || agent.division}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {agent.deliverables.length} {agent.deliverables.length === 1 ? 'deliverable' : 'deliverables'}
                      </span>
                      {agent.isCustom && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-blue-600 dark:text-blue-400 font-medium">Custom</span>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => void togglePinAgent(agent.id)}
                      aria-label={isPinned ? `Unpin ${agent.name}` : `Pin ${agent.name}`}
                      className={`rounded-lg p-2 min-h-[40px] min-w-[40px] flex items-center justify-center transition-colors ${
                        isPinned
                          ? 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40'
                          : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Pin className="w-4 h-4" />
                    </button>
                  </div>

                  <div>
                    <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {agent.name}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                      {agent.tagline}
                    </p>
                  </div>

                  <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                    {agent.androidHighlight}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onInspectAgent(agent)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors min-h-[44px] whitespace-nowrap shrink-0"
                  >
                    Inspect Spec
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectAgentForStudio(agent)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-3.5 py-2 text-xs font-semibold hover:opacity-90 transition-opacity min-h-[44px] whitespace-nowrap shrink-0"
                  >
                    <span>Run Agent</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
};
