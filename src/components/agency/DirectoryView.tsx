import React, { useMemo, useState } from 'react';
import { ArrowRight, Pin, Plus, Search, Users } from 'lucide-react';
import ownerStudioHero from '../../assets/images/owner_studio_hero_1797314246042.jpg';
import { CORE_ROLE_AGENT_IDS, DIVISIONS } from '../../data/agents';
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

  const coreRoleAgents = useMemo(() => {
    const byId = new Map(allAgents.map((a) => [a.id, a]));
    return CORE_ROLE_AGENT_IDS.map((id) => byId.get(id)).filter((a): a is AgentSpec => Boolean(a));
  }, [allAgents]);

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
      {/* Boutique Hero Banner */}
      <section className="boutique-card rounded-3xl p-6 sm:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-6 items-stretch">
          <div className="flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {language === 'ms' ? `${allAgents.length} Pakar Tersedia` : `${allAgents.length} Specialists`}
                </span>
                <span aria-hidden="true">·</span>
                <span>{language === 'ms' ? `${DIVISIONS.length} Bahagian` : `${DIVISIONS.length} Divisions`}</span>
                <span aria-hidden="true">·</span>
                <span>{language === 'ms' ? 'Telefon & Desktop' : 'Mobile & Desktop'}</span>
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#1D1C24] dark:text-[#F4F3F8] text-balance">
                {language === 'ms'
                  ? 'Pasukan pakar perniagaan anda, disusun kemas dalam satu studio.'
                  : 'Your business specialist team, organized in one calm studio.'}
              </h1>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
                {language === 'ms'
                  ? 'Daripada strategi pemasaran dan reka bentuk hingga kewangan, surat rasmi serta operasi harian. Jalankan mana-mana pakar terus dari telefon anda.'
                  : 'From marketing and design to finance, legal letters, and daily operations. Run any specialist or multi-step team workflow straight from your phone.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onOpenSquads}
                className="inline-flex items-center gap-2 rounded-xl bg-[#5B52EC] hover:bg-[#4A41DB] px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-[#5B52EC]/20 transition-all active:scale-[0.98] min-h-[44px] whitespace-nowrap shrink-0"
              >
                <Users className="w-4 h-4" />
                <span>{language === 'ms' ? 'Jalankan Skuad Pakar' : 'Run a Specialist Squad'}</span>
              </button>
              <button
                type="button"
                onClick={onOpenBuilder}
                className="inline-flex items-center gap-2 rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-white dark:bg-[#1E1E29] hover:bg-[#F5F3FA] dark:hover:bg-[#262635] px-4 py-2.5 text-sm font-semibold text-[#1D1C24] dark:text-[#F4F3F8] transition-colors min-h-[44px] whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{language === 'ms' ? 'Tambah Pakar Baharu' : 'Create Custom Specialist'}</span>
              </button>
            </div>
          </div>

          {/* Aesthetic Studio Visual Card */}
          <div className="relative rounded-2xl overflow-hidden bg-gradient-to-br from-[#F3EFEA] to-[#EAE5F3] dark:from-[#222230] dark:to-[#1C1B26] min-h-[220px]">
            <img
              src={ownerStudioHero}
              alt={language === 'ms' ? 'Ruang kerja studio moden yang tenang dan teratur' : 'Calm modern creative studio desk'}
              referrerPolicy="no-referrer"
              className="w-full h-full lg:h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent flex flex-col justify-end p-5 text-white">
              <div className="text-xs font-medium text-white/85">
                {language === 'ms' ? 'Ruang Kerja Pemilik' : 'Owner Studio'}
              </div>
              <div className="font-display text-base font-semibold leading-snug mt-0.5">
                {language === 'ms'
                  ? 'Satu klik untuk draf surat, kempen sosial & semakan harian'
                  : 'One tap for official letters, social campaigns & daily reviews'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 10 Core Role Agents Deck (1 Role = 1 Unified Specialist) */}
      {coreRoleAgents.length > 0 && (
        <section className="boutique-card rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <div className="text-xs font-mono uppercase tracking-wide text-[#5B52EC] dark:text-[#A59FFF]">
                {language === 'ms' ? '1 Peranan · 1 Ejen Lengkap' : '1 Role · 1 Unified Agent'}
              </div>
              <h2 className="font-display text-lg sm:text-xl font-semibold text-[#1D1C24] dark:text-[#F4F3F8] mt-0.5">
                {language === 'ms'
                  ? '10 Ejen Teras (Semua Bakat Digabung)'
                  : '10 Core Role Agents (Consolidated Talents)'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {language === 'ms'
                  ? 'Satu ejen bagi setiap fungsi utama — termasuk satu Media & Marketing Agent serba boleh untuk copy, poster, video 9:16, voiceover & iklan.'
                  : 'One specialist per business role — including a single all-in-one Media & Marketing Agent covering copy, posters, 9:16 videos, voiceovers & ads.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenSquads}
              className="text-xs font-semibold text-[#5B52EC] dark:text-[#A59FFF] hover:underline whitespace-nowrap shrink-0 self-start sm:self-auto min-h-[36px]"
            >
              {language === 'ms' ? 'Jalankan Skuad →' : 'Run Executive Squad →'}
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {coreRoleAgents.map((agent, idx) => {
              const isMedia = agent.id === 'media-marketing-agent';
              return (
                <button
                  key={agent.id}
                  type="button"
                  onClick={() => onSelectAgentForStudio(agent)}
                  className={`text-left rounded-2xl p-3.5 transition-all border min-h-[96px] flex flex-col justify-between gap-2 active:scale-[0.98] ${
                    isMedia
                      ? 'border-[#5B52EC]/50 bg-[#F4F3FF] dark:bg-[#221F44] hover:border-[#5B52EC]'
                      : 'border-[#E5E2EE] dark:border-[#2C2C3A] bg-white dark:bg-[#191922] hover:border-[#CBC5E8] dark:hover:border-[#423E61]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                    <span>{String(idx + 1).padStart(2, '0')}</span>
                    {isMedia && (
                      <span className="text-[#5B52EC] dark:text-[#A59FFF] font-semibold">
                        ALL-IN-1
                      </span>
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="font-display text-xs sm:text-sm font-semibold text-[#1D1C24] dark:text-[#F4F3F8] leading-snug line-clamp-2">
                      {agent.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                      {agent.deliverables.length} {language === 'ms' ? 'bakat / templat' : 'skills'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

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
                  ? 'Cari pakar, bahagian atau tugasan...'
                  : 'Search specialists, divisions, or tasks...'
              }
              aria-label={language === 'ms' ? 'Cari pakar' : 'Search specialists'}
              className="w-full rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-white dark:bg-[#191922] pl-10 pr-4 py-2.5 text-sm text-[#1D1C24] dark:text-[#F4F3F8] placeholder:text-slate-400 min-h-[44px]"
            />
          </div>

          <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            {language === 'ms'
              ? `Menunjukkan ${filteredAgents.length} daripada ${allAgents.length} pakar`
              : `Showing ${filteredAgents.length} of ${allAgents.length} specialists`}
          </div>
        </div>

        {/* Horizontal scrollable filter bar on mobile, wrapping cleanly on desktop */}
        <div
          role="tablist"
          aria-label="Filter specialists by division"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedDivision === 'all'}
            onClick={() => setSelectedDivision('all')}
            className={`px-3.5 py-2 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
              selectedDivision === 'all'
                ? 'bg-[#5B52EC] text-white shadow-sm'
                : 'bg-white dark:bg-[#191922] border border-[#E5E2EE] dark:border-[#2C2C3A] text-slate-600 dark:text-slate-300 hover:bg-[#F5F3FA] dark:hover:bg-[#232330]'
            }`}
          >
            {language === 'ms' ? `Semua (${allAgents.length})` : `All (${allAgents.length})`}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={selectedDivision === 'pinned'}
            onClick={() => setSelectedDivision('pinned')}
            className={`px-3.5 py-2 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
              selectedDivision === 'pinned'
                ? 'bg-[#5B52EC] text-white shadow-sm'
                : 'bg-white dark:bg-[#191922] border border-[#E5E2EE] dark:border-[#2C2C3A] text-slate-600 dark:text-slate-300 hover:bg-[#F5F3FA] dark:hover:bg-[#232330]'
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
                className={`px-3.5 py-2 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
                  active
                    ? 'bg-[#5B52EC] text-white shadow-sm'
                    : 'bg-white dark:bg-[#191922] border border-[#E5E2EE] dark:border-[#2C2C3A] text-slate-600 dark:text-slate-300 hover:bg-[#F5F3FA] dark:hover:bg-[#232330]'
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
                className="boutique-card rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-[#CBC5E8] dark:hover:border-[#3D3A58] transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                      <span>{divMeta?.label || agent.division}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {agent.deliverables.length} {agent.deliverables.length === 1 ? 'templat' : 'templat'}
                      </span>
                      {agent.isCustom && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#5B52EC] dark:text-[#9D96FF] font-medium">Custom</span>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => void togglePinAgent(agent.id)}
                      aria-label={isPinned ? `Unpin ${agent.name}` : `Pin ${agent.name}`}
                      className={`rounded-xl p-2 min-h-[40px] min-w-[40px] flex items-center justify-center transition-colors ${
                        isPinned
                          ? 'text-[#5B52EC] dark:text-[#9D96FF] bg-[#EFEDFF] dark:bg-[#26224F]'
                          : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-[#F5F3FA] dark:hover:bg-[#232330]'
                      }`}
                    >
                      <Pin className="w-4 h-4" />
                    </button>
                  </div>

                  <div>
                    <h2 className="font-display text-lg font-semibold text-[#1D1C24] dark:text-[#F4F3F8]">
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

                <div className="pt-3 border-t border-[#F0EEF7] dark:border-[#262634] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onInspectAgent(agent)}
                    className="rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F5F3FA] dark:hover:bg-[#232330] transition-colors min-h-[44px] whitespace-nowrap shrink-0"
                  >
                    {language === 'ms' ? 'Lihat Profil' : 'Inspect Spec'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectAgentForStudio(agent)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D1C24] dark:bg-[#F4F3F8] text-white dark:text-[#1D1C24] px-3.5 py-2 text-xs font-semibold hover:opacity-90 transition-opacity min-h-[44px] whitespace-nowrap shrink-0"
                  >
                    <span>{language === 'ms' ? 'Buka Studio' : 'Run Specialist'}</span>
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
