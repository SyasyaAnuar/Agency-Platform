import React, { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  ExternalLink,
  FolderTree,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useAgency } from '../../context/AgencyContext';
import {
  ALL_MODULE_CODES,
  INDUSTRY_BLUEPRINT_OPTIONS,
  OPS_MODULE_META,
} from '../../data/businessBlueprints';
import {
  BusinessOSState,
  IndustryBlueprintId,
  OpsModuleCode,
  OpsOrgTier,
} from '../../types/agency';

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
      totalStaff += st.staff.length;
      clockedInStaff += st.staff.filter((m) => m.clockedIn).length;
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

  const handleCopyUnitLink = (wsId: string) => {
    const url = `${window.location.origin}/?unit=${encodeURIComponent(wsId)}`;
    void navigator.clipboard.writeText(url);
    setCopiedUnitId(wsId);
    setTimeout(() => setCopiedUnitId(null), 1800);
    onNotify(
      isMs
        ? 'Pautan portal unit/industri disalin. Staf pilih divisyen & wajib log masuk ID + PIN peribadi.'
        : 'Copied portal app link. Staff select division & sign in with their own Staff ID + PIN.'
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
        className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 transition-colors ${
          isChildDivision ? 'sm:ml-8 bg-slate-50/60 dark:bg-slate-950/60' : ''
        } ${isActive ? 'ring-1 ring-blue-600/60' : ''}`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-blue-600 dark:text-blue-400">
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
              <span>{st.industrySubtitle}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">
                {isMs ? 'Modul Aktif' : 'Modules'}: {mods.join(' · ')}
              </span>
            </div>

            <div className="font-display text-base font-bold text-slate-900 dark:text-slate-100 truncate">
              {st.businessName}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
              <span>
                {isMs ? 'Kutipan Hari Ini' : 'Today'}: {currency} {todayUnitSales.toFixed(2)}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {isMs ? 'Kelulusan' : 'Approvals'}: {pendingUnit}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {isMs ? 'Staf' : 'Staff'}: {st.staff.filter((m) => m.clockedIn).length}/{st.staff.length}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void onOpenUnitWorkspace(wsId, false)}
              className="rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white px-3.5 py-2 text-xs font-semibold min-h-[38px] whitespace-nowrap"
            >
              {isMs ? 'Buka Mod Bos' : 'Open Boss View'}
            </button>
            <button
              type="button"
              onClick={() => void onOpenUnitWorkspace(wsId, true)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3 py-2 text-xs font-medium min-h-[38px] whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{isMs ? 'Portal Staf (Log Masuk)' : 'Staff Portal Login'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleCopyUnitLink(wsId)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3 py-2 text-xs font-medium min-h-[38px] whitespace-nowrap"
            >
              {copiedUnitId === wsId ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{isMs ? 'Pautan Portal' : 'Portal Link'}</span>
            </button>
            {wsId !== 'default' && isAdminEffective && (
              <button
                type="button"
                onClick={() => void deleteBusinessWorkspace(wsId)}
                aria-label="Delete business unit"
                className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 p-2 text-slate-400 hover:text-red-600 min-h-[38px] min-w-[38px]"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Consolidated Group Summary for Boss */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {isMs ? 'Kutipan Semua Bisnes (Hari Ini)' : 'Total Group Sales (Today)'}
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {currency} {groupMetrics.todayRevenue.toFixed(2)}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-1">
            {isMs ? 'Jumlah Terkumpul' : 'Cumulative'}: {currency} {groupMetrics.totalSalesAll.toFixed(2)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {isMs ? 'Kelulusan & Transfer Kumpulan' : 'Group Pending Approvals'}
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">
            {groupMetrics.pendingApprovals}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {isMs ? `Merentasi ${groupMetrics.unitCount} unit & divisyen` : `Across ${groupMetrics.unitCount} units & divisions`}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {isMs ? 'Amaran Stok Rendah Kumpulan' : 'Group Low Stock Alerts'}
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-red-600 dark:text-red-400 mt-1">
            {groupMetrics.lowStockCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {isMs ? 'Item di bawah paras minimum' : 'Items below min threshold'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {isMs ? 'Kehadiran Manusia (HQ + Unit)' : 'Staff On Duty (HQ + Units)'}
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
            {groupMetrics.clockedInStaff} / {groupMetrics.totalStaff}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {isMs ? 'Admin manusia + operasi bersama AI' : 'Human staff + AI side-by-side'}
          </div>
        </div>
      </div>

      {/* Group Hierarchy Tree */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <FolderTree className="w-4 h-4 text-blue-600" />
              <span>
                {isMs
                  ? 'Struktur Kumpulan — Pejabat Utama, Bisnes Bawahan & Divisyen'
                  : 'Organization Tree — Group HQ, Subsidiaries & Divisions'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isMs
                ? 'Bos nampak semua syarikat dan divisyen di sini. Klik "Buka App Unit" atau kongsi "Pautan App" supaya setiap unit hanya guna app & modul masing-masing.'
                : 'View all subsidiaries and divisions together. Open any unit or copy its direct app link so each team operates inside its own scoped app.'}
            </p>
          </div>
        </div>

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
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>
              {isMs
                ? 'Kawalan Akses Modul Mengikut Bisnes / Divisyen (A–G)'
                : 'Per-Unit & Division Module Permission Matrix (A–G)'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isMs
              ? 'Tentukan fungsi apa yang setiap unit atau divisyen boleh nampak dan akses (contoh: Kereta nampak A,B,C,D,F; Gudang nampak A,B,C,D,G).'
              : 'Control exactly which functions each subsidiary or division can see and use (e.g. A,B,D,F vs A,B,C,G).'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
          {OPS_MODULE_META.map((m) => (
            <div key={m.code} className="truncate" title={isMs ? m.descMs : m.descEn}>
              <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{isMs ? m.shortMs : m.shortEn}</span>
            </div>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 pr-3 font-medium">{isMs ? 'Bisnes / Divisyen' : 'Business Unit'}</th>
                {ALL_MODULE_CODES.map((code) => (
                  <th key={code} className="py-2 px-2 text-center font-mono font-bold">
                    {code}
                  </th>
                ))}
                <th className="py-2 pl-2 text-center font-medium">{isMs ? 'Gaji (F)' : 'Payroll'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {entries.map(([wsId, st]) => {
                const mods = st.allowedModules || ALL_MODULE_CODES;
                const isChild = st.tier === 'division' && st.parentWorkspaceId && st.parentWorkspaceId !== 'default';
                return (
                  <tr key={wsId}>
                    <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100">
                      <span className={isChild ? 'pl-4 text-slate-700 dark:text-slate-300' : 'font-semibold'}>
                        {isChild ? `↳ ${st.businessName}` : st.businessName}
                      </span>
                    </td>
                    {ALL_MODULE_CODES.map((code) => {
                      const checked = mods.includes(code);
                      return (
                        <td key={code} className="py-2.5 px-2 text-center">
                          <input
                            type="checkbox"
                            aria-label={`${st.businessName} module ${code}`}
                            checked={checked}
                            onChange={() => void handleToggleModule(wsId, st, code)}
                            className="h-4 w-4 accent-blue-600 rounded cursor-pointer"
                          />
                        </td>
                      );
                    })}
                    <td className="py-2.5 pl-2 text-center">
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

      {/* Add New Subsidiary or Division */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Building2 className="w-4 h-4 text-blue-600" />
          <span>
            {isMs ? 'Tambah Bisnes Bawahan atau Divisyen Baru' : 'Add New Subsidiary or Division'}
          </span>
        </h2>

        <form onSubmit={(e) => void handleCreateUnit(e)} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={isMs ? 'Nama bisnes / divisyen baru...' : 'New subsidiary / division name...'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
            />
            <select
              value={newTier}
              onChange={(e) => setNewTier(e.target.value as OpsOrgTier)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[40px]"
            >
              <option value="subsidiary">{isMs ? 'Bisnes Bawahan (Subsidiary)' : 'Subsidiary Company'}</option>
              <option value="division">{isMs ? 'Divisyen Di Bawah Syarikat' : 'Division under Subsidiary'}</option>
            </select>
            {newTier === 'division' ? (
              <select
                value={newParentId}
                onChange={(e) => setNewParentId(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[40px]"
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
              <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs flex items-center text-slate-500 min-h-[40px]">
                {isMs ? 'Terus di bawah Pejabat Utama (HQ)' : 'Reports directly to Group HQ'}
              </div>
            )}
            <select
              value={newBlueprint}
              onChange={(e) => setNewBlueprint(e.target.value as IndustryBlueprintId)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[40px]"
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
              <span className="text-slate-500 font-medium">
                {isMs ? 'Modul Dibenarkan:' : 'Allowed Modules:'}
              </span>
              {ALL_MODULE_CODES.map((code) => (
                <label key={code} className="inline-flex items-center gap-1 cursor-pointer font-mono font-semibold">
                  <input
                    type="checkbox"
                    checked={newModules.includes(code)}
                    onChange={() =>
                      setNewModules((prev) =>
                        prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
                      )
                    }
                    className="h-4 w-4 accent-blue-600 rounded"
                  />
                  <span>{code}</span>
                </label>
              ))}
            </div>

            <button
              type="submit"
              disabled={creating || !newName.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-4 py-2 text-xs font-semibold min-h-[40px] whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{isMs ? 'Cipta Bisnes / Divisyen' : 'Create Unit'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
