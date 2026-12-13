import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCopy,
  FileText,
  KeyRound,
  Lock,
  Printer,
  ShieldCheck,
  Stethoscope,
  Store,
  Tractor,
  Warehouse,
  Wrench,
} from 'lucide-react';
import { getEffectiveStaffActionPermissions } from '../../data/businessBlueprints';
import {
  AppLanguage,
  BusinessOSState,
  IndustryBlueprintId,
  OpsLetterRecord,
  OpsStaffMember,
} from '../../types/agency';

interface IndustryFaceProfile {
  systemStyle: string;
  titleMs: string;
  titleEn: string;
  descMs: string;
  descEn: string;
  stepsMs: [string, string, string, string];
  stepsEn: [string, string, string, string];
  icon: typeof Wrench;
}

export function getIndustryFaceProfile(industryId: IndustryBlueprintId): IndustryFaceProfile {
  switch (industryId) {
    case 'clinic-wellness':
      return {
        systemStyle: 'Klinik & Rawatan',
        titleMs: 'Meja Kaunter Pesakit & Bilik Rawatan',
        titleEn: 'Patient Frontdesk, Chair Queue & Dispensary',
        descMs: 'Susun atur khas klinik & pergigian — pendaftaran pesakit, bilik doktor/kerusi rawatan, ubat & follow-up.',
        descEn: 'Clinic & dental operator layout — patient registration, treatment chair queue, dispensing & recall.',
        stepsMs: ['1. Daftar Pesakit', '2. Bilik / Kerusi Rawatan', '3. Ubat & Resit', '4. Follow-Up & Recall'],
        stepsEn: ['1. Patient Check-In', '2. Treatment Room', '3. Rx & Billing', '4. Follow-Up Recall'],
        icon: Stethoscope,
      };
    case 'automotive-car':
    case 'automotive-moto':
    case 'carwash-detailing':
    case 'carwash-roadtax-cafe':
    case 'workshop-field':
      return {
        systemStyle: 'Bengkel & Job Card',
        titleMs: 'Papan Job Card, Bay Servis & Alat Ganti',
        titleEn: 'Workshop Job Card, Service Bays & Parts',
        descMs: 'Paparan khas bengkel — semakan nombor plat, giliran bay mekanik, kawalan tukar harga/stok & bil servis.',
        descEn: 'Workshop operator layout — plate lookup, mechanic bay pipeline, parts/price permissions & service billing.',
        stepsMs: ['1. Daftar Plat & Job', '2. Bay Mekanik', '3. Alat Ganti & Harga', '4. QC & Siap Ambil'],
        stepsEn: ['1. Plate & Job Card', '2. Service Bay', '3. Parts & Pricing', '4. QC & Ready'],
        icon: Wrench,
      };
    case 'warehouse-logistics':
      return {
        systemStyle: 'Gudang & Logistik',
        titleMs: 'Stesen DO, Palet & Penghantaran B2B',
        titleEn: 'Warehouse DO Dispatch & B2B Inventory',
        descMs: 'Aliran khas gudang — pesanan penghantaran (DO), kawalan stok palet, invois B2B & bil pembekal.',
        descEn: 'Warehouse flow — delivery orders, pallet stock balances, B2B invoices & supplier bills.',
        stepsMs: ['1. Terima Pesanan DO', '2. Kiraan Palet / Stok', '3. Lori & Tracking', '4. Invois B2B'],
        stepsEn: ['1. Receive DO', '2. Pallet Pick', '3. Fleet Dispatch', '4. B2B Invoicing'],
        icon: Warehouse,
      };
    case 'agriculture-agro':
      return {
        systemStyle: 'Ladang & Hasil Tani',
        titleMs: 'Operasi Ladang, Gred Hasil & Pembekal',
        titleEn: 'Farm Harvest, Grading & Supplier Ledger',
        descMs: 'Muka khas agrikultur — rekod hasil tuaian, stok baja/benih, konsainan pekebun & sijil MyGAP.',
        descEn: 'Agro desk — harvest intake, fertilizer/seed inventory, grower payouts & MyGAP tracking.',
        stepsMs: ['1. Rekod Hasil Tani', '2. Stok Baja & Benih', '3. Koperasi / Vendor', '4. Invois Borong'],
        stepsEn: ['1. Harvest Intake', '2. Agro Inputs', '3. Grower Payouts', '4. Wholesale Billing'],
        icon: Tractor,
      };
    default:
      return {
        systemStyle: 'Kaunter Operasi & POS',
        titleMs: 'Portal Kaunter Harian & Khidmat Pelanggan',
        titleEn: 'Daily Frontdesk Counter & Operations Portal',
        descMs: 'Antaramuka khas staf — imbas barcode/SKU, urus bil pelanggan, chat rasmi & semak surat/komisen sendiri.',
        descEn: 'Focused operator interface — barcode POS, customer queue, official work chat & personal HR file.',
        stepsMs: ['1. Imbas / Pilih Item', '2. Bil & Resit', '3. Rekod Stok', '4. Tutup Kaunter'],
        stepsEn: ['1. Scan / Select', '2. Checkout Receipt', '3. Stock Sync', '4. Cash Close'],
        icon: Store,
      };
  }
}

