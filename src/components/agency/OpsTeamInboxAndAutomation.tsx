import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCopy,
  Database,
  Download,
  FileText,
  GitBranch,
  Link2,
  Lock,
  MessageCircle,
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  StickyNote,
  UserCheck,
  Users,
  Webhook,
  Zap,
} from 'lucide-react';
import {
  DEFAULT_AUTOMATION_RULES,
  DEFAULT_WEBHOOK_CONFIG,
} from '../../data/businessBlueprints';
import {
  AppLanguage,
  BusinessOSState,
  OpsAutomationRule,
  OpsCustomerProfile,
  OpsDocumentRecord,
  OpsTeamInboxChannel,
  OpsTeamInboxMessage,
  OpsTeamInboxStatus,
  OpsTeamInboxThread,
  OpsWebhookIntegrationConfig,
} from '../../types/agency';
import {
  ackTeamInboxWebhookEvents,
  dispatchAutomationWebhook,
  fetchTeamInboxWebhookEvents,
  requestInboxAiAssist,
} from '../../utils/aiClient';

interface OpsTeamInboxAndAutomationProps {
  businessOS: BusinessOSState;
  activeWorkspaceId: string;
  language: AppLanguage;
  currency: string;
  today: string;
  actorName: string;
  isOwnerSession: boolean;
  canViewCustomerPhone: boolean;
  canKeyInSale: boolean;
  canEditPrice: boolean;
  onUpdateState: (patch: Partial<BusinessOSState>, toast?: string) => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

function maskPhone(phone: string, allow: boolean): string {
  if (allow || !phone || phone === '-') return phone || '-';
  return `${phone.slice(0, 4)}••••${phone.slice(-2)}`;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function buildWaHref(phone: string, text: string): string {
  const digits = phone.replace(/[^0-9]/g, '');
  const intl = digits.startsWith('0') ? `60${digits.slice(1)}` : digits;
  const encoded = encodeURIComponent(text);
  return intl.length >= 9 ? `https://wa.me/${intl}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

function buildQuotationHtmlSlip(doc: OpsDocumentRecord, businessName: string, currency: string): string {
  const rows = doc.lines
    .map(
      (l) =>
        `<tr><td style="padding:8px;border-bottom:1px solid #e5e7eb;">${l.name}</td><td style="padding:8px;border-bottom:1px solid #e5e7eb;text-align:center;">${l.qty}</td><td style="padding:8px;border-bottom:1px solid #e5e7eb;text-align:right;">${currency} ${(l.qty * l.unitPrice).toFixed(2)}</td></tr>`
    )
    .join('');
  return `<!DOCTYPE html>
<html lang="ms">
<head><meta charset="utf-8"><title>${doc.docNo} - ${businessName}</title></head>
<body style="font-family:system-ui,-apple-system,sans-serif;max-width:680px;margin:32px auto;padding:24px;color:#111827;border:1px solid #e5e7eb;border-radius:12px;">
  <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #5B52EC;padding-bottom:16px;margin-bottom:20px;">
    <div>
      <h1 style="margin:0;font-size:20px;color:#111827;">${businessName}</h1>
      <p style="margin:4px 0 0;font-size:13px;color:#6b7280;">Sebut Harga Rasmi (Quotation)</p>
    </div>
    <div style="text-align:right;">
      <div style="font-family:monospace;font-size:16px;font-weight:700;color:#5B52EC;">${doc.docNo}</div>
      <div style="font-size:12px;color:#6b7280;">Tarikh: ${doc.createdAt.slice(0, 10)} · Sah sehingga: ${doc.dueDate}</div>
    </div>
  </div>
  <div style="margin-bottom:18px;font-size:13px;line-height:1.6;">
    <strong>Kepada:</strong> ${doc.customerName}<br/>
    <strong>Telefon:</strong> ${doc.customerPhone || '-'} &nbsp;·&nbsp; <strong>Rujukan:</strong> ${doc.referenceCode || '-'}
  </div>
  <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:20px;">
    <thead>
      <tr style="background:#f9fafb;text-align:left;">
        <th style="padding:8px;border-bottom:1px solid #d1d5db;">Item / Servis</th>
        <th style="padding:8px;border-bottom:1px solid #d1d5db;text-align:center;">Kuantiti</th>
        <th style="padding:8px;border-bottom:1px solid #d1d5db;text-align:right;">Jumlah</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  <div style="text-align:right;font-size:16px;font-weight:700;color:#111827;">
    Jumlah Keseluruhan: ${currency} ${doc.totalAmount.toFixed(2)}
  </div>
  ${doc.notes ? `<p style="margin-top:16px;font-size:12px;color:#4b5563;">Nota: ${doc.notes}</p>` : ''}
</body>
</html>`;
}

export const OpsTeamInboxAndAutomation: React.FC<OpsTeamInboxAndAutomationProps> = ({
  businessOS,
  activeWorkspaceId,
  language,
  currency,
  today,
  actorName,
  isOwnerSession,
  canViewCustomerPhone,
  canKeyInSale,
  canEditPrice,
  onUpdateState,
  onNotify,
  onError,
}) => {
  const isMs = language === 'ms';
  const threads = useMemo(() => businessOS.teamInboxThreads || [], [businessOS.teamInboxThreads]);
  const rules = useMemo(
    () =>
      businessOS.automationRules && businessOS.automationRules.length > 0
        ? businessOS.automationRules
        : DEFAULT_AUTOMATION_RULES,
    [businessOS.automationRules]
  );
  const webhookCfg: OpsWebhookIntegrationConfig = useMemo(
    () => ({ ...DEFAULT_WEBHOOK_CONFIG, ...(businessOS.webhookConfig || {}) }),
    [businessOS.webhookConfig]
  );
  const activeStaff = useMemo(
    () => (businessOS.staff || []).filter((s) => s.employmentStatus !== 'Resigned'),
    [businessOS.staff]
  );

  const [sectionView, setSectionView] = useState<'inbox' | 'automation'>('inbox');
  const [threadFilter, setThreadFilter] = useState<'all' | 'unread' | 'mine' | 'quoted'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(threads[0]?.id || null);

  // Composer state
  const [composerMode, setComposerMode] = useState<'reply' | 'internal'>('reply');
  const [composerText, setComposerText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [aiAssisting, setAiAssisting] = useState(false);
  const [aiSummaryNote, setAiSummaryNote] = useState<string | null>(null);

  // Incoming / Active WhatsApp Call State
  const [callState, setCallState] = useState<'idle' | 'ringing' | 'active'>('idle');
  const [callElapsedSec, setCallElapsedSec] = useState(0);
  const [callNotes, setCallNotes] = useState('');

  // Quick New Inquiry / Test Inbound Form
  const [showNewInquiry, setShowNewInquiry] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustCompany, setNewCustCompany] = useState('');
  const [newCustRef, setNewCustRef] = useState('');
  const [newCustChannel, setNewCustChannel] = useState<OpsTeamInboxChannel>('whatsapp');
  const [newCustMsg, setNewCustMsg] = useState('');

  // Instant Quotation Form inside Right CRM Pane
  const [quoteCatalogId, setQuoteCatalogId] = useState(businessOS.catalog[0]?.id || '');
  const [quoteCustomTitle, setQuoteCustomTitle] = useState('');
  const [quoteAmount, setQuoteAmount] = useState(
    businessOS.catalog[0] ? String(businessOS.catalog[0].price) : '150'
  );
  const [creatingQuote, setCreatingQuote] = useState(false);

  // Webhook & Automation Config State
  const [n8nUrlInput, setN8nUrlInput] = useState(webhookCfg.n8nWebhookUrl || '');
  const [crmUrlInput, setCrmUrlInput] = useState(webhookCfg.crmWebhookUrl || '');
  const [crmProviderInput, setCrmProviderInput] = useState(
    webhookCfg.crmProviderLabel || 'Zoho CRM / API Webhook'
  );
  const [sharedNumberInput, setSharedNumberInput] = useState(
    webhookCfg.sharedNumberLabel || 'Nombor Utama Pasukan'
  );
  const [waCloudIdInput, setWaCloudIdInput] = useState(webhookCfg.whatsappCloudPhoneId || '');
  const [webhookSecretInput, setWebhookSecretInput] = useState(webhookCfg.webhookSecret || '');
  const [syncingWebhooks, setSyncingWebhooks] = useState(false);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [lastPipelineRunLog, setLastPipelineRunLog] = useState<string | null>(null);

  useEffect(() => {
    setN8nUrlInput(webhookCfg.n8nWebhookUrl || '');
    setCrmUrlInput(webhookCfg.crmWebhookUrl || '');
    setCrmProviderInput(webhookCfg.crmProviderLabel || 'Zoho CRM / API Webhook');
    setSharedNumberInput(webhookCfg.sharedNumberLabel || 'Nombor Utama Pasukan');
    setWaCloudIdInput(webhookCfg.whatsappCloudPhoneId || '');
    setWebhookSecretInput(webhookCfg.webhookSecret || '');
  }, [webhookCfg]);

  // Keep call timer ticking when active
  useEffect(() => {
    if (callState !== 'active') return;
    const timer = window.setInterval(() => {
      setCallElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [callState]);

  const totalUnread = useMemo(
    () => threads.reduce((sum, th) => sum + (th.unreadCount || 0), 0),
    [threads]
  );

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return threads.filter((th) => {
      if (threadFilter === 'unread' && th.unreadCount <= 0) return false;
      if (
        threadFilter === 'mine' &&
        th.assignedStaffName?.toLowerCase() !== actorName.toLowerCase()
      ) {
        return false;
      }
      if (
        threadFilter === 'quoted' &&
        th.status !== 'Quoted' &&
        th.dealStage !== 'Quote Sent' &&
        th.dealStage !== 'Quote Requested'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        th.customerName.toLowerCase().includes(q) ||
        th.customerPhone.toLowerCase().includes(q) ||
        (th.companyName || '').toLowerCase().includes(q) ||
        (th.referenceCode || '').toLowerCase().includes(q) ||
        th.lastMessagePreview.toLowerCase().includes(q)
      );
    });
  }, [actorName, searchQuery, threadFilter, threads]);

  const activeThread = useMemo(
    () => filteredThreads.find((t) => t.id === selectedThreadId) || filteredThreads[0] || null,
    [filteredThreads, selectedThreadId]
  );

  const linkedCustomer = useMemo(() => {
    if (!activeThread) return null;
    const list = businessOS.customers || [];
    return (
      list.find((c) => c.id === activeThread.linkedCustomerId) ||
      list.find(
        (c) =>
          (activeThread.customerPhone &&
            c.phone.replace(/\D/g, '') === activeThread.customerPhone.replace(/\D/g, '')) ||
          c.name.toLowerCase() === activeThread.customerName.toLowerCase()
      ) ||
      null
    );
  }, [activeThread, businessOS.customers]);

  const pickRoundRobinStaff = (currentCount: number) => {
    if (activeStaff.length === 0) return { id: undefined, name: actorName, dept: 'Operasi' };
    const picked = activeStaff[currentCount % activeStaff.length];
    return { id: picked.id, name: picked.name, dept: picked.department || picked.role };
  };

  const upsertCrmForThread = (
    th: OpsTeamInboxThread,
    dealStageOverride?: string
  ): { customers: OpsCustomerProfile[]; customerId: string } => {
    const existingList = businessOS.customers || [];
    const normalizedPhone = th.customerPhone.replace(/\D/g, '');
    const existingIdx = existingList.findIndex(
      (c) =>
        c.id === th.linkedCustomerId ||
        (normalizedPhone.length >= 7 && c.phone.replace(/\D/g, '') === normalizedPhone) ||
        c.name.toLowerCase() === th.customerName.toLowerCase()
    );
    const stageVal = dealStageOverride || th.dealStage || 'New Lead';
    if (existingIdx >= 0) {
      const target = existingList[existingIdx];
      const updated: OpsCustomerProfile = {
        ...target,
        companyName: th.companyName || target.companyName,
        leadSource: target.leadSource || 'WhatsApp Shared Inbox',
        dealStage: stageVal,
        referenceCode: th.referenceCode || target.referenceCode,
        lastVisitAt: today,
      };
      return {
        customers: existingList.map((c, idx) => (idx === existingIdx ? updated : c)),
        customerId: target.id,
      };
    }
    const createdId = `cust-inb-${Date.now()}`;
    const newProfile: OpsCustomerProfile = {
      id: createdId,
      name: th.customerName,
      phone: th.customerPhone,
      companyName: th.companyName,
      leadSource: th.channel === 'public-web' ? 'Laman Awam' : 'WhatsApp Team Inbox',
      dealStage: stageVal,
      referenceCode: th.referenceCode || '-',
      loyaltyPoints: 0,
      creditBalance: 0,
      totalSpent: 0,
      visitCount: 1,
      lastVisitAt: today,
      tags: `TeamInbox · ${th.assignedStaffName || 'Umum'}`,
      notes: th.lastMessagePreview,
    };
    return {
      customers: [newProfile, ...existingList],
      customerId: createdId,
    };
  };

  const fireConfiguredWebhooksQuietly = async (
    eventName: string,
    payload: Record<string, unknown>
  ): Promise<string[]> => {
    const notes: string[] = [];
    const targets = [
      { label: 'n8n', url: (webhookCfg.n8nWebhookUrl || '').trim() },
      { label: webhookCfg.crmProviderLabel || 'CRM', url: (webhookCfg.crmWebhookUrl || '').trim() },
    ].filter((t) => Boolean(t.url));
    for (const target of targets) {
      try {
        const res = await dispatchAutomationWebhook({
          webhookUrl: target.url,
          secret: webhookCfg.webhookSecret,
          eventName,
          payload,
        });
        notes.push(`${target.label}: HTTP ${res.statusCode}`);
      } catch (err) {
        notes.push(`${target.label}: ${err instanceof Error ? err.message : 'Gagal'}`);
      }
    }
    return notes;
  };

  const handleSelectThread = async (th: OpsTeamInboxThread) => {
    setSelectedThreadId(th.id);
    setAiSummaryNote(null);
    if (th.unreadCount > 0) {
      await onUpdateState({
        teamInboxThreads: threads.map((item) =>
          item.id === th.id ? { ...item, unreadCount: 0 } : item
        ),
      });
    }
  };

  const handleAddInboundInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustName.trim() || !newCustMsg.trim()) return;
    const nowIso = new Date().toISOString();
    const assignee = webhookCfg.autoAssignRoundRobin
      ? pickRoundRobinStaff(threads.length)
      : { id: activeStaff[0]?.id, name: actorName, dept: 'Kaunter' };

    const msgObj: OpsTeamInboxMessage = {
      id: `imsg-${Date.now()}`,
      kind: 'customer-msg',
      senderName: newCustName.trim(),
      text: newCustMsg.trim(),
      createdAt: nowIso,
    };
    const newThread: OpsTeamInboxThread = {
      id: `th-${Date.now()}`,
      customerName: newCustName.trim(),
      customerPhone: newCustPhone.trim(),
      companyName: newCustCompany.trim() || undefined,
      referenceCode: newCustRef.trim().toUpperCase() || undefined,
      channel: newCustChannel,
      status: 'Open',
      dealStage: 'New Lead',
      assignedStaffId: assignee.id,
      assignedStaffName: assignee.name,
      assignedDept: assignee.dept,
      unreadCount: 1,
      lastMessagePreview: newCustMsg.trim(),
      lastMessageAt: nowIso,
      messages: [msgObj],
    };

    const crmSync = webhookCfg.autoSyncCrm ? upsertCrmForThread(newThread, 'New Lead') : null;
    if (crmSync) {
      newThread.linkedCustomerId = crmSync.customerId;
      newThread.lastSyncedCrmAt = nowIso;
    }

    const inboundRule = rules.find((r) => r.trigger === 'inbound_message' && r.enabled);
    const nextWorkChat = [...(businessOS.workChat || [])];
    if (inboundRule?.autoNotifyTeamChat) {
      nextWorkChat.unshift({
        id: `wc-inb-${Date.now()}`,
        senderId: 'system-inbox',
        senderName: 'Peti Masuk Pelanggan',
        senderRole: 'Auto-Agih',
        channel: 'Kerja / Servis',
        text: `Mesej baru daripada ${newThread.customerName} (${newThread.customerPhone || '-'}) diagihkan kepada ${assignee.name}: "${newCustMsg.trim().slice(0, 90)}"`,
        createdAt: nowIso,
      });
    }

    setNewCustName('');
    setNewCustPhone('');
    setNewCustCompany('');
    setNewCustRef('');
    setNewCustMsg('');
    setShowNewInquiry(false);
    setSelectedThreadId(newThread.id);

    await onUpdateState(
      {
        teamInboxThreads: [newThread, ...threads],
        ...(crmSync ? { customers: crmSync.customers } : {}),
        workChat: nextWorkChat.slice(0, 120),
      },
      isMs
        ? `Perbualan ${newThread.customerName} ditambah & diagih kepada ${assignee.name}.`
        : `Thread for ${newThread.customerName} added & assigned to ${assignee.name}.`
    );

    if (inboundRule?.dispatchWebhook) {
      void fireConfiguredWebhooksQuietly('wayline.inbox.inbound', {
        unitId: activeWorkspaceId,
        businessName: businessOS.businessName,
        threadId: newThread.id,
        customerName: newThread.customerName,
        customerPhone: newThread.customerPhone,
        companyName: newThread.companyName,
        assignedStaff: assignee.name,
        message: msgObj.text,
      });
    }
  };

  const handleLoadGuidedDemoScenario = async () => {
    const now = Date.now();
    const t1 = new Date(now - 1000 * 60 * 14).toISOString();
    const t2 = new Date(now - 1000 * 60 * 9).toISOString();
    const t3 = new Date(now - 1000 * 60 * 4).toISOString();
    const staffA = activeStaff[0] || { id: 'stf-1', name: 'Aisyah', department: 'Sales' };
    const staffB = activeStaff[1] || { id: 'stf-2', name: 'Kelvin', department: 'Service' };
    const staffC = activeStaff[2] || { id: 'stf-3', name: 'Farah', department: 'Billing' };

    const demoThreads: OpsTeamInboxThread[] = [
      {
        id: `th-demo-${now}-1`,
        customerName: 'Lim Wei Jie',
        customerPhone: '60123984821',
        companyName: 'Lim Engineering Sdn Bhd',
        referenceCode: 'WXY 4821',
        channel: 'whatsapp',
        status: 'Open',
        dealStage: 'Quote Requested',
        estimatedValue: 690,
        assignedStaffId: staffA.id,
        assignedStaffName: staffA.name,
        assignedDept: staffA.department || 'Sales',
        unreadCount: 1,
        lastMessagePreview: 'Hai, perlukan sebut harga untuk 6 unit servis berkala minggu depan.',
        lastMessageAt: t3,
        messages: [
          {
            id: `im-1`,
            kind: 'customer-msg',
            senderName: 'Lim Wei Jie',
            text: 'Hai, perlukan sebut harga untuk 6 unit servis di Shah Alam. Boleh datang Selasa depan?',
            createdAt: t1,
          },
          {
            id: `im-2`,
            kind: 'internal-note',
            senderName: staffA.name,
            senderRole: 'Nota Dalaman',
            mentionedStaffNames: [staffB.name],
            text: `@${staffB.name} boleh semak slot pasukan teknikal Selasa depan?`,
            createdAt: t2,
          },
          {
            id: `im-3`,
            kind: 'internal-note',
            senderName: staffB.name,
            senderRole: 'Nota Dalaman',
            text: `Selasa jam 10 pagi ada slot kosong.`,
            createdAt: t3,
          },
        ],
      },
      {
        id: `th-demo-${now}-2`,
        customerName: 'Nurul Aina',
        customerPhone: '60198821134',
        referenceCode: 'INV-1042',
        channel: 'whatsapp',
        status: 'Waiting',
        dealStage: 'Confirmed',
        assignedStaffId: staffC.id,
        assignedStaffName: staffC.name,
        assignedDept: staffC.department || 'Billing',
        unreadCount: 2,
        lastMessagePreview: 'Bayaran telah dibuat, mohon semak resit.',
        lastMessageAt: t2,
        messages: [
          {
            id: `im-4`,
            kind: 'customer-msg',
            senderName: 'Nurul Aina',
            text: 'Bayaran deposit sudah dibuat melalui DuitNow QR, mohon sahkan slot ya.',
            createdAt: t2,
          },
        ],
      },
    ];

    setSelectedThreadId(demoThreads[0].id);
    await onUpdateState(
      {
        teamInboxThreads: [...demoThreads, ...threads],
      },
      isMs
        ? 'Contoh perbualan pasukan & nota dalaman @mention dimuatkan.'
        : 'Sample team inbox & internal @mention thread loaded.'
    );
  };

  const handleSyncInboundWebhooks = async () => {
    setSyncingWebhooks(true);
    try {
      const events = await fetchTeamInboxWebhookEvents(activeWorkspaceId);
      if (events.length === 0) {
        onNotify(
          isMs
            ? 'Tiada mesej webhook baharu dalam barisan buat masa ini.'
            : 'No pending inbound webhook messages right now.'
        );
        return;
      }
      let nextThreads = [...threads];
      let nextCustomers = [...(businessOS.customers || [])];
      const nextWorkChat = [...(businessOS.workChat || [])];

      events.forEach((ev, idx) => {
        const matchIdx = nextThreads.findIndex(
          (t) =>
            ev.customerPhone &&
            t.customerPhone.replace(/\D/g, '') === ev.customerPhone.replace(/\D/g, '')
        );
        const msg: OpsTeamInboxMessage = {
          id: `whmsg-${ev.id}`,
          kind: ev.channel === 'whatsapp-call' ? 'call-log' : 'customer-msg',
          senderName: ev.customerName,
          text: ev.text,
          callDurationSec: ev.callDurationSec,
          createdAt: ev.receivedAt,
        };
        if (matchIdx >= 0) {
          const cur = nextThreads[matchIdx];
          nextThreads[matchIdx] = {
            ...cur,
            unreadCount: cur.unreadCount + 1,
            lastMessagePreview: ev.text,
            lastMessageAt: ev.receivedAt,
            messages: [...cur.messages, msg],
          };
        } else {
          const assignee = pickRoundRobinStaff(nextThreads.length + idx);
          const createdThread: OpsTeamInboxThread = {
            id: `th-wh-${ev.id}`,
            customerName: ev.customerName,
            customerPhone: ev.customerPhone,
            companyName: ev.companyName,
            referenceCode: ev.referenceCode,
            channel: ev.channel,
            status: 'Open',
            dealStage: 'New Lead',
            assignedStaffId: assignee.id,
            assignedStaffName: assignee.name,
            assignedDept: assignee.dept,
            unreadCount: 1,
            lastMessagePreview: ev.text,
            lastMessageAt: ev.receivedAt,
            messages: [msg],
          };
          if (webhookCfg.autoSyncCrm) {
            const crmRes = upsertCrmForThread(createdThread, 'New Lead');
            nextCustomers = crmRes.customers;
            createdThread.linkedCustomerId = crmRes.customerId;
            createdThread.lastSyncedCrmAt = new Date().toISOString();
          }
          nextThreads = [createdThread, ...nextThreads];
          nextWorkChat.unshift({
            id: `wc-wh-${ev.id}`,
            senderId: 'webhook',
            senderName: 'Webhook WhatsApp',
            senderRole: 'Auto-Agih',
            channel: 'Kerja / Servis',
            text: `Mesej webhook daripada ${ev.customerName} diagihkan kepada ${assignee.name}.`,
            createdAt: ev.receivedAt,
          });
        }
      });

      await onUpdateState(
        {
          teamInboxThreads: nextThreads.slice(0, 80),
          customers: nextCustomers,
          workChat: nextWorkChat.slice(0, 120),
        },
        isMs
          ? `${events.length} mesej webhook baharu disegerakkan ke Peti Masuk & CRM.`
          : `Synced ${events.length} inbound webhook events.`
      );
      await ackTeamInboxWebhookEvents(events.map((e) => e.id));
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Gagal menyegerak webhook masuk.');
    } finally {
      setSyncingWebhooks(false);
    }
  };

  const handleAssignThread = async (staffId: string) => {
    if (!activeThread) return;
    const stf = activeStaff.find((s) => s.id === staffId);
    if (!stf) return;
    const nowIso = new Date().toISOString();
    const sysMsg: OpsTeamInboxMessage = {
      id: `sys-assign-${Date.now()}`,
      kind: 'system-sync',
      senderName: 'Sistem',
      text: isMs
        ? `Perbualan diagihkan kepada ${stf.name} (${stf.department || stf.role}).`
        : `Chat assigned to ${stf.name} (${stf.department || stf.role}).`,
      createdAt: nowIso,
    };
    await onUpdateState(
      {
        teamInboxThreads: threads.map((t) =>
          t.id === activeThread.id
            ? {
                ...t,
                assignedStaffId: stf.id,
                assignedStaffName: stf.name,
                assignedDept: stf.department || stf.role,
                messages: [...t.messages, sysMsg],
              }
            : t
        ),
      },
      isMs ? `Diagih kepada ${stf.name}.` : `Assigned to ${stf.name}.`
    );
  };

  const handleSendMessageOrNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !composerText.trim()) return;
    setSendingMsg(true);
    try {
      const nowIso = new Date().toISOString();
      const text = composerText.trim();
      const mentioned = activeStaff
        .filter((s) => text.toLowerCase().includes(`@${s.name.toLowerCase().split(' ')[0]}`))
        .map((s) => s.name);

      const newMsg: OpsTeamInboxMessage = {
        id: `im-${Date.now()}`,
        kind: composerMode === 'internal' ? 'internal-note' : 'staff-reply',
        senderName: actorName,
        senderRole: composerMode === 'internal' ? 'Nota Dalaman' : 'Staf',
        mentionedStaffNames: mentioned.length > 0 ? mentioned : undefined,
        text,
        createdAt: nowIso,
      };

      const nextWorkChat = [...(businessOS.workChat || [])];
      if (composerMode === 'internal' && mentioned.length > 0) {
        nextWorkChat.unshift({
          id: `wc-mention-${Date.now()}`,
          senderId: 'team-inbox-note',
          senderName: actorName,
          senderRole: 'Nota Dalaman Inbox',
          channel: 'Kerja / Servis',
          text: `[Peti Masuk · ${activeThread.customerName}] ${text}`,
          createdAt: nowIso,
        });
      }

      await onUpdateState({
        teamInboxThreads: threads.map((t) =>
          t.id === activeThread.id
            ? {
                ...t,
                unreadCount: 0,
                status: composerMode === 'reply' && t.status === 'Open' ? 'Waiting' : t.status,
                lastMessagePreview: composerMode === 'reply' ? text : t.lastMessagePreview,
                lastMessageAt: nowIso,
                messages: [...t.messages, newMsg],
              }
            : t
        ),
        workChat: nextWorkChat.slice(0, 120),
      });
      setComposerText('');
      if (composerMode === 'internal') {
        onNotify(
          isMs
            ? 'Nota dalaman disimpan (tidak dihantar kepada pelanggan).'
            : 'Internal team note saved (hidden from customer).'
        );
      }
    } finally {
      setSendingMsg(false);
    }
  };

  const handleEndCallAndRunAutomation = async () => {
    if (!activeThread) return;
    const durSec = Math.max(8, callElapsedSec);
    const nowIso = new Date().toISOString();
    const summaryText =
      callNotes.trim() ||
      (isMs
        ? `Panggilan suara WhatsApp · ${formatDuration(durSec)} · dijawab oleh ${actorName}`
        : `WhatsApp voice call · ${formatDuration(durSec)} · answered by ${actorName}`);

    const callMsg: OpsTeamInboxMessage = {
      id: `call-${Date.now()}`,
      kind: 'call-log',
      senderName: actorName,
      senderRole: 'Panggilan WhatsApp',
      callDurationSec: durSec,
      text: summaryText,
      createdAt: nowIso,
    };

    const callRule = rules.find((r) => r.trigger === 'call_ended' && r.enabled);
    const nextDealStage = (callRule?.autoUpdateCrmStage as OpsTeamInboxThread['dealStage']) || 'Slot Check';
    const crmRes = upsertCrmForThread(activeThread, nextDealStage);

    const newMessages: OpsTeamInboxMessage[] = [callMsg];
    let updatedDocs = businessOS.documents || [];
    const nextWorkChat = [...(businessOS.workChat || [])];

    // If automation rule creates draft quotation after call ended
    if (callRule?.autoGenerateQuote && canKeyInSale) {
      const cat = businessOS.catalog.find((c) => c.id === quoteCatalogId) || businessOS.catalog[0];
      const qAmt = Number(quoteAmount) || cat?.price || 150;
      const docNo = `QT-${String(updatedDocs.length + 101)}`;
      const quoteDoc: OpsDocumentRecord = {
        id: `doc-auto-${Date.now()}`,
        docNo,
        docType: 'quote',
        status: 'Sent',
        createdAt: nowIso,
        dueDate: today,
        customerName: activeThread.customerName,
        customerPhone: activeThread.customerPhone,
        referenceCode: activeThread.referenceCode || '-',
        lines: [
          {
            itemId: cat?.id || 'custom',
            name: quoteCustomTitle.trim() || cat?.name || 'Pakej Servis & Konsultasi',
            qty: 1,
            unitPrice: qAmt,
            entitySlot: cat?.entitySlot || 'entityA',
            category: cat?.category || 'service',
          },
        ],
        subtotal: qAmt,
        taxRatePct: 0,
        taxAmount: 0,
        totalAmount: qAmt,
        notes: summaryText,
      };
      updatedDocs = [quoteDoc, ...updatedDocs];
      newMessages.push({
        id: `qtmsg-${Date.now()}`,
        kind: 'quote-sent',
        senderName: 'Automasi Aliran Kerja',
        quoteDocNo: docNo,
        text: `${docNo} · ${quoteDoc.lines[0].name} (${currency} ${qAmt.toFixed(2)}) dijana automatik selepas panggilan tamat.`,
        createdAt: nowIso,
      });
    }

    if (callRule?.autoNotifyTeamChat) {
      nextWorkChat.unshift({
        id: `wc-call-${Date.now()}`,
        senderId: 'automation',
        senderName: 'Automasi Panggilan & CRM',
        senderRole: 'Aliran Kerja',
        channel: 'Kerja / Servis',
        text: `Panggilan tamat (${formatDuration(durSec)}) bersama ${activeThread.customerName} dijawab oleh ${actorName}. CRM dikemaskini (${nextDealStage}).`,
        createdAt: nowIso,
      });
    }

    setCallState('idle');
    setCallElapsedSec(0);
    setCallNotes('');

    await onUpdateState(
      {
        teamInboxThreads: threads.map((t) =>
          t.id === activeThread.id
            ? {
                ...t,
                unreadCount: 0,
                dealStage: nextDealStage,
                status: callRule?.autoGenerateQuote ? 'Quoted' : t.status,
                linkedCustomerId: crmRes.customerId,
                lastSyncedCrmAt: nowIso,
                lastMessagePreview: summaryText,
                lastMessageAt: nowIso,
                messages: [...t.messages, ...newMessages],
              }
            : t
        ),
        customers: crmRes.customers,
        documents: updatedDocs,
        workChat: nextWorkChat.slice(0, 120),
      },
      isMs
        ? `Panggilan (${formatDuration(durSec)}) direkod, CRM disegerak & aliran automasi dijalankan.`
        : `Call (${formatDuration(durSec)}) logged, CRM synced & automation executed.`
    );

    if (callRule?.dispatchWebhook) {
      const whNotes = await fireConfiguredWebhooksQuietly('wayline.call.ended', {
        unitId: activeWorkspaceId,
        businessName: businessOS.businessName,
        customerName: activeThread.customerName,
        customerPhone: activeThread.customerPhone,
        durationSec: durSec,
        answeredBy: actorName,
        summary: summaryText,
        dealStage: nextDealStage,
      });
      if (whNotes.length > 0) {
        onNotify(`Webhook dihantar: ${whNotes.join(' · ')}`);
      }
    }
  };

  const handleCreateAndAttachQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !canKeyInSale) return;
    setCreatingQuote(true);
    try {
      const nowIso = new Date().toISOString();
      const selectedCat = businessOS.catalog.find((c) => c.id === quoteCatalogId);
      const itemTitle = quoteCustomTitle.trim() || selectedCat?.name || 'Servis / Pesanan';
      const unitPrice = canEditPrice
        ? Math.max(0, Number(quoteAmount) || selectedCat?.price || 0)
        : selectedCat?.price || 0;
      const docNo = `QT-${String((businessOS.documents || []).length + 101)}`;
      const doc: OpsDocumentRecord = {
        id: `doc-inb-${Date.now()}`,
        docNo,
        docType: 'quote',
        status: 'Sent',
        createdAt: nowIso,
        dueDate: today,
        customerName: activeThread.customerName,
        customerPhone: activeThread.customerPhone,
        referenceCode: activeThread.referenceCode || '-',
        lines: [
          {
            itemId: selectedCat?.id || 'custom',
            name: itemTitle,
            qty: 1,
            unitPrice,
            entitySlot: selectedCat?.entitySlot || 'entityA',
            category: selectedCat?.category || 'service',
          },
        ],
        subtotal: unitPrice,
        taxRatePct: 0,
        taxAmount: 0,
        totalAmount: unitPrice,
        notes: `Dijana terus daripada Peti Masuk Bersama (${actorName}).`,
      };

      const crmRes = upsertCrmForThread(activeThread, 'Quote Sent');
      const quoteMsg: OpsTeamInboxMessage = {
        id: `im-qt-${Date.now()}`,
        kind: 'quote-sent',
        senderName: actorName,
        quoteDocNo: docNo,
        text: `${docNo} · ${itemTitle} — ${currency} ${unitPrice.toFixed(2)}`,
        createdAt: nowIso,
      };

      await onUpdateState(
        {
          documents: [doc, ...(businessOS.documents || [])],
          customers: crmRes.customers,
          teamInboxThreads: threads.map((t) =>
            t.id === activeThread.id
              ? {
                  ...t,
                  status: 'Quoted',
                  dealStage: 'Quote Sent',
                  estimatedValue: unitPrice,
                  linkedCustomerId: crmRes.customerId,
                  lastSyncedCrmAt: nowIso,
                  lastMessagePreview: `Sebut harga ${docNo} (${currency} ${unitPrice.toFixed(2)})`,
                  lastMessageAt: nowIso,
                  messages: [...t.messages, quoteMsg],
                }
              : t
          ),
        },
        isMs
          ? `Sebut harga ${docNo} dijana & disegerakkan ke CRM.`
          : `Quotation ${docNo} created & synced to CRM.`
      );

      void fireConfiguredWebhooksQuietly('wayline.quote.sent', {
        unitId: activeWorkspaceId,
        docNo,
        customerName: activeThread.customerName,
        customerPhone: activeThread.customerPhone,
        itemTitle,
        totalAmount: unitPrice,
        currency,
      });
    } finally {
      setCreatingQuote(false);
    }
  };

  const handleDownloadQuoteSlip = (docNo?: string) => {
    const doc =
      (docNo && (businessOS.documents || []).find((d) => d.docNo === docNo)) ||
      (businessOS.documents || [])[0];
    if (!doc) return;
    const html = buildQuotationHtmlSlip(doc, businessOS.businessName, currency);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.docNo}-${doc.customerName.replace(/[^a-zA-Z0-9]+/g, '_')}.html`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(isMs ? `Fail slip sebut harga ${doc.docNo} dimuat turun.` : `Quotation ${doc.docNo} downloaded.`);
  };

  const handleManualSyncCrm = async () => {
    if (!activeThread) return;
    const nowIso = new Date().toISOString();
    const crmRes = upsertCrmForThread(activeThread, activeThread.dealStage || 'Slot Check');
    const syncMsg: OpsTeamInboxMessage = {
      id: `sys-crm-${Date.now()}`,
      kind: 'system-sync',
      senderName: 'CRM Sync',
      text: isMs
        ? `Profil & aktiviti pelanggan disegerakkan ke CRM (${webhookCfg.crmProviderLabel || 'CRM Dalaman'}).`
        : `Customer & timeline synced to CRM (${webhookCfg.crmProviderLabel || 'Internal CRM'}).`,
      createdAt: nowIso,
    };
    await onUpdateState(
      {
        customers: crmRes.customers,
        teamInboxThreads: threads.map((t) =>
          t.id === activeThread.id
            ? {
                ...t,
                linkedCustomerId: crmRes.customerId,
                lastSyncedCrmAt: nowIso,
                messages: [...t.messages, syncMsg],
              }
            : t
        ),
      },
      isMs ? 'Rekod CRM dikemas kini.' : 'CRM record synced.'
    );
    if (webhookCfg.crmWebhookUrl?.trim()) {
      const notes = await fireConfiguredWebhooksQuietly('wayline.crm.sync', {
        unitId: activeWorkspaceId,
        customerName: activeThread.customerName,
        customerPhone: activeThread.customerPhone,
        companyName: activeThread.companyName,
        dealStage: activeThread.dealStage,
        assignedStaff: activeThread.assignedStaffName,
      });
      if (notes.length > 0) onNotify(notes.join(' · '));
    }
  };

  const handleOwnerAiAssist = async () => {
    if (!isOwnerSession || !activeThread) return;
    setAiAssisting(true);
    setAiSummaryNote(null);
    try {
      const transcript = activeThread.messages
        .map((m) => `[${m.kind}] ${m.senderName}: ${m.text}`)
        .join('\n');
      const catalogSummary = businessOS.catalog
        .slice(0, 10)
        .map((c) => `${c.name} (${currency} ${c.price})`)
        .join(', ');
      const res = await requestInboxAiAssist({
        businessName: businessOS.businessName,
        customerName: activeThread.customerName,
        referenceCode: activeThread.referenceCode,
        conversationTranscript: transcript,
        catalogSummary,
        currency,
        language,
      });
      setComposerMode('reply');
      setComposerText(res.replyDraft);
      if (res.suggestedQuoteTitle) setQuoteCustomTitle(res.suggestedQuoteTitle);
      if (res.suggestedQuoteAmount > 0) setQuoteAmount(String(res.suggestedQuoteAmount));
      setAiSummaryNote(res.callSummary);
      onNotify(
        isMs
          ? `AI menyediakan draf jawapan & cadangan peringkat CRM (${res.suggestedDealStage}).`
          : `AI drafted a reply & suggested CRM stage (${res.suggestedDealStage}).`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Bantuan AI gagal.');
    } finally {
      setAiAssisting(false);
    }
  };

  const handleToggleRule = async (ruleId: string) => {
    const updated = rules.map((r) => (r.id === ruleId ? { ...r, enabled: !r.enabled } : r));
    await onUpdateState({ automationRules: updated });
  };

  const handleSaveWebhookConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateState(
      {
        webhookConfig: {
          ...webhookCfg,
          sharedNumberLabel: sharedNumberInput.trim() || 'Nombor Utama Pasukan',
          n8nWebhookUrl: n8nUrlInput.trim(),
          crmWebhookUrl: crmUrlInput.trim(),
          crmProviderLabel: crmProviderInput.trim() || 'Zoho CRM / API Webhook',
          whatsappCloudPhoneId: waCloudIdInput.trim(),
          webhookSecret: webhookSecretInput.trim(),
        },
      },
      isMs
        ? 'Tetapan nombor pasukan, CRM & webhook n8n disimpan.'
        : 'Team inbox & n8n/CRM webhook configuration saved.'
    );
  };

  const handleTestWebhookAndFlow = async (rule: OpsAutomationRule) => {
    setTestingWebhook(true);
    setLastPipelineRunLog(null);
    const startMs = Date.now();
    try {
      const targetUrl = (n8nUrlInput || crmUrlInput || '').trim();
      let remoteMsg = isMs
        ? 'Aliran dalaman berjaya (tiada URL luaran diisi — mod dalaman sahaja)'
        : 'Internal workflow executed (no external HTTPS URL set)';
      if (targetUrl) {
        const res = await dispatchAutomationWebhook({
          webhookUrl: targetUrl,
          secret: webhookSecretInput.trim(),
          eventName: `wayline.test.${rule.trigger}`,
          payload: {
            unitId: activeWorkspaceId,
            businessName: businessOS.businessName,
            ruleName: rule.name,
            sampleCustomer: activeThread?.customerName || 'Pelanggan Ujian',
            dealStage: rule.autoUpdateCrmStage || 'Quote Sent',
          },
        });
        remoteMsg = `HTTP ${res.statusCode} (${res.ok ? 'Berjaya' : 'Ralat'})`;
      }
      const elapsedSec = ((Date.now() - startMs) / 1000).toFixed(1);
      const summary = `${rule.name} · ${remoteMsg} · ${elapsedSec}s`;
      setLastPipelineRunLog(summary);
      await onUpdateState({
        automationRules: rules.map((r) =>
          r.id === rule.id ? { ...r, lastRunAt: new Date().toISOString(), lastRunSummary: summary } : r
        ),
      });
      onNotify(summary);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ujian webhook gagal.');
    } finally {
      setTestingWebhook(false);
    }
  };

  const inboundWebhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/public/team-inbox-webhook?unitId=${encodeURIComponent(activeWorkspaceId)}`
      : `/api/public/team-inbox-webhook?unitId=${activeWorkspaceId}`;

  return (
    <div className="space-y-5">
      {/* Top Bar Contract: Title + Segmented Mode Toggle + Live Sync / New Inquiry */}
      <div className="boutique-card rounded-3xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-[#5B52EC] dark:text-[#9D96FF]">
              {webhookCfg.sharedNumberLabel || (isMs ? '1 Nombor Pasukan' : '1 Shared Number')}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {threads.length} {isMs ? 'perbualan' : 'threads'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-rose-600 dark:text-rose-400 font-semibold">
              {totalUnread} {isMs ? 'belum baca' : 'unread'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {rules.filter((r) => r.enabled).length} {isMs ? 'automasi aktif' : 'active workflows'}
            </span>
          </div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
            {isMs
              ? 'Peti Masuk Pelanggan Bersama, Panggilan & Automasi CRM'
              : 'Shared Team Inbox, Calls & CRM Webhook Automation'}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F4F2F8] dark:bg-[#1E1E29]">
            <button
              type="button"
              onClick={() => setSectionView('inbox')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                sectionView === 'inbox'
                  ? 'bg-white dark:bg-[#2A2A38] text-[#1D1C24] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>{isMs ? 'Peti Masuk Pasukan' : 'Team Inbox'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSectionView('automation')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                sectionView === 'automation'
                  ? 'bg-white dark:bg-[#2A2A38] text-[#1D1C24] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" />
              <span>{isMs ? 'Automasi n8n & CRM' : 'n8n & CRM Workflows'}</span>
            </button>
          </div>

          <button
            type="button"
            disabled={syncingWebhooks}
            onClick={() => void handleSyncInboundWebhooks()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-white dark:bg-[#181822] hover:border-[#5B52EC]/50 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingWebhooks ? 'animate-spin' : ''}`} />
            <span>{isMs ? 'Segerak Webhook' : 'Sync Webhooks'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSectionView('inbox');
              setShowNewInquiry((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#5B52EC] hover:bg-[#4A41DB] text-white px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isMs ? 'Mesej / Panggilan Baru' : 'New Inquiry'}</span>
          </button>
        </div>
      </div>

      {/* Add New Customer Inquiry / Call Form */}
      {showNewInquiry && (
        <form
          onSubmit={(e) => void handleAddInboundInquiry(e)}
          className="boutique-card rounded-3xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5"
        >
          <input
            type="text"
            value={newCustName}
            onChange={(e) => setNewCustName(e.target.value)}
            placeholder={isMs ? 'Nama pelanggan *' : 'Customer name *'}
            className="rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-3 py-2 text-xs min-h-[40px]"
          />
          <input
            type="text"
            value={newCustPhone}
            onChange={(e) => setNewCustPhone(e.target.value)}
            placeholder={isMs ? 'No. telefon WhatsApp' : 'WhatsApp phone'}
            className="rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-3 py-2 text-xs min-h-[40px]"
          />
          <input
            type="text"
            value={newCustCompany}
            onChange={(e) => setNewCustCompany(e.target.value)}
            placeholder={isMs ? 'Syarikat (pilihan)' : 'Company (optional)'}
            className="rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-3 py-2 text-xs min-h-[40px]"
          />
          <input
            type="text"
            value={newCustRef}
            onChange={(e) => setNewCustRef(e.target.value)}
            placeholder={businessOS.recordCodeLabel || 'No. Plat / Rujukan'}
            className="rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-3 py-2 text-xs min-h-[40px]"
          />
          <select
            value={newCustChannel}
            onChange={(e) => setNewCustChannel(e.target.value as OpsTeamInboxChannel)}
            className="rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-3 py-2 text-xs min-h-[40px]"
          >
            <option value="whatsapp">WhatsApp Chat</option>
            <option value="whatsapp-call">Panggilan WhatsApp</option>
            <option value="public-web">Borang Laman Awam</option>
            <option value="walkin">Kaunter Walk-In</option>
          </select>
          <div className="flex gap-2">
            <input
              type="text"
              value={newCustMsg}
              onChange={(e) => setNewCustMsg(e.target.value)}
              placeholder={isMs ? 'Mesej / keperluan pelanggan *' : 'Customer message *'}
              className="flex-1 rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-3 py-2 text-xs min-h-[40px]"
            />
            <button
              type="submit"
              className="rounded-xl bg-[#5B52EC] hover:bg-[#4A41DB] text-white px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[40px]"
            >
              {isMs ? 'Rekod' : 'Add'}
            </button>
          </div>
        </form>
      )}

      {sectionView === 'inbox' ? (
        threads.length === 0 ? (
          <div className="boutique-card rounded-3xl p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#EFEDFF] dark:bg-[#26224F] text-[#5B52EC] dark:text-[#9D96FF] flex items-center justify-center mx-auto">
              <MessageCircle className="w-6 h-6" />
            </div>
            <div className="max-w-lg mx-auto space-y-1.5">
              <h3 className="font-display text-base font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                {isMs
                  ? 'Satu Nombor Perniagaan, Seluruh Pasukan Balas Bersama'
                  : 'One Business Number, Whole Team Replies Together'}
              </h3>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {isMs
                  ? 'Setiap mesej & panggilan WhatsApp pelanggan diagih kepada staf bertugas, lengkap dengan nota dalaman (@mention), rekod panggilan suara, sync CRM serta sebut harga automatik.'
                  : 'Every inbound customer message or call is assigned to staff with internal @mention notes, call timer logging, live CRM sync, and instant quotations.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowNewInquiry(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#5B52EC] hover:bg-[#4A41DB] text-white px-4 py-2.5 text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isMs ? 'Tambah Pertanyaan Pelanggan' : 'Log First Inquiry'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleLoadGuidedDemoScenario()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-white dark:bg-[#181822] hover:border-[#5B52EC]/50 text-slate-700 dark:text-slate-200 px-4 py-2.5 text-xs font-semibold"
              >
                <Play className="w-3.5 h-3.5 text-[#5B52EC]" />
                <span>{isMs ? 'Muat Contoh Aliran (Nota @Staf & Sebut Harga)' : 'Load Guided Sample Thread'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
            {/* LEFT PANE: Shared Team Thread List */}
            <div className="xl:col-span-3 boutique-card rounded-3xl p-4 flex flex-col gap-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isMs ? 'Cari pelanggan, no. plat...' : 'Search customer, phone...'}
                  className="w-full rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] pl-8 pr-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#F4F2F8] dark:bg-[#1E1E29] text-[11px]">
                {(
                  [
                    ['all', isMs ? 'Semua' : 'All'],
                    ['unread', isMs ? 'Baru' : 'Unread'],
                    ['mine', isMs ? 'Saya' : 'Mine'],
                    ['quoted', isMs ? 'Harga' : 'Quoted'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setThreadFilter(k)}
                    className={`py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap ${
                      threadFilter === k
                        ? 'bg-white dark:bg-[#2A2A38] text-[#1D1C24] dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <div className="divide-y divide-[#F0EEF7] dark:divide-[#262634] overflow-y-auto max-h-[540px]">
                {filteredThreads.map((th) => {
                  const isActive = activeThread?.id === th.id;
                  return (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => void handleSelectThread(th)}
                      className={`w-full text-left py-3 px-2.5 rounded-xl transition-colors space-y-1 ${
                        isActive
                          ? 'bg-[#EFEDFF] dark:bg-[#26224F]'
                          : 'hover:bg-[#FAFAFC] dark:hover:bg-[#1B1A26]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-xs text-[#1D1C24] dark:text-[#F4F3F8] truncate">
                          {th.customerName}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums text-[10px]">
                          {th.unreadCount > 0 && (
                            <span className="text-rose-600 dark:text-rose-400 font-bold">
                              {th.unreadCount} baru
                            </span>
                          )}
                          <span className="text-slate-400">
                            {new Date(th.lastMessageAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                        {th.lastMessagePreview}
                      </p>
                      <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        <span className="font-medium text-[#5B52EC] dark:text-[#9D96FF]">
                          {th.assignedStaffName || (isMs ? 'Belum diagih' : 'Unassigned')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{th.assignedDept || th.status}</span>
                        <span aria-hidden="true">·</span>
                        <span>{th.dealStage || th.status}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* CENTER PANE: Timeline + Call Answer/Timer + Internal @Mention Notes */}
            <div className="xl:col-span-5 boutique-card rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-3">
              {activeThread ? (
                <>
                  {/* Thread Header */}
                  <div className="border-b border-[#F0EEF7] dark:border-[#262634] pb-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-sm sm:text-base font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                          {activeThread.customerName}
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {maskPhone(activeThread.customerPhone, canViewCustomerPhone)}
                          {activeThread.companyName ? ` · ${activeThread.companyName}` : ''}
                          {activeThread.referenceCode ? ` · ${activeThread.referenceCode}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <select
                          aria-label={isMs ? 'Agih kepada staf' : 'Assign staff'}
                          value={activeThread.assignedStaffId || ''}
                          onChange={(e) => void handleAssignThread(e.target.value)}
                          className="rounded-lg border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-2.5 py-1.5 text-[11px] font-medium"
                        >
                          <option value="" disabled>
                            {isMs ? 'Agih Staf...' : 'Assign Staff...'}
                          </option>
                          {activeStaff.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} · {s.department || s.role}
                            </option>
                          ))}
                        </select>

                        {callState === 'idle' && (
                          <button
                            type="button"
                            onClick={() => {
                              setCallState('ringing');
                              setCallElapsedSec(0);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0"
                          >
                            <PhoneCall className="w-3.5 h-3.5" />
                            <span>{isMs ? 'Panggilan WhatsApp' : 'WhatsApp Call'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Interactive WhatsApp Call Bar */}
                    {callState !== 'idle' && (
                      <div className="rounded-2xl bg-[#1D1C24] dark:bg-[#12121A] text-white p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <PhoneIncoming className="w-4 h-4 text-emerald-400" />
                            <div>
                              <div className="text-xs font-semibold">
                                {callState === 'ringing'
                                  ? `${isMs ? 'Panggilan Masuk' : 'Incoming Call'} · ${activeThread.customerName}`
                                  : `${isMs ? 'Sedang Bercakap' : 'On WhatsApp Call'} — ${actorName}`}
                              </div>
                              <div className="text-[11px] text-slate-300 font-mono tabular-nums">
                                {callState === 'ringing'
                                  ? isMs
                                    ? 'Tekan Jawab untuk mula rakam masa panggilan'
                                    : 'Tap Answer to start call timer'
                                  : `${formatDuration(callElapsedSec)} · ${activeThread.customerName}`}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {callState === 'ringing' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setCallState('idle')}
                                  className="rounded-lg bg-rose-600 hover:bg-rose-700 px-3 py-1.5 text-[11px] font-semibold"
                                >
                                  {isMs ? 'Tolak' : 'Decline'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCallState('active');
                                    setCallElapsedSec(1);
                                  }}
                                  className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-[11px] font-semibold"
                                >
                                  {isMs ? 'Jawab' : 'Answer'}
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleEndCallAndRunAutomation()}
                                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 px-3 py-1.5 text-[11px] font-semibold"
                              >
                                <PhoneOff className="w-3.5 h-3.5" />
                                <span>{isMs ? 'Tamat & Automasi' : 'End & Run Flow'}</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {callState === 'active' && (
                          <input
                            type="text"
                            value={callNotes}
                            onChange={(e) => setCallNotes(e.target.value)}
                            placeholder={
                              isMs
                                ? 'Ringkasan panggilan (cth: Setuju 6 unit, minta sebut harga PDF)...'
                                : 'Call notes (e.g. Agreed 6 units, send quote PDF)...'
                            }
                            className="w-full rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs text-white placeholder:text-slate-400"
                          />
                        )}
                      </div>
                    )}
                  </div>

                  {/* Conversation & Internal Note Timeline */}
                  <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                    {activeThread.messages.map((m) => {
                      if (m.kind === 'internal-note') {
                        return (
                          <div
                            key={m.id}
                            className="rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/90 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                              <span className="inline-flex items-center gap-1">
                                <StickyNote className="w-3 h-3" />
                                {isMs ? 'Nota Dalaman' : 'Internal Note'} · {m.senderName}
                              </span>
                              <span className="font-mono tabular-nums text-[10px] opacity-80">
                                {new Date(m.createdAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                            <p className="text-amber-950 dark:text-amber-100 leading-relaxed">{m.text}</p>
                          </div>
                        );
                      }

                      if (m.kind === 'call-log') {
                        return (
                          <div
                            key={m.id}
                            className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/20 px-3 py-2 text-[11px] text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2"
                          >
                            <span className="inline-flex items-center gap-1.5 font-medium">
                              <PhoneCall className="w-3.5 h-3.5 shrink-0" />
                              {m.text}
                            </span>
                            {typeof m.callDurationSec === 'number' && (
                              <span className="font-mono tabular-nums shrink-0 font-semibold">
                                {formatDuration(m.callDurationSec)}
                              </span>
                            )}
                          </div>
                        );
                      }

                      if (m.kind === 'quote-sent') {
                        return (
                          <div
                            key={m.id}
                            className="rounded-2xl border border-[#5B52EC]/30 bg-[#EFEDFF]/60 dark:bg-[#26224F]/60 px-3.5 py-2.5 text-xs flex items-center justify-between gap-3"
                          >
                            <div className="space-y-0.5 min-w-0">
                              <div className="font-semibold text-[#5B52EC] dark:text-[#9D96FF] flex items-center gap-1.5">
                                <FileText className="w-3.5 h-3.5 shrink-0" />
                                <span>{m.quoteDocNo || (isMs ? 'Sebut Harga' : 'Quotation')}</span>
                              </div>
                              <p className="text-slate-700 dark:text-slate-300 truncate">{m.text}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDownloadQuoteSlip(m.quoteDocNo)}
                              className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-[#1E1E29] border border-[#E5E2EE] dark:border-[#2C2C3A] px-2.5 py-1.5 text-[11px] font-semibold text-[#5B52EC] dark:text-[#9D96FF] shrink-0"
                            >
                              <Download className="w-3 h-3" />
                              <span>{isMs ? 'Slip PDF' : 'Slip'}</span>
                            </button>
                          </div>
                        );
                      }

                      if (m.kind === 'system-sync') {
                        return (
                          <div
                            key={m.id}
                            className="text-center text-[11px] text-slate-400 dark:text-slate-500 py-1"
                          >
                            {m.text}
                          </div>
                        );
                      }

                      const isStaff = m.kind === 'staff-reply';
                      return (
                        <div
                          key={m.id}
                          className={`flex ${isStaff ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs space-y-1 ${
                              isStaff
                                ? 'bg-[#EFEDFF] dark:bg-[#26224F] text-[#1D1C24] dark:text-[#F4F3F8]'
                                : 'bg-[#F6F5FA] dark:bg-[#1D1D28] text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-3 text-[10px] text-slate-500 dark:text-slate-400">
                              <span className="font-semibold">{m.senderName}</span>
                              <span className="font-mono tabular-nums">
                                {new Date(m.createdAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                            <p className="leading-relaxed whitespace-pre-wrap">{m.text}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Composer */}
                  <form
                    onSubmit={(e) => void handleSendMessageOrNote(e)}
                    className="border-t border-[#F0EEF7] dark:border-[#262634] pt-3 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F4F2F8] dark:bg-[#1E1E29]">
                        <button
                          type="button"
                          onClick={() => setComposerMode('reply')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                            composerMode === 'reply'
                              ? 'bg-white dark:bg-[#2A2A38] text-[#1D1C24] dark:text-white shadow-sm'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {isMs ? 'Balas Pelanggan' : 'Reply Customer'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setComposerMode('internal')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                            composerMode === 'internal'
                              ? 'bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {isMs ? 'Nota Dalaman (@Staf)' : 'Internal Note (@Team)'}
                        </button>
                      </div>

                      {isOwnerSession && (
                        <button
                          type="button"
                          disabled={aiAssisting}
                          onClick={() => void handleOwnerAiAssist()}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#5B52EC]/30 bg-[#EFEDFF]/70 dark:bg-[#26224F] px-2.5 py-1 text-[11px] font-semibold text-[#5B52EC] dark:text-[#9D96FF]"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>
                            {aiAssisting
                              ? '...'
                              : isMs
                              ? 'Draf & Ringkas AI (Bos)'
                              : 'AI Draft (Owner)'}
                          </span>
                        </button>
                      )}
                    </div>

                    {composerMode === 'internal' && activeStaff.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="text-slate-500">{isMs ? 'Tag rakan:' : 'Mention:'}</span>
                        {activeStaff.slice(0, 6).map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() =>
                              setComposerText((prev) =>
                                `${prev ? `${prev} ` : ''}@${s.name.split(' ')[0]} `
                              )
                            }
                            className="rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300"
                          >
                            @{s.name.split(' ')[0]}
                          </button>
                        ))}
                      </div>
                    )}

                    {aiSummaryNote && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 bg-[#F7F5FC] dark:bg-[#1B1A26] rounded-xl px-3 py-2">
                        <span className="font-semibold text-[#5B52EC] dark:text-[#9D96FF]">
                          {isMs ? 'Ringkasan AI: ' : 'AI Summary: '}
                        </span>
                        {aiSummaryNote}
                      </div>
                    )}

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={composerText}
                        onChange={(e) => setComposerText(e.target.value)}
                        placeholder={
                          composerMode === 'internal'
                            ? isMs
                              ? 'Tulis nota dalaman (@NamaStaf) — tidak kelihatan kepada pelanggan...'
                              : 'Internal note (@StaffName) — hidden from customer...'
                            : isMs
                            ? 'Tulis jawapan untuk pelanggan...'
                            : 'Write customer reply...'
                        }
                        className={`flex-1 rounded-xl border px-3 py-2.5 text-xs ${
                          composerMode === 'internal'
                            ? 'border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20'
                            : 'border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B]'
                        }`}
                      />
                      <button
                        type="submit"
                        disabled={sendingMsg || !composerText.trim()}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 disabled:opacity-50 ${
                          composerMode === 'internal'
                            ? 'bg-amber-600 hover:bg-amber-700'
                            : 'bg-[#5B52EC] hover:bg-[#4A41DB]'
                        }`}
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{composerMode === 'internal' ? (isMs ? 'Simpan Nota' : 'Save Note') : isMs ? 'Hantar' : 'Send'}</span>
                      </button>
                    </div>

                    {composerMode === 'reply' && composerText.trim() && (
                      <div className="flex justify-end">
                        <a
                          href={buildWaHref(activeThread.customerPhone, composerText.trim())}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                        >
                          <span>{isMs ? 'Buka & hantar terus di WhatsApp' : 'Open & send via WhatsApp'}</span>
                          <ArrowRight className="w-3 h-3" />
                        </a>
                      </div>
                    )}
                  </form>
                </>
              ) : null}
            </div>

            {/* RIGHT PANE: Live CRM Sync + Quotation PDF Generator */}
            <div className="xl:col-span-4 boutique-card rounded-3xl p-4 sm:p-5 space-y-4">
              {activeThread ? (
                <>
                  <div className="flex items-center justify-between gap-2 border-b border-[#F0EEF7] dark:border-[#262634] pb-3">
                    <div className="flex items-center gap-2">
                      <Database className="w-4 h-4 text-[#5B52EC]" />
                      <h4 className="font-display text-sm font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                        {isMs ? 'CRM Pelanggan & Sebut Harga' : 'Customer CRM & Quotation'}
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleManualSyncCrm()}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E5E2EE] dark:border-[#2C2C3A] px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      <span>{isMs ? 'Sync CRM' : 'Sync CRM'}</span>
                    </button>
                  </div>

                  {/* CRM Summary Rows */}
                  <div className="divide-y divide-[#F0EEF7] dark:divide-[#262634] text-xs">
                    <div className="py-2 flex justify-between gap-2">
                      <span className="text-slate-500">{isMs ? 'Syarikat' : 'Company'}</span>
                      <span className="font-medium text-right">
                        {linkedCustomer?.companyName || activeThread.companyName || '-'}
                      </span>
                    </div>
                    <div className="py-2 flex justify-between gap-2">
                      <span className="text-slate-500">{isMs ? 'Sumber Lead' : 'Lead Source'}</span>
                      <span className="font-medium">
                        {linkedCustomer?.leadSource || 'WhatsApp Shared Inbox'}
                      </span>
                    </div>
                    <div className="py-2 flex justify-between gap-2 items-center">
                      <span className="text-slate-500">{isMs ? 'Peringkat Deal' : 'Deal Stage'}</span>
                      <select
                        value={activeThread.dealStage || 'New Lead'}
                        onChange={(e) => {
                          const stage = e.target.value as OpsTeamInboxThread['dealStage'];
                          void onUpdateState({
                            teamInboxThreads: threads.map((t) =>
                              t.id === activeThread.id ? { ...t, dealStage: stage } : t
                            ),
                          });
                        }}
                        className="rounded-lg border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-2 py-1 text-[11px] font-semibold text-[#5B52EC] dark:text-[#9D96FF]"
                      >
                        {(['New Lead', 'Slot Check', 'Quote Requested', 'Quote Sent', 'Confirmed', 'Won'] as const).map(
                          (st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          )
                        )}
                      </select>
                    </div>
                    <div className="py-2 flex justify-between gap-2">
                      <span className="text-slate-500">{isMs ? 'Pemilik CRM' : 'CRM Owner'}</span>
                      <span className="font-medium inline-flex items-center gap-1">
                        <UserCheck className="w-3.5 h-3.5 text-[#5B52EC]" />
                        {activeThread.assignedStaffName || actorName}
                      </span>
                    </div>
                    <div className="py-2 flex justify-between gap-2 font-mono tabular-nums">
                      <span className="font-sans text-slate-500">{isMs ? 'Sync Terakhir' : 'Last Synced'}</span>
                      <span className="text-[11px]">
                        {activeThread.lastSyncedCrmAt
                          ? new Date(activeThread.lastSyncedCrmAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : isMs
                          ? 'Belum sync'
                          : 'Pending'}
                      </span>
                    </div>
                  </div>

                  {/* Quick Quotation Builder */}
                  <form
                    onSubmit={(e) => void handleCreateAndAttachQuote(e)}
                    className="border-t border-[#F0EEF7] dark:border-[#262634] pt-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-[#1D1C24] dark:text-[#F4F3F8]">
                      <span>{isMs ? 'Jana Sebut Harga Pantas' : 'Instant Quotation'}</span>
                      {!canKeyInSale && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                          <Lock className="w-3 h-3" /> {isMs ? 'Terhad' : 'Locked'}
                        </span>
                      )}
                    </div>

                    <select
                      value={quoteCatalogId}
                      onChange={(e) => {
                        setQuoteCatalogId(e.target.value);
                        const item = businessOS.catalog.find((c) => c.id === e.target.value);
                        if (item) {
                          setQuoteAmount(String(item.price));
                          setQuoteCustomTitle(item.name);
                        }
                      }}
                      disabled={!canKeyInSale}
                      className="w-full rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-3 py-2 text-xs"
                    >
                      {businessOS.catalog.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({currency} {c.price.toFixed(2)})
                        </option>
                      ))}
                    </select>

                    <div className="grid grid-cols-[1fr_100px] gap-2">
                      <input
                        type="text"
                        value={quoteCustomTitle}
                        onChange={(e) => setQuoteCustomTitle(e.target.value)}
                        disabled={!canKeyInSale}
                        placeholder={isMs ? 'Tajuk sebut harga...' : 'Quotation title...'}
                        className="rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-3 py-2 text-xs"
                      />
                      <input
                        type="number"
                        step="0.01"
                        value={quoteAmount}
                        onChange={(e) => setQuoteAmount(e.target.value)}
                        disabled={!canKeyInSale || !canEditPrice}
                        placeholder={currency}
                        className="rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-3 py-2 text-xs font-mono tabular-nums"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={creatingQuote || !canKeyInSale}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#5B52EC] hover:bg-[#4A41DB] disabled:opacity-50 text-white px-4 py-2.5 text-xs font-semibold"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>
                        {creatingQuote
                          ? '...'
                          : isMs
                          ? 'Jana Sebut Harga & Masuk Chat'
                          : 'Generate & Send Quote'}
                      </span>
                    </button>
                  </form>
                </>
              ) : null}
            </div>
          </div>
        )
      ) : (
        /* NO-CODE WORKFLOW AUTOMATION & WEBHOOK API VIEW */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Visual No-Code Automation Rules */}
          <div className="lg:col-span-7 boutique-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0EEF7] dark:border-[#262634] pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#1D1C24] dark:text-[#F4F3F8] flex items-center gap-2">
                  <Zap className="w-4 h-4 text-[#5B52EC]" />
                  <span>{isMs ? 'Aliran Automasi Tanpa Kod (Gaya n8n)' : 'No-Code Workflow Automation'}</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isMs
                    ? 'Pencetus → Kemaskini CRM → Jana Sebut Harga → Hantar Webhook & Maklum Pasukan.'
                    : 'Trigger → Update CRM → Generate Quote → Dispatch Webhook & Notify Team.'}
                </p>
              </div>
            </div>

            {lastPipelineRunLog && (
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-300 font-medium">
                {lastPipelineRunLog}
              </div>
            )}

            <div className="space-y-3">
              {rules.map((rule) => (
                <div
                  key={rule.id}
                  className="rounded-2xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="text-xs font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                        {rule.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {isMs ? 'Pencetus:' : 'Trigger:'} {rule.trigger}
                        {rule.autoAssignDept ? ` · ${rule.autoAssignDept}` : ''}
                        {rule.autoUpdateCrmStage ? ` · CRM: ${rule.autoUpdateCrmStage}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={testingWebhook}
                        onClick={() => void handleTestWebhookAndFlow(rule)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E5E2EE] dark:border-[#2C2C3A] bg-white dark:bg-[#1E1E29] px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                      >
                        <Play className="w-3 h-3 text-[#5B52EC]" />
                        <span>{isMs ? 'Uji Aliran' : 'Run Test'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleRule(rule.id)}
                        className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold ${
                          rule.enabled
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {rule.enabled ? (isMs ? 'Aktif' : 'Enabled') : isMs ? 'Mati' : 'Paused'}
                      </button>
                    </div>
                  </div>

                  {/* Step Chain */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                    <div className="rounded-xl bg-white dark:bg-[#1B1A26] border border-[#F0EEF7] dark:border-[#262634] px-2.5 py-2">
                      <div className="text-slate-400">1. Trigger</div>
                      <div className="font-semibold truncate">{rule.trigger}</div>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-[#1B1A26] border border-[#F0EEF7] dark:border-[#262634] px-2.5 py-2">
                      <div className="text-slate-400">2. CRM Sync</div>
                      <div className="font-semibold truncate">{rule.autoUpdateCrmStage || 'Update'}</div>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-[#1B1A26] border border-[#F0EEF7] dark:border-[#262634] px-2.5 py-2">
                      <div className="text-slate-400">3. Sebut Harga</div>
                      <div className="font-semibold truncate">
                        {rule.autoGenerateQuote ? (isMs ? 'Jana Slip PDF' : 'Generate PDF') : isMs ? 'Pilihan' : 'Optional'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-[#1B1A26] border border-[#F0EEF7] dark:border-[#262634] px-2.5 py-2">
                      <div className="text-slate-400">4. Notifikasi</div>
                      <div className="font-semibold truncate inline-flex items-center gap-1">
                        <Users className="w-3 h-3 text-[#5B52EC]" />
                        {rule.autoNotifyTeamChat ? (isMs ? 'Chat Pasukan' : 'Notify Team') : 'Webhook'}
                      </div>
                    </div>
                  </div>

                  {rule.lastRunSummary && (
                    <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                      {isMs ? 'Rekod terakhir:' : 'Last run:'} {rule.lastRunSummary}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Right: n8n / Zoho CRM / WhatsApp Cloud API Webhook Connection */}
          <form
            onSubmit={(e) => void handleSaveWebhookConfig(e)}
            className="lg:col-span-5 boutique-card rounded-3xl p-5 sm:p-6 space-y-4"
          >
            <div className="border-b border-[#F0EEF7] dark:border-[#262634] pb-3">
              <h3 className="font-display text-base font-bold text-[#1D1C24] dark:text-[#F4F3F8] flex items-center gap-2">
                <Webhook className="w-4 h-4 text-[#5B52EC]" />
                <span>{isMs ? 'Sambungan API Webhook (n8n · Zoho · WhatsApp)' : 'API & Webhook Integration'}</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isMs
                  ? 'Terima mesej WhatsApp melalui URL Webhook Masuk dan hantar kemaskini CRM ke n8n atau Zoho secara langsung.'
                  : 'Receive WhatsApp events via the inbound webhook URL and dispatch deals to n8n, Make, or Zoho CRM.'}
              </p>
            </div>

            <div className="rounded-2xl bg-[#F7F5FC] dark:bg-[#1B1A26] p-3.5 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#5B52EC] dark:text-[#9D96FF]">
                <span className="inline-flex items-center gap-1">
                  <Link2 className="w-3.5 h-3.5" />
                  {isMs ? 'URL Webhook Masuk (Copy ke n8n / Meta):' : 'Inbound Webhook Endpoint:'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(inboundWebhookUrl);
                    onNotify(isMs ? 'URL Webhook disalin!' : 'Webhook URL copied!');
                  }}
                  className="inline-flex items-center gap-1 underline"
                >
                  <ClipboardCopy className="w-3 h-3" />
                  <span>{isMs ? 'Salin' : 'Copy'}</span>
                </button>
              </div>
              <div className="font-mono text-[11px] break-all text-slate-700 dark:text-slate-300 select-all">
                {inboundWebhookUrl}
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {isMs ? 'Label Nombor Dikongsi Pasukan' : 'Shared Team Phone Label'}
                </label>
                <input
                  type="text"
                  value={sharedNumberInput}
                  onChange={(e) => setSharedNumberInput(e.target.value)}
                  placeholder="cth: +60 12-345 6789 (Kaunter Utama)"
                  className="w-full rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {isMs ? 'URL Webhook n8n / Make (HTTPS)' : 'n8n / Make Outbound Webhook URL (HTTPS)'}
                </label>
                <input
                  type="url"
                  value={n8nUrlInput}
                  onChange={(e) => setN8nUrlInput(e.target.value)}
                  placeholder="https://n8n.yourdomain.com/webhook/..."
                  className="w-full rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-3 py-2 font-mono text-[11px]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    {isMs ? 'Nama CRM Luaran' : 'External CRM Label'}
                  </label>
                  <input
                    type="text"
                    value={crmProviderInput}
                    onChange={(e) => setCrmProviderInput(e.target.value)}
                    placeholder="Zoho CRM / HubSpot"
                    className="w-full rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    {isMs ? 'WhatsApp Cloud Phone ID' : 'WhatsApp Cloud Phone ID'}
                  </label>
                  <input
                    type="text"
                    value={waCloudIdInput}
                    onChange={(e) => setWaCloudIdInput(e.target.value)}
                    placeholder="Pilihan / Optional"
                    className="w-full rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-3 py-2 font-mono text-[11px]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {isMs ? 'URL Webhook CRM Luaran (Zoho / Custom API HTTPS)' : 'CRM Sync Webhook URL (HTTPS)'}
                </label>
                <input
                  type="url"
                  value={crmUrlInput}
                  onChange={(e) => setCrmUrlInput(e.target.value)}
                  placeholder="https://flow.zoho.com/webhook/..."
                  className="w-full rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-3 py-2 font-mono text-[11px]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {isMs ? 'Kod Rahsia Pengesahan Webhook (Header X-Wayline-Secret)' : 'Webhook Secret Header'}
                </label>
                <input
                  type="password"
                  value={webhookSecretInput}
                  onChange={(e) => setWebhookSecretInput(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-3 py-2 font-mono text-[11px]"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-[#5B52EC] hover:bg-[#4A41DB] text-white px-4 py-2.5 text-xs font-semibold"
            >
              {isMs ? 'Simpan Sambungan Webhook & CRM' : 'Save Webhook & CRM Settings'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
