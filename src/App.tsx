import { useEffect, useState } from 'react';
import {
  Bookmark,
  Briefcase,
  Building2,
  Cloud,
  Globe,
  Languages,
  Layers,
  LayoutGrid,
  MessageCircle,
  MessageSquare,
  Moon,
  Plus,
  ShoppingBag,
  Sun,
  Users,
} from 'lucide-react';
import { AgentBuilderModal } from './components/agency/AgentBuilderModal';
import { AgentDetailSheet } from './components/agency/AgentDetailSheet';
import { BusinessOSView } from './components/agency/BusinessOSView';
import { ChannelsInboxView } from './components/agency/ChannelsInboxView';
import { DirectoryView } from './components/agency/DirectoryView';
import { PersonalOnlineBizView } from './components/agency/PersonalOnlineBizView';
import { PublicSiteView } from './components/agency/PublicSiteView';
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

function isPublicSiteQueryParam(): boolean {
  try {
    const val = new URLSearchParams(window.location.search).get('site');
    return val === '1' || val === 'true' || val === 'public';
  } catch {
    return false;
  }
}

function WaylineShell() {
  const {
    user,
    authLoading,
    authError,
    clearAuthError,
    cloudLoading,
    allAgents,
    pinnedAgentIds,
    savedRuns,
    discussionRooms,
    businessOS,
    language,
    setLanguage,
    signInWithGoogle,
    signInWithGoogleRedirect,
    signOutUser,
    togglePinAgent,
    deleteCustomAgent,
    isOwnerSession,
    loggedInStaff,
    requiresPortalLogin,
    portalMode,
    sharedOrg,
    signOutStaffSession,
    exitPortalToHQ,
  } = useAgency();

  const navT = NAV_COPY[language];

  const invitedAiRooms = (() => {
    const code = (loggedInStaff?.staffCode || '').trim().toUpperCase();
    if (!code) return [];
    return discussionRooms.filter((r) =>
      (r.invitedStaffCodes || []).some((c) => c.trim().toUpperCase() === code)
    );
  })();

  const showRoomsTab = isOwnerSession || (Boolean(loggedInStaff) && invitedAiRooms.length > 0);

  const desktopNav: Array<{ id: AppTab; label: string }> = isOwnerSession
    ? [
        { id: 'ops', label: navT.ops },
        { id: 'onlineBiz', label: language === 'ms' ? 'Bisnes Online' : 'Online Biz' },
        { id: 'directory', label: navT.directory },
        { id: 'rooms', label: navT.rooms },
        { id: 'admin', label: navT.admin },
        { id: 'inbox', label: navT.inbox },
      ]
    : showRoomsTab
    ? [
        { id: 'ops', label: navT.ops },
        { id: 'rooms', label: navT.rooms },
      ]
    : [{ id: 'ops', label: navT.ops }];

  const mobileBottomNav: Array<{
    id: AppTab;
    label: string;
    icon: typeof LayoutGrid;
  }> = isOwnerSession
    ? [
        { id: 'ops', label: navT.ops, icon: Building2 },
        { id: 'onlineBiz', label: language === 'ms' ? 'Teega/OL' : 'Online', icon: ShoppingBag },
        { id: 'directory', label: navT.directory, icon: LayoutGrid },
        { id: 'rooms', label: navT.rooms, icon: Users },
        { id: 'admin', label: navT.admin, icon: Briefcase },
        { id: 'inbox', label: navT.inbox, icon: MessageCircle },
      ]
    : showRoomsTab
    ? [
        { id: 'ops', label: navT.ops, icon: Building2 },
        { id: 'rooms', label: navT.rooms, icon: Users },
      ]
    : [];

  const [activeTab, setActiveTab] = useState<AppTab>('ops');
  const [activeAgentId, setActiveAgentId] = useState<string>(BUILT_IN_AGENTS[0].id);
  const [studioStarterPrompt, setStudioStarterPrompt] = useState<string | undefined>(undefined);
  const [inspectingAgent, setInspectingAgent] = useState<AgentSpec | null>(null);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [standaloneSite] = useState<boolean>(() => isPublicSiteQueryParam());
  const [previewPublicSite, setPreviewPublicSite] = useState<boolean>(false);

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

  useEffect(() => {
    if (requiresPortalLogin && activeTab !== 'ops') {
      setActiveTab('ops');
      return;
    }
    if (!isOwnerSession) {
      const allowed = activeTab === 'ops' || (activeTab === 'rooms' && showRoomsTab);
      if (!allowed) {
        setActiveTab('ops');
      }
    }
  }, [activeTab, isOwnerSession, requiresPortalLogin, showRoomsTab]);

  if (standaloneSite || previewPublicSite) {
    return (
      <PublicSiteView
        language={language}
        fallbackConfig={businessOS.publicSite}
        standaloneMode={standaloneSite}
        onExitPreview={() => setPreviewPublicSite(false)}
      />
    );
  }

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
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#FAF9FC] dark:bg-[#121218] text-[#1D1C24] dark:text-[#F4F3F8] pb-20 md:pb-10">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 w-full border-b border-[#EAE7F2] dark:border-[#262634] bg-white/85 dark:bg-[#16161F]/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto h-14 px-3.5 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 md:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleNavigate(isOwnerSession ? 'directory' : 'ops')}
            className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight text-[#1D1C24] dark:text-[#F4F3F8] whitespace-nowrap shrink-0"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 28 28"
              className="w-6 h-6 shrink-0"
              fill="none"
            >
              <rect width="28" height="28" rx="9" fill="#5B52EC" />
              <path
                d="M8.5 17.5C8.5 13.5 11 10 14 10C17 10 19.5 13.5 19.5 17.5"
                stroke="#FFFFFF"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
              <circle cx="14" cy="17.5" r="2.1" fill="#F9A8D4" />
            </svg>
            <span>Wayline</span>
          </button>

          {/* Zone 2: Concise Single-Line Desktop Nav Links */}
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
                      ? 'text-[#5B52EC] dark:text-[#9D96FF] font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-[#1D1C24] dark:hover:text-white'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#5B52EC] dark:bg-[#9D96FF] rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Owner Primary CTA or Staff Session Action */}
          <div className="flex items-center gap-2 shrink-0">
            {isOwnerSession ? (
              <>
                {portalMode !== 'none' && (
                  <button
                    type="button"
                    onClick={() => void exitPortalToHQ()}
                    className="rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-white dark:bg-[#1E1E29] hover:bg-[#F5F3FA] dark:hover:bg-[#262635] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap min-h-[40px]"
                  >
                    {language === 'ms' ? 'Kembali ke HQ' : 'Back to HQ'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setBuilderOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#5B52EC] hover:bg-[#4A41DB] px-3.5 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm shadow-[#5B52EC]/20 transition-all active:scale-[0.98] whitespace-nowrap shrink-0 min-h-[40px]"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>{navT.newAgent}</span>
                </button>
              </>
            ) : loggedInStaff ? (
              <button
                type="button"
                onClick={signOutStaffSession}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#F8F7FC] dark:bg-[#1E1E29] hover:bg-[#F1EFF9] dark:hover:bg-[#262635] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap min-h-[40px]"
              >
                <span>{loggedInStaff.name}</span>
                <span aria-hidden="true">·</span>
                <span className="text-rose-600 dark:text-rose-400">
                  {language === 'ms' ? 'Log Keluar' : 'Sign Out'}
                </span>
              </button>
            ) : (
              <span className="text-xs font-semibold text-[#5B52EC] dark:text-[#9D96FF] whitespace-nowrap">
                {language === 'ms' ? 'Portal Staf' : 'Staff Portal'}
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Non-Sticky Utility Strip */}
      <div className="max-w-6xl mx-auto px-3.5 sm:px-6 pt-3 sm:pt-4 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3 border-b border-[#EAE7F2] dark:border-[#262634] pb-3 text-xs text-slate-600 dark:text-slate-400 min-w-0">
          <div className="flex items-center gap-2 min-w-0 w-full sm:w-auto">
            {isOwnerSession ? (
              <>
                <Cloud className="w-3.5 h-3.5 shrink-0 text-[#5B52EC] dark:text-[#9D96FF]" />
                {user ? (
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="truncate">
                      {navT.cloudSyncActive} ({user.email})
                      {cloudLoading ? ` · ${navT.syncing}` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => void signOutUser()}
                      className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 underline shrink-0"
                    >
                      {language === 'ms' ? 'Log Keluar' : 'Sign Out'}
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={authLoading}
                      onClick={() => void signInWithGoogle()}
                      className="font-medium text-[#5B52EC] dark:text-[#9D96FF] hover:underline text-left disabled:opacity-60"
                    >
                      {authLoading
                        ? language === 'ms'
                          ? 'Sedang membuka log masuk Google...'
                          : 'Signing in with Google...'
                        : navT.localModeLink}
                    </button>
                  </div>
                )}
              </>
            ) : loggedInStaff ? (
              <span className="truncate font-medium text-[#1D1C24] dark:text-slate-200">
                {language === 'ms' ? 'Sedang Bertugas' : 'On Duty'}: {loggedInStaff.name} ({loggedInStaff.role})
              </span>
            ) : (
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="truncate">
                  {language === 'ms'
                    ? 'Akses Staf — Pilih industri atau kedai anda untuk log masuk.'
                    : 'Staff Portal — Choose your store or division to sign in.'}
                </span>
                {user && sharedOrg?.role === 'staff' && (
                  <button
                    type="button"
                    onClick={() => void signOutUser()}
                    className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 underline shrink-0"
                  >
                    {language === 'ms' ? 'Tukar E-mel' : 'Switch Account'}
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar max-w-full pb-0.5 sm:overflow-visible sm:flex-wrap sm:pb-0 sm:shrink-0">
            {isOwnerSession && (
              <>
                <button
                  type="button"
                  onClick={() => setPreviewPublicSite(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-white dark:bg-[#191922] px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F5F3FA] dark:hover:bg-[#232330] min-h-[38px] sm:min-h-[40px] whitespace-nowrap shrink-0"
                >
                  <Globe className="w-3.5 h-3.5 text-[#5B52EC] dark:text-[#9D96FF]" />
                  <span>{language === 'ms' ? 'Laman Web' : 'Website'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleNavigate('studio')}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium min-h-[38px] sm:min-h-[40px] whitespace-nowrap shrink-0 ${
                    activeTab === 'studio'
                      ? 'border-[#5B52EC] bg-[#EFEDFF] dark:bg-[#26224F] text-[#4A41DB] dark:text-[#C5C0FF]'
                      : 'border-[#E5E2EE] dark:border-[#2C2C3A] bg-white dark:bg-[#191922] text-slate-700 dark:text-slate-200 hover:bg-[#F5F3FA] dark:hover:bg-[#232330]'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>{navT.studio}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleNavigate('squads')}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium min-h-[38px] sm:min-h-[40px] whitespace-nowrap shrink-0 ${
                    activeTab === 'squads'
                      ? 'border-[#5B52EC] bg-[#EFEDFF] dark:bg-[#26224F] text-[#4A41DB] dark:text-[#C5C0FF]'
                      : 'border-[#E5E2EE] dark:border-[#2C2C3A] bg-white dark:bg-[#191922] text-slate-700 dark:text-slate-200 hover:bg-[#F5F3FA] dark:hover:bg-[#232330]'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>{navT.squads}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleNavigate('saved')}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium min-h-[38px] sm:min-h-[40px] whitespace-nowrap shrink-0 ${
                    activeTab === 'saved'
                      ? 'border-[#5B52EC] bg-[#EFEDFF] dark:bg-[#26224F] text-[#4A41DB] dark:text-[#C5C0FF]'
                      : 'border-[#E5E2EE] dark:border-[#2C2C3A] bg-white dark:bg-[#191922] text-slate-700 dark:text-slate-200 hover:bg-[#F5F3FA] dark:hover:bg-[#232330]'
                  }`}
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>{navT.saved} ({savedRuns.length})</span>
                </button>
              </>
            )}

            {/* Language Switcher (BM | EN) */}
            <div
              role="group"
              aria-label="Language selector"
              className="inline-flex items-center rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-white dark:bg-[#191922] p-0.5 min-h-[38px] sm:min-h-[40px] shrink-0"
            >
              <Languages className="w-3.5 h-3.5 text-slate-400 mx-1.5 shrink-0" />
              <button
                type="button"
                onClick={() => setLanguage('ms')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  language === 'ms'
                    ? 'bg-[#5B52EC] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                BM
              </button>
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  language === 'en'
                    ? 'bg-[#5B52EC] text-white'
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-white dark:bg-[#191922] px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F5F3FA] dark:hover:bg-[#232330] min-h-[38px] sm:min-h-[40px] shrink-0"
            >
              {darkMode ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  <span className="hidden sm:inline">{navT.light}</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-[#5B52EC]" />
                  <span className="hidden sm:inline">{navT.dark}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {authError && (
          <div
            role="alert"
            className="mt-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2"
          >
            <span className="flex-1 min-w-[200px]">{authError}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={authLoading}
                onClick={() => void signInWithGoogleRedirect()}
                className="rounded-lg bg-amber-600 hover:bg-amber-700 text-white px-3 py-1.5 font-semibold"
              >
                {language === 'ms' ? 'Cuba Mod Redirect' : 'Try Redirect Sign-In'}
              </button>
              <button
                type="button"
                onClick={clearAuthError}
                className="rounded-lg border border-amber-400 dark:border-amber-700 px-2.5 py-1.5 font-medium"
              >
                {language === 'ms' ? 'Tutup' : 'Dismiss'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-3.5 sm:px-6 py-4 sm:py-6 min-w-0 overflow-x-clip">
        {activeTab === 'ops' && <BusinessOSView />}

        {isOwnerSession && activeTab === 'onlineBiz' && <PersonalOnlineBizView />}

        {isOwnerSession && activeTab === 'directory' && (
          <DirectoryView
            onSelectAgentForStudio={handleLaunchStudio}
            onInspectAgent={(agent) => setInspectingAgent(agent)}
            onOpenBuilder={() => setBuilderOpen(true)}
            onOpenSquads={() => handleNavigate('rooms')}
          />
        )}

        {(isOwnerSession || showRoomsTab) && activeTab === 'rooms' && <RoomsView />}

        {isOwnerSession && activeTab === 'admin' && <WorkspaceAdminView />}

        {isOwnerSession && activeTab === 'inbox' && <ChannelsInboxView />}

        {isOwnerSession && activeTab === 'studio' && (
          <StudioView
            activeAgent={activeAgent}
            initialPrompt={studioStarterPrompt}
            onSelectAgent={(agent) => setActiveAgentId(agent.id)}
            onInspectAgent={(agent) => setInspectingAgent(agent)}
            onClearInitialPrompt={() => setStudioStarterPrompt(undefined)}
          />
        )}

        {isOwnerSession && activeTab === 'squads' && <SquadsView />}

        {isOwnerSession && activeTab === 'saved' && (
          <SavedView
            onOpenStudio={(agent) => handleLaunchStudio(agent)}
            onInspectAgent={(agent) => setInspectingAgent(agent)}
            onOpenBuilder={() => setBuilderOpen(true)}
          />
        )}
      </main>

      {/* Mobile Bottom Thumb Navigation */}
      {mobileBottomNav.length > 1 && (
        <nav
          aria-label="Mobile bottom navigation"
          className={`md:hidden fixed bottom-0 left-0 right-0 w-full z-30 h-16 border-t border-[#EAE7F2] dark:border-[#262634] bg-white/95 dark:bg-[#16161F]/95 backdrop-blur-md grid px-1 ${
            mobileBottomNav.length === 2
              ? 'grid-cols-2'
              : mobileBottomNav.length === 6
              ? 'grid-cols-6'
              : 'grid-cols-5'
          }`}
        >
          {mobileBottomNav.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 min-w-0 overflow-hidden px-0.5 text-[10px] leading-tight font-medium min-h-[44px] transition-colors ${
                  active
                    ? 'text-[#5B52EC] dark:text-[#9D96FF] font-semibold'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                <span className="truncate max-w-full">{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Inspect Agent Bottom Sheet / Modal (Owner Only) */}
      {isOwnerSession && (
        <AgentDetailSheet
          agent={inspectingAgent}
          isPinned={inspectingAgent ? pinnedAgentIds.includes(inspectingAgent.id) : false}
          onClose={() => setInspectingAgent(null)}
          onTogglePin={(id) => void togglePinAgent(id)}
          onLaunchStudio={handleLaunchStudio}
          onDeleteCustom={(id) => void deleteCustomAgent(id)}
        />
      )}

      {/* Custom Agent Builder Modal (Owner Only) */}
      {isOwnerSession && (
        <AgentBuilderModal
          open={builderOpen}
          onClose={() => setBuilderOpen(false)}
          onCreated={(created) => handleLaunchStudio(created)}
        />
      )}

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
