import React, { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  ExternalLink,
  FolderTree,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useAgency } from '../../context/AgencyContext';
import {
  ALL_MODULE_CODES,
  DEFAULT_FRIDAY_BREAK,
  DEFAULT_PUBLIC_SITE,
  getPortalIndustryGroupId,
  getPortalIndustryGroupLabel,
  INDUSTRY_BLUEPRINT_OPTIONS,
  OPS_MODULE_META,
  PortalIndustryGroupId,
} from '../../data/businessBlueprints';
import {
  BusinessOSState,
  IndustryBlueprintId,
  OpsModuleCode,
  OpsOrgTier,
} from '../../types/agency';

function hqEntryDefaults(workspacesById: Record<string, BusinessOSState>) {
  const hq = workspacesById.default || Object.values(workspacesById)[0];
  return {
    fridayStart: hq?.fridayBreak?.startTime || DEFAULT_FRIDAY_BREAK.startTime,
    fridayEnd: hq?.fridayBreak?.endTime || DEFAULT_FRIDAY_BREAK.endTime,
    blockCashier: hq?.fridayBreak?.blockCashierCheckout ?? DEFAULT_FRIDAY_BREAK.blockCashierCheckout,
    fridayShift: hq?.fridayBreak?.fridayAfternoonShiftStart || DEFAULT_FRIDAY_BREAK.fridayAfternoonShiftStart,
    commissionEnabled: hq?.commissionEnabled ?? false,
    staffDiscountPct: String(hq?.staffDiscountPct ?? 10),
    whatsappPhone: hq?.whatsappBusinessPhone || DEFAULT_PUBLIC_SITE.whatsappPhone,
  };
}

