import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Lock,
  MessageSquare,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useAgency } from '../../context/AgencyContext';
import { INDUSTRY_BLUEPRINT_OPTIONS } from '../../data/businessBlueprints';
import {
  AppLanguage,
  BusinessOSState,
  OpsApprovalTask,
  OpsStaffMember,
  OpsWorkChatAutoScope,
  OpsWorkChatChannel,
  OpsWorkChatGroup,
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
  const {
    activeWorkspaceId,
    workspacesById,
    sharedOrg,
    sharedChatGroups,
    sharedChatMessages,
    createSharedChatGroup,
    updateSharedChatGroupMembers,
    deleteSharedChatGroup,
    sendSharedChatMessage,
    escalateSharedChatMessage,
    deleteSharedChatMessage,
  } = useAgency();

  const isMs = language === 'ms';

  const divisionGroupId = `grp-div-${activeWorkspaceId}`;
  const industryGroupId = `grp-ind-${businessOS.industryId}`;
  const allGroupId = 'grp-hq-all';

  const [selectedGroupId, setSelectedGroupId] = useState<string>(divisionGroupId);
  useEffect(() => {
    setSelectedGroupId(divisionGroupId);
  }, [divisionGroupId]);
  const [channelFilter, setChannelFilter] = useState<'Semua' | OpsWorkChatChannel>('Semua');
  const [composeChannel, setComposeChannel] = useState<OpsWorkChatChannel>('Kerja / Servis');
  const [refTag, setRefTag] = useState('');
  const [draftText, setDraftText] = useState('');

  // Create Group Modal / Inline Panel
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [newGroupScope, setNewGroupScope] = useState<OpsWorkChatAutoScope>('division');
  const [selectedStaffCodes, setSelectedStaffCodes] = useState<string[]>([]);
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [inlineStaffIdInput, setInlineStaffIdInput] = useState('');

  const industryLabel = useMemo(() => {
    const match = INDUSTRY_BLUEPRINT_OPTIONS.find((o) => o.id === businessOS.industryId);
    return match ? match.name : businessOS.industryId;
  }, [businessOS.industryId]);

  const senderIdentity = useMemo(() => {
    if (loggedInStaff) {
      const staffCode = (loggedInStaff.staffCode || 'STF-01').toUpperCase();
      return {
        id: loggedInStaff.id,
        staffCode,
        name: loggedInStaff.name,
        role: `${loggedInStaff.role} (${staffCode})`,
      };
    }
    return {
      id: 'owner',
      staffCode: 'OWNER',
      name: isMs ? 'Bos / Pengurusan' : 'Boss / Management',
      role: 'HQ Admin',
    };
  }, [isMs, loggedInStaff]);

  // All active staff across organization indexed for Staff-ID member selection & auto-join display
  const activeOrgStaffDirectory = useMemo(() => {
    const rows: Array<{
      staffCode: string;
      name: string;
      role: string;
      divisionId: string;
      divisionName: string;
      industryId: BusinessOSState['industryId'];
    }> = [];
    const seen = new Set<string>();
    Object.entries(workspacesById).forEach(([wsId, ws]) => {
      (ws.staff || []).forEach((s) => {
        if (s.employmentStatus === 'Resigned') return;
        const code = (s.staffCode || 'STF-01').toUpperCase();
        const key = `${wsId}:${code}`;
        if (seen.has(key)) return;
        seen.add(key);
        rows.push({
          staffCode: code,
          name: s.name,
          role: s.role,
          divisionId: wsId,
          divisionName: ws.businessName,
          industryId: ws.industryId,
        });
      });
    });
    return rows;
  }, [workspacesById]);

  // System Auto-Joined Groups + Custom Groups (Cloud + Local deduplicated)
  const allGroups = useMemo<OpsWorkChatGroup[]>(() => {
    const systemDefaults: OpsWorkChatGroup[] = [
      {
        id: divisionGroupId,
        name: isMs ? `Divisyen: ${businessOS.businessName}` : `Division: ${businessOS.businessName}`,
        description: isMs
          ? 'Staf dalam divisyen ini dimasukkan secara automatik mengikut ID Staf.'
          : 'All staff in this division are auto-joined via Staff ID.',
        autoScope: 'division',
        divisionId: activeWorkspaceId,
        divisionName: businessOS.businessName,
        industryId: businessOS.industryId,
        memberStaffCodes: [],
        createdByName: 'SISTEM',
        createdByStaffCode: 'SISTEM',
        createdAt: new Date().toISOString(),
        isSystemDefault: true,
      },
      {
        id: industryGroupId,
        name: isMs ? `Industri: ${industryLabel}` : `Industry: ${industryLabel}`,
        description: isMs
          ? 'Semua cawangan & staf dalam industri sama auto-masuk ke grup ini.'
          : 'All divisions and staff within the same industry auto-join here.',
        autoScope: 'industry',
        divisionId: '',
        divisionName: '',
        industryId: businessOS.industryId,
        memberStaffCodes: [],
        createdByName: 'SISTEM',
        createdByStaffCode: 'SISTEM',
        createdAt: new Date().toISOString(),
        isSystemDefault: true,
      },
      {
        id: allGroupId,
        name: isMs ? 'Grup Induk HQ & Semua Cawangan' : 'Group HQ & All Branches',
        description: isMs
          ? 'Saluran rasmi seluruh syarikat (HQ, Anak Syarikat & Semua Divisyen).'
          : 'Company-wide channel across HQ, subsidiaries & all divisions.',
        autoScope: 'all',
        divisionId: '',
        divisionName: '',
        industryId: undefined,
        memberStaffCodes: [],
        createdByName: 'SISTEM',
        createdByStaffCode: 'SISTEM',
        createdAt: new Date().toISOString(),
        isSystemDefault: true,
      },
    ];

    const customById = new Map<string, OpsWorkChatGroup>();
    [...(businessOS.workChatGroups || []), ...sharedChatGroups].forEach((g) => {
      if (!customById.has(g.id)) {
        customById.set(g.id, g);
      }
    });

    const combined = [...systemDefaults, ...Array.from(customById.values())];
    return combined.filter((g) => {
      if (isAdminEffective || !loggedInStaff) return true;
      const myCode = (loggedInStaff.staffCode || 'STF-01').toUpperCase();
      if (g.autoScope === 'all') return true;
      if (g.autoScope === 'division' && (!g.divisionId || g.divisionId === activeWorkspaceId)) return true;
      if (g.autoScope === 'industry' && g.industryId === businessOS.industryId) return true;
      return (g.memberStaffCodes || []).map((c) => c.toUpperCase()).includes(myCode);
    });
  }, [
    activeWorkspaceId,
    allGroupId,
    businessOS.businessName,
    businessOS.industryId,
    businessOS.workChatGroups,
    divisionGroupId,
    industryGroupId,
    industryLabel,
    isAdminEffective,
    isMs,
    loggedInStaff,
    sharedChatGroups,
  ]);

  const activeGroup = useMemo(
    () => allGroups.find((g) => g.id === selectedGroupId) || allGroups[0],
    [allGroups, selectedGroupId]
  );

  // Resolve active Staff IDs that belong to activeGroup (Auto-join + explicit Staff IDs, ZERO phone numbers)
  const activeGroupMembers = useMemo(() => {
    if (!activeGroup) return [];
    const explicitSet = new Set((activeGroup.memberStaffCodes || []).map((c) => c.toUpperCase()));
    return activeOrgStaffDirectory.filter((row) => {
      if (explicitSet.has(row.staffCode)) return true;
      if (activeGroup.autoScope === 'all') return true;
      if (activeGroup.autoScope === 'division' && row.divisionId === (activeGroup.divisionId || activeWorkspaceId)) {
        return true;
      }
      if (activeGroup.autoScope === 'industry' && row.industryId === activeGroup.industryId) {
        return true;
      }
      return false;
    });
  }, [activeGroup, activeOrgStaffDirectory, activeWorkspaceId]);

  // Merge cloud real-time messages & local workspace messages for active group
  const mergedMessages = useMemo(() => {
    const byId = new Map<string, OpsWorkChatMessage>();
    const combined = sharedOrg
      ? [...sharedChatMessages, ...(businessOS.workChat || [])]
      : [...(businessOS.workChat || [])];

    combined.forEach((m) => {
      if (!byId.has(m.id)) {
        byId.set(m.id, m);
      }
    });

    return Array.from(byId.values())
      .filter((m) => {
        const msgGroup = m.groupId || divisionGroupId;
        if (activeGroup && msgGroup !== activeGroup.id) return false;
        if (channelFilter !== 'Semua' && m.channel !== channelFilter) return false;
        return true;
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }, [activeGroup, businessOS.workChat, channelFilter, divisionGroupId, sharedChatMessages, sharedOrg]);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newGroupName.trim();
    if (!cleanName || creatingGroup) return;
    setCreatingGroup(true);

    try {
      const nextGroup: OpsWorkChatGroup = {
        id: `grp-${Date.now()}`,
        name: cleanName,
        description: newGroupDesc.trim(),
        autoScope: newGroupScope,
        divisionId: newGroupScope === 'division' ? activeWorkspaceId : '',
        divisionName: newGroupScope === 'division' ? businessOS.businessName : '',
        industryId:
          newGroupScope === 'division' || newGroupScope === 'industry'
            ? businessOS.industryId
            : undefined,
        memberStaffCodes: selectedStaffCodes,
        createdByName: senderIdentity.name,
        createdByStaffCode: senderIdentity.staffCode,
        createdAt: new Date().toISOString(),
      };

      if (sharedOrg) {
        await createSharedChatGroup(nextGroup);
      }
      await onUpdateState(
        {
          workChatGroups: [nextGroup, ...(businessOS.workChatGroups || [])].slice(0, 50),
        },
        isMs
          ? `Grup chat "${cleanName}" dicipta & staf ID berkaitan dimasukkan automatik.`
          : `Chat group "${cleanName}" created.`
      );
      setSelectedGroupId(nextGroup.id);
      setNewGroupName('');
      setNewGroupDesc('');
      setSelectedStaffCodes([]);
      setShowCreateGroup(false);
    } finally {
      setCreatingGroup(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draftText.trim();
    if (!clean || !activeGroup) return;

    const msgId = `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const msg: OpsWorkChatMessage = {
      id: msgId,
      groupId: activeGroup.id,
      divisionId: activeWorkspaceId,
      divisionName: businessOS.businessName,
      industryId: businessOS.industryId,
      senderId: senderIdentity.id,
      senderStaffCode: senderIdentity.staffCode,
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
              title: `Mesej Urgent [${activeGroup.name}] (${senderIdentity.staffCode} · ${senderIdentity.name}): ${clean.slice(0, 64)}`,
              source: loggedInStaff ? 'Staf' : 'Penyelia',
              department: businessOS.businessName,
              priority: 'approval-required',
              amountRm: 0,
              recipientLabel: senderIdentity.name,
              aiDraftNote: refTag.trim() ? `Rujukan: ${refTag.trim()} · ${clean}` : clean,
              status: 'Menunggu Kelulusan',
              createdAt: new Date().toISOString(),
            },
          ]
        : [];

    setDraftText('');
    setRefTag('');

    if (sharedOrg) {
      await sendSharedChatMessage(msg);
    }
    await onUpdateState(
      {
        workChat: [msg, ...(businessOS.workChat || [])].slice(0, 120),
        tasks: [...extraTasks, ...businessOS.tasks],
      },
      composeChannel === 'Urgent Bos'
        ? isMs
          ? 'Mesej dihantar ke grup & dieskalasi ke Kelulusan Bos.'
          : 'Message sent & escalated to Boss Approval Queue.'
        : isMs
        ? 'Mesej dihantar ke grup rasmi.'
        : 'Message sent to group.'
    );
  };

  const handleEscalateMessage = async (msg: OpsWorkChatMessage) => {
    if (msg.escalatedToOwner) return;
    const task: OpsApprovalTask = {
      id: `tsk-esc-${Date.now()}`,
      deadline: today,
      title: `Eskalasi Chat (${msg.senderStaffCode || ''} ${msg.senderName}): ${msg.text.slice(0, 64)}`,
      source: 'Staf',
      department: msg.divisionName || msg.channel,
      priority: 'approval-required',
      amountRm: 0,
      recipientLabel: msg.senderName,
      aiDraftNote: msg.refTag ? `Rujukan: ${msg.refTag} · ${msg.text}` : msg.text,
      status: 'Menunggu Kelulusan',
      createdAt: new Date().toISOString(),
    };
    if (sharedOrg) {
      await escalateSharedChatMessage(msg.id);
    }
    await onUpdateState(
      {
        workChat: (businessOS.workChat || []).map((m) =>
          m.id === msg.id ? { ...m, escalatedToOwner: true } : m
        ),
        tasks: [task, ...businessOS.tasks],
      },
      isMs ? 'Dihantar ke senarai Kelulusan Bos.' : 'Escalated to Boss Approval Queue.'
    );
    if (onOpenApprovalsTab) onOpenApprovalsTab();
  };

  const handleDeleteMsg = async (msgId: string) => {
    if (sharedOrg) {
      await deleteSharedChatMessage(msgId);
    }
    await onUpdateState({
      workChat: (businessOS.workChat || []).filter((x) => x.id !== msgId),
    });
  };

  const handleDeleteCustomGroup = async (grp: OpsWorkChatGroup) => {
    if (grp.isSystemDefault) return;
    if (sharedOrg) {
      await deleteSharedChatGroup(grp.id);
    }
    await onUpdateState(
      {
        workChatGroups: (businessOS.workChatGroups || []).filter((g) => g.id !== grp.id),
      },
      isMs ? `Grup "${grp.name}" dipadam.` : `Group "${grp.name}" deleted.`
    );
    if (selectedGroupId === grp.id) {
      setSelectedGroupId(divisionGroupId);
    }
  };

  return (
    <div className="space-y-5">
      <div className="boutique-card rounded-3xl p-5 sm:p-6 space-y-5">
        {/* Header + Staff ID Chat Identity */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#E8E5F1] dark:border-[#262634] pb-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#EFEDFF] dark:bg-[#5B52EC]/15 flex items-center justify-center shrink-0">
              <MessageSquare className="w-5 h-5 text-[#5B52EC] dark:text-[#A5A0FF]" />
            </div>
            <div className="space-y-0.5">
              <h2 className="font-display text-base sm:text-lg font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                {isMs
                  ? `Ruang Chat Staf & Pengurusan — ${businessOS.businessName}`
                  : `Team & Management Chat — ${businessOS.businessName}`}
              </h2>
              <p className="text-xs text-[#6B6A7A] dark:text-[#A4A3B5] leading-relaxed">
                {isMs
                  ? 'Komunikasi rasmi guna ID Staf sahaja (tanpa nombor telefon peribadi). Staf masuk grup secara automatik mengikut divisyen & industri.'
                  : 'Official team chat using Staff IDs only (no personal phone numbers). Staff auto-join groups matching their division and industry.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="flex items-center gap-1.5 text-xs text-[#6B6A7A] dark:text-[#A4A3B5] font-mono">
              <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>
                {senderIdentity.staffCode} · <strong className="text-[#1D1C24] dark:text-[#F4F3F8]">{senderIdentity.name}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowCreateGroup((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#5B52EC] hover:bg-[#4940D6] text-white px-3.5 py-2 text-xs font-semibold min-h-[40px] whitespace-nowrap shrink-0 shadow-sm transition-colors"
            >
              {showCreateGroup ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{showCreateGroup ? (isMs ? 'Tutup' : 'Close') : isMs ? 'Buat Grup Baru' : 'New Group'}</span>
            </button>
          </div>
        </div>

        {/* Create Custom Group Panel */}
        {showCreateGroup && (
          <form
            onSubmit={(e) => void handleCreateGroup(e)}
            className="rounded-2xl border border-[#5B52EC]/25 bg-[#EFEDFF]/50 dark:bg-[#5B52EC]/10 p-4 sm:p-5 space-y-3.5 text-xs"
          >
            <div className="font-display font-bold text-sm text-[#1D1C24] dark:text-[#F4F3F8] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#5B52EC] dark:text-[#A5A0FF]" />
              <span>
                {isMs
                  ? 'Cipta Grup Chat Baru (Auto-Masuk Divisyen / Industri / ID Staf)'
                  : 'Create New Group Chat (Auto-Join by Division / Industry / Staff ID)'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder={isMs ? 'Nama Grup (cth: Grup Bay Cuci & QC)' : 'Group name...'}
                className="rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-white dark:bg-[#191923] px-3.5 py-2 min-h-[40px]"
              />
              <select
                value={newGroupScope}
                onChange={(e) => setNewGroupScope(e.target.value as OpsWorkChatAutoScope)}
                className="rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-white dark:bg-[#191923] px-3 py-2 min-h-[40px]"
              >
                <option value="division">
                  {isMs ? `Auto-Masuk Divisyen (${businessOS.businessName})` : `Auto-Join Division (${businessOS.businessName})`}
                </option>
                <option value="industry">
                  {isMs ? `Auto-Masuk Industri (${industryLabel})` : `Auto-Join Industry (${industryLabel})`}
                </option>
                <option value="all">
                  {isMs ? 'Auto-Masuk Semua Cawangan & HQ' : 'Auto-Join All Branches & HQ'}
                </option>
                <option value="custom">
                  {isMs ? 'Ahli ID Staf Pilihan Sahaja' : 'Selected Staff IDs Only'}
                </option>
              </select>
              <input
                type="text"
                value={newGroupDesc}
                onChange={(e) => setNewGroupDesc(e.target.value)}
                placeholder={isMs ? 'Tujuan grup (pilihan)...' : 'Purpose (optional)...'}
                className="rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-white dark:bg-[#191923] px-3.5 py-2 min-h-[40px]"
              />
            </div>

            {activeOrgStaffDirectory.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] text-[#4E4D5D] dark:text-[#C5C4D4] font-medium">
                  {isMs
                    ? 'Tambah ID Staf Tambahan (Pilihan — tanpa nombor telefon):'
                    : 'Additional Staff IDs (Optional — without phone numbers):'}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeOrgStaffDirectory.map((stf) => {
                    const checked = selectedStaffCodes.includes(stf.staffCode);
                    return (
                      <button
                        key={`${stf.divisionId}-${stf.staffCode}`}
                        type="button"
                        onClick={() =>
                          setSelectedStaffCodes((prev) =>
                            checked ? prev.filter((c) => c !== stf.staffCode) : [...prev, stf.staffCode]
                          )
                        }
                        className={`rounded-xl px-3 py-1.5 text-[11px] font-mono border transition-colors min-h-[34px] ${
                          checked
                            ? 'border-[#5B52EC] bg-[#5B52EC] text-white shadow-xs'
                            : 'border-[#E8E5F1] dark:border-[#262634] bg-white dark:bg-[#191923] text-[#4E4D5D] dark:text-[#C5C4D4] hover:border-[#5B52EC]/40'
                        }`}
                      >
                        {stf.staffCode} · {stf.name} ({stf.divisionName})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={creatingGroup || !newGroupName.trim()}
                className="rounded-xl bg-[#5B52EC] hover:bg-[#4940D6] disabled:opacity-40 text-white px-4 py-2 font-semibold min-h-[40px] whitespace-nowrap transition-colors"
              >
                {creatingGroup ? '...' : isMs ? 'Simpan & Aktifkan Grup' : 'Create Group'}
              </button>
            </div>
          </form>
        )}

        {/* Groups Switcher Bar (Auto-joined by Division / Industry / Custom Staff IDs) */}
        <div className="space-y-2.5">
          <div className="text-xs font-semibold text-[#6B6A7A] dark:text-[#A4A3B5]">
            {isMs ? 'Saluran Grup Anda (Auto-Masuk Ikut Divisyen & Industri):' : 'Your Chat Rooms (Auto-Joined by Division & Industry):'}
          </div>
          <div className="flex flex-wrap gap-2">
            {allGroups.map((grp) => {
              const isSelected = activeGroup?.id === grp.id;
              const scopeLabel =
                grp.autoScope === 'division'
                  ? isMs
                    ? 'Auto Divisyen'
                    : 'Auto Division'
                  : grp.autoScope === 'industry'
                  ? isMs
                    ? 'Auto Industri'
                    : 'Auto Industry'
                  : grp.autoScope === 'all'
                  ? isMs
                    ? 'Semua HQ'
                    : 'All HQ'
                  : isMs
                  ? 'ID Staf Pilihan'
                  : 'Custom IDs';
              return (
                <div key={grp.id} className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedGroupId(grp.id)}
                    className={`rounded-2xl border px-3.5 py-2.5 text-xs text-left transition-all ${
                      isSelected
                        ? 'border-[#5B52EC]/60 bg-[#EFEDFF] dark:bg-[#5B52EC]/20 text-[#4940D6] dark:text-[#D1CEFF] font-semibold shadow-xs'
                        : 'border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] text-[#4E4D5D] dark:text-[#C5C4D4] hover:border-[#5B52EC]/30'
                    }`}
                  >
                    <div>{grp.name}</div>
                    <div className="text-[10px] font-mono opacity-75 mt-0.5">{scopeLabel}</div>
                  </button>
                  {isAdminEffective && !grp.isSystemDefault && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteCustomGroup(grp)}
                      aria-label={`Padam grup ${grp.name}`}
                      className="p-2 rounded-xl border border-[#E8E5F1] dark:border-[#262634] text-[#6B6A7A] hover:text-rose-600 min-h-[38px] min-w-[38px] flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Active Group Member Roster by Staff ID (No Phone Numbers, Zero Pills) */}
        {activeGroup && (
          <div className="rounded-2xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-4 py-3 text-xs space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-[#1D1C24] dark:text-[#F4F3F8] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>
                  {activeGroup.name} · {activeGroup.description || (isMs ? 'Grup rasmi syarikat' : 'Official work group')}
                </span>
              </div>
              <span className="font-mono text-[11px] text-[#6B6A7A] dark:text-[#A4A3B5]">
                {sharedOrg ? (isMs ? 'Sync Awan Aktif' : 'Cloud Sync On') : isMs ? 'Mod Unit Tempatan' : 'Local Unit Mode'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono text-[#4E4D5D] dark:text-[#C5C4D4]">
              <span className="text-[#6B6A7A] dark:text-[#A4A3B5] font-sans font-medium">
                {isMs ? 'Ahli Berdaftar:' : 'Members:'}
              </span>
              <span className="font-semibold text-[#5B52EC] dark:text-[#A5A0FF]">OWNER · Bos/HQ</span>
              {activeGroupMembers.map((m) => (
                <span key={`${m.divisionId}-${m.staffCode}`}>
                  <span aria-hidden="true" className="mr-2 text-[#C8C5D8] dark:text-[#3A3A4E]">·</span>
                  {m.staffCode} {m.name}
                </span>
              ))}
              {isAdminEffective && !activeGroup.isSystemDefault && activeGroup.autoScope === 'custom' && (
                <span className="inline-flex items-center gap-1 ml-1">
                  <input
                    type="text"
                    value={inlineStaffIdInput}
                    onChange={(e) => setInlineStaffIdInput(e.target.value)}
                    placeholder={isMs ? 'Kod ID (STF-02)' : 'Staff ID'}
                    className="w-24 rounded-lg border border-[#E8E5F1] dark:border-[#262634] bg-white dark:bg-[#191923] px-2 py-0.5 text-[11px] font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const nextCode = inlineStaffIdInput.trim().toUpperCase();
                      if (!nextCode) return;
                      const updated = Array.from(
                        new Set([...(activeGroup.memberStaffCodes || []), nextCode])
                      );
                      setInlineStaffIdInput('');
                      if (sharedOrg) {
                        void updateSharedChatGroupMembers(activeGroup.id, updated);
                      }
                      void onUpdateState({
                        workChatGroups: (businessOS.workChatGroups || []).map((g) =>
                          g.id === activeGroup.id ? { ...g, memberStaffCodes: updated } : g
                        ),
                      });
                    }}
                    className="rounded-lg border border-[#5B52EC] text-[#5B52EC] dark:text-[#A5A0FF] px-2 py-0.5 font-sans font-semibold"
                  >
                    {isMs ? '+ Tambah' : '+ Add'}
                  </button>
                </span>
              )}
            </div>
          </div>
        )}

        {/* Topic Filter Tabs inside Active Group */}
        <div className="flex items-center gap-1.5 p-1.5 bg-[#FAF9FC] dark:bg-[#121218] border border-[#E8E5F1] dark:border-[#262634] rounded-2xl overflow-x-auto">
          {(['Semua', ...CHANNELS] as const).map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => setChannelFilter(ch)}
              className={`px-3.5 py-2 text-xs font-medium rounded-xl whitespace-nowrap shrink-0 transition-all min-h-[36px] ${
                channelFilter === ch
                  ? 'bg-white dark:bg-[#222230] text-[#5B52EC] dark:text-[#A5A0FF] shadow-xs font-semibold'
                  : 'text-[#6B6A7A] dark:text-[#A4A3B5] hover:text-[#1D1C24] dark:hover:text-[#F4F3F8]'
              }`}
            >
              {ch}
            </button>
          ))}
        </div>

        {/* Compose Form */}
        <form onSubmit={(e) => void handleSend(e)} className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              value={composeChannel}
              onChange={(e) => setComposeChannel(e.target.value as OpsWorkChatChannel)}
              className="rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-3.5 py-2 text-xs font-medium min-h-[42px]"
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
              className="sm:col-span-2 rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-3.5 py-2 text-xs font-mono min-h-[42px]"
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              placeholder={
                isMs
                  ? `Tulis mesej mesra ke ${activeGroup?.name || 'grup'} sebagai ${senderIdentity.staffCode}...`
                  : `Message ${activeGroup?.name || 'group'} as ${senderIdentity.staffCode}...`
              }
              className="flex-1 rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-4 py-2.5 text-sm min-h-[44px] focus:outline-none focus:ring-2 focus:ring-[#5B52EC]/30"
            />
            <button
              type="submit"
              disabled={!draftText.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#5B52EC] hover:bg-[#4940D6] disabled:opacity-40 text-white px-5 py-2.5 text-xs sm:text-sm font-semibold min-h-[44px] whitespace-nowrap shrink-0 shadow-sm transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isMs ? 'Hantar ke Grup' : 'Send to Group'}</span>
            </button>
          </div>
        </form>

        {/* Cozy Boutique Message Feed */}
        <div className="rounded-2xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] p-3.5 sm:p-4 max-h-[440px] overflow-y-auto space-y-3">
          {mergedMessages.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#6B6A7A] dark:text-[#A4A3B5]">
              {isMs
                ? 'Belum ada mesej dalam saluran ini. Mulakan perbualan rasmi bersama pasukan anda di atas.'
                : 'No messages in this channel yet. Start collaborating with your team above.'}
            </div>
          ) : (
            mergedMessages.map((msg) => {
              const isOwn = msg.senderId === senderIdentity.id || msg.senderStaffCode === senderIdentity.staffCode;
              const initial = (msg.senderName || 'S').trim().charAt(0).toUpperCase();
              return (
                <div
                  key={msg.id}
                  className={`rounded-2xl border p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 transition-colors ${
                    isOwn
                      ? 'bg-[#EFEDFF]/80 dark:bg-[#5B52EC]/15 border-[#5B52EC]/25 sm:ml-8'
                      : 'bg-white dark:bg-[#191923] border-[#E8E5F1] dark:border-[#262634] sm:mr-8'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                        isOwn
                          ? 'bg-[#5B52EC] text-white'
                          : 'bg-[#F3EEFF] dark:bg-[#262638] text-[#5B52EC] dark:text-[#C5C1FF]'
                      }`}
                    >
                      {initial}
                    </div>
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#6B6A7A] dark:text-[#A4A3B5]">
                        <span className="font-semibold text-[#1D1C24] dark:text-[#F4F3F8]">
                          {msg.senderStaffCode ? `[${msg.senderStaffCode}] ` : ''}
                          {msg.senderName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{msg.senderRole}</span>
                        {msg.divisionName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{msg.divisionName}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            msg.channel === 'Urgent Bos'
                              ? 'text-rose-600 dark:text-rose-400 font-semibold'
                              : 'text-[#5B52EC] dark:text-[#A5A0FF] font-medium'
                          }
                        >
                          {msg.channel}
                        </span>
                        {msg.refTag && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[#1D1C24] dark:text-[#F4F3F8]">
                              {msg.refTag}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-[11px]">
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
                            ? 'text-[#1D1C24] dark:text-[#F4F3F8]'
                            : 'text-[#2E2D3A] dark:text-[#E5E4F0]'
                        }`}
                      >
                        {msg.text}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 pl-11 sm:pl-0">
                    {!msg.escalatedToOwner && (
                      <button
                        type="button"
                        onClick={() => void handleEscalateMessage(msg)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-white dark:bg-[#191923] hover:border-[#5B52EC]/40 px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors"
                      >
                        <ArrowUpRight className="w-3 h-3 text-[#5B52EC] dark:text-[#A5A0FF]" />
                        <span>{isMs ? 'Hantar ke Kelulusan Bos' : 'Escalate to Boss'}</span>
                      </button>
                    )}
                    {isAdminEffective && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteMsg(msg.id)}
                        aria-label="Delete message"
                        className="p-1.5 rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-white dark:bg-[#191923] text-[#6B6A7A] hover:text-rose-600 transition-colors"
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
