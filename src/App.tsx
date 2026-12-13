import { useEffect, useState } from 'react';
import {
  Bookmark,
  Briefcase,
  Building2,
  Cloud,
  Languages,
  Layers,
  LayoutGrid,
  MessageCircle,
  MessageSquare,
  Moon,
  Plus,
  Sun,
  Users,
} from 'lucide-react';
import { AgentBuilderModal } from './components/agency/AgentBuilderModal';
import { AgentDetailSheet } from './components/agency/AgentDetailSheet';
import { BusinessOSView } from './components/agency/BusinessOSView';
import { ChannelsInboxView } from './components/agency/ChannelsInboxView';
import { DirectoryView } from './components/agency/DirectoryView';
import { RoomsView } from './components/agency/RoomsView';
import { SavedView } from './components/agency/SavedView';
import { SquadsView } from './components/agency/SquadsView';
import { StudioView } from './components/agency/StudioView';
import { WorkspaceAdminView } from './components/agency/WorkspaceAdminView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { AgencyProvider, useAgency } from './context/AgencyContext';
import { BUILT_IN_AGENTS } from './data/agents';
import { NAV_COPY } from './data/i18n';
import { AgentSpec, AppTab } from './types/agency';

const THEME_KEY = 'wayline_agency_theme';

function WaylineShell() {
  const {
    user,
    cloudLoading,
    allAgents,
    pinnedAgentIds,
    savedRuns,
    language,
    setLanguage,
    signInWithGoogle,
    togglePinAgent,
    deleteCustomAgent,
  } = useAgency();

  const navT = NAV_COPY[language];

  const desktopNav: Array<{ id: AppTab; label: string }> = [
    { id: 'ops', label: navT.ops },
    { id: 'directory', label: navT.directory },
    { id: 'rooms', label: navT.rooms },
    { id: 'admin', label: navT.admin },
    { id: 'inbox', label: navT.inbox },
  ];

  const mobileBottomNav: Array<{
    id: AppTab;
    label: string;
    icon: typeof LayoutGrid;
  }> = [
    { id: 'ops', label: navT.ops, icon: Building2 },
    { id: 'directory', label: navT.directory, icon: LayoutGrid },
    { id: 'rooms', label: navT.rooms, icon: Users },
    { id: 'admin', label: navT.admin, icon: Briefcase },
    { id: 'inbox', label: navT.inbox, icon: MessageCircle },
  ];

  const [activeTab, setActiveTab] = useState<AppTab>('ops');
  const [activeAgentId, setActiveAgentId] = useState<string>(BUILT_IN_AGENTS[0].id);
  const [studioStarterPrompt, setStudioStarterPrompt] = useState<string | undefined>(undefined);
  const [inspectingAgent, setInspectingAgent] = useState<AgentSpec | null>(null);
  const [builderOpen, setBuilderOpen] = useState(false);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem(THEME_KEY, darkMode ? 'dark' : 'light');
  }, [darkMode]);

  const activeAgent =
    allAgents.find((a) => a.id === activeAgentId) || allAgents[0] || BUILT_IN_AGENTS[0];

  const handleLaunchStudio = (agent: AgentSpec, starterPrompt?: string) => {
    setActiveAgentId(agent.id);
    setStudioStarterPrompt(starterPrompt);
    setInspectingAgent(null);
    setActiveTab('studio');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigate = (tab: AppTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-20 md:pb-10">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur">
        <div className="max-w-6xl mx-auto h-14 px-4 sm:px-6 flex items-center justify-between gap-4 md:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleNavigate('directory')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            Wayline
          </button>

          {/* Zone 2: Concise Single-Line Desktop Nav Links (5 max) */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
            {desktopNav.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-blue-600 dark:text-blue-400 font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 bg-blue-600 dark:bg-blue-400 rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary CTA */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setBuilderOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{navT.newAgent}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Non-Sticky Utility Strip */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800/80 pb-3 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-2 min-w-0">
            <Cloud className="w-3.5 h-3.5 shrink-0 text-slate-400" />
            {user ? (
              <span className="truncate">
                {navT.cloudSyncActive} ({user.email})
                {cloudLoading ? ` · ${navT.syncing}` : ''}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="font-medium text-blue-600 dark:text-blue-400 hover:underline text-left"
              >
                {navT.localModeLink}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleNavigate('studio')}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium min-h-[40px] ${
                activeTab === 'studio'
                  ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>{navT.studio}</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavigate('squads')}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium min-h-[40px] ${
                activeTab === 'squads'
                  ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{navT.squads}</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavigate('saved')}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium min-h-[40px] ${
                activeTab === 'saved'
                  ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>{navT.saved} ({savedRuns.length})</span>
            </button>

            {/* Language Switcher (BM | EN) */}
            <div
              role="group"
              aria-label="Language selector"
              className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-0.5 min-h-[40px]"
            >
              <Languages className="w-3.5 h-3.5 text-slate-400 mx-1.5 shrink-0" />
              <button
                type="button"
                onClick={() => setLanguage('ms')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  language === 'ms'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                BM
              </button>
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  language === 'en'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                EN
              </button>
            </div>

            <PWAInstallButton variant="toolbar" />

            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
            >
              {darkMode ? (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{navT.light}</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{navT.dark}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'ops' && <BusinessOSView />}

        {activeTab === 'directory' && (
          <DirectoryView
            onSelectAgentForStudio={handleLaunchStudio}
            onInspectAgent={(agent) => setInspectingAgent(agent)}
            onOpenBuilder={() => setBuilderOpen(true)}
            onOpenSquads={() => handleNavigate('rooms')}
          />
        )}

        {activeTab === 'rooms' && <RoomsView />}

        {activeTab === 'admin' && <WorkspaceAdminView />}

        {activeTab === 'inbox' && <ChannelsInboxView />}

        {activeTab === 'studio' && (
          <StudioView
            activeAgent={activeAgent}
            initialPrompt={studioStarterPrompt}
            onSelectAgent={(agent) => setActiveAgentId(agent.id)}
            onInspectAgent={(agent) => setInspectingAgent(agent)}
            onClearInitialPrompt={() => setStudioStarterPrompt(undefined)}
          />
        )}

        {activeTab === 'squads' && <SquadsView />}

        {activeTab === 'saved' && (
          <SavedView
            onOpenStudio={(agent) => handleLaunchStudio(agent)}
            onInspectAgent={(agent) => setInspectingAgent(agent)}
            onOpenBuilder={() => setBuilderOpen(true)}
          />
        )}
      </main>

      {/* Mobile Bottom Thumb Navigation (64px height, 5 tabs max) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-16 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur grid grid-cols-5 px-1"
      >
        {mobileBottomNav.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium min-h-[44px] transition-colors ${
                active
                  ? 'text-blue-600 dark:text-blue-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Inspect Agent Bottom Sheet / Modal */}
      <AgentDetailSheet
        agent={inspectingAgent}
        isPinned={inspectingAgent ? pinnedAgentIds.includes(inspectingAgent.id) : false}
        onClose={() => setInspectingAgent(null)}
        onTogglePin={(id) => void togglePinAgent(id)}
        onLaunchStudio={handleLaunchStudio}
        onDeleteCustom={(id) => void deleteCustomAgent(id)}
      />

      {/* Custom Agent Builder Modal */}
      <AgentBuilderModal
        open={builderOpen}
        onClose={() => setBuilderOpen(false)}
        onCreated={(created) => handleLaunchStudio(created)}
      />

      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AgencyProvider>
        <WaylineShell />
      </AgencyProvider>
    </ErrorBoundary>
  );
}
