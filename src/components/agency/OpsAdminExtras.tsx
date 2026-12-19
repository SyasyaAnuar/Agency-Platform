import React, { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  Cloud,
  Download,
  FileSpreadsheet,
  Globe,
  History,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { useAgency } from '../../context/AgencyContext';
import {
  DEFAULT_FRIDAY_BREAK,
  DEFAULT_PUBLIC_SITE,
  INDUSTRY_BLUEPRINT_OPTIONS,
} from '../../data/businessBlueprints';
import {
  AppLanguage,
  BusinessOSState,
  IndustryBlueprintId,
  OpsSupplierBill,
} from '../../types/agency';
import { syncPublicSiteConfig } from '../../utils/aiClient';

interface OpsAdminExtrasProps {
  businessOS: BusinessOSState;
  language: AppLanguage;
  currency: string;
  today: string;
  onUpdateState: (patch: Partial<BusinessOSState>, toast?: string) => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
  onQueueBillToOwner: (bill: OpsSupplierBill) => Promise<void>;
}

export const OpsAdminExtras: React.FC<OpsAdminExtrasProps> = ({
  businessOS,
  language,
  currency,
  today,
  onUpdateState,
  onNotify,
  onError,
  onQueueBillToOwner,
}) => {
  const {
    user,
    getAuthIdToken,
    workspaces,
    activeWorkspaceId,
    switchBusinessWorkspace,
    createBusinessWorkspace,
    importBusinessWorkspace,
    sharedOrg,
    sharedMembers,
    sharedEvents,
    createSharedOrg,
    inviteSharedOrgEmail,
    removeSharedOrgEmail,
    updateSharedOrgMemberRole,
  } = useAgency();

  const isMs = language === 'ms';
  const bills = businessOS.supplierBills || [];
  const logs = businessOS.auditLogs || [];
  const fridayCfg = businessOS.fridayBreak || DEFAULT_FRIDAY_BREAK;
  const publicCfg = businessOS.publicSite || { ...DEFAULT_PUBLIC_SITE, siteName: businessOS.businessName };

  // Supplier Bill Form
  const [billSupplier, setBillSupplier] = useState('');
  const [billNo, setBillNo] = useState('');
  const [billDue, setBillDue] = useState(today);
  const [billAmount, setBillAmount] = useState('');

  // New Workspace / Client Setup
  const [newWsName, setNewWsName] = useState('');
  const [newWsBlueprint, setNewWsBlueprint] = useState<IndustryBlueprintId>('neutral-hq');
  const [creatingWs, setCreatingWs] = useState(false);

  // Team Cloud Org & Invite Email
  const [orgNameInput, setOrgNameInput] = useState(businessOS.businessName || 'Pasukan Syarikat');
  const [inviteEmailInput, setInviteEmailInput] = useState('');
  const [syncingSite, setSyncingSite] = useState(false);
  const [confirmCleanupStep, setConfirmCleanupStep] = useState(false);
  const [undoingAuditId, setUndoingAuditId] = useState<string | null>(null);

  // P&L Computation
  const pnl = useMemo(() => {
    const revenue = businessOS.sales.reduce((s, r) => s + r.totalAmount, 0);
    const expensesTotal = businessOS.expenses.reduce((s, e) => s + e.amount, 0);
    const unpaidBillsTotal = bills
      .filter((b) => b.status !== 'Paid')
      .reduce((s, b) => s + b.amount, 0);
    const receivablesCredit = (businessOS.customers || []).reduce((s, c) => s + c.creditBalance, 0);
    const netProfit = revenue - expensesTotal;
    return { revenue, expensesTotal, unpaidBillsTotal, receivablesCredit, netProfit };
  }, [bills, businessOS.customers, businessOS.expenses, businessOS.sales]);

  const handleAddBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!billSupplier.trim() || !billAmount) return;
    const item: OpsSupplierBill = {
      id: `bill-${Date.now()}`,
      supplierName: billSupplier.trim(),
      billNo: billNo.trim() || `SUP-${Date.now().toString().slice(-4)}`,
      dueDate: billDue || today,
      amount: Number(billAmount) || 0,
      category: 'Supplies',
      status: 'Unpaid',
    };
    setBillSupplier('');
    setBillNo('');
    setBillAmount('');
    await onUpdateState(
      { supplierBills: [item, ...bills] },
      isMs ? 'Bil pembekal direkodkan.' : 'Supplier bill recorded.'
    );
  };

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWsName.trim() || creatingWs) return;
    setCreatingWs(true);
    try {
      await createBusinessWorkspace(newWsName.trim(), newWsBlueprint);
      setNewWsName('');
      onNotify(
        isMs
          ? `Ruang kerja perniagaan "${newWsName.trim()}" berjaya dicipta & diaktifkan.`
          : `Workspace "${newWsName.trim()}" created & activated.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to create workspace.');
    } finally {
      setCreatingWs(false);
    }
  };

  const handleExportWorkspaceJson = () => {
    const json = JSON.stringify(businessOS, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${businessOS.businessName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-sandaran-${today}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportWorkspaceJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const txt = await file.text();
      const parsed = JSON.parse(txt) as Partial<BusinessOSState>;
      await importBusinessWorkspace(parsed, true);
      onNotify(isMs ? 'Blueprint JSON diimport sebagai ruang kerja baru.' : 'Blueprint JSON imported as a new workspace.');
    } catch {
      onError(isMs ? 'Fail JSON tidak sah.' : 'Invalid blueprint JSON file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSyncPublicWebsite = async () => {
    setSyncingSite(true);
    try {
      const token = await getAuthIdToken();
      if (!token) {
        onError(isMs ? 'Sila log masuk Google dahulu untuk menyegerakkan Laman Web.' : 'Please sign in with Google first.');
        return;
      }
      const tickets = [
        ...(businessOS.washKeys || []).map((k) => ({
          ticketNo: k.keyTagNo,
          plateOrRef: k.plateNo,
          serviceRequested: k.serviceName,
          stage: k.stage,
          updatedAt: new Date(k.startedAtMs).toISOString(),
        })),
        ...(businessOS.jobs || []).map((j) => ({
          ticketNo: j.ticketNo,
          plateOrRef: j.referenceCode,
          serviceRequested: j.serviceTitle,
          stage: j.stage,
          updatedAt: j.scheduledAt,
        })),
      ];
      await syncPublicSiteConfig(token, {
        config: publicCfg,
        tickets,
      });
      onNotify(
        isMs
          ? 'Konfigurasi & status tiket langsung disegerakkan ke Laman Web Pelanggan (?site=1).'
          : 'Website config & live ticket statuses synced.'
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Gagal menyegerakkan Laman Web.');
    } finally {
      setSyncingSite(false);
    }
  };

  const handleBackupAndClearTestData = async () => {
    handleExportWorkspaceJson();
    await onUpdateState(
      {
        sales: [],
        expenses: [],
        washKeys: [],
        jobs: [],
        tasks: [],
        cashCloses: [],
        medicalClaims: [],
        pettyCashVouchers: [],
        inspections: [],
      },
      isMs
        ? 'Sandaran JSON dimuat turun & rekod ujian dibersihkan (katalog, staf dan tetapan kekal selamat).'
        : 'JSON backup downloaded & sample test records cleared safely.'
    );
    setConfirmCleanupStep(false);
  };

  return (
    <div className="space-y-6">
      {/* Multi-Staff Cloud Sync + Friday Break + Public Website Settings */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Cloud className="w-4 h-4 text-blue-600" />
              <span>
                {isMs
                  ? 'Penyegerakan Awan Berbilang Staf, Rehat Jumaat & Laman Web Pelanggan'
                  : 'Multi-Staff Cloud Sync, Friday Break & Customer Website Controls'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isMs
                ? 'Kongsi rekod masa nyata antara juruwang, tukang cuci, En Asri dan pemilik merentasi telefon & PC tanpa bertindih bil.'
                : 'Share live transactions and receipt sequences across cashiers, crew, and owner devices.'}
            </p>
          </div>
          <button
            type="button"
            disabled={syncingSite}
            onClick={() => void handleSyncPublicWebsite()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-3.5 py-2 text-xs font-semibold min-h-[38px]"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{syncingSite ? '...' : isMs ? 'Sync Laman Web (?site=1)' : 'Sync Website'}</span>
          </button>
        </div>

        {/* Shared Team Organization */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-blue-600" />
              <span>
                {sharedOrg
                  ? isMs
                    ? `Pasukan Awan Aktif: ${sharedOrg.name} (${sharedOrg.role})`
                    : `Active Cloud Team: ${sharedOrg.name}`
                  : isMs
                  ? 'Pasukan Awan Berbilang Staf Belum Diaktifkan'
                  : 'Shared Multi-Staff Team Not Enabled Yet'}
              </span>
            </span>
            {!user && (
              <span className="text-amber-600 font-medium">
                {isMs ? 'Log masuk Google di bar atas untuk aktifkan awan.' : 'Sign in with Google above first.'}
              </span>
            )}
          </div>

          {user && !sharedOrg && (
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={orgNameInput}
                onChange={(e) => setOrgNameInput(e.target.value)}
                placeholder={isMs ? 'Nama Syarikat / Pasukan...' : 'Organization Name...'}
                className="flex-1 min-w-[200px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs min-h-[38px]"
              />
              <button
                type="button"
                onClick={() =>
                  void createSharedOrg(orgNameInput).then((res) => {
                    if (res) {
                      onNotify(
                        isMs
                          ? `Pasukan Awan "${res.name}" diaktifkan! Staf boleh dijemput guna e-mel Google.`
                          : `Shared Team "${res.name}" activated.`
                      );
                    }
                  })
                }
                className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-semibold min-h-[38px]"
              >
                {isMs ? 'Aktifkan Sync Pasukan' : 'Enable Team Sync'}
              </button>
            </div>
          )}

          {sharedOrg && (
            <div className="space-y-3">
              {(() => {
                const canManageAccounts = Boolean(
                  user && (sharedOrg.role === 'owner' || sharedOrg.role === 'admin' || sharedOrg.ownerUid === user.uid)
                );
                const isOwnerUser = Boolean(user && sharedOrg.ownerUid === user.uid);
                return (
                  <>
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
                      {sharedOrg.memberEmails.map((em) => {
                        const matchedMember = sharedMembers.find(
                          (m) => m.email.toLowerCase() === em.toLowerCase()
                        );
                        const isOwnerRow =
                          matchedMember?.uid === sharedOrg.ownerUid ||
                          matchedMember?.role === 'owner';
                        const rowRole = isOwnerRow ? 'owner' : matchedMember?.role || 'staff';
                        const canDeleteRow =
                          canManageAccounts &&
                          !isOwnerRow &&
                          (isOwnerUser || rowRole === 'staff');
                        return (
                          <div
                            key={em}
                            className="px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {em}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {rowRole === 'owner'
                                  ? isMs
                                    ? 'Pemilik Utama (Owner)'
                                    : 'Owner'
                                  : rowRole === 'admin'
                                  ? 'Admin Dilantik'
                                  : isMs
                                  ? 'Staf Operasi'
                                  : 'Staff'}
                                {' · '}
                                {matchedMember
                                  ? matchedMember.displayName
                                  : isMs
                                  ? 'Menunggu log masuk Google pertama'
                                  : 'Pending first Google sign-in'}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              {isOwnerUser && matchedMember && !isOwnerRow && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void updateSharedOrgMemberRole(
                                      matchedMember.uid,
                                      matchedMember.role === 'admin' ? 'staff' : 'admin'
                                    )
                                      .then(() =>
                                        onNotify(
                                          isMs
                                            ? `Peranan ${em} ditukar ke ${
                                                matchedMember.role === 'admin' ? 'Staf' : 'Admin'
                                              }.`
                                            : `Updated ${em} role.`
                                        )
                                      )
                                      .catch((err) =>
                                        onError(err instanceof Error ? err.message : 'Gagal kemas kini peranan.')
                                      )
                                  }
                                  className="rounded border border-blue-600 text-blue-600 dark:text-blue-400 px-2.5 py-1 text-[11px] font-semibold"
                                >
                                  {matchedMember.role === 'admin'
                                    ? isMs
                                      ? 'Turun ke Staf'
                                      : 'Set Staff'
                                    : isMs
                                    ? 'Lantik Admin'
                                    : 'Make Admin'}
                                </button>
                              )}
                              {canDeleteRow && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void removeSharedOrgEmail(em, matchedMember?.uid)
                                      .then(() =>
                                        onNotify(
                                          isMs
                                            ? `Akses e-mel ${em} dipadam serta-merta. Semua rekod jualan, resit & tuntutan lama kekal 100% selamat.`
                                            : `Removed ${em}. All historical data remains intact.`
                                        )
                                      )
                                      .catch((err) =>
                                        onError(err instanceof Error ? err.message : 'Gagal memadam akaun.')
                                      )
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-red-300 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 px-2.5 py-1 text-[11px] font-semibold"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>{isMs ? 'Berhenti / Padam Akses' : 'Remove Access'}</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {canManageAccounts ? (
                      <div className="space-y-2">
                        <div className="flex flex-wrap gap-2">
                          <input
                            type="email"
                            value={inviteEmailInput}
                            onChange={(e) => setInviteEmailInput(e.target.value)}
                            placeholder={
                              isMs
                                ? 'Daftar e-mel Google staf baru (cth: kasir1.bisnes@gmail.com)'
                                : 'Register staff Google email'
                            }
                            className="flex-1 min-w-[220px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs min-h-[38px]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!inviteEmailInput.trim().includes('@')) return;
                              const em = inviteEmailInput.trim();
                              setInviteEmailInput('');
                              void inviteSharedOrgEmail(em)
                                .then(() =>
                                  onNotify(
                                    isMs
                                      ? `E-mel ${em} didaftarkan. Hanya Pemilik/Admin boleh padam akaun ini jika staf berhenti.`
                                      : `Registered ${em}.`
                                  )
                                )
                                .catch((err) =>
                                  onError(err instanceof Error ? err.message : 'Gagal mendaftar e-mel.')
                                );
                            }}
                            className="rounded-lg bg-slate-900 dark:bg-blue-600 text-white px-3.5 py-2 text-xs font-semibold min-h-[38px]"
                          >
                            {isMs ? '+ Daftar E-mel Staf' : '+ Register Email'}
                          </button>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {isMs
                            ? 'Hanya Pemilik atau Admin sahaja boleh mendaftar & memadam e-mel staf. Jika staf berhenti, padam akses e-mel mereka di sini — semua rekod jualan, resit, tuntutan & log audit tidak akan hilang.'
                            : 'Only Owner or designated Admin can register or remove staff emails. Removing a resigned staff revokes app login immediately without deleting historical business data.'}
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/20 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
                        {isMs
                          ? 'Kawalan Akaun Dikunci: Hanya Pemilik atau Admin dilantik sahaja dibenarkan mendaftar dan memadam akaun e-mel staf.'
                          : 'Restricted: Only Owner or designated Admin may register or remove staff emails.'}
                      </div>
                    )}
                  </>
                );
              })()}

              {sharedEvents.length > 0 && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1 max-h-36 overflow-y-auto">
                  <div className="font-semibold text-slate-700 dark:text-slate-300">
                    {isMs ? 'Suapan Langsung Berbilang Peranti:' : 'Live Multi-Device Sync Feed:'}
                  </div>
                  {sharedEvents.slice(0, 8).map((ev) => (
                    <div key={ev.id} className="flex items-center justify-between gap-2 text-[11px] font-mono">
                      <span className="truncate">
                        [{ev.refNo}] {ev.summary} · {ev.createdByName}
                      </span>
                      <span className="shrink-0 text-emerald-600">
                        {currency} {ev.amount.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Friday Break + Commission Budget + Safe Test Cleanup */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3">
            <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-600" />
              <span>{isMs ? 'Jadual Operasi & Rehat Jumaat (~82 jam/minggu)' : 'Operating Hours & Friday Break'}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-slate-500">{isMs ? 'Mula Rehat Jumaat' : 'Break Start'}</span>
                <input
                  type="time"
                  value={fridayCfg.startTime}
                  onChange={(e) =>
                    void onUpdateState({ fridayBreak: { ...fridayCfg, startTime: e.target.value } })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">{isMs ? 'Tamat Rehat Jumaat' : 'Break End'}</span>
                <input
                  type="time"
                  value={fridayCfg.endTime}
                  onChange={(e) =>
                    void onUpdateState({ fridayBreak: { ...fridayCfg, endTime: e.target.value } })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono"
                />
              </label>
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={fridayCfg.blockCashierCheckout}
                onChange={(e) =>
                  void onUpdateState({
                    fridayBreak: { ...fridayCfg, blockCashierCheckout: e.target.checked },
                  })
                }
              />
              <span>
                {isMs
                  ? 'Sekat Juruwang simpan bil waktu rehat Jumaat (Admin boleh override)'
                  : 'Block Cashier checkout during Friday break (Admin override allowed)'}
              </span>
            </label>
            <div className="flex items-center justify-between gap-2 pt-1">
              <span>{isMs ? 'Syif Petang Jumaat bermula:' : 'Friday Afternoon Shift:'}</span>
              <select
                value={fridayCfg.fridayAfternoonShiftStart}
                onChange={(e) =>
                  void onUpdateState({
                    fridayBreak: { ...fridayCfg, fridayAfternoonShiftStart: e.target.value },
                  })
                }
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 font-mono"
              >
                <option value="13:00">13:00 (1:00 PM)</option>
                <option value="12:00">12:00 (12:00 PM)</option>
              </select>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3">
            <div className="font-bold text-slate-900 dark:text-slate-100">
              {isMs ? 'Dasar Komisen, Diskaun Staf & Pembersihan Data Ujian' : 'Commission Policy & Safe Test Cleanup'}
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={businessOS.commissionEnabled ?? false}
                onChange={(e) =>
                  void onUpdateState(
                    { commissionEnabled: e.target.checked },
                    e.target.checked ? 'Komisen staf diaktifkan (50/50).' : 'Komisen dimatikan (0% jimat bajet).'
                  )
                }
              />
              <span>
                {isMs
                  ? 'Aktifkan Komisen Kru Cuci (nyahaktif = 0% untuk kurangkan bajet gaji)'
                  : 'Enable Wash Crew Commissions (uncheck for 0%)'}
              </span>
            </label>

            <div className="flex items-center justify-between gap-2">
              <span>{isMs ? 'Diskaun Staf Kaunter (%):' : 'Staff Discount (%):'}</span>
              <input
                type="number"
                value={businessOS.staffDiscountPct ?? 10}
                onChange={(e) =>
                  void onUpdateState({ staffDiscountPct: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })
                }
                className="w-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 font-mono text-right"
              />
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              {!confirmCleanupStep ? (
                <button
                  type="button"
                  onClick={() => setConfirmCleanupStep(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 text-red-700 dark:text-red-300 px-3 py-1.5 text-xs font-semibold hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isMs ? 'Bersihkan Data Ujian (Sandaran Dulu)' : 'Clear Test Data (Backup First)'}</span>
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleBackupAndClearTestData()}
                    className="rounded-lg bg-red-600 text-white px-3 py-1.5 text-xs font-semibold"
                  >
                    {isMs ? 'Muat Turun Sandaran & Padam Data Ujian' : 'Download Backup & Clear'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmCleanupStep(false)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  >
                    {isMs ? 'Batal' : 'Cancel'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Profit & Loss (P&L) & Accounts Overview */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-blue-600" />
            <span>{isMs ? 'Penyata Untung Rugi (P&L) & Akaun' : 'Profit & Loss (P&L) & Ledger Summary'}</span>
          </h2>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono tabular-nums">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5">
            <div className="text-xs font-sans text-slate-500">{isMs ? 'Jumlah Hasil Jualan' : 'Total Revenue'}</div>
            <div className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1">
              {currency} {pnl.revenue.toFixed(2)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5">
            <div className="text-xs font-sans text-slate-500">{isMs ? 'Jumlah Belanja' : 'Total Expenses'}</div>
            <div className="text-lg font-bold text-red-600 dark:text-red-400 mt-1">
              {currency} {pnl.expensesTotal.toFixed(2)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5">
            <div className="text-xs font-sans text-slate-500">{isMs ? 'Untung Bersih' : 'Net Profit'}</div>
            <div className={`text-lg font-bold mt-1 ${pnl.netProfit >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
              {currency} {pnl.netProfit.toFixed(2)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5">
            <div className="text-xs font-sans text-slate-500">{isMs ? 'Bil Pembekal / Kredit AR' : 'AP Bills / AR Credit'}</div>
            <div className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-1">
              AP: {currency} {pnl.unpaidBillsTotal.toFixed(2)}
            </div>
            <div className="text-xs text-slate-500">
              AR: {currency} {pnl.receivablesCredit.toFixed(2)}
            </div>
          </div>
        </div>
      </div>

      {/* Supplier Bills (Accounts Payable) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
          {isMs ? 'Bil Pembekal & Tarikh Akhir Bayaran (AP)' : 'Supplier Bills & Due Dates (Accounts Payable)'}
        </h2>
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {bills.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">{isMs ? 'Tiada bil pembekal tertunggak.' : 'No supplier bills.'}</p>
          ) : (
            bills.map((b) => (
              <div key={b.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                    {b.supplierName} · {b.billNo}
                  </div>
                  <div className="text-slate-500 font-mono tabular-nums">
                    {isMs ? 'Tarikh akhir' : 'Due'}: {b.dueDate} · {currency} {b.amount.toFixed(2)} · {b.status}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {b.status === 'Unpaid' && (
                    <button
                      type="button"
                      onClick={() => void onQueueBillToOwner(b)}
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-600 text-blue-600 dark:text-blue-400 px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{isMs ? 'Hantar Transfer ke Owner' : 'Queue Transfer to Owner'}</span>
                    </button>
                  )}
                  {b.status !== 'Paid' && (
                    <button
                      type="button"
                      onClick={() =>
                        void onUpdateState(
                          {
                            supplierBills: bills.map((x) => (x.id === b.id ? { ...x, status: 'Paid' } : x)),
                          },
                          `${b.billNo} Paid.`
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{isMs ? 'Tanda Bayar' : 'Mark Paid'}</span>
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        <form onSubmit={(e) => void handleAddBill(e)} className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
          <input
            type="text"
            value={billSupplier}
            onChange={(e) => setBillSupplier(e.target.value)}
            placeholder={isMs ? 'Nama pembekal' : 'Supplier name'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
          />
          <input
            type="text"
            value={billNo}
            onChange={(e) => setBillNo(e.target.value)}
            placeholder={isMs ? 'No. Invois' : 'Invoice No'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
          />
          <input
            type="date"
            value={billDue}
            onChange={(e) => setBillDue(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs font-mono min-h-[38px]"
          />
          <input
            type="number"
            step="0.01"
            value={billAmount}
            onChange={(e) => setBillAmount(e.target.value)}
            placeholder={`${isMs ? 'Jumlah' : 'Amount'} (${currency})`}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs font-mono min-h-[38px]"
          />
          <button
            type="submit"
            className="rounded-lg bg-slate-900 dark:bg-blue-600 text-white px-3 py-2 text-xs font-semibold min-h-[38px] whitespace-nowrap"
          >
            {isMs ? '+ Bil Pembekal' : '+ Supplier Bill'}
          </button>
        </form>
      </div>

      {/* Multi-Business / Branch / Client Packaging Switcher */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-blue-600" />
              <span>{isMs ? 'Pengurus Cawangan & Profil Klien (Multi-Bisnes)' : 'Multi-Business, Branch & Client Workspace Switcher'}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isMs
                ? 'Asingkan rekod bisnes anda daripada cawangan lain atau profil demo/templat untuk pelanggan tanpa menjejaskan data asal anda.'
                : 'Keep your own business separate from additional branches or client blueprint demos, and export/import portable JSON setups.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportWorkspaceJson}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium min-h-[36px] whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isMs ? 'Eksport Blueprint JSON' : 'Export JSON'}</span>
            </button>
            <label className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium min-h-[36px] whitespace-nowrap cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>{isMs ? 'Import JSON' : 'Import JSON'}</span>
              <input type="file" accept=".json,application/json" onChange={(e) => void handleImportWorkspaceJson(e)} className="hidden" />
            </label>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {workspaces.map((w) => {
            const active = w.id === activeWorkspaceId;
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => void switchBusinessWorkspace(w.id)}
                className={`rounded-lg border px-3.5 py-2 text-xs font-medium text-left transition-colors ${
                  active
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div>{w.businessName}</div>
                <div className="text-[11px] opacity-75">{w.id === 'default' ? (isMs ? 'Bisnes Utama' : 'Primary') : w.industryId}</div>
              </button>
            );
          })}
        </div>

        <form onSubmit={(e) => void handleCreateWorkspace(e)} className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
          <input
            type="text"
            value={newWsName}
            onChange={(e) => setNewWsName(e.target.value)}
            placeholder={isMs ? 'Nama cawangan / bisnes baru...' : 'New branch / client business name...'}
            className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[38px]"
          />
          <select
            value={newWsBlueprint}
            onChange={(e) => setNewWsBlueprint(e.target.value as IndustryBlueprintId)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
          >
            {INDUSTRY_BLUEPRINT_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={creatingWs || !newWsName.trim()}
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-3 py-2 text-xs font-semibold min-h-[38px] whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isMs ? 'Cipta Ruang Kerja' : 'Create Workspace'}</span>
          </button>
        </form>
      </div>

      {/* Audit Log */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <History className="w-4 h-4 text-slate-500" />
            <span>{isMs ? 'Log Audit Aktiviti Penting & Undur AI' : 'System & AI Audit Trail with Undo'}</span>
          </h3>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {isMs ? 'Tindakan AI boleh diundur satu klik' : 'AI updates support one-click undo'}
          </span>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-64 overflow-y-auto text-xs">
          {logs.length === 0 ? (
            <div className="py-2 text-slate-500">{isMs ? 'Tiada log lagi.' : 'No audit entries yet.'}</div>
          ) : (
            logs.slice(0, 25).map((entry) => {
              const canUndo = Boolean(entry.undoPatch && !entry.undoneAt);
              return (
                <div key={entry.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {entry.isAiAction && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#5B52EC] dark:text-[#9D96FF]">
                          <Sparkles className="w-3 h-3" />
                          AI
                        </span>
                      )}
                      <span className="font-semibold text-slate-900 dark:text-slate-100">{entry.action}</span>
                      {entry.undoneAt && (
                        <span className="text-[10px] font-medium text-amber-600 dark:text-amber-400">
                          · {isMs ? 'Dibatalkan' : 'Undone'}
                        </span>
                      )}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 leading-relaxed">{entry.detail}</div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="font-mono text-[11px] text-slate-400">
                      {entry.actor} · {new Date(entry.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    {canUndo && (
                      <button
                        type="button"
                        disabled={undoingAuditId === entry.id}
                        onClick={async () => {
                          if (!entry.undoPatch) return;
                          setUndoingAuditId(entry.id);
                          try {
                            const nowIso = new Date().toISOString();
                            const safePatch = { ...entry.undoPatch };
                            delete safePatch.auditLogs;
                            const updatedLogs = logs.map((l) =>
                              l.id === entry.id ? { ...l, undoneAt: nowIso } : l
                            );
                            await onUpdateState(
                              {
                                ...safePatch,
                                auditLogs: [
                                  {
                                    id: `aud-undo-${Date.now()}`,
                                    at: nowIso,
                                    actor: user?.email || 'Bos / Admin',
                                    action: isMs ? 'Undur Tindakan AI' : 'Undo AI Action',
                                    detail: `${isMs ? 'Dibatalkan' : 'Reverted'}: ${entry.action}`,
                                  },
                                  ...updatedLogs,
                                ].slice(0, 60),
                              },
                              isMs ? `Tindakan "${entry.action}" berjaya diundur.` : `Reverted "${entry.action}".`
                            );
                          } finally {
                            setUndoingAuditId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#F7F5FC] dark:bg-[#1E1E29] hover:border-[#5B52EC]/50 text-[#5B52EC] dark:text-[#9D96FF] px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{undoingAuditId === entry.id ? '...' : isMs ? 'Undur' : 'Undo'}</span>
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
