import React, { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  History,
  Plus,
  Send,
  Upload,
} from 'lucide-react';
import { useAgency } from '../../context/AgencyContext';
import { INDUSTRY_BLUEPRINT_OPTIONS } from '../../data/businessBlueprints';
import {
  AppLanguage,
  BusinessOSState,
  IndustryBlueprintId,
  OpsSupplierBill,
} from '../../types/agency';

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
    workspaces,
    activeWorkspaceId,
    switchBusinessWorkspace,
    createBusinessWorkspace,
    importBusinessWorkspace,
  } = useAgency();

  const isMs = language === 'ms';
  const bills = businessOS.supplierBills || [];
  const logs = businessOS.auditLogs || [];

  // Supplier Bill Form
  const [billSupplier, setBillSupplier] = useState('');
  const [billNo, setBillNo] = useState('');
  const [billDue, setBillDue] = useState(today);
  const [billAmount, setBillAmount] = useState('');

  // New Workspace / Client Setup
  const [newWsName, setNewWsName] = useState('');
  const [newWsBlueprint, setNewWsBlueprint] = useState<IndustryBlueprintId>('neutral-hq');
  const [creatingWs, setCreatingWs] = useState(false);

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
    a.download = `${businessOS.businessName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-blueprint.json`;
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

  return (
    <div className="space-y-6">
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
        <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <History className="w-4 h-4 text-slate-500" />
          <span>{isMs ? 'Log Audit Aktiviti Penting' : 'System & Financial Audit Trail'}</span>
        </h3>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-48 overflow-y-auto text-xs">
          {logs.length === 0 ? (
            <div className="py-2 text-slate-500">{isMs ? 'Tiada log lagi.' : 'No audit entries yet.'}</div>
          ) : (
            logs.slice(0, 20).map((entry) => (
              <div key={entry.id} className="py-2 flex items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{entry.action}</span>
                  <span className="text-slate-500"> · {entry.detail}</span>
                </div>
                <span className="font-mono text-[11px] text-slate-400 shrink-0">
                  {entry.actor} · {new Date(entry.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
