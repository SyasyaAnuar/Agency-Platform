import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Download, PiggyBank, Plus, Trash2, Wallet } from 'lucide-react';
import {
  AppLanguage,
  BusinessOSState,
  OpsMoneyAccount,
  OpsPocketEntryType,
  OpsPocketLedgerEntry,
} from '../../types/agency';
import { DEFAULT_MONEY_ACCOUNTS } from '../../utils/opsEngineHelpers';

interface OpsFinancePocketBookProps {
  businessOS: BusinessOSState;
  language: AppLanguage;
  currency: string;
  today: string;
  onUpdateState: (patch: Partial<BusinessOSState>, toast?: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

function getIsoWeekKey(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr.slice(0, 7);
  const target = new Date(d.valueOf());
  const dayNr = (d.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNr + 3);
  const firstThursday = target.valueOf();
  target.setMonth(0, 1);
  if (target.getDay() !== 4) {
    target.setMonth(0, 1 + ((4 - target.getDay() + 7) % 7));
  }
  const weekNo = 1 + Math.ceil((firstThursday - target.valueOf()) / 604800000);
  return `${target.getFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export const OpsFinancePocketBook: React.FC<OpsFinancePocketBookProps> = ({
  businessOS,
  language,
  currency,
  today,
  onUpdateState,
  onNotify,
}) => {
  const isMs = language === 'ms';
  const accounts: OpsMoneyAccount[] = useMemo(
    () => (businessOS.moneyAccounts && businessOS.moneyAccounts.length > 0 ? businessOS.moneyAccounts : DEFAULT_MONEY_ACCOUNTS),
    [businessOS.moneyAccounts]
  );
  const entries: OpsPocketLedgerEntry[] = useMemo(
    () => businessOS.pocketLedger || [],
    [businessOS.pocketLedger]
  );

  const [viewPeriod, setViewPeriod] = useState<'weekly' | 'monthly'>('monthly');
  const [entryDate, setEntryDate] = useState(today);
  const [entryType, setEntryType] = useState<OpsPocketEntryType>('Pendapatan');
  const [accountId, setAccountId] = useState(accounts[0]?.id || 'acc-cash');
  const [toAccountId, setToAccountId] = useState(accounts[1]?.id || 'acc-bank');
  const [needOrWant, setNeedOrWant] = useState<'Keperluan' | 'Kehendak' | '-'>('Keperluan');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');

  // Compute live account balances: opening + POS sales (mapped by payment method) - unit expenses + pocket entries
  const accountBalances = useMemo(() => {
    const map = new Map<string, number>();
    accounts.forEach((a) => map.set(a.id, Number(a.openingBalance) || 0));

    // Map live POS sales to default Cash / Bank / E-Wallet buckets so Buku Wang Saku reflects counter reality
    businessOS.sales
      .filter((s) => !s.voided)
      .forEach((s) => {
        const targetId =
          s.paymentMethod === 'Cash'
            ? 'acc-cash'
            : s.paymentMethod === 'QR / DuitNow'
            ? 'acc-ewallet'
            : 'acc-bank';
        if (map.has(targetId)) {
          map.set(targetId, (map.get(targetId) || 0) + (s.totalAmount || 0));
        }
      });

    businessOS.expenses.forEach((ex) => {
      if (map.has('acc-bank')) {
        map.set('acc-bank', (map.get('acc-bank') || 0) - (ex.amount || 0));
      }
    });

    entries.forEach((en) => {
      const amt = Number(en.amount) || 0;
      if (en.entryType === 'Pendapatan') {
        map.set(en.accountId, (map.get(en.accountId) || 0) + amt);
      } else if (en.entryType === 'Perbelanjaan') {
        map.set(en.accountId, (map.get(en.accountId) || 0) - amt);
      } else if (en.entryType === 'Simpanan' || en.entryType === 'Pindah Akaun') {
        map.set(en.accountId, (map.get(en.accountId) || 0) - amt);
        if (en.toAccountId) {
          map.set(en.toAccountId, (map.get(en.toAccountId) || 0) + amt);
        }
      }
    });

    return accounts.map((a) => ({
      ...a,
      balance: Math.round((map.get(a.id) || 0) * 100) / 100,
    }));
  }, [accounts, businessOS.expenses, businessOS.sales, entries]);

  // Period breakdown (Weekly or Monthly)
  const periodSummary = useMemo(() => {
    const currentKey = viewPeriod === 'weekly' ? getIsoWeekKey(today) : today.slice(0, 7);
    const inPeriodEntries = entries.filter((e) =>
      (viewPeriod === 'weekly' ? getIsoWeekKey(e.date) : e.date.slice(0, 7)) === currentKey
    );
    const salesInPeriod = businessOS.sales
      .filter((s) => !s.voided)
      .filter((s) => {
        const d = s.createdAt.slice(0, 10);
        return (viewPeriod === 'weekly' ? getIsoWeekKey(d) : d.slice(0, 7)) === currentKey;
      })
      .reduce((sum, s) => sum + s.totalAmount, 0);

    const expensesInPeriod = businessOS.expenses
      .filter((ex) => (viewPeriod === 'weekly' ? getIsoWeekKey(ex.date) : ex.date.slice(0, 7)) === currentKey)
      .reduce((sum, ex) => sum + ex.amount, 0);

    const extraIncome = inPeriodEntries
      .filter((e) => e.entryType === 'Pendapatan')
      .reduce((sum, e) => sum + e.amount, 0);
    const extraExpense = inPeriodEntries
      .filter((e) => e.entryType === 'Perbelanjaan')
      .reduce((sum, e) => sum + e.amount, 0);
    const savingsTotal = inPeriodEntries
      .filter((e) => e.entryType === 'Simpanan')
      .reduce((sum, e) => sum + e.amount, 0);

    return {
      periodLabel: currentKey,
      totalIncome: Math.round((salesInPeriod + extraIncome) * 100) / 100,
      totalExpense: Math.round((expensesInPeriod + extraExpense) * 100) / 100,
      totalSavings: Math.round(savingsTotal * 100) / 100,
    };
  }, [businessOS.expenses, businessOS.sales, entries, today, viewPeriod]);

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmt = Math.max(0, Number(amount) || 0);
    if (!description.trim() || numericAmt <= 0) return;

    const newItem: OpsPocketLedgerEntry = {
      id: `pkt-${Date.now()}`,
      date: entryDate || today,
      accountId,
      toAccountId:
        entryType === 'Simpanan' || entryType === 'Pindah Akaun' ? toAccountId : undefined,
      entryType,
      needOrWant: entryType === 'Perbelanjaan' ? needOrWant : '-',
      description: description.trim(),
      amount: numericAmt,
      note: note.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    const nextEntries = [newItem, ...entries];
    const prevSnapshot = { pocketLedger: entries, moneyAccounts: accounts };

    setDescription('');
    setAmount('');
    setNote('');

    await onUpdateState(
      {
        moneyAccounts: accounts,
        pocketLedger: nextEntries,
        auditLogs: [
          {
            id: `aud-pkt-${Date.now()}`,
            at: new Date().toISOString(),
            actor: 'Admin / Owner',
            action: `Buku Wang Saku (${entryType})`,
            detail: `${newItem.description} · ${currency} ${numericAmt.toFixed(2)}`,
            undoPatch: prevSnapshot,
          },
          ...(businessOS.auditLogs || []).slice(0, 59),
        ],
      },
      isMs
        ? `Rekod Buku Wang Saku (${entryType} ${currency} ${numericAmt.toFixed(2)}) disimpan.`
        : `Pocket ledger entry (${currency} ${numericAmt.toFixed(2)}) saved.`
    );
  };

  const handleExportPocketCsv = () => {
    const header = ['Tarikh', 'Jenis', 'AkaunDari', 'AkaunKe', 'KeperluanKehendak', 'Butiran', 'JumlahRM', 'Nota'];
    const acctName = (id?: string) => accounts.find((a) => a.id === id)?.name || id || '';
    const rows = entries.map((r) => [
      r.date,
      r.entryType,
      `"${acctName(r.accountId).replace(/"/g, '""')}"`,
      `"${acctName(r.toAccountId).replace(/"/g, '""')}"`,
      r.needOrWant || '-',
      `"${r.description.replace(/"/g, '""')}"`,
      r.amount.toFixed(2),
      `"${(r.note || '').replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `buku-wang-saku-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(isMs ? 'CSV Buku Wang Saku dimuat turun untuk akauntan.' : 'Pocket Ledger CSV exported.');
  };

  return (
    <div className="boutique-card rounded-3xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E8E5F1] dark:border-[#262634] pb-4">
        <div>
          <h2 className="font-display text-base sm:text-lg font-bold text-[#1D1C24] dark:text-[#F4F3F8] flex items-center gap-2">
            <Wallet className="w-4 h-4 text-[#5B52EC]" />
            <span>
              {isMs
                ? 'Buku Wang Saku & Tabung Simpanan (Bank · E-Wallet · Tunai)'
                : 'Pocket Cashbook & Savings Accounts (Bank · E-Wallet · Cash)'}
            </span>
          </h2>
          <p className="text-xs text-[#6B6A7A] dark:text-[#A4A3B5] mt-0.5">
            {isMs
              ? 'Jejak baki tunai laci, bank, e-wallet QR serta pindahan ke tabung simpanan dalam paparan mingguan dan bulanan.'
              : 'Track cash drawer, bank, e-wallet balances, account transfers, and savings reserves weekly or monthly.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#FAF9FC] dark:bg-[#121218] border border-[#E8E5F1] dark:border-[#262634]">
            <button
              type="button"
              onClick={() => setViewPeriod('weekly')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                viewPeriod === 'weekly'
                  ? 'bg-[#5B52EC] text-white'
                  : 'text-[#6B6A7A] hover:text-[#1D1C24] dark:hover:text-white'
              }`}
            >
              {isMs ? 'Mingguan' : 'Weekly'}
            </button>
            <button
              type="button"
              onClick={() => setViewPeriod('monthly')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                viewPeriod === 'monthly'
                  ? 'bg-[#5B52EC] text-white'
                  : 'text-[#6B6A7A] hover:text-[#1D1C24] dark:hover:text-white'
              }`}
            >
              {isMs ? 'Bulanan' : 'Monthly'}
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportPocketCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8E5F1] dark:border-[#262634] px-3 py-1.5 text-xs font-semibold min-h-[36px]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isMs ? 'CSV Akauntan' : 'Export CSV'}</span>
          </button>
        </div>
      </div>

      {/* Period Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] p-3.5">
          <div className="text-[11px] text-[#6B6A7A]">
            {viewPeriod === 'weekly' ? 'Tempoh Minggu' : 'Tempoh Bulan'} ({periodSummary.periodLabel})
          </div>
          <div className="text-sm font-bold text-[#1D1C24] dark:text-[#F4F3F8] mt-1 font-mono tabular-nums">
            {isMs ? 'Aliran Aktif' : 'Active Period'}
          </div>
        </div>
        <div className="rounded-2xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] p-3.5">
          <div className="text-[11px] text-[#6B6A7A]">{isMs ? 'Jumlah Pendapatan' : 'Total Income'}</div>
          <div className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-1 font-mono tabular-nums">
            +{currency} {periodSummary.totalIncome.toFixed(2)}
          </div>
        </div>
        <div className="rounded-2xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] p-3.5">
          <div className="text-[11px] text-[#6B6A7A]">{isMs ? 'Jumlah Perbelanjaan' : 'Total Expenses'}</div>
          <div className="text-base font-bold text-rose-600 dark:text-rose-400 mt-1 font-mono tabular-nums">
            -{currency} {periodSummary.totalExpense.toFixed(2)}
          </div>
        </div>
        <div className="rounded-2xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] p-3.5">
          <div className="text-[11px] text-[#6B6A7A]">{isMs ? 'Disimpan ke Tabung' : 'Saved to Reserves'}</div>
          <div className="text-base font-bold text-[#5B52EC] dark:text-[#A5A0FF] mt-1 font-mono tabular-nums">
            {currency} {periodSummary.totalSavings.toFixed(2)}
          </div>
        </div>
      </div>

      {/* Live Balances per Account */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {accountBalances.map((acc) => (
          <div
            key={acc.id}
            className="rounded-2xl border border-[#E8E5F1] dark:border-[#262634] bg-white dark:bg-[#1A1A23] p-3.5 flex items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#1D1C24] dark:text-[#F4F3F8] truncate">
                {acc.name}
              </div>
              <div className="text-[11px] text-[#6B6A7A] capitalize">{acc.type}</div>
            </div>
            <div
              className={`text-sm font-bold font-mono tabular-nums shrink-0 ${
                acc.balance >= 0 ? 'text-[#1D1C24] dark:text-[#F4F3F8]' : 'text-rose-600'
              }`}
            >
              {currency} {acc.balance.toFixed(2)}
            </div>
          </div>
        ))}
      </div>

      {/* Quick Entry Form */}
      <form
        onSubmit={(e) => void handleAddEntry(e)}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2 pt-3 border-t border-[#E8E5F1] dark:border-[#262634]"
      >
        <input
          type="date"
          value={entryDate}
          onChange={(e) => setEntryDate(e.target.value)}
          className="rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-2.5 py-2 text-xs font-mono min-h-[40px]"
        />
        <select
          value={entryType}
          onChange={(e) => setEntryType(e.target.value as OpsPocketEntryType)}
          className="rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-2.5 py-2 text-xs min-h-[40px]"
        >
          <option value="Pendapatan">Pendapatan (+)</option>
          <option value="Perbelanjaan">Perbelanjaan (-)</option>
          <option value="Simpanan">Simpanan / Tabung</option>
          <option value="Pindah Akaun">Pindah Akaun</option>
        </select>
        <select
          value={accountId}
          onChange={(e) => setAccountId(e.target.value)}
          className="rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-2.5 py-2 text-xs min-h-[40px]"
        >
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {entryType === 'Pindah Akaun' || entryType === 'Simpanan' ? `Dari: ${a.name}` : a.name}
            </option>
          ))}
        </select>

        {entryType === 'Pindah Akaun' || entryType === 'Simpanan' ? (
          <select
            value={toAccountId}
            onChange={(e) => setToAccountId(e.target.value)}
            className="rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-2.5 py-2 text-xs min-h-[40px]"
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                Ke: {a.name}
              </option>
            ))}
          </select>
        ) : entryType === 'Perbelanjaan' ? (
          <select
            value={needOrWant}
            onChange={(e) => setNeedOrWant(e.target.value as 'Keperluan' | 'Kehendak' | '-')}
            className="rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-2.5 py-2 text-xs min-h-[40px]"
          >
            <option value="Keperluan">Keperluan Operasi</option>
            <option value="Kehendak">Kehendak / Tambahan</option>
          </select>
        ) : (
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={isMs ? 'Nota ringkas (pilihan)' : 'Optional note'}
            className="rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-2.5 py-2 text-xs min-h-[40px]"
          />
        )}

        <input
          type="text"
          required
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={isMs ? 'Butiran transaksi (cth: Bank-in jualan)' : 'Transaction description'}
          className="rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-2.5 py-2 text-xs min-h-[40px]"
        />
        <input
          type="number"
          step="0.01"
          required
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder={`${currency} 0.00`}
          className="rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-2.5 py-2 text-xs font-mono min-h-[40px]"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#5B52EC] hover:bg-[#4940D6] text-white px-3 py-2 text-xs font-semibold min-h-[40px]"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{isMs ? 'Rekod' : 'Record'}</span>
        </button>
      </form>

      {/* Ledger Entries List */}
      <div className="divide-y divide-[#E8E5F1] dark:divide-[#262634] max-h-56 overflow-y-auto">
        {entries.length === 0 ? (
          <div className="py-4 text-xs text-[#6B6A7A] text-center">
            {isMs
              ? 'Belum ada rekod pindahan bank, e-wallet atau tabung simpanan. Rekod jualan POS & perbelanjaan unit sudah dikira automatik dalam baki akaun di atas.'
              : 'No manual transfers or savings logged yet. POS sales & unit expenses are already reflected in the account balances above.'}
          </div>
        ) : (
          entries.slice(0, 30).map((item) => {
            const fromName = accounts.find((a) => a.id === item.accountId)?.name || item.accountId;
            const toName = item.toAccountId
              ? accounts.find((a) => a.id === item.toAccountId)?.name || item.toAccountId
              : '';
            return (
              <div key={item.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0 flex items-center gap-2">
                  {item.entryType === 'Simpanan' ? (
                    <PiggyBank className="w-3.5 h-3.5 text-[#5B52EC] shrink-0" />
                  ) : item.entryType === 'Pindah Akaun' ? (
                    <ArrowLeftRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  ) : null}
                  <div className="min-w-0">
                    <div className="font-semibold text-[#1D1C24] dark:text-[#F4F3F8] truncate">
                      {item.description}
                    </div>
                    <div className="text-[11px] text-[#6B6A7A] font-mono tabular-nums">
                      {item.date} · {item.entryType} · {fromName}
                      {toName ? ` → ${toName}` : ''}
                      {item.needOrWant && item.needOrWant !== '-' ? ` · ${item.needOrWant}` : ''}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      item.entryType === 'Pendapatan'
                        ? 'text-emerald-600'
                        : item.entryType === 'Perbelanjaan'
                        ? 'text-rose-600'
                        : 'text-[#5B52EC]'
                    }`}
                  >
                    {item.entryType === 'Pendapatan' ? '+' : item.entryType === 'Perbelanjaan' ? '-' : ''}
                    {currency} {item.amount.toFixed(2)}
                  </span>
                  <button
                    type="button"
                    aria-label="Delete ledger entry"
                    onClick={() =>
                      void onUpdateState({
                        pocketLedger: entries.filter((x) => x.id !== item.id),
                      })
                    }
                    className="text-slate-400 hover:text-rose-600 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
