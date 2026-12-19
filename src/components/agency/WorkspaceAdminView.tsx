import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  CheckSquare,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Loader2,
  Mail,
  RefreshCw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { useAgency } from '../../context/AgencyContext';
import { WorkspaceOverview, WorkspaceSheetPreview } from '../../types/agency';
import {
  createCalendarEvent,
  createGmailDraft,
  createGoogleTask,
  fetchWorkspaceOverview,
  fetchWorkspaceSheet,
  generateWorkspaceBriefing,
  saveGoogleDriveDoc,
  sendGmailMessage,
} from '../../utils/aiClient';
import { MarkdownBlock } from './MarkdownBlock';

type AdminSubTab = 'overview' | 'gmail' | 'calendar' | 'tasks' | 'drive';

type PendingConfirmAction =
  | { type: 'gmail-draft'; to: string; subject: string; body: string }
  | { type: 'gmail-send'; to: string; subject: string; body: string }
  | { type: 'calendar-event'; summary: string; startIso: string; endIso: string; location: string; description: string }
  | { type: 'task-create'; title: string; notes: string; dueIso: string; taskListId: string }
  | { type: 'drive-save-doc'; title: string; content: string };

function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (urlMatch?.[1]) return urlMatch[1];
  return trimmed;
}

export const WorkspaceAdminView: React.FC = () => {
  const { allAgents, workspaceToken, connectWorkspace, disconnectWorkspaceToken, language } = useAgency();

  const [subTab, setSubTab] = useState<AdminSubTab>('overview');
  const [overview, setOverview] = useState<WorkspaceOverview | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // AI Briefing
  const [selectedAdminAgentId, setSelectedAdminAgentId] = useState<string>('product-strategist');
  const [focusPrompt, setFocusPrompt] = useState('');
  const [briefing, setBriefing] = useState('');
  const [generatingBrief, setGeneratingBrief] = useState(false);

  // Forms for Workspace Actions (all gated by confirmation modal)
  const [emailTo, setEmailTo] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');

  const [evSummary, setEvSummary] = useState('');
  const [evStart, setEvStart] = useState('');
  const [evEnd, setEvEnd] = useState('');
  const [evLocation, setEvLocation] = useState('');
  const [evDescription, setEvDescription] = useState('');

  const [taskTitle, setTaskTitle] = useState('');
  const [taskNotes, setTaskNotes] = useState('');
  const [taskDue, setTaskDue] = useState('');

  const [docTitle, setDocTitle] = useState('');
  const [docContent, setDocContent] = useState('');

  // Sheets Reader
  const [sheetInput, setSheetInput] = useState('');
  const [sheetPreview, setSheetPreview] = useState<WorkspaceSheetPreview | null>(null);
  const [loadingSheet, setLoadingSheet] = useState(false);

  // Confirmation Dialog
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmAction | null>(null);
  const [executingConfirm, setExecutingConfirm] = useState(false);

  const loadOverview = useCallback(async () => {
    if (!workspaceToken) return;
    setLoadingOverview(true);
    setError(null);
    try {
      const data = await fetchWorkspaceOverview(workspaceToken);
      setOverview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch Google Workspace data.');
    } finally {
      setLoadingOverview(false);
    }
  }, [workspaceToken]);

  useEffect(() => {
    if (workspaceToken) {
      void loadOverview();
    } else {
      setOverview(null);
    }
  }, [workspaceToken, loadOverview]);

  const handleConnect = async () => {
    setError(null);
    try {
      await connectWorkspace();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Workspace sign-in cancelled.';
      setError(
        language === 'ms'
          ? `Sambungan Google Workspace (Gmail/Drive/Calendar) gagal: ${msg}. Nota: Log masuk utama aplikasi di bar atas kini boleh guna mana-mana e-mel, manakala sambungan Gmail/Drive hanya untuk e-mel Test User selagi OAuth belum disahkan Google.`
          : msg
      );
    }
  };

  const handleGenerateBrief = async () => {
    if (!overview || generatingBrief) return;
    setGeneratingBrief(true);
    setError(null);
    const agent = allAgents.find((a) => a.id === selectedAdminAgentId);
    try {
      const result = await generateWorkspaceBriefing({
        overview,
        focusPrompt: focusPrompt.trim() || undefined,
        specialistName: agent?.name,
        specialistPrompt: agent?.systemPrompt,
      });
      setBriefing(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate AI administration briefing.');
    } finally {
      setGeneratingBrief(false);
    }
  };

  const handleLoadSheet = async (rawIdOrUrl: string, sheetName?: string) => {
    if (!workspaceToken) return;
    const spreadsheetId = extractSpreadsheetId(rawIdOrUrl);
    if (!spreadsheetId) {
      setError('Enter a Google Sheet URL or Spreadsheet ID.');
      return;
    }
    setLoadingSheet(true);
    setError(null);
    try {
      const data = await fetchWorkspaceSheet(workspaceToken, spreadsheetId, sheetName);
      setSheetPreview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read Google Sheet.');
    } finally {
      setLoadingSheet(false);
    }
  };

  const executeConfirmedAction = async () => {
    if (!pendingConfirm || !workspaceToken || executingConfirm) return;
    setExecutingConfirm(true);
    setError(null);
    setNotice(null);
    try {
      if (pendingConfirm.type === 'gmail-draft') {
        await createGmailDraft(workspaceToken, {
          to: pendingConfirm.to,
          subject: pendingConfirm.subject,
          body: pendingConfirm.body,
        });
        setNotice(`Saved Gmail draft to ${pendingConfirm.to}.`);
        setEmailTo('');
        setEmailSubject('');
        setEmailBody('');
      } else if (pendingConfirm.type === 'gmail-send') {
        await sendGmailMessage(workspaceToken, {
          to: pendingConfirm.to,
          subject: pendingConfirm.subject,
          body: pendingConfirm.body,
        });
        setNotice(`Sent email to ${pendingConfirm.to}.`);
        setEmailTo('');
        setEmailSubject('');
        setEmailBody('');
      } else if (pendingConfirm.type === 'calendar-event') {
        await createCalendarEvent(workspaceToken, {
          summary: pendingConfirm.summary,
          startIso: pendingConfirm.startIso,
          endIso: pendingConfirm.endIso,
          location: pendingConfirm.location,
          description: pendingConfirm.description,
        });
        setNotice(`Scheduled "${pendingConfirm.summary}" on Google Calendar.`);
        setEvSummary('');
        setEvLocation('');
        setEvDescription('');
      } else if (pendingConfirm.type === 'task-create') {
        await createGoogleTask(workspaceToken, {
          title: pendingConfirm.title,
          notes: pendingConfirm.notes,
          dueIso: pendingConfirm.dueIso || undefined,
          taskListId: pendingConfirm.taskListId,
        });
        setNotice(`Added "${pendingConfirm.title}" to Google Tasks.`);
        setTaskTitle('');
        setTaskNotes('');
        setTaskDue('');
      } else if (pendingConfirm.type === 'drive-save-doc') {
        const file = await saveGoogleDriveDoc(workspaceToken, {
          title: pendingConfirm.title,
          content: pendingConfirm.content,
        });
        setNotice(`Saved "${file.name || pendingConfirm.title}" to Google Drive.`);
        setDocTitle('');
        setDocContent('');
      }
      setPendingConfirm(null);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Workspace action failed.');
    } finally {
      setExecutingConfirm(false);
    }
  };

  if (!workspaceToken) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {language === 'ms' ? 'Pentadbiran Perniagaan & Google Workspace' : 'Business Admin & Google Workspace'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {language === 'ms'
              ? 'Sambungkan Gmail, Google Calendar, Drive, Sheets dan Tasks supaya pasukan AI anda dapat meringkaskan operasi, merangka balasan, dan menjadualkan tugasan dengan kelulusan anda.'
              : 'Connect Gmail, Google Calendar, Drive, Sheets, and Tasks so your AI team can summarize operations, draft replies, and schedule tasks with your approval.'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 max-w-2xl space-y-5">
          <div className="space-y-2">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              {language === 'ms' ? 'Sahkan Google Workspace untuk sesi ini' : 'Authorize Google Workspace for this session'}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {language === 'ms'
                ? 'Demi keselamatan anda, token Google Workspace hanya disimpan dalam memori sesi pelayar semasa. Menghantar ejen, menempah mesyuarat atau menyimpan fail Drive sentiasa memerlukan kelulusan anda dahulu.'
                : 'For your security, Google Workspace tokens stay strictly in memory for the current browser session and are never stored in local storage. Sending emails, scheduling meetings, or creating Drive files always asks for your confirmation first.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600 dark:text-slate-300">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center gap-2.5">
              <Mail className="w-4 h-4 text-blue-600 shrink-0" />
              <span>{language === 'ms' ? 'Ringkasan Gmail, draf & balasan' : 'Gmail inbox briefing, drafts & replies'}</span>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center gap-2.5">
              <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
              <span>{language === 'ms' ? 'Jadual Google Calendar & temujanji' : 'Google Calendar schedule & bookings'}</span>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center gap-2.5">
              <FileSpreadsheet className="w-4 h-4 text-blue-600 shrink-0" />
              <span>{language === 'ms' ? 'Fail Drive, Docs & Google Sheets' : 'Drive files, Docs & live Google Sheets'}</span>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center gap-2.5">
              <CheckSquare className="w-4 h-4 text-blue-600 shrink-0" />
              <span>{language === 'ms' ? 'Operasi Google Tasks & susulan' : 'Google Tasks operations & follow-ups'}</span>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs sm:text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Official Sign in with Google button style */}
          <button
            type="button"
            onClick={() => void handleConnect()}
            className="inline-flex items-center justify-center gap-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 px-5 py-3 text-sm font-semibold text-slate-800 dark:text-slate-100 shadow-xs transition-colors min-h-[48px]"
          >
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>
              {language === 'ms' ? 'Log masuk Google untuk Sambung Pejabat' : 'Sign in with Google to Connect Workspace'}
            </span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {language === 'ms' ? 'Pusat Pentadbiran Perniagaan' : 'Business Admin Center'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {language === 'ms'
              ? 'Gmail, Calendar, Drive, Sheets & Tasks disegerak secara langsung untuk pentadbiran AI.'
              : 'Live Gmail, Calendar, Drive, Sheets & Tasks synchronized for AI administration.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={loadingOverview}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 min-h-[44px]"
          >
            <RefreshCw className={`w-4 h-4 ${loadingOverview ? 'animate-spin' : ''}`} />
            <span>{language === 'ms' ? 'Segerak' : 'Sync'}</span>
          </button>
          <button
            type="button"
            onClick={disconnectWorkspaceToken}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 min-h-[44px]"
          >
            {language === 'ms' ? 'Kunci Sesi' : 'Lock Session'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs sm:text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs sm:text-sm text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Sub-navigation tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(
          [
            { id: 'overview', label: language === 'ms' ? 'Taklimat AI' : 'AI Briefing' },
            { id: 'gmail', label: `Gmail (${overview?.emails.length ?? 0})` },
            { id: 'calendar', label: `${language === 'ms' ? 'Kalendar' : 'Calendar'} (${overview?.events.length ?? 0})` },
            { id: 'tasks', label: `${language === 'ms' ? 'Tugasan' : 'Tasks'} (${overview?.tasks.length ?? 0})` },
            { id: 'drive', label: `Drive & Sheets (${overview?.files.length ?? 0})` },
          ] as Array<{ id: AdminSubTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 min-h-[42px] ${
              subTab === tab.id
                ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* SubTab: AI Briefing Overview */}
      {subTab === 'overview' && (
        <div className="space-y-5">
          {/* Compact Workspace Counts (Zero-Pill clean list metrics) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Recent Emails</div>
              <div className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                {overview?.emails.length ?? '—'}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Upcoming Events</div>
              <div className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                {overview?.events.length ?? '—'}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Open Tasks</div>
              <div className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                {overview?.tasks.length ?? '—'}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Recent Drive Files</div>
              <div className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                {overview?.files.length ?? '—'}
              </div>
            </div>
          </div>

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  Executive AI Administration Briefing
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Choose any AI specialist to analyze your live emails, calendar, files, and tasks.
                </p>
              </div>
              <select
                aria-label="Choose AI Business Administrator"
                value={selectedAdminAgentId}
                onChange={(e) => setSelectedAdminAgentId(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 min-h-[44px]"
              >
                {allAgents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={focusPrompt}
                onChange={(e) => setFocusPrompt(e.target.value)}
                placeholder="Optional focus (e.g., Summarize urgent customer emails & list today's top 3 priorities)"
                className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 min-h-[44px]"
              />
              <button
                type="button"
                disabled={!overview || generatingBrief}
                onClick={() => void handleGenerateBrief()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-5 py-2.5 text-sm font-semibold text-white min-h-[44px] shrink-0"
              >
                {generatingBrief ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>Generate Briefing</span>
              </button>
            </div>

            {briefing && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-4">
                <MarkdownBlock content={briefing} />
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      setPendingConfirm({
                        type: 'drive-save-doc',
                        title: `Wayline Executive Briefing (${new Date().toLocaleDateString()})`,
                        content: briefing,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 min-h-[40px]"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Save Briefing to Google Docs</span>
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* SubTab: Gmail */}
      {subTab === 'gmail' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Recent Gmail Messages
            </h2>
            {!overview || overview.emails.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">No recent emails fetched.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {overview.emails.map((mail) => (
                  <div key={mail.id} className="py-3 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {mail.subject}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const addrMatch = mail.from.match(/<([^>]+)>/);
                          setEmailTo(addrMatch?.[1] || mail.from);
                          setEmailSubject(mail.subject.startsWith('Re:') ? mail.subject : `Re: ${mail.subject}`);
                        }}
                        className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                      >
                        Reply
                      </button>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {mail.from}
                      {mail.date ? ` · ${mail.date}` : ''}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{mail.snippet}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Compose Draft or Send Email
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Every draft save or email send requires your explicit confirmation before execution.
            </p>
            <input
              type="email"
              value={emailTo}
              onChange={(e) => setEmailTo(e.target.value)}
              placeholder="Recipient email (e.g. client@company.com)"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm min-h-[44px]"
            />
            <input
              type="text"
              value={emailSubject}
              onChange={(e) => setEmailSubject(e.target.value)}
              placeholder="Email subject"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm min-h-[44px]"
            />
            <textarea
              rows={5}
              value={emailBody}
              onChange={(e) => setEmailBody(e.target.value)}
              placeholder="Write or paste your message..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!emailTo.trim() || !emailSubject.trim() || !emailBody.trim()}
                onClick={() =>
                  setPendingConfirm({
                    type: 'gmail-draft',
                    to: emailTo.trim(),
                    subject: emailSubject.trim(),
                    body: emailBody.trim(),
                  })
                }
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 disabled:opacity-50 min-h-[44px]"
              >
                Save Gmail Draft
              </button>
              <button
                type="button"
                disabled={!emailTo.trim() || !emailSubject.trim() || !emailBody.trim()}
                onClick={() =>
                  setPendingConfirm({
                    type: 'gmail-send',
                    to: emailTo.trim(),
                    subject: emailSubject.trim(),
                    body: emailBody.trim(),
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white min-h-[44px]"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send Email</span>
              </button>
            </div>
          </section>
        </div>
      )}

      {/* SubTab: Calendar */}
      {subTab === 'calendar' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Upcoming Calendar Events
            </h2>
            {!overview || overview.events.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">No upcoming events found.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {overview.events.map((ev) => (
                  <div key={ev.id} className="py-3 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {ev.summary}
                      </span>
                      {ev.htmlLink && (
                        <a
                          href={ev.htmlLink}
                          target="_blank"
                          rel="noreferrer"
                          className="text-blue-600 dark:text-blue-400 shrink-0"
                          aria-label="Open in Google Calendar"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {ev.start ? new Date(ev.start).toLocaleString() : 'No time'}
                      {ev.location ? ` · ${ev.location}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Schedule Calendar Event
            </h2>
            <input
              type="text"
              value={evSummary}
              onChange={(e) => setEvSummary(e.target.value)}
              placeholder="Event title (e.g. Client Consultation)"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm min-h-[44px]"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Start</label>
                <input
                  type="datetime-local"
                  value={evStart}
                  onChange={(e) => setEvStart(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm min-h-[44px]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">End</label>
                <input
                  type="datetime-local"
                  value={evEnd}
                  onChange={(e) => setEvEnd(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm min-h-[44px]"
                />
              </div>
            </div>
            <input
              type="text"
              value={evLocation}
              onChange={(e) => setEvLocation(e.target.value)}
              placeholder="Location or video call link (optional)"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm min-h-[44px]"
            />
            <textarea
              rows={3}
              value={evDescription}
              onChange={(e) => setEvDescription(e.target.value)}
              placeholder="Agenda or notes (optional)"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm"
            />
            <button
              type="button"
              disabled={!evSummary.trim() || !evStart || !evEnd}
              onClick={() =>
                setPendingConfirm({
                  type: 'calendar-event',
                  summary: evSummary.trim(),
                  startIso: evStart,
                  endIso: evEnd,
                  location: evLocation.trim(),
                  description: evDescription.trim(),
                })
              }
              className="rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-white min-h-[44px]"
            >
              Review &amp; Schedule Event
            </button>
          </section>
        </div>
      )}

      {/* SubTab: Tasks */}
      {subTab === 'tasks' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Open Google Tasks
            </h2>
            {!overview || overview.tasks.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">No pending Google Tasks.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {overview.tasks.map((t) => (
                  <div key={t.id} className="py-3 space-y-1">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t.title}</div>
                    {t.due && (
                      <div className="text-xs text-slate-500">Due: {new Date(t.due).toLocaleDateString()}</div>
                    )}
                    {t.notes && <p className="text-xs text-slate-600 dark:text-slate-300">{t.notes}</p>}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Add Business Task
            </h2>
            <input
              type="text"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="Task title (e.g. Follow up invoice #104)"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm min-h-[44px]"
            />
            <input
              type="date"
              value={taskDue}
              onChange={(e) => setTaskDue(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm min-h-[44px]"
            />
            <textarea
              rows={3}
              value={taskNotes}
              onChange={(e) => setTaskNotes(e.target.value)}
              placeholder="Notes or owner instructions..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm"
            />
            <button
              type="button"
              disabled={!taskTitle.trim()}
              onClick={() =>
                setPendingConfirm({
                  type: 'task-create',
                  title: taskTitle.trim(),
                  notes: taskNotes.trim(),
                  dueIso: taskDue ? `${taskDue}T09:00:00Z` : '',
                  taskListId: overview?.tasks[0]?.taskListId || '@default',
                })
              }
              className="rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-white min-h-[44px]"
            >
              Review &amp; Create Task
            </button>
          </section>
        </div>
      )}

      {/* SubTab: Drive & Sheets */}
      {subTab === 'drive' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Recent Google Drive Files
              </h2>
              {!overview || overview.files.length === 0 ? (
                <p className="text-sm text-slate-500 py-4">No recent Drive files.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {overview.files.map((file) => {
                    const isSheet = file.mimeType === 'application/vnd.google-apps.spreadsheet';
                    return (
                      <div key={file.id} className="py-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate flex items-center gap-1.5">
                            {isSheet ? (
                              <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                            ) : (
                              <FolderOpen className="w-4 h-4 text-slate-400 shrink-0" />
                            )}
                            <span className="truncate">{file.name}</span>
                          </div>
                          <div className="text-xs text-slate-500">
                            Updated {new Date(file.modifiedTime).toLocaleDateString()}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {isSheet && (
                            <button
                              type="button"
                              onClick={() => {
                                setSheetInput(file.id);
                                void handleLoadSheet(file.id);
                              }}
                              className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 min-h-[36px]"
                            >
                              Inspect Sheet
                            </button>
                          )}
                          {file.webViewLink && (
                            <a
                              href={file.webViewLink}
                              target="_blank"
                              rel="noreferrer"
                              className="text-slate-500 hover:text-blue-600 p-1.5"
                              aria-label="Open file in Google Drive"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Save New Google Doc to Drive
              </h2>
              <input
                type="text"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="Document title (e.g. Monthly SOP Checklist)"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm min-h-[44px]"
              />
              <textarea
                rows={5}
                value={docContent}
                onChange={(e) => setDocContent(e.target.value)}
                placeholder="Paste report, SOP, or AI deliverable content..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm"
              />
              <button
                type="button"
                disabled={!docTitle.trim() || !docContent.trim()}
                onClick={() =>
                  setPendingConfirm({
                    type: 'drive-save-doc',
                    title: docTitle.trim(),
                    content: docContent.trim(),
                  })
                }
                className="rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-white min-h-[44px]"
              >
                Review &amp; Save to Drive
              </button>
            </section>
          </div>

          {/* Live Google Sheets Reader */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="space-y-1">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Google Sheets Live Reader
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Click &quot;Inspect Sheet&quot; on any spreadsheet above or paste a Google Sheets link/ID below.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={sheetInput}
                onChange={(e) => setSheetInput(e.target.value)}
                placeholder="Paste Google Sheets URL or Spreadsheet ID..."
                className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm min-h-[44px]"
              />
              <button
                type="button"
                disabled={loadingSheet || !sheetInput.trim()}
                onClick={() => void handleLoadSheet(sheetInput)}
                className="rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-5 py-2.5 text-sm font-semibold text-white min-h-[44px] shrink-0"
              >
                {loadingSheet ? 'Loading...' : 'Read Sheet'}
              </button>
            </div>

            {sheetPreview && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {sheetPreview.title}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {sheetPreview.sheetNames.map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => void handleLoadSheet(sheetPreview.spreadsheetId, tab)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                          sheetPreview.activeSheetName === tab
                            ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs border-collapse">
                    <tbody>
                      {sheetPreview.rows.length === 0 ? (
                        <tr>
                          <td className="p-4 text-slate-500">This tab has no data in A1:Z30.</td>
                        </tr>
                      ) : (
                        sheetPreview.rows.map((row, rIdx) => (
                          <tr
                            key={rIdx}
                            className={
                              rIdx === 0
                                ? 'bg-slate-100 dark:bg-slate-800 font-semibold text-slate-900 dark:text-slate-100'
                                : 'border-t border-slate-100 dark:border-slate-800'
                            }
                          >
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="px-3 py-2 whitespace-nowrap max-w-[220px] truncate">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Explicit Confirmation Modal for ALL Workspace Writes / Sends */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Google Workspace Action"
        >
          <div className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Confirm Google Workspace Action
              </h3>
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-sm">
              {pendingConfirm.type === 'gmail-send' && (
                <>
                  <p className="font-semibold text-red-600 dark:text-red-400">
                    You are about to SEND an email via your Gmail account:
                  </p>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3 space-y-1 text-xs">
                    <div>
                      <strong>To:</strong> {pendingConfirm.to}
                    </div>
                    <div>
                      <strong>Subject:</strong> {pendingConfirm.subject}
                    </div>
                    <p className="pt-1 whitespace-pre-wrap text-slate-600 dark:text-slate-300 max-h-40 overflow-y-auto">
                      {pendingConfirm.body}
                    </p>
                  </div>
                </>
              )}

              {pendingConfirm.type === 'gmail-draft' && (
                <>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    Save this message as a Gmail Draft?
                  </p>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3 space-y-1 text-xs">
                    <div>
                      <strong>To:</strong> {pendingConfirm.to}
                    </div>
                    <div>
                      <strong>Subject:</strong> {pendingConfirm.subject}
                    </div>
                    <p className="pt-1 whitespace-pre-wrap text-slate-600 dark:text-slate-300 max-h-40 overflow-y-auto">
                      {pendingConfirm.body}
                    </p>
                  </div>
                </>
              )}

              {pendingConfirm.type === 'calendar-event' && (
                <>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    Create this Google Calendar event?
                  </p>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3 space-y-1 text-xs">
                    <div>
                      <strong>Event:</strong> {pendingConfirm.summary}
                    </div>
                    <div>
                      <strong>Time:</strong> {pendingConfirm.startIso} → {pendingConfirm.endIso}
                    </div>
                    {pendingConfirm.location && (
                      <div>
                        <strong>Location:</strong> {pendingConfirm.location}
                      </div>
                    )}
                  </div>
                </>
              )}

              {pendingConfirm.type === 'task-create' && (
                <>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    Add this item to Google Tasks?
                  </p>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3 space-y-1 text-xs">
                    <div>
                      <strong>Task:</strong> {pendingConfirm.title}
                    </div>
                    {pendingConfirm.dueIso && (
                      <div>
                        <strong>Due:</strong> {pendingConfirm.dueIso.slice(0, 10)}
                      </div>
                    )}
                    {pendingConfirm.notes && <div>{pendingConfirm.notes}</div>}
                  </div>
                </>
              )}

              {pendingConfirm.type === 'drive-save-doc' && (
                <>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    Create a new Google Doc in your Google Drive?
                  </p>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3 space-y-1 text-xs">
                    <div>
                      <strong>Title:</strong> {pendingConfirm.title}
                    </div>
                    <p className="pt-1 whitespace-pre-wrap text-slate-600 dark:text-slate-300 max-h-32 overflow-y-auto">
                      {pendingConfirm.content.slice(0, 400)}
                      {pendingConfirm.content.length > 400 ? '...' : ''}
                    </p>
                  </div>
                </>
              )}
            </div>

            <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={executingConfirm}
                onClick={() => setPendingConfirm(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 min-h-[44px]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={executingConfirm}
                onClick={() => void executeConfirmedAction()}
                className="rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-5 py-2 text-sm font-semibold text-white min-h-[44px]"
              >
                {executingConfirm ? 'Processing...' : 'Confirm & Execute'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