interface OpsGroupConsoleProps {
  today: string;
  currency: string;
  isAdminEffective: boolean;
  onOpenUnitWorkspace: (workspaceId: string, standalone: boolean) => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

export const OpsGroupConsole: React.FC<OpsGroupConsoleProps> = ({
  today,
  currency,
  isAdminEffective,
  onOpenUnitWorkspace,
  onNotify,
  onError,
}) => {
  const {
    workspacesById,
    activeWorkspaceId,
    language,
    updateWorkspaceById,
    createBusinessWorkspace,
    deleteBusinessWorkspace,
  } = useAgency();

  const isMs = language === 'ms';

  // New Subsidiary / Division Form
  const [newName, setNewName] = useState('');
  const [newTier, setNewTier] = useState<OpsOrgTier>('division');
  const [newParentId, setNewParentId] = useState<string>('default');
  const [newBlueprint, setNewBlueprint] = useState<IndustryBlueprintId>('neutral-hq');
  const [newModules, setNewModules] = useState<OpsModuleCode[]>(['A', 'B', 'C', 'D', 'F']);
  const [creating, setCreating] = useState(false);
  const [copiedUnitId, setCopiedUnitId] = useState<string | null>(null);

  // Group-Wide Standard Policy Propagation (applies across ALL industries & divisions)
  const [policyBreakStart, setPolicyBreakStart] = useState(hqEntryDefaults(workspacesById).fridayStart);
  const [policyBreakEnd, setPolicyBreakEnd] = useState(hqEntryDefaults(workspacesById).fridayEnd);
  const [policyBlockCashier, setPolicyBlockCashier] = useState(hqEntryDefaults(workspacesById).blockCashier);
  const [policyFridayShift, setPolicyFridayShift] = useState(hqEntryDefaults(workspacesById).fridayShift);
  const [policyCommissionEnabled, setPolicyCommissionEnabled] = useState(hqEntryDefaults(workspacesById).commissionEnabled);
  const [policyStaffDiscountPct, setPolicyStaffDiscountPct] = useState(hqEntryDefaults(workspacesById).staffDiscountPct);
  const [policyWhatsappPhone, setPolicyWhatsappPhone] = useState(hqEntryDefaults(workspacesById).whatsappPhone);
  const [applyingPolicies, setApplyingPolicies] = useState(false);

  const entries = useMemo(() => Object.entries(workspacesById), [workspacesById]);

  const groupMetrics = useMemo(() => {
    let todayRevenue = 0;
    let totalSalesAll = 0;
    let pendingApprovals = 0;
    let lowStockCount = 0;
    let clockedInStaff = 0;
    let totalStaff = 0;

    entries.forEach(([, st]) => {
      st.sales.forEach((s) => {
        totalSalesAll += s.totalAmount;
        if (s.createdAt.slice(0, 10) === today) {
          todayRevenue += s.totalAmount;
        }
      });
      pendingApprovals += st.tasks.filter((t) => t.status !== 'Diluluskan & Selesai').length;
      lowStockCount += st.stock.filter((k) => k.quantity <= k.minLevel).length;
      const activeStaff = st.staff.filter((m) => m.employmentStatus !== 'Resigned');
      totalStaff += activeStaff.length;
      clockedInStaff += activeStaff.filter((m) => m.clockedIn).length;
    });

    return {
      todayRevenue,
      totalSalesAll,
      pendingApprovals,
      lowStockCount,
      clockedInStaff,
      totalStaff,
      unitCount: entries.length,
    };
  }, [entries, today]);

  const hqEntry = entries.find(([id]) => id === 'default') || entries[0];
  const topSubsidiaries = entries.filter(
    ([id, st]) => id !== 'default' && (st.tier !== 'division' || !st.parentWorkspaceId || st.parentWorkspaceId === 'default')
  );
  const childDivisionsByParent = useMemo(() => {
    const map: Record<string, Array<[string, BusinessOSState]>> = {};
    entries.forEach(([id, st]) => {
      if (id === 'default') return;
      if (st.tier === 'division' && st.parentWorkspaceId && st.parentWorkspaceId !== 'default') {
        if (!map[st.parentWorkspaceId]) map[st.parentWorkspaceId] = [];
        map[st.parentWorkspaceId].push([id, st]);
      }
    });
    return map;
  }, [entries]);

  const handleApplyPoliciesToAllUnits = async () => {
    if (!isAdminEffective) {
      onError(isMs ? 'Buka kunci Admin dahulu untuk seragamkan polisi.' : 'Unlock Admin first to sync policies.');
      return;
    }
    setApplyingPolicies(true);
    try {
      const cleanDiscount = Math.max(0, Math.min(100, Number(policyStaffDiscountPct) || 0));
      const cleanPhone = policyWhatsappPhone.replace(/[^0-9]/g, '') || '60123456789';
      await Promise.all(
        entries.map(([wsId, st]) =>
          updateWorkspaceById(wsId, {
            ...st,
            commissionEnabled: policyCommissionEnabled,
            staffDiscountPct: cleanDiscount,
            whatsappBusinessPhone: cleanPhone,
            fridayBreak: {
              ...(st.fridayBreak || {
                enabled: true,
                operatingHoursLabel: '10:00 - 22:00 (Jumaat Rehat 12:45 - 14:45 · ~82 jam/minggu)',
                weeklyHoursEstimate: 82,
              }),
              enabled: true,
              startTime: policyBreakStart || '12:45',
              endTime: policyBreakEnd || '14:45',
              blockCashierCheckout: policyBlockCashier,
              fridayAfternoonShiftStart: policyFridayShift || '13:00',
            },
          })
        )
      );
      onNotify(
        isMs
          ? `Polisi operasi (Rehat Jumaat, Komisen ${policyCommissionEnabled ? 'Aktif' : '0%'}, Diskaun Staf ${cleanDiscount}%, WhatsApp Rasmi) telah diseragamkan ke semua ${entries.length} unit & industri.`
          : `Standard operational policies applied across all ${entries.length} units & divisions.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to apply group policies.');
    } finally {
      setApplyingPolicies(false);
    }
  };

  const handleToggleModule = async (wsId: string, state: BusinessOSState, code: OpsModuleCode) => {
    if (!isAdminEffective) {
      onError(isMs ? 'Buka kunci Admin dahulu untuk ubah kebenaran modul.' : 'Unlock Admin first to change module permissions.');
      return;
    }
    const current = state.allowedModules || ALL_MODULE_CODES;
    const exists = current.includes(code);
    const next = exists ? current.filter((c) => c !== code) : [...current, code];
    if (next.length === 0) {
      onError(isMs ? 'Setiap unit mesti mempunyai sekurang-kurangnya 1 modul aktif.' : 'Each unit must keep at least 1 active module.');
      return;
    }
    const sorted = ALL_MODULE_CODES.filter((m) => next.includes(m));
    await updateWorkspaceById(wsId, {
      ...state,
      allowedModules: sorted,
    });
    onNotify(
      isMs
        ? `Akses modul ${state.businessName} dikemas kini: ${sorted.join(', ')}`
        : `Updated module access for ${state.businessName}: ${sorted.join(', ')}`
    );
  };

  const handleTogglePayrollFlag = async (wsId: string, state: BusinessOSState) => {
    if (!isAdminEffective) {
      onError(isMs ? 'Buka kunci Admin dahulu.' : 'Unlock Admin first.');
      return;
    }
    await updateWorkspaceById(wsId, {
      ...state,
      allowPayrollInHr: !(state.allowPayrollInHr ?? true),
    });
  };

  const handleCreateUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || creating) return;
    if (newModules.length === 0) {
      onError(isMs ? 'Pilih sekurang-kurangnya 1 modul (A–G).' : 'Select at least 1 module (A–G).');
      return;
    }
    setCreating(true);
    try {
      const parentId = newTier === 'subsidiary' ? 'default' : newParentId || 'default';
      await createBusinessWorkspace(newName.trim(), newBlueprint, {
        tier: newTier,
        parentWorkspaceId: parentId,
        allowedModules: ALL_MODULE_CODES.filter((m) => newModules.includes(m)),
      });
      setNewName('');
      onNotify(
        isMs
          ? `Unit "${newName.trim()}" berjaya ditambah ke struktur kumpulan.`
          : `Added "${newName.trim()}" to your group structure.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to create unit.');
    } finally {
      setCreating(false);
    }
  };

  const industryLinkGroups = useMemo(() => {
    const map = new Map<PortalIndustryGroupId, { groupId: PortalIndustryGroupId; label: string; count: number }>();
    entries.forEach(([wsId, st]) => {
      if (wsId === 'default') return;
      const gId = getPortalIndustryGroupId(st.industryId);
      const cur = map.get(gId);
      if (cur) {
        cur.count += 1;
      } else {
        map.set(gId, {
          groupId: gId,
          label: getPortalIndustryGroupLabel(gId, isMs),
          count: 1,
        });
      }
    });
    return Array.from(map.values());
  }, [entries, isMs]);

  const handleCopyUnitLink = (wsId: string) => {
    const url = `${window.location.origin}/?unit=${encodeURIComponent(wsId)}`;
    void navigator.clipboard.writeText(url);
    setCopiedUnitId(wsId);
    setTimeout(() => setCopiedUnitId(null), 1800);
    onNotify(
      isMs
        ? 'Pautan khas kedai/unit disalin. Staf hanya perlu masukkan ID Staf & kata laluan.'
        : 'Copied direct store portal link. Staff only enter their Staff ID & PIN.'
    );
  };

  const handleCopyGeneralPortalLink = () => {
    const url = `${window.location.origin}/?portal=1`;
    void navigator.clipboard.writeText(url);
    setCopiedUnitId('__general__');
    setTimeout(() => setCopiedUnitId(null), 1800);
    onNotify(
      isMs
        ? 'Pautan Portal Staf Umum disalin. Staf pilih Industri → Divisyen/Kedai → ID Staf & Kata Laluan.'
        : 'Copied General Staff Portal link (Industry → Division/Store → Staff ID & PIN).'
    );
  };

  const handleCopyIndustryLink = (scopeKey: string, label: string) => {
    const url = `${window.location.origin}/?industry=${encodeURIComponent(scopeKey)}`;
    void navigator.clipboard.writeText(url);
    setCopiedUnitId(`ind:${scopeKey}`);
    setTimeout(() => setCopiedUnitId(null), 1800);
    onNotify(
      isMs
        ? `Pautan Portal Industri (${label}) disalin. Staf hanya pilih Divisyen/Kedai & log masuk ID Staf.`
        : `Copied Industry Portal link (${label}). Staff only pick Division/Store & sign in.`
    );
  };

  const renderUnitRow = (wsId: string, st: BusinessOSState, isChildDivision = false) => {
    const todayUnitSales = st.sales
      .filter((s) => s.createdAt.slice(0, 10) === today)
      .reduce((sum, s) => sum + s.totalAmount, 0);
    const pendingUnit = st.tasks.filter((t) => t.status !== 'Diluluskan & Selesai').length;
    const mods = st.allowedModules || ALL_MODULE_CODES;
    const isActive = activeWorkspaceId === wsId;

    return (
      <div
        key={wsId}
        className={`rounded-2xl border p-3.5 sm:p-5 min-w-0 overflow-hidden transition-all ${
          isChildDivision
            ? 'ml-3 sm:ml-8 bg-[#FAF9FC] dark:bg-[#14141C] border-[#E8E5F1] dark:border-[#262634]'
            : 'bg-white dark:bg-[#191923] border-[#E8E5F1] dark:border-[#262634]'
        } ${isActive ? 'ring-2 ring-[#5B52EC]/35 border-[#5B52EC]/50 shadow-sm' : 'hover:border-[#D5CFF0] dark:hover:border-[#36364C]'}`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 sm:gap-4 min-w-0">
          <div className="space-y-2 min-w-0 flex-1">
            {/* Tier + Trash top row */}
            <div className="flex items-start justify-between gap-2 min-w-0">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] sm:text-xs text-[#6B6A7A] dark:text-[#A4A3B5]">
                  <span className="font-semibold text-[#5B52EC] dark:text-[#A5A0FF]">
                    {st.tier === 'hq'
                      ? isMs
                        ? 'Pejabat Utama (HQ)'
                        : 'Group HQ'
                      : st.tier === 'division'
                      ? isMs
                        ? 'Divisyen'
                        : 'Division'
                      : isMs
                      ? 'Bisnes Bawahan'
                      : 'Subsidiary'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[10px] sm:text-[11px] text-[#6B6A7A] dark:text-[#A4A3B5]">
                    {mods.join(' · ')}
                  </span>
                </div>
                <div className="font-display text-[15px] sm:text-lg font-bold leading-snug text-[#1D1C24] dark:text-[#F4F3F8] break-words">
                  {st.businessName}
                </div>
                <div className="text-[11px] sm:text-xs text-[#6B6A7A] dark:text-[#A4A3B5] leading-snug break-words">
                  {st.industrySubtitle}
                </div>
              </div>

              {wsId !== 'default' && isAdminEffective && (
                <button
                  type="button"
                  onClick={() => void deleteBusinessWorkspace(wsId)}
                  aria-label="Delete business unit"
                  className="inline-flex items-center justify-center rounded-xl border border-[#E8E5F1] dark:border-[#262634] p-2 text-[#6B6A7A] hover:text-rose-600 hover:border-rose-300 dark:hover:border-rose-800 h-9 w-9 shrink-0 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Clean 3-column micro-KPI summary strip (zero horizontal clipping) */}
            <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#EAE7F2] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-2.5 py-2 sm:inline-flex sm:items-center sm:gap-5 sm:px-3.5">
              <div className="min-w-0">
                <div className="text-[10px] text-[#6B6A7A] dark:text-[#A4A3B5] truncate">
                  {isMs ? 'Kutipan' : 'Today'}
                </div>
                <div className="font-mono text-xs font-semibold tabular-nums text-[#1D1C24] dark:text-[#F4F3F8] whitespace-nowrap">
                  {currency} {todayUnitSales.toFixed(2)}
                </div>
              </div>
              <div className="min-w-0 border-l border-[#EAE7F2] dark:border-[#262634] pl-2 sm:border-l-0 sm:pl-0">
                <div className="text-[10px] text-[#6B6A7A] dark:text-[#A4A3B5] truncate">
                  {isMs ? 'Kelulusan' : 'Approvals'}
                </div>
                <div className="font-mono text-xs font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                  {pendingUnit}
                </div>
              </div>
              <div className="min-w-0 border-l border-[#EAE7F2] dark:border-[#262634] pl-2 sm:border-l-0 sm:pl-0">
                <div className="text-[10px] text-[#6B6A7A] dark:text-[#A4A3B5] truncate">
                  {isMs ? 'Staf' : 'Staff'}
                </div>
                <div className="font-mono text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {st.staff.filter((m) => m.clockedIn).length}/{st.staff.length}
                </div>
              </div>
            </div>
          </div>

          {/* Crisp mobile 2-col primary actions + full-width portal link */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap lg:flex-nowrap lg:items-center gap-2 lg:shrink-0">
            <button
              type="button"
              onClick={() => void onOpenUnitWorkspace(wsId, false)}
              className="inline-flex items-center justify-center rounded-xl bg-[#5B52EC] hover:bg-[#4940D6] text-white px-3 sm:px-4 py-2 text-xs font-semibold min-h-[40px] whitespace-nowrap shadow-sm transition-colors"
            >
              {isMs ? 'Buka Mod Bos' : 'Boss View'}
            </button>
            <button
              type="button"
              onClick={() => void onOpenUnitWorkspace(wsId, true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] hover:border-[#5B52EC]/40 hover:bg-[#EFEDFF]/50 dark:hover:bg-[#5B52EC]/10 px-3 sm:px-3.5 py-2 text-xs font-medium text-[#1D1C24] dark:text-[#F4F3F8] min-h-[40px] whitespace-nowrap transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0 text-[#5B52EC] dark:text-[#A5A0FF]" />
              <span>{isMs ? 'Portal Staf' : 'Staff Portal'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleCopyUnitLink(wsId)}
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-white dark:bg-[#191923] hover:border-[#5B52EC]/40 px-3 sm:px-3.5 py-2 text-xs font-medium text-[#4E4D5D] dark:text-[#C5C4D4] min-h-[38px] sm:min-h-[40px] whitespace-nowrap transition-colors"
            >
              {copiedUnitId === wsId ? (
                <Check className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5 shrink-0 text-[#6B6A7A] dark:text-[#A4A3B5]" />
              )}
              <span>{isMs ? 'Salin Pautan Portal' : 'Copy Portal Link'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-6 min-w-0">
      {/* Consolidated Group Summary for Boss */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 min-w-0">
        <div className="boutique-card rounded-2xl p-3.5 sm:p-5 min-w-0 overflow-hidden">
          <div className="text-[11px] sm:text-xs font-medium leading-snug text-[#6B6A7A] dark:text-[#A4A3B5]">
            {isMs ? 'Kutipan Semua Bisnes' : 'Total Group Sales'}
          </div>
          <div className="font-display text-lg sm:text-2xl font-bold leading-tight tabular-nums whitespace-nowrap text-[#1D1C24] dark:text-[#F4F3F8] mt-1.5">
            {currency} {groupMetrics.todayRevenue.toFixed(2)}
          </div>
          <div className="text-[10px] sm:text-[11px] font-mono tabular-nums text-[#6B6A7A] dark:text-[#A4A3B5] mt-1 truncate">
            {isMs ? 'Terkumpul' : 'Total'}: {currency} {groupMetrics.totalSalesAll.toFixed(2)}
          </div>
        </div>

        <div className="boutique-card rounded-2xl p-3.5 sm:p-5 min-w-0 overflow-hidden">
          <div className="text-[11px] sm:text-xs font-medium leading-snug text-[#6B6A7A] dark:text-[#A4A3B5]">
            {isMs ? 'Kelulusan & Transfer' : 'Pending Approvals'}
          </div>
          <div className="font-display text-lg sm:text-2xl font-bold leading-tight tabular-nums text-amber-600 dark:text-amber-400 mt-1.5">
            {groupMetrics.pendingApprovals}
          </div>
          <div className="text-[10px] sm:text-[11px] text-[#6B6A7A] dark:text-[#A4A3B5] mt-1 leading-snug">
            {isMs ? `${groupMetrics.unitCount} unit & divisyen` : `${groupMetrics.unitCount} units & divisions`}
          </div>
        </div>

        <div className="boutique-card rounded-2xl p-3.5 sm:p-5 min-w-0 overflow-hidden">
          <div className="text-[11px] sm:text-xs font-medium leading-snug text-[#6B6A7A] dark:text-[#A4A3B5]">
            {isMs ? 'Amaran Stok Rendah' : 'Low Stock Alerts'}
          </div>
          <div className="font-display text-lg sm:text-2xl font-bold leading-tight tabular-nums text-rose-600 dark:text-rose-400 mt-1.5">
            {groupMetrics.lowStockCount}
          </div>
          <div className="text-[10px] sm:text-[11px] text-[#6B6A7A] dark:text-[#A4A3B5] mt-1 leading-snug">
            {isMs ? 'Bawah paras minimum' : 'Below min threshold'}
          </div>
        </div>

        <div className="boutique-card rounded-2xl p-3.5 sm:p-5 min-w-0 overflow-hidden">
          <div className="text-[11px] sm:text-xs font-medium leading-snug text-[#6B6A7A] dark:text-[#A4A3B5]">
            {isMs ? 'Kehadiran Staf' : 'Staff On Duty'}
          </div>
          <div className="font-display text-lg sm:text-2xl font-bold leading-tight tabular-nums text-emerald-600 dark:text-emerald-400 mt-1.5 whitespace-nowrap">
            {groupMetrics.clockedInStaff} / {groupMetrics.totalStaff}
          </div>
          <div className="text-[10px] sm:text-[11px] text-[#6B6A7A] dark:text-[#A4A3B5] mt-1 leading-snug">
            {isMs ? 'Staf aktif hari ini' : 'Active team today'}
          </div>
        </div>
      </div>

      {/* Group Hierarchy Tree */}
      <div className="boutique-card rounded-2xl sm:rounded-3xl p-4 sm:p-6 space-y-4 sm:space-y-5 min-w-0 overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#EFEDFF] dark:bg-[#5B52EC]/15 flex items-center justify-center shrink-0">
              <FolderTree className="w-5 h-5 text-[#5B52EC] dark:text-[#A5A0FF]" />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                {isMs
                  ? 'Struktur Kumpulan — Pejabat Utama, Bisnes Bawahan & Divisyen'
                  : 'Organization Tree — Group HQ, Subsidiaries & Divisions'}
              </h2>
              <p className="text-xs text-[#6B6A7A] dark:text-[#A4A3B5] mt-0.5 leading-relaxed">
                {isMs
                  ? 'Bos nampak semua syarikat, fungsi AI & divisyen di sini. Kongsi pautan Portal Umum, Pautan Industri, atau Pautan Kedai kepada staf supaya mereka hanya log masuk ke skop tugas masing-masing tanpa melihat Studio/Skuad AI.'
                  : 'Owner manages all companies, AI tools & divisions here. Share General, Industry, or Store links so staff only sign into their assigned workspace.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyGeneralPortalLink}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 hover:bg-amber-100/80 dark:hover:bg-amber-950/50 text-amber-800 dark:text-amber-300 px-3.5 py-2 text-xs font-semibold min-h-[40px] text-center transition-colors"
          >
            {copiedUnitId === '__general__' ? (
              <Check className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
            ) : (
              <Copy className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{isMs ? 'Salin Link Portal Umum (?portal=1)' : 'Copy General Portal Link'}</span>
          </button>
        </div>

        {/* Quick Industry Portal Links */}
        {industryLinkGroups.length > 0 && (
          <div className="rounded-2xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] p-4 space-y-2.5">
            <div className="text-xs font-semibold text-[#4E4D5D] dark:text-[#C5C4D4]">
              {isMs
                ? 'Pautan Khas Mengikut Industri (Staf terus pilih Divisyen/Kedai → Log Masuk):'
                : 'Industry-Scoped Portal Links (Staff skip Industry picker → pick Division/Store & Sign In):'}
            </div>
            <div className="flex flex-wrap gap-2 min-w-0">
              {industryLinkGroups.map((grp) => (
                <button
                  key={grp.groupId}
                  type="button"
                  onClick={() => handleCopyIndustryLink(grp.groupId, grp.label)}
                  className="inline-flex items-center gap-1.5 max-w-full rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-white dark:bg-[#191923] hover:border-[#5B52EC]/50 hover:bg-[#EFEDFF]/50 dark:hover:bg-[#5B52EC]/10 px-3 py-2 text-xs font-medium text-[#1D1C24] dark:text-[#F4F3F8] min-h-[38px] text-left transition-colors"
                >
                  {copiedUnitId === `ind:${grp.groupId}` ? (
                    <Check className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 shrink-0 text-[#5B52EC] dark:text-[#A5A0FF]" />
                  )}
                  <span className="truncate">{grp.label} ({grp.count})</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-3">
          {hqEntry && renderUnitRow(hqEntry[0], hqEntry[1], false)}

          {topSubsidiaries.map(([subId, subState]) => {
            const children = childDivisionsByParent[subId] || [];
            return (
              <div key={subId} className="space-y-2.5">
                {renderUnitRow(subId, subState, false)}
                {children.map(([divId, divState]) => renderUnitRow(divId, divState, true))}
              </div>
            );
          })}
        </div>
      </div>

      {/* Granular A-G Access Matrix */}
      <div className="boutique-card rounded-2xl sm:rounded-3xl p-4 sm:p-6 space-y-4 sm:space-y-5 min-w-0 overflow-hidden">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
              {isMs
                ? 'Kawalan Akses Modul Mengikut Bisnes / Divisyen (A–G)'
                : 'Per-Unit & Division Module Permission Matrix (A–G)'}
            </h2>
            <p className="text-xs text-[#6B6A7A] dark:text-[#A4A3B5] mt-0.5 leading-relaxed">
              {isMs
                ? 'Tentukan fungsi apa yang setiap unit atau divisyen boleh nampak dan akses (contoh: Kereta nampak A,B,C,D,F; Gudang nampak A,B,C,D,G).'
                : 'Control exactly which functions each subsidiary or division can see and use (e.g. A,B,D,F vs A,B,C,G).'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px] text-[#4E4D5D] dark:text-[#C5C4D4] bg-[#FAF9FC] dark:bg-[#121218] border border-[#E8E5F1] dark:border-[#262634] rounded-2xl p-3.5">
          {OPS_MODULE_META.map((m) => (
            <div key={m.code} className="truncate" title={isMs ? m.descMs : m.descEn}>
              <span className="font-mono font-bold text-[#1D1C24] dark:text-[#F4F3F8]">{isMs ? m.shortMs : m.shortEn}</span>
            </div>
          ))}
        </div>

        <div className="overflow-x-auto max-w-full -mx-1 px-1">
          <table className="w-full min-w-[520px] text-xs text-left">
            <thead>
              <tr className="border-b border-[#E8E5F1] dark:border-[#262634] text-[#6B6A7A] dark:text-[#A4A3B5]">
                <th className="py-2.5 pr-3 font-medium whitespace-nowrap">{isMs ? 'Bisnes / Divisyen' : 'Business Unit'}</th>
                {ALL_MODULE_CODES.map((code) => (
                  <th key={code} className="py-2.5 px-2 text-center font-mono font-bold">
                    {code}
                  </th>
                ))}
                <th className="py-2.5 pl-2 text-center font-medium">{isMs ? 'Gaji (F)' : 'Payroll'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E5F1] dark:divide-[#262634]">
              {entries.map(([wsId, st]) => {
                const mods = st.allowedModules || ALL_MODULE_CODES;
                const isChild = st.tier === 'division' && st.parentWorkspaceId && st.parentWorkspaceId !== 'default';
                return (
                  <tr key={wsId} className="hover:bg-[#FAF9FC]/70 dark:hover:bg-[#121218]/40 transition-colors">
                    <td className="py-3 pr-3 font-medium text-[#1D1C24] dark:text-[#F4F3F8]">
                      <span className={isChild ? 'pl-4 text-[#6B6A7A] dark:text-[#A4A3B5]' : 'font-semibold'}>
                        {isChild ? `↳ ${st.businessName}` : st.businessName}
                      </span>
                    </td>
                    {ALL_MODULE_CODES.map((code) => {
                      const checked = mods.includes(code);
                      return (
                        <td key={code} className="py-3 px-2 text-center">
                          <input
                            type="checkbox"
                            aria-label={`${st.businessName} module ${code}`}
                            checked={checked}
                            onChange={() => void handleToggleModule(wsId, st, code)}
                            className="h-4 w-4 accent-[#5B52EC] rounded cursor-pointer"
                          />
                        </td>
                      );
                    })}
                    <td className="py-3 pl-2 text-center">
                      <input
                        type="checkbox"
                        aria-label={`${st.businessName} payroll visibility`}
                        checked={st.allowPayrollInHr ?? true}
                        onChange={() => void handleTogglePayrollFlag(wsId, st)}
                        className="h-4 w-4 accent-emerald-600 rounded cursor-pointer"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Group-Wide Standard Policy Rollout (Applies to ALL Industries & Divisions) */}
      <div className="boutique-card rounded-2xl sm:rounded-3xl p-4 sm:p-6 space-y-4 sm:space-y-5 min-w-0 overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#EFEDFF] dark:bg-[#5B52EC]/15 flex items-center justify-center shrink-0">
              <RefreshCw className="w-5 h-5 text-[#5B52EC] dark:text-[#A5A0FF]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                {isMs
                  ? 'Seragamkan Polisi Operasi ke Semua Industri & Divisyen'
                  : 'Standardize Operational Policies Across All Industries & Divisions'}
              </h2>
              <p className="text-xs text-[#6B6A7A] dark:text-[#A4A3B5] mt-0.5 leading-relaxed">
                {isMs
                  ? 'Terapkan peraturan seragam (Rehat Jumaat, had tuntutan klinik RM50/bln · RM250/thn luar KWSP/PERKESO/EIS, komisen 0%/aktif, diskaun staf & WhatsApp Business) ke semua unit tanpa memadam rekod jualan atau katalog sedia ada.'
                  : 'Push standard rules (Friday break, RM50/RM250 medical benefit outside statutory EPF/SOCSO/EIS, commission mode, staff discount & WhatsApp Business) across every division safely.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={applyingPolicies || !isAdminEffective}
            onClick={() => void handleApplyPoliciesToAllUnits()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#5B52EC] hover:bg-[#4940D6] disabled:opacity-50 text-white px-4 py-2 text-xs font-semibold min-h-[40px] shadow-sm transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${applyingPolicies ? 'animate-spin' : ''}`} />
            <span>
              {applyingPolicies
                ? '...'
                : isMs
                ? `Terapkan ke Semua ${entries.length} Unit`
                : `Apply to All ${entries.length} Units`}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
          <label className="space-y-1.5">
            <span className="font-medium text-[#6B6A7A] dark:text-[#A4A3B5]">{isMs ? 'Mula Rehat Jumaat' : 'Friday Break Start'}</span>
            <input
              type="time"
              value={policyBreakStart}
              onChange={(e) => setPolicyBreakStart(e.target.value)}
              className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 font-mono min-h-[40px]"
            />
          </label>
          <label className="space-y-1.5">
            <span className="font-medium text-[#6B6A7A] dark:text-[#A4A3B5]">{isMs ? 'Tamat Rehat Jumaat' : 'Friday Break End'}</span>
            <input
              type="time"
              value={policyBreakEnd}
              onChange={(e) => setPolicyBreakEnd(e.target.value)}
              className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 font-mono min-h-[40px]"
            />
          </label>
          <label className="space-y-1.5">
            <span className="font-medium text-[#6B6A7A] dark:text-[#A4A3B5]">{isMs ? 'Syif Petang Jumaat' : 'Friday PM Shift'}</span>
            <select
              value={policyFridayShift}
              onChange={(e) => setPolicyFridayShift(e.target.value)}
              className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 font-mono min-h-[40px]"
            >
              <option value="13:00">13:00 (1:00 PM)</option>
              <option value="12:00">12:00 (12:00 PM)</option>
            </select>
          </label>
          <label className="space-y-1.5">
            <span className="font-medium text-[#6B6A7A] dark:text-[#A4A3B5]">{isMs ? 'Diskaun Staf (%)' : 'Staff Discount (%)'}</span>
            <input
              type="number"
              min="0"
              max="100"
              value={policyStaffDiscountPct}
              onChange={(e) => setPolicyStaffDiscountPct(e.target.value)}
              className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 font-mono min-h-[40px]"
            />
          </label>
          <label className="space-y-1.5">
            <span className="font-medium text-[#6B6A7A] dark:text-[#A4A3B5]">{isMs ? 'WhatsApp Business' : 'WhatsApp Business'}</span>
            <input
              type="text"
              value={policyWhatsappPhone}
              onChange={(e) => setPolicyWhatsappPhone(e.target.value)}
              placeholder="60123456789"
              className="w-full rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2 font-mono min-h-[40px]"
            />
          </label>
          <div className="space-y-2 flex flex-col justify-center">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={policyBlockCashier}
                onChange={(e) => setPolicyBlockCashier(e.target.checked)}
                className="h-4 w-4 accent-[#5B52EC] rounded"
              />
              <span>{isMs ? 'Sekat Juruwang Jumaat' : 'Block Cashier Break'}</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={policyCommissionEnabled}
                onChange={(e) => setPolicyCommissionEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#5B52EC] rounded"
              />
              <span>{isMs ? 'Aktifkan Komisen (50/50)' : 'Enable Commissions'}</span>
            </label>
          </div>
        </div>
      </div>

      {/* Add New Subsidiary or Division */}
      <div className="boutique-card rounded-2xl sm:rounded-3xl p-4 sm:p-6 space-y-4 sm:space-y-5 min-w-0 overflow-hidden">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#EFEDFF] dark:bg-[#5B52EC]/15 flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5 text-[#5B52EC] dark:text-[#A5A0FF]" />
          </div>
          <h2 className="font-display text-base sm:text-lg font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
            {isMs ? 'Tambah Bisnes Bawahan atau Divisyen Baru' : 'Add New Subsidiary or Division'}
          </h2>
        </div>

        <form onSubmit={(e) => void handleCreateUnit(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={isMs ? 'Nama bisnes / divisyen baru...' : 'New subsidiary / division name...'}
              className="rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-3.5 py-2.5 text-xs min-h-[42px]"
            />
            <select
              value={newTier}
              onChange={(e) => setNewTier(e.target.value as OpsOrgTier)}
              className="rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2.5 text-xs min-h-[42px]"
            >
              <option value="subsidiary">{isMs ? 'Bisnes Bawahan (Subsidiary)' : 'Subsidiary Company'}</option>
              <option value="division">{isMs ? 'Divisyen Di Bawah Syarikat' : 'Division under Subsidiary'}</option>
            </select>
            {newTier === 'division' ? (
              <select
                value={newParentId}
                onChange={(e) => setNewParentId(e.target.value)}
                className="rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2.5 text-xs min-h-[42px]"
              >
                {entries
                  .filter(([, st]) => st.tier !== 'division')
                  .map(([id, st]) => (
                    <option key={id} value={id}>
                      {isMs ? 'Induk' : 'Parent'}: {st.businessName}
                    </option>
                  ))}
              </select>
            ) : (
              <div className="rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-3.5 py-2.5 text-xs flex items-center text-[#6B6A7A] dark:text-[#A4A3B5] min-h-[42px]">
                {isMs ? 'Terus di bawah Pejabat Utama (HQ)' : 'Reports directly to Group HQ'}
              </div>
            )}
            <select
              value={newBlueprint}
              onChange={(e) => setNewBlueprint(e.target.value as IndustryBlueprintId)}
              className="rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-2.5 text-xs min-h-[42px]"
            >
              {INDUSTRY_BLUEPRINT_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="text-[#6B6A7A] dark:text-[#A4A3B5] font-medium">
                {isMs ? 'Modul Dibenarkan:' : 'Allowed Modules:'}
              </span>
              {ALL_MODULE_CODES.map((code) => (
                <label key={code} className="inline-flex items-center gap-1.5 cursor-pointer font-mono font-semibold">
                  <input
                    type="checkbox"
                    checked={newModules.includes(code)}
                    onChange={() =>
                      setNewModules((prev) =>
                        prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
                      )
                    }
                    className="h-4 w-4 accent-[#5B52EC] rounded"
                  />
                  <span>{code}</span>
                </label>
              ))}
            </div>

            <button
              type="submit"
              disabled={creating || !newName.trim()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#5B52EC] hover:bg-[#4940D6] disabled:opacity-50 text-white px-4 py-2 text-xs font-semibold min-h-[42px] shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{isMs ? 'Cipta Bisnes / Divisyen' : 'Create Unit'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