interface OpsUnitPortalGateProps {
  businessOS: BusinessOSState;
  activeWorkspaceId: string;
  workspacesById: Record<string, BusinessOSState>;
  language: AppLanguage;
  onSwitchDivision: (workspaceId: string) => Promise<void>;
  onStaffLoginSubmit: (staffCode: string, pin: string) => void;
  onBossUnlockSubmit: (pin: string) => void;
  onNotify: (msg: string) => void;
}

export const OpsUnitPortalGate: React.FC<OpsUnitPortalGateProps> = ({
  businessOS,
  activeWorkspaceId,
  workspacesById,
  language,
  onSwitchDivision,
  onStaffLoginSubmit,
  onBossUnlockSubmit,
}) => {
  const isMs = language === 'ms';
  const [staffCode, setStaffCode] = useState('');
  const [staffPin, setStaffPin] = useState('');
  const [showBossLogin, setShowBossLogin] = useState(false);
  const [bossPin, setBossPin] = useState('');

  const face = getIndustryFaceProfile(businessOS.industryId);
  const FaceIcon = face.icon;

  // Determine related divisions under the same industry group
  const divisionOptions = useMemo(() => {
    const entries = Object.entries(workspacesById);
    const parentId =
      businessOS.tier === 'division' && businessOS.parentWorkspaceId && businessOS.parentWorkspaceId !== 'default'
        ? businessOS.parentWorkspaceId
        : activeWorkspaceId;

    const children = entries.filter(
      ([id, st]) => id !== 'default' && st.parentWorkspaceId === parentId && st.tier === 'division'
    );
    const parentEntry = entries.find(([id]) => id === parentId);

    if (children.length > 0) {
      return parentEntry && parentEntry[0] !== 'default'
        ? [parentEntry, ...children]
        : children;
    }

    // Otherwise show all non-HQ units so staff can pick their exact division/branch
    return entries.filter(([id]) => id !== 'default');
  }, [activeWorkspaceId, businessOS.parentWorkspaceId, businessOS.tier, workspacesById]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffCode.trim() || !staffPin.trim()) return;
    onStaffLoginSubmit(staffCode.trim(), staffPin.trim());
  };

  return (
    <div className="max-w-5xl mx-auto py-4 space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
        {/* Industry-Tailored Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-blue-600 dark:text-blue-400">
                {face.systemStyle}
              </span>
              <span aria-hidden="true">·</span>
              <span>{isMs ? 'Portal Staf & Divisyen' : 'Division & Staff Portal'}</span>
              <span aria-hidden="true">·</span>
              <span>{isMs ? 'Log Masuk Peribadi Wajib' : 'Personal Login Required'}</span>
            </div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
              <FaceIcon className="w-6 h-6 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>{businessOS.businessName}</span>
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {isMs ? face.descMs : face.descEn}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowBossLogin((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 min-h-[38px] whitespace-nowrap shrink-0"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>{isMs ? 'Akses Bos / Owner' : 'Boss / Owner Access'}</span>
          </button>
        </div>

        {/* 4-Step Industry Workflow Bar */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
          {(isMs ? face.stepsMs : face.stepsEn).map((step, i) => (
            <div
              key={i}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 font-medium text-slate-700 dark:text-slate-300"
            >
              {step}
            </div>
          ))}
        </div>

        {/* Step 1: Select Division */}
        {divisionOptions.length > 1 && (
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-blue-600" />
              <span>
                {isMs
                  ? '1. Pilih Divisyen / Cawangan Anda:'
                  : '1. Select Your Division / Branch:'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {divisionOptions.map(([wsId, wsState]) => {
                const selected = wsId === activeWorkspaceId;
                return (
                  <button
                    key={wsId}
                    type="button"
                    onClick={() => void onSwitchDivision(wsId)}
                    className={`text-left rounded-xl border p-3.5 transition-colors ${
                      selected
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                      {wsState.businessName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {wsState.industrySubtitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Step 2: Mandatory Personal Staff ID + PIN Login */}
        <form onSubmit={handleSubmit} className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-blue-600" />
              <span>
                {isMs
                  ? '2. Log Masuk Akaun Staf Peribadi (ID & Kata Laluan PIN)'
                  : '2. Personal Staff Sign In (Staff ID & PIN Password)'}
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isMs
                ? 'Setiap staf hanya boleh log masuk ke akaun sendiri — sistem mengunci nama staf pada resit, komisen, chat kerja dan hanya memaparkan surat serta tab yang dibenarkan.'
                : 'Each staff must sign in with their own credentials — receipts, commission, work chat, and visible tabs/letters are strictly locked to your profile.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              value={staffCode}
              onChange={(e) => setStaffCode(e.target.value)}
              placeholder={isMs ? 'ID Staf (cth: STF-01)' : 'Staff ID (e.g. STF-01)'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm font-mono min-h-[42px]"
            />
            <input
              type="password"
              value={staffPin}
              onChange={(e) => setStaffPin(e.target.value)}
              placeholder={isMs ? 'Kata Laluan / PIN Staf' : 'Password / PIN'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm font-mono min-h-[42px]"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 text-sm font-semibold min-h-[42px] whitespace-nowrap"
            >
              <span>{isMs ? 'Masuk Kerja' : 'Sign In to Shift'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
            {isMs ? 'Kod staf tersedia dalam unit ini' : 'Configured staff IDs in this unit'}:{' '}
            {businessOS.staff.map((s) => `${s.staffCode || 'STF-01'} (${s.name})`).join(' · ')}
          </div>
        </form>

        {/* Optional Boss / Owner Admin Unlock */}
        {showBossLogin && (
          <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2.5">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-amber-600" />
              <span>
                {businessOS.adminPin
                  ? isMs
                    ? 'Masukkan PIN Admin Bos untuk buka paparan penuh:'
                    : 'Enter Boss Admin PIN to open full owner view:'
                  : isMs
                  ? 'Buka paparan penuh sebagai Bos / Owner (tiada PIN ditetapkan):'
                  : 'Open full Boss / Owner view (no PIN set):'}
              </span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 max-w-md">
              {businessOS.adminPin ? (
                <input
                  type="password"
                  value={bossPin}
                  onChange={(e) => setBossPin(e.target.value)}
                  placeholder={isMs ? 'PIN Admin Bos' : 'Boss Admin PIN'}
                  className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono min-h-[38px]"
                />
              ) : null}
              <button
                type="button"
                onClick={() => onBossUnlockSubmit(bossPin)}
                className="rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white px-4 py-2 text-xs font-semibold min-h-[38px] whitespace-nowrap"
              >
                {isMs ? 'Buka Mod Bos' : 'Unlock Boss View'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface OpsIndustryFaceStripProps {
  businessOS: BusinessOSState;
  language: AppLanguage;
  currency: string;
  loggedInStaff: OpsStaffMember;
  onNotify: (msg: string) => void;
  onOpenChatTab: () => void;
  onOpenJobsOrPos: () => void;
}

export const OpsIndustryFaceStrip: React.FC<OpsIndustryFaceStripProps> = ({
  businessOS,
  language,
  currency,
  loggedInStaff,
  onNotify,
  onOpenChatTab,
  onOpenJobsOrPos,
}) => {
  const isMs = language === 'ms';
  const face = getIndustryFaceProfile(businessOS.industryId);
  const FaceIcon = face.icon;
  const perms = getEffectiveStaffActionPermissions(loggedInStaff, false);

  const myLetters = useMemo(
    () => (businessOS.letters || []).filter((l) => l.recipientStaffId === loggedInStaff.id),
    [businessOS.letters, loggedInStaff.id]
  );
  const [readingLetter, setReadingLetter] = useState<OpsLetterRecord | null>(null);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
      {/* Personal Staff Identity + Industry Workflow Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-blue-600 dark:text-blue-400">
              {face.systemStyle}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{loggedInStaff.staffCode || 'STF'}</span>
            <span aria-hidden="true">·</span>
            <span>{loggedInStaff.role}</span>
            <span aria-hidden="true">·</span>
            <span>{loggedInStaff.department}</span>
          </div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <FaceIcon className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>{isMs ? face.titleMs : face.titleEn}</span>
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenJobsOrPos}
            className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 text-xs font-semibold min-h-[38px] whitespace-nowrap"
          >
            {isMs ? 'Terus ke Operasi Kaunter' : 'Go to Operations'}
          </button>
          <button
            type="button"
            onClick={onOpenChatTab}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold min-h-[38px] whitespace-nowrap"
          >
            {isMs
              ? `Chat Rasmi (${(businessOS.workChat || []).length})`
              : `Work Chat (${(businessOS.workChat || []).length})`}
          </button>
        </div>
      </div>

      {/* Personal Stats + Active Webmax Action Permissions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
            <div className="text-slate-500">{isMs ? 'Komisen Terkumpul Saya' : 'My Accrued Commission'}</div>
            <div className="text-base font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
              {currency} {(loggedInStaff.accruedCommission || 0).toFixed(2)}
            </div>
            <div className="text-[11px] font-mono text-slate-500 mt-0.5">
              {loggedInStaff.commissionRatePct || 0}% · {isMs ? 'Dibayar' : 'Paid'}: {currency}{' '}
              {(loggedInStaff.paidCommission || 0).toFixed(2)}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
            <div className="text-slate-500">{isMs ? 'Baki Cuti & MC Saya' : 'My Leave & MC'}</div>
            <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {loggedInStaff.annualLeaveBalance}d · {loggedInStaff.mcBalance}d MC
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">{loggedInStaff.shiftLabel}</div>
          </div>

          <div className="col-span-2 sm:col-span-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
            <div className="text-slate-500">{isMs ? 'Hak Akses Tindakan' : 'Action Rights'}</div>
            <div className="text-[11px] text-slate-700 dark:text-slate-300 mt-1 space-y-0.5 font-mono">
              <div className="flex items-center gap-1">
                <CheckCircle2 className={`w-3 h-3 ${perms.canKeyInSale ? 'text-emerald-600' : 'text-slate-400'}`} />
                <span>{isMs ? 'Key-in Bil' : 'Key-in Sale'}: {perms.canKeyInSale ? 'YA' : 'TIDAK'}</span>
              </div>
              <div className="flex items-center gap-1">
                <CheckCircle2 className={`w-3 h-3 ${perms.canEditPrice ? 'text-emerald-600' : 'text-slate-400'}`} />
                <span>{isMs ? 'Tukar Harga' : 'Edit Price'}: {perms.canEditPrice ? 'YA' : 'TIDAK'}</span>
              </div>
              <div className="flex items-center gap-1">
                <CheckCircle2 className={`w-3 h-3 ${perms.canEditStock ? 'text-emerald-600' : 'text-slate-400'}`} />
                <span>{isMs ? 'Ubah Stok' : 'Edit Stock'}: {perms.canEditStock ? 'YA' : 'TIDAK'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Personal Letters Box (Strictly recipientStaffId === loggedInStaff.id) */}
        <div className="lg:col-span-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-slate-100">
            <span className="flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-blue-600" />
              <span>
                {isMs ? `Surat Rasmi Saya (${myLetters.length})` : `My Official Letters (${myLetters.length})`}
              </span>
            </span>
          </div>

          {myLetters.length === 0 ? (
            <p className="text-[11px] text-slate-500">
              {isMs
                ? 'Tiada surat rasmi dikeluarkan atas nama anda buat masa ini.'
                : 'No personal letters issued to your profile yet.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-28 overflow-y-auto">
              {myLetters.map((ltr) => (
                <button
                  key={ltr.id}
                  type="button"
                  onClick={() => setReadingLetter((cur) => (cur?.id === ltr.id ? null : ltr))}
                  className="w-full text-left py-1.5 text-xs hover:underline"
                >
                  <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {ltr.subject}
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono">
                    {ltr.letterNo} · {ltr.category} · {ltr.issuedAt}
                  </div>
                </button>
              ))}
            </div>
          )}

          {readingLetter && (
            <div className="border-t border-slate-200 dark:border-slate-800 pt-2 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold truncate">{readingLetter.letterNo}</span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(`${readingLetter.subject}\n\n${readingLetter.body}`);
                      onNotify(isMs ? 'Surat disalin.' : 'Letter copied.');
                    }}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-0.5 text-[11px]"
                  >
                    <ClipboardCopy className="w-3 h-3" />
                    <span>{isMs ? 'Salin' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-0.5 text-[11px]"
                  >
                    <Printer className="w-3 h-3" />
                    <span>{isMs ? 'Cetak' : 'Print'}</span>
                  </button>
                </div>
              </div>
              <pre className="text-[11px] text-slate-700 dark:text-slate-300 whitespace-pre-wrap font-sans leading-relaxed max-h-44 overflow-y-auto">
                {readingLetter.body}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
