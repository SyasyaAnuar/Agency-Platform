import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Lock,
  MessageSquare,
  Send,
  Trash2,
} from 'lucide-react';
import {
  AppLanguage,
  BusinessOSState,
  OpsApprovalTask,
  OpsStaffMember,
  OpsWorkChatChannel,
  OpsWorkChatMessage,
} from '../../types/agency';

interface OpsWorkChatPanelProps {
  businessOS: BusinessOSState;
  language: AppLanguage;
  today: string;
  isAdminEffective: boolean;
  loggedInStaff: OpsStaffMember | null;
  onUpdateState: (patch: Partial<BusinessOSState>, toast?: string) => Promise<void>;
  onOpenApprovalsTab?: () => void;
}

const CHANNELS: ReadonlyArray<OpsWorkChatChannel> = [
  'Umum',
  'Kerja / Servis',
  'Stok & Harga',
  'HR / Admin',
  'Urgent Bos',
];

export const OpsWorkChatPanel: React.FC<OpsWorkChatPanelProps> = ({
  businessOS,
  language,
  today,
  isAdminEffective,
  loggedInStaff,
  onUpdateState,
  onOpenApprovalsTab,
}) => {
  const isMs = language === 'ms';
  const messages = businessOS.workChat || [];

  const [channelFilter, setChannelFilter] = useState<'Semua' | OpsWorkChatChannel>('Semua');
  const [composeChannel, setComposeChannel] = useState<OpsWorkChatChannel>('Kerja / Servis');
  const [refTag, setRefTag] = useState('');
  const [draftText, setDraftText] = useState('');

  const senderIdentity = useMemo(() => {
    if (loggedInStaff) {
      return {
        id: loggedInStaff.id,
        name: loggedInStaff.name,
        role: `${loggedInStaff.role} (${loggedInStaff.staffCode || 'STF'})`,
      };
    }
    return {
      id: 'owner',
      name: isMs ? 'Bos / Pengurusan' : 'Boss / Management',
      role: 'HQ Admin',
    };
  }, [isMs, loggedInStaff]);

  const visibleMessages = useMemo(() => {
    if (channelFilter === 'Semua') return messages;
    return messages.filter((m) => m.channel === channelFilter);
  }, [channelFilter, messages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draftText.trim();
    if (!clean) return;

    const msg: OpsWorkChatMessage = {
      id: `chat-${Date.now()}`,
      senderId: senderIdentity.id,
      senderName: senderIdentity.name,
      senderRole: senderIdentity.role,
      channel: composeChannel,
      text: clean,
      refTag: refTag.trim() || undefined,
      escalatedToOwner: composeChannel === 'Urgent Bos',
      createdAt: new Date().toISOString(),
    };

    const extraTasks: OpsApprovalTask[] =
      composeChannel === 'Urgent Bos'
        ? [
            {
              id: `tsk-chat-${Date.now()}`,
              deadline: today,
              title: `Mesej Urgent Chat (${senderIdentity.name}): ${clean.slice(0, 72)}`,
              source: loggedInStaff ? 'Staf' : 'Penyelia',
              department: businessOS.businessName,
              priority: 'approval-required',
              amountRm: 0,
              recipientLabel: senderIdentity.name,
              aiDraftNote: refTag.trim()
                ? `Rujukan: ${refTag.trim()} · ${clean}`
                : clean,
              status: 'Menunggu Kelulusan',
              createdAt: new Date().toISOString(),
            },
          ]
        : [];

    setDraftText('');
    setRefTag('');
    await onUpdateState(
      {
        workChat: [msg, ...messages].slice(0, 120),
        tasks: [...extraTasks, ...businessOS.tasks],
      },
      composeChannel === 'Urgent Bos'
        ? isMs
          ? 'Mesej rasmi dihantar & dieskalasi ke Kelulusan Bos.'
          : 'Message sent & escalated to Boss Approval Queue.'
        : isMs
        ? 'Mesej rasmi kerja dihantar.'
        : 'Work message sent.'
    );
  };

  const handleEscalateMessage = async (msg: OpsWorkChatMessage) => {
    if (msg.escalatedToOwner) return;
    const task: OpsApprovalTask = {
      id: `tsk-esc-${Date.now()}`,
      deadline: today,
      title: `Eskalasi Chat (${msg.senderName}): ${msg.text.slice(0, 72)}`,
      source: 'Staf',
      department: msg.channel,
      priority: 'approval-required',
      amountRm: 0,
      recipientLabel: msg.senderName,
      aiDraftNote: msg.refTag ? `Rujukan: ${msg.refTag} · ${msg.text}` : msg.text,
      status: 'Menunggu Kelulusan',
      createdAt: new Date().toISOString(),
    };
    await onUpdateState(
      {
        workChat: messages.map((m) =>
          m.id === msg.id ? { ...m, escalatedToOwner: true } : m
        ),
        tasks: [task, ...businessOS.tasks],
      },
      isMs
        ? 'Dihantar ke senarai Kelulusan Bos.'
        : 'Escalated to Boss Approval Queue.'
    );
    if (onOpenApprovalsTab) onOpenApprovalsTab();
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>
                {isMs
                  ? `Chat Rasmi Kerja — ${businessOS.businessName}`
                  : `Official Work Chat — ${businessOS.businessName}`}
              </span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {isMs
                ? 'Saluran rasmi dalaman menggantikan WhatsApp peribadi untuk rekod tugasan, harga, stok, bay & pengesahan Bos.'
                : 'Official in-app work communication replacing personal messaging apps for jobs, prices, stock, and Boss approvals.'}
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 font-mono shrink-0">
            <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>
              {isMs ? 'Identiti Disahkan' : 'Verified Sender'}:{' '}
              <strong className="text-slate-900 dark:text-slate-100">{senderIdentity.name}</strong>
            </span>
          </div>
        </div>

        {/* Channel Filter Tabs */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
          {(['Semua', ...CHANNELS] as const).map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => setChannelFilter(ch)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                channelFilter === ch
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {ch}
            </button>
          ))}
        </div>

        {/* Compose Form */}
        <form onSubmit={(e) => void handleSend(e)} className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select
              value={composeChannel}
              onChange={(e) => setComposeChannel(e.target.value as OpsWorkChatChannel)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-medium min-h-[40px]"
            >
              {CHANNELS.map((ch) => (
                <option key={ch} value={ch}>
                  {isMs ? 'Topik' : 'Channel'}: {ch}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={refTag}
              onChange={(e) => setRefTag(e.target.value)}
              placeholder={
                isMs
                  ? `Rujukan (cth: ${businessOS.recordCodeLabel} / Resit / SKU)`
                  : `Ref tag (e.g. ${businessOS.recordCodeLabel} / Receipt / SKU)`
              }
              className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono min-h-[40px]"
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              placeholder={
                isMs
                  ? 'Tulis arahan kerja, status kenderaan/pesakit, semakan stok atau permohonan harga ke dalam sistem...'
                  : 'Write job update, patient/bay status, stock request, or price approval message...'
              }
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm min-h-[42px]"
            />
            <button
              type="submit"
              disabled={!draftText.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white px-5 py-2.5 text-xs sm:text-sm font-semibold min-h-[42px] whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isMs ? 'Hantar Rasmi' : 'Send Official'}</span>
            </button>
          </div>
        </form>

        {/* Message Feed */}
        <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[420px] overflow-y-auto pt-2">
          {visibleMessages.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              {isMs
                ? 'Tiada mesej dalam topik ini lagi. Gunakan ruangan di atas untuk komunikasi rasmi unit.'
                : 'No messages in this channel yet.'}
            </div>
          ) : (
            visibleMessages.map((msg) => {
              const isOwn = msg.senderId === senderIdentity.id;
              return (
                <div key={msg.id} className="py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {msg.senderName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{msg.senderRole}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          msg.channel === 'Urgent Bos'
                            ? 'text-red-600 dark:text-red-400 font-semibold'
                            : 'text-blue-600 dark:text-blue-400 font-medium'
                        }
                      >
                        {msg.channel}
                      </span>
                      {msg.refTag && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-slate-700 dark:text-slate-300">
                            {msg.refTag}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {new Date(msg.createdAt).toLocaleString()}
                      </span>
                      {msg.escalatedToOwner && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                            {isMs ? 'Masuk Senarai Bos' : 'Escalated to Boss'}
                          </span>
                        </>
                      )}
                    </div>
                    <p
                      className={`text-sm whitespace-pre-wrap leading-relaxed ${
                        isOwn
                          ? 'text-slate-900 dark:text-slate-100 font-medium'
                          : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {msg.text}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!msg.escalatedToOwner && (
                      <button
                        type="button"
                        onClick={() => void handleEscalateMessage(msg)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap"
                      >
                        <ArrowUpRight className="w-3 h-3 text-blue-600" />
                        <span>{isMs ? 'Hantar ke Kelulusan Bos' : 'Escalate to Boss'}</span>
                      </button>
                    )}
                    {isAdminEffective && (
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateState({
                            workChat: messages.filter((x) => x.id !== msg.id),
                          })
                        }
                        aria-label="Delete message"
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
