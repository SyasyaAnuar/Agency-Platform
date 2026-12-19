import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  HelpCircle,
  Loader2,
  MessageCircle,
  RefreshCw,
  Send,
  Settings2,
  Trash2,
  Zap,
} from 'lucide-react';
import { useAgency } from '../../context/AgencyContext';
import { ChannelConfig, ChannelPlatform, ChannelStatusInfo, ChannelThread } from '../../types/agency';
import {
  deleteChannelThread,
  fetchChannelsState,
  registerTelegramWebhook,
  saveChannelConfig,
  sendChannelReply,
  simulateInboundChannelMessage,
} from '../../utils/aiClient';
import { copyText } from '../../utils/shareAndExport';

const PLATFORM_LABELS: Record<ChannelPlatform, string> = {
  whatsapp: 'WhatsApp',
  telegram: 'Telegram',
  messenger: 'Messenger',
};

export const ChannelsInboxView: React.FC = () => {
  const {
    user,
    authLoading,
    authError,
    signInWithGoogle,
    signInWithGoogleRedirect,
    getAuthIdToken,
    allAgents,
    language,
  } = useAgency();

  const [subView, setSubView] = useState<'inbox' | 'setup'>('inbox');
  const [platformFilter, setPlatformFilter] = useState<'all' | ChannelPlatform>('all');
  const [onlyAlerts, setOnlyAlerts] = useState<boolean>(false);
  const [activeSetupPlatform, setActiveSetupPlatform] = useState<ChannelPlatform>('whatsapp');
  const [guideOpen, setGuideOpen] = useState<boolean>(true);

  const [config, setConfig] = useState<ChannelConfig | null>(null);
  const [threads, setThreads] = useState<ChannelThread[]>([]);
  const [status, setStatus] = useState<ChannelStatusInfo | null>(null);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [registeringTg, setRegisteringTg] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState<string | null>(null);

  const [replyText, setReplyText] = useState('');
  const [simPlatform, setSimPlatform] = useState<ChannelPlatform>('whatsapp');
  const [simCustomer, setSimCustomer] = useState('Aisyah (Customer)');
  const [simMessage, setSimMessage] = useState('');

  const loadState = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const idToken = await getAuthIdToken();
      if (!idToken) return;
      const data = await fetchChannelsState(idToken);
      setConfig(data.config);
      setThreads(data.threads);
      setStatus(data.status);
      setActiveThreadId((prev) =>
        prev && data.threads.some((t) => t.id === prev) ? prev : data.threads[0]?.id || null
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Customer Chat Inbox.');
    } finally {
      setLoading(false);
    }
  }, [getAuthIdToken, user]);

  useEffect(() => {
    if (user) {
      void loadState();
    } else {
      setConfig(null);
      setThreads([]);
    }
  }, [user, loadState]);

  const alertCount = useMemo(
    () => threads.filter((t) => t.urgency === 'needs-owner-info' || t.urgency === 'urgent-escalation').length,
    [threads]
  );

  const filteredThreads = useMemo(() => {
    return threads.filter((t) => {
      if (platformFilter !== 'all' && t.platform !== platformFilter) return false;
      if (onlyAlerts && t.urgency !== 'needs-owner-info' && t.urgency !== 'urgent-escalation') return false;
      return true;
    });
  }, [onlyAlerts, platformFilter, threads]);

  const activeThread = useMemo(
    () => filteredThreads.find((t) => t.id === activeThreadId) || filteredThreads[0] || null,
    [activeThreadId, filteredThreads]
  );

  useEffect(() => {
    if (activeThread?.pendingDraft) {
      setReplyText(activeThread.pendingDraft);
    } else {
      setReplyText('');
    }
  }, [activeThread?.id, activeThread?.pendingDraft]);

  const handleSavePlatformConfig = async (platform: ChannelPlatform) => {
    if (!config || savingConfig) return;
    setSavingConfig(true);
    setError(null);
    setNotice(null);
    try {
      const idToken = await getAuthIdToken();
      if (!idToken) throw new Error('Please sign in first.');
      await saveChannelConfig(idToken, platform, config[platform]);
      await loadState();
      setNotice(`${PLATFORM_LABELS[platform]} settings saved. You can update your number or IDs anytime.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save channel settings.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleRegisterTelegramWebhook = async () => {
    if (registeringTg) return;
    setRegisteringTg(true);
    setError(null);
    setNotice(null);
    try {
      const idToken = await getAuthIdToken();
      if (!idToken) throw new Error('Please sign in first.');
      const res = await registerTelegramWebhook(idToken);
      setNotice(`Telegram Bot webhook connected to ${res.webhookUrl}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not register Telegram webhook.');
    } finally {
      setRegisteringTg(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !replyText.trim() || sendingReply) return;
    setSendingReply(true);
    setError(null);
    setNotice(null);
    try {
      const idToken = await getAuthIdToken();
      if (!idToken) throw new Error('Please sign in first.');
      const res = await sendChannelReply(idToken, activeThread.id, replyText.trim());
      setThreads((prev) => prev.map((t) => (t.id === res.thread.id ? res.thread : t)));
      setReplyText('');
      if (res.deliveryNote) {
        setNotice(res.deliveryNote);
      } else {
        setNotice(`Reply sent to ${activeThread.customerName} on ${PLATFORM_LABELS[activeThread.platform]}.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send reply.');
    } finally {
      setSendingReply(false);
    }
  };

  const handleSimulateInbound = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simMessage.trim() || simulating) return;
    setSimulating(true);
    setError(null);
    setNotice(null);
    try {
      const idToken = await getAuthIdToken();
      if (!idToken) throw new Error('Please sign in first.');
      const res = await simulateInboundChannelMessage(idToken, {
        platform: simPlatform,
        customerName: simCustomer.trim() || 'Customer',
        messageText: simMessage.trim(),
      });
      setThreads((prev) => {
        const others = prev.filter((t) => t.id !== res.thread.id);
        return [res.thread, ...others];
      });
      setActiveThreadId(res.thread.id);
      setSimMessage('');
      setNotice(
        config?.[simPlatform].autoReplyEnabled
          ? `${PLATFORM_LABELS[simPlatform]} test message received and AI auto-reply generated.`
          : `${PLATFORM_LABELS[simPlatform]} test message received and AI draft prepared for approval.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation failed.');
    } finally {
      setSimulating(false);
    }
  };

  const handleDeleteThread = async (threadId: string) => {
    try {
      const idToken = await getAuthIdToken();
      if (!idToken) return;
      await deleteChannelThread(idToken, threadId);
      setThreads((prev) => prev.filter((t) => t.id !== threadId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete thread.');
    }
  };

  const originBase =
    status?.appOrigin || (typeof window !== 'undefined' ? window.location.origin : '');
  const webhookUrls: Record<ChannelPlatform, string> = {
    whatsapp: `${originBase}/api/channels/whatsapp/webhook`,
    telegram: `${originBase}/api/channels/telegram/webhook`,
    messenger: `${originBase}/api/channels/messenger/webhook`,
  };

  if (!user) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {language === 'ms' ? 'Peti Masuk WhatsApp, Telegram & Messenger' : 'WhatsApp, Telegram & Messenger Inbox'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {language === 'ms'
              ? 'Tetapkan peraturan ejen Khidmat Pelanggan AI sekarang dan sambungkan nombor WhatsApp Business, Bot Telegram atau Halaman Facebook bila-bila masa.'
              : 'Configure your AI customer service agents right now and plug in your WhatsApp Business number, Telegram Bot, or Facebook Page whenever you are ready.'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 max-w-xl space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            {language === 'ms' ? 'Log masuk untuk mengurus Peti Masuk Perniagaan' : 'Sign in to configure your Business Inbox'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {language === 'ms'
              ? 'Log masuk dengan Google supaya hanya anda boleh menyunting arahan bot, melihat mesej pelanggan dan menyalin pautan webhook peribadi.'
              : 'Sign in with Google so only you can edit bot instructions, view customer messages, and copy your personal webhook links.'}
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={authLoading}
              onClick={() => void signInWithGoogle()}
              className="rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-5 py-3 text-sm font-semibold text-white min-h-[44px]"
            >
              {authLoading
                ? language === 'ms'
                  ? 'Sedang log masuk...'
                  : 'Signing in...'
                : language === 'ms'
                ? 'Log masuk dengan Google'
                : 'Sign in with Google'}
            </button>
            <button
              type="button"
              disabled={authLoading}
              onClick={() => void signInWithGoogleRedirect()}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[44px]"
            >
              {language === 'ms' ? 'Mod Redirect (PWA / Telefon)' : 'Redirect Mode (PWA / Mobile)'}
            </button>
          </div>
          {authError && (
            <p className="text-xs text-amber-700 dark:text-amber-300">{authError}</p>
          )}
        </div>
      </div>
    );
  }

  const activeSettings = config ? config[activeSetupPlatform] : null;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {language === 'ms' ? 'Peti Masuk Mesej Pelanggan & Staf' : 'Customer Chat Inbox'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {language === 'ms'
              ? 'Hab auto-balas WhatsApp Business, Telegram Bot & Facebook Messenger. Tetapkan AI sekarang dan sambungkan nombor sebenar kemudian.'
              : 'WhatsApp Business, Telegram Bot & Facebook Messenger auto-reply hub. Set up your AI specialist now and connect real numbers anytime later.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSubView('inbox')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-medium min-h-[44px] ${
              subView === 'inbox'
                ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
            }`}
          >
            <MessageCircle className="w-4 h-4" />
            <span>{language === 'ms' ? `Mesej (${threads.length})` : `Inbox (${threads.length})`}</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('setup')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-medium min-h-[44px] ${
              subView === 'setup'
                ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
            }`}
          >
            <Settings2 className="w-4 h-4" />
            <span>{language === 'ms' ? 'Tetapan & Panduan' : 'Setup & Guide'}</span>
          </button>
          <button
            type="button"
            onClick={() => void loadState()}
            aria-label="Refresh inbox"
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-slate-700 dark:text-slate-200 min-h-[44px] min-w-[44px]"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs sm:text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs sm:text-sm text-emerald-800 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {subView === 'setup' && config && activeSettings && (
        <div className="space-y-5">
          {/* Platform Switcher */}
          <div className="flex flex-wrap items-center gap-2">
            {(['whatsapp', 'telegram', 'messenger'] as ChannelPlatform[]).map((p) => {
              const isConfigured =
                p === 'whatsapp'
                  ? Boolean(status?.whatsappConfigured && status?.whatsappVerifyConfigured && status?.whatsappSignatureConfigured)
                  : p === 'telegram'
                  ? Boolean(status?.telegramConfigured && status?.telegramSecretConfigured)
                  : Boolean(status?.messengerConfigured && status?.messengerVerifyConfigured && status?.messengerSignatureConfigured);

              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => setActiveSetupPlatform(p)}
                  className={`rounded-xl border px-4 py-2.5 text-xs sm:text-sm font-medium min-h-[44px] flex items-center gap-2 ${
                    activeSetupPlatform === p
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <span>{PLATFORM_LABELS[p]}</span>
                  <span className="text-[11px] opacity-75">
                    · {isConfigured ? 'Live Ready' : 'Draft / Test Mode'}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            {/* Left Card: Self-Service App Settings (No Number Required Today) */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    {PLATFORM_LABELS[activeSetupPlatform]} Settings (Editable Anytime)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Save your business rules now; fill in your number or IDs whenever you get them.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={activeSettings.autoReplyEnabled}
                    onChange={(e) =>
                      setConfig((prev) =>
                        prev
                          ? {
                              ...prev,
                              [activeSetupPlatform]: {
                                ...prev[activeSetupPlatform],
                                autoReplyEnabled: e.target.checked,
                              },
                            }
                          : prev
                      )
                    }
                    className="h-4 w-4 accent-blue-600"
                  />
                  <span>{activeSettings.autoReplyEnabled ? 'Auto-Reply Live' : 'Draft & Approve'}</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {activeSetupPlatform === 'whatsapp'
                      ? 'Business Phone Number Label (Optional)'
                      : activeSetupPlatform === 'telegram'
                      ? 'Bot Handle Label (Optional)'
                      : 'Facebook Page Name (Optional)'}
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={activeSettings.displayLabel}
                    onChange={(e) =>
                      setConfig((prev) =>
                        prev
                          ? {
                              ...prev,
                              [activeSetupPlatform]: {
                                ...prev[activeSetupPlatform],
                                displayLabel: e.target.value,
                              },
                            }
                          : prev
                      )
                    }
                    placeholder={
                      activeSetupPlatform === 'whatsapp'
                        ? 'e.g. +60 12-345 6789 (or leave empty)'
                        : activeSetupPlatform === 'telegram'
                        ? 'e.g. @MyShopSupportBot'
                        : 'e.g. My Business Page'
                    }
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm min-h-[44px]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {activeSetupPlatform === 'whatsapp'
                      ? 'Meta Phone Number ID (Set later)'
                      : activeSetupPlatform === 'telegram'
                      ? 'Bot @Username (Set later)'
                      : 'Facebook Page ID (Set later)'}
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={activeSettings.externalId}
                    onChange={(e) =>
                      setConfig((prev) =>
                        prev
                          ? {
                              ...prev,
                              [activeSetupPlatform]: {
                                ...prev[activeSetupPlatform],
                                externalId: e.target.value,
                              },
                            }
                          : prev
                      )
                    }
                    placeholder={
                      activeSetupPlatform === 'whatsapp'
                        ? 'Numeric ID from Meta API Setup'
                        : activeSetupPlatform === 'telegram'
                        ? '@your_bot'
                        : 'Page ID from Meta Messenger'
                    }
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm min-h-[44px]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Assigned AI Specialist
                </label>
                <select
                  value={activeSettings.assignedAgentId}
                  onChange={(e) => {
                    const agent = allAgents.find((a) => a.id === e.target.value);
                    if (!agent) return;
                    setConfig((prev) =>
                      prev
                        ? {
                            ...prev,
                            [activeSetupPlatform]: {
                              ...prev[activeSetupPlatform],
                              assignedAgentId: agent.id,
                              assignedAgentName: agent.name,
                              assignedAgentPrompt: agent.systemPrompt,
                            },
                          }
                        : prev
                    );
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

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Business Products, Pricing &amp; FAQ Context
                </label>
                <textarea
                  rows={3}
                  value={activeSettings.businessContext}
                  onChange={(e) =>
                    setConfig((prev) =>
                      prev
                        ? {
                            ...prev,
                            [activeSetupPlatform]: {
                              ...prev[activeSetupPlatform],
                              businessContext: e.target.value,
                            },
                          }
                        : prev
                    )
                  }
                  placeholder="Describe your products, prices, working hours, delivery areas, and booking link so your AI replies accurately..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Department Handoff Contacts (Customer &amp; Staff Routing)
                </label>
                <textarea
                  rows={3}
                  value={activeSettings.departmentDirectory || ''}
                  onChange={(e) =>
                    setConfig((prev) =>
                      prev
                        ? {
                            ...prev,
                            [activeSetupPlatform]: {
                              ...prev[activeSetupPlatform],
                              departmentDirectory: e.target.value,
                            },
                          }
                        : prev
                    )
                  }
                  placeholder="e.g. Sales: +6012... · Finance/Payment: accounts@company.com · HR & Staff Leave: @hr_pic · Media/Marketing: marketing@company.com"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Reply Signature (Optional)
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={activeSettings.signatureLine}
                  onChange={(e) =>
                    setConfig((prev) =>
                      prev
                        ? {
                            ...prev,
                            [activeSetupPlatform]: {
                              ...prev[activeSetupPlatform],
                              signatureLine: e.target.value,
                            },
                          }
                        : prev
                    )
                  }
                  placeholder="e.g. — Wayline Customer Support"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm min-h-[44px]"
                />
              </div>

              <button
                type="button"
                disabled={savingConfig}
                onClick={() => void handleSavePlatformConfig(activeSetupPlatform)}
                className="rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-5 py-2.5 text-sm font-semibold text-white min-h-[44px]"
              >
                {savingConfig ? 'Saving...' : `Save ${PLATFORM_LABELS[activeSetupPlatform]} Settings`}
              </button>
            </section>

            {/* Right Card: Webhook URL + Step-by-Step Guide on How to Get Keys */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 text-blue-600 shrink-0" />
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    How to Connect {PLATFORM_LABELS[activeSetupPlatform]}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setGuideOpen((prev) => !prev)}
                  className="text-xs font-medium text-slate-500 flex items-center gap-1"
                >
                  <span>{guideOpen ? 'Hide' : 'Show'}</span>
                  {guideOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              </div>

              {/* Callback URL Copy Box */}
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Your {PLATFORM_LABELS[activeSetupPlatform]} Webhook Callback URL
                </div>
                <div className="flex items-center gap-2">
                  <input
                    readOnly
                    value={webhookUrls[activeSetupPlatform]}
                    className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (await copyText(webhookUrls[activeSetupPlatform])) {
                        setCopiedWebhook(activeSetupPlatform);
                        setTimeout(() => setCopiedWebhook(null), 1500);
                      }
                    }}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 min-h-[38px]"
                  >
                    {copiedWebhook === activeSetupPlatform ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Secret Status Summary */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 text-xs space-y-1.5">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Required Secrets (Add in AI Studio &gt; Settings &gt; Secrets):
                </div>
                {activeSetupPlatform === 'whatsapp' && (
                  <ul className="space-y-1 text-slate-600 dark:text-slate-300">
                    <li>
                      <code>WHATSAPP_ACCESS_TOKEN</code> ·{' '}
                      <strong className={status?.whatsappConfigured ? 'text-emerald-600' : 'text-amber-600'}>
                        {status?.whatsappConfigured ? 'Ready' : 'Not set yet'}
                      </strong>
                    </li>
                    <li>
                      <code>WHATSAPP_VERIFY_TOKEN</code> ·{' '}
                      <strong className={status?.whatsappVerifyConfigured ? 'text-emerald-600' : 'text-amber-600'}>
                        {status?.whatsappVerifyConfigured ? 'Ready' : 'Not set yet'}
                      </strong>
                    </li>
                    <li>
                      <code>WHATSAPP_APP_SECRET</code> ·{' '}
                      <strong className={status?.whatsappSignatureConfigured ? 'text-emerald-600' : 'text-amber-600'}>
                        {status?.whatsappSignatureConfigured ? 'Ready' : 'Not set yet'}
                      </strong>
                    </li>
                  </ul>
                )}
                {activeSetupPlatform === 'telegram' && (
                  <div className="space-y-2">
                    <ul className="space-y-1 text-slate-600 dark:text-slate-300">
                      <li>
                        <code>TELEGRAM_BOT_TOKEN</code> ·{' '}
                        <strong className={status?.telegramConfigured ? 'text-emerald-600' : 'text-amber-600'}>
                          {status?.telegramConfigured ? 'Ready' : 'Not set yet'}
                        </strong>
                      </li>
                      <li>
                        <code>TELEGRAM_WEBHOOK_SECRET</code> ·{' '}
                        <strong className={status?.telegramSecretConfigured ? 'text-emerald-600' : 'text-amber-600'}>
                          {status?.telegramSecretConfigured ? 'Ready' : 'Not set yet'}
                        </strong>
                      </li>
                    </ul>
                    <button
                      type="button"
                      disabled={
                        registeringTg || !status?.telegramConfigured || !status?.telegramSecretConfigured
                      }
                      onClick={() => void handleRegisterTelegramWebhook()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white px-3 py-2 text-xs font-semibold disabled:opacity-50 min-h-[38px]"
                    >
                      {registeringTg ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
                      <span>1-Tap Activate Telegram Webhook</span>
                    </button>
                  </div>
                )}
                {activeSetupPlatform === 'messenger' && (
                  <ul className="space-y-1 text-slate-600 dark:text-slate-300">
                    <li>
                      <code>MESSENGER_PAGE_ACCESS_TOKEN</code> ·{' '}
                      <strong className={status?.messengerConfigured ? 'text-emerald-600' : 'text-amber-600'}>
                        {status?.messengerConfigured ? 'Ready' : 'Not set yet'}
                      </strong>
                    </li>
                    <li>
                      <code>MESSENGER_VERIFY_TOKEN</code> ·{' '}
                      <strong className={status?.messengerVerifyConfigured ? 'text-emerald-600' : 'text-amber-600'}>
                        {status?.messengerVerifyConfigured ? 'Ready' : 'Not set yet'}
                      </strong>
                    </li>
                    <li>
                      <code>MESSENGER_APP_SECRET</code> ·{' '}
                      <strong className={status?.messengerSignatureConfigured ? 'text-emerald-600' : 'text-amber-600'}>
                        {status?.messengerSignatureConfigured ? 'Ready' : 'Not set yet'}
                      </strong>
                    </li>
                  </ul>
                )}
              </div>

              {guideOpen && (
                <div className="space-y-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {activeSetupPlatform === 'whatsapp' && (
                    <ol className="list-decimal pl-5 space-y-2">
                      <li>
                        <strong>Number rule:</strong> Meta Cloud API gives you a free test number first, or lets you register a dedicated business SIM number (the number cannot be active on the regular WhatsApp phone app at the same time).
                      </li>
                      <li>
                        Open <strong>developers.facebook.com</strong> &rarr; Create App &rarr; choose <strong>Business</strong> &rarr; add the <strong>WhatsApp</strong> product.
                      </li>
                      <li>
                        Go to <strong>WhatsApp &gt; API Setup</strong>, copy the <strong>Phone Number ID</strong> and paste it into the field on the left (or into <code>WHATSAPP_PHONE_NUMBER_ID</code>).
                      </li>
                      <li>
                        In Meta Business Settings &rarr; System Users, generate a permanent token with <code>whatsapp_business_messaging</code> permission and paste it in AI Studio <strong>Settings &gt; Secrets</strong> as <code>WHATSAPP_ACCESS_TOKEN</code>.
                      </li>
                      <li>
                        Copy <strong>App Secret</strong> from <em>App Settings &gt; Basic</em> into <code>WHATSAPP_APP_SECRET</code>, invent any secret password for <code>WHATSAPP_VERIFY_TOKEN</code>, then paste your Wayline Callback URL above under <strong>WhatsApp &gt; Configuration &gt; Webhook</strong> and subscribe to <code>messages</code>.
                      </li>
                    </ol>
                  )}

                  {activeSetupPlatform === 'telegram' && (
                    <ol className="list-decimal pl-5 space-y-2">
                      <li>
                        <strong>Fastest option (2 minutes, no phone number needed):</strong> Open Telegram and start a chat with <strong>@BotFather</strong>.
                      </li>
                      <li>
                        Send <code>/newbot</code>, type your business bot display name, then choose a username ending in <code>bot</code> (for example, <code>WaylineShopBot</code>).
                      </li>
                      <li>
                        Copy the HTTP API token @BotFather sends you and save it in AI Studio <strong>Settings &gt; Secrets</strong> as <code>TELEGRAM_BOT_TOKEN</code>.
                      </li>
                      <li>
                        Add any random secret phrase (letters/numbers) as <code>TELEGRAM_WEBHOOK_SECRET</code> in Secrets.
                      </li>
                      <li>
                        Restart or refresh this app, then click <strong>1-Tap Activate Telegram Webhook</strong> above—your Telegram Bot will immediately receive customer chats here!
                      </li>
                    </ol>
                  )}

                  {activeSetupPlatform === 'messenger' && (
                    <ol className="list-decimal pl-5 space-y-2">
                      <li>
                        <strong>No extra phone number needed:</strong> Messenger uses your existing <strong>Facebook Page</strong>.
                      </li>
                      <li>
                        On <strong>developers.facebook.com</strong>, open your Business app and add the <strong>Messenger</strong> product.
                      </li>
                      <li>
                        Under <strong>Messenger &gt; Access Tokens</strong>, link your Facebook Page and generate a <strong>Page Access Token</strong> &rarr; save it in Secrets as <code>MESSENGER_PAGE_ACCESS_TOKEN</code>.
                      </li>
                      <li>
                        Save your Meta <strong>App Secret</strong> as <code>MESSENGER_APP_SECRET</code> and any verify phrase as <code>MESSENGER_VERIFY_TOKEN</code>.
                      </li>
                      <li>
                        Under <strong>Messenger &gt; Webhooks</strong>, paste your Wayline Messenger Callback URL above, enter your verify token, and subscribe your Page to <code>messages</code>.
                      </li>
                    </ol>
                  )}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {subView === 'inbox' && (
        <div className="space-y-5">
          {/* Owner Triage Digest Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300">
              <span>
                Handled quietly by AI:{' '}
                <strong className="text-slate-900 dark:text-slate-100">
                  {Math.max(0, threads.length - alertCount)}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Needs Owner Attention:{' '}
                <strong className={alertCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-900 dark:text-slate-100'}>
                  {alertCount}
                </strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOnlyAlerts((prev) => !prev)}
              className={`rounded-lg border px-3 py-1.5 font-medium min-h-[34px] ${
                onlyAlerts
                  ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {onlyAlerts ? 'Showing Owner Alerts Only' : 'Filter: Owner Alerts'}
            </button>
          </div>

          {/* Quick Customer / Staff Message Simulator */}
          <form
            onSubmit={(e) => void handleSimulateInbound(e)}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col md:flex-row gap-2.5 items-stretch md:items-center"
          >
            <select
              aria-label="Test channel"
              value={simPlatform}
              onChange={(e) => setSimPlatform(e.target.value as ChannelPlatform)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm font-medium min-h-[44px]"
            >
              <option value="whatsapp">Test WhatsApp</option>
              <option value="telegram">Test Telegram</option>
              <option value="messenger">Test Messenger</option>
            </select>
            <input
              type="text"
              value={simCustomer}
              onChange={(e) => setSimCustomer(e.target.value)}
              placeholder="Sender (Customer / Staff)"
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm md:w-44 min-h-[44px]"
            />
            <input
              type="text"
              value={simMessage}
              onChange={(e) => setSimMessage(e.target.value)}
              placeholder="Test a customer or staff question (AI auto-routes department & summarizes for owner)..."
              className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-xs sm:text-sm min-h-[44px]"
            />
            <button
              type="submit"
              disabled={simulating || !simMessage.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-50 px-4 py-2 text-xs sm:text-sm font-semibold text-white min-h-[44px] shrink-0"
            >
              {simulating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Bot className="w-4 h-4" />}
              <span>Test Triage</span>
            </button>
          </form>

          {/* Threads Split View */}
          <div className="grid grid-cols-1 lg:grid-cols-[290px_1fr] gap-5 items-start">
            {/* Thread List */}
            <aside className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-3 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-1 overflow-x-auto">
                <div className="flex items-center gap-1 text-xs">
                  {(['all', 'whatsapp', 'telegram', 'messenger'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setPlatformFilter(f)}
                      className={`rounded-lg px-2 py-1 font-medium capitalize whitespace-nowrap ${
                        platformFilter === f
                          ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {f === 'all' ? 'All' : PLATFORM_LABELS[f]}
                    </button>
                  ))}
                </div>
                <span className="text-xs font-mono text-slate-400 shrink-0">{filteredThreads.length}</span>
              </div>

              {filteredThreads.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
                  <p>No matching conversations.</p>
                  <p>Use &quot;Test Triage&quot; above to see department routing and owner digest in action.</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[60vh] overflow-y-auto">
                  {filteredThreads.map((t) => {
                    const selected = t.id === activeThread?.id;
                    const lastMsg = t.messages[t.messages.length - 1];
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setActiveThreadId(t.id)}
                        className={`w-full text-left px-4 py-3 transition-colors ${
                          selected ? 'bg-blue-50/80 dark:bg-blue-950/40' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {t.customerName}
                          </span>
                          <span className="text-[11px] text-slate-400 shrink-0">
                            {PLATFORM_LABELS[t.platform]}
                          </span>
                        </div>
                        {(t.department || t.senderRole) && (
                          <div className="text-[11px] text-blue-600 dark:text-blue-400 truncate mt-0.5">
                            {t.senderRole === 'staff' ? 'Staff' : 'Customer'}
                            {t.department ? ` · ${t.department}` : ''}
                            {t.urgency === 'urgent-escalation'
                              ? ' · Urgent'
                              : t.urgency === 'needs-owner-info'
                              ? ' · Owner Info'
                              : ''}
                          </div>
                        )}
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {t.pendingDraft
                            ? 'Draft ready for approval'
                            : lastMsg?.text || t.customerHandle}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </aside>

            {/* Active Customer Thread */}
            {activeThread ? (
              <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col min-h-[56vh]">
                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {PLATFORM_LABELS[activeThread.platform]} · {activeThread.customerHandle}
                      {activeThread.department ? ` · Routed to ${activeThread.department}` : ''}
                    </div>
                    <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                      {activeThread.customerName}
                    </h2>
                    {activeThread.ownerBrief && (
                      <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5">
                        <strong>Owner Summary:</strong> {activeThread.ownerBrief}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteThread(activeThread.id)}
                    aria-label="Delete conversation"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 text-slate-500 hover:text-red-600 min-h-[40px] min-w-[40px] flex items-center justify-center shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 p-4 sm:p-5 space-y-3 overflow-y-auto max-h-[52vh]">
                  {activeThread.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`max-w-xl rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        m.direction === 'inbound'
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                          : 'ml-auto bg-blue-600 text-white'
                      }`}
                    >
                      <div
                        className={`text-[11px] mb-1 ${
                          m.direction === 'inbound' ? 'text-slate-500 dark:text-slate-400' : 'text-blue-100'
                        }`}
                      >
                        {m.senderName} ·{' '}
                        {new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        {m.status === 'failed' ? ' · Delivery failed' : ''}
                      </div>
                      <p className="whitespace-pre-wrap">{m.text}</p>
                      {m.errorNote && <p className="text-[11px] mt-1.5 opacity-85">{m.errorNote}</p>}
                    </div>
                  ))}
                </div>

                {activeThread.pendingDraft && (
                  <div className="mx-4 sm:mx-5 mb-2 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 p-3 text-xs text-blue-800 dark:text-blue-200">
                    <strong>{activeThread.pendingAgentName || 'AI Specialist'} Draft Ready:</strong>{' '}
                    Review or edit the reply below, then press Send.
                  </div>
                )}

                <form
                  onSubmit={(e) => void handleSendReply(e)}
                  className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-end gap-2"
                >
                  <textarea
                    rows={2}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={`Reply to ${activeThread.customerName} via ${PLATFORM_LABELS[activeThread.platform]}...`}
                    className="flex-1 resize-none rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm min-h-[48px]"
                  />
                  <button
                    type="submit"
                    disabled={sendingReply || !replyText.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-4 text-sm font-semibold text-white min-h-[48px] shrink-0"
                  >
                    {sendingReply ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span>{activeThread.pendingDraft ? 'Approve & Send' : 'Send'}</span>
                  </button>
                </form>
              </section>
            ) : (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
                Select a conversation on the left or run &quot;Test Reply&quot; above.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
