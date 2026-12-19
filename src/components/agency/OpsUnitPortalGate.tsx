import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CalendarHeart,
  CheckCircle2,
  ClipboardCopy,
  Download,
  FileText,
  KeyRound,
  Layers,
  Lock,
  Printer,
  ShieldCheck,
  Smartphone,
  Stethoscope,
  Store,
  Tractor,
  Wallet,
  Warehouse,
  Wrench,
} from 'lucide-react';
import portalWelcomeArt from '../../assets/images/portal_welcome_art_1797314244250.jpg';
import {
  getEffectiveStaffActionPermissions,
  getPortalIndustryGroupId,
  getPortalIndustryGroupLabel,
  PortalIndustryGroupId,
} from '../../data/businessBlueprints';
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
        systemStyle: 'Klinik & Kesihatan',
        titleMs: 'Meja Kaunter Pesakit & Bilik Rawatan',
        titleEn: 'Patient Frontdesk, Chair Queue & Dispensary',
        descMs: 'Susun atur khas klinik & pergigian — pendaftaran pesakit, bilik doktor, rekod preskripsi & follow-up.',
        descEn: 'Clinic & wellness operator layout — patient registration, doctor room, clinical prescriptions & recall.',
        stepsMs: ['1. Daftar Pesakit', '2. Bilik Rawatan', '3. Ubat & Resit', '4. Follow-Up'],
        stepsEn: ['1. Patient Check-In', '2. Treatment Room', '3. Rx & Billing', '4. Recall'],
        icon: Stethoscope,
      };
    case 'automotive-car':
    case 'automotive-moto':
    case 'carwash-detailing':
    case 'carwash-roadtax-cafe':
    case 'workshop-field':
      return {
        systemStyle: 'Automotif & Bengkel',
        titleMs: 'Papan Job Card, Bay Servis & Kaunter',
        titleEn: 'Workshop Job Card, Service Bays & Counter',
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
        systemStyle: 'Pertanian & Agro',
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
  portalMode: 'none' | 'general' | 'industry' | 'unit';
  industryScopeId: string | null;
  businessOS: BusinessOSState;
  activeWorkspaceId: string;
  workspacesById: Record<string, BusinessOSState>;
  language: AppLanguage;
  canBossUnlock: boolean;
  onSelectWorkspace: (workspaceId: string) => Promise<void>;
  onStaffLoginSubmit: (
    staffCode: string,
    pin: string,
    targetWorkspaceId?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onBossUnlockSubmit: (pin: string) => { ok: boolean; error?: string };
}

export const OpsUnitPortalGate: React.FC<OpsUnitPortalGateProps> = ({
  portalMode,
  industryScopeId,
  businessOS,
  activeWorkspaceId,
  workspacesById,
  language,
  canBossUnlock,
  onSelectWorkspace,
  onStaffLoginSubmit,
  onBossUnlockSubmit,
}) => {
  const isMs = language === 'ms';

  // Effective portal mode: if staff signed in with staff email on root URL, treat as general hierarchical login
  const effectiveMode: 'general' | 'industry' | 'unit' =
    portalMode === 'none' ? 'general' : portalMode;

  const unitEntries = useMemo(
    () => Object.entries(workspacesById).filter(([id]) => id !== 'default'),
    [workspacesById]
  );

  // Build industry groups available across all non-HQ units
  const industryBuckets = useMemo(() => {
    const map = new Map<
      PortalIndustryGroupId,
      { groupId: PortalIndustryGroupId; label: string; units: Array<[string, BusinessOSState]> }
    >();
    unitEntries.forEach(([wsId, st]) => {
      const groupId = getPortalIndustryGroupId(st.industryId);
      const existing = map.get(groupId);
      if (existing) {
        existing.units.push([wsId, st]);
      } else {
        map.set(groupId, {
          groupId,
          label: getPortalIndustryGroupLabel(groupId, isMs),
          units: [[wsId, st]],
        });
      }
    });
    return Array.from(map.values());
  }, [isMs, unitEntries]);

  // Resolve locked industry scope when effectiveMode === 'industry'
  const lockedIndustryInfo = useMemo(() => {
    if (effectiveMode !== 'industry' || !industryScopeId) return null;

    // 1. Check if industryScopeId matches a canonical PortalIndustryGroupId (e.g. 'automotive', 'healthcare')
    const byGroup = industryBuckets.find((b) => b.groupId === industryScopeId);
    if (byGroup) {
      return {
        label: byGroup.label,
        units: byGroup.units,
      };
    }

    // 2. Check if industryScopeId matches a specific subsidiary workspace ID (e.g. 'sub-auto')
    const subState = workspacesById[industryScopeId];
    if (subState) {
      const subGroupId = getPortalIndustryGroupId(subState.industryId);
      const childAndGroupUnits = unitEntries.filter(
        ([id, st]) =>
          id === industryScopeId ||
          st.parentWorkspaceId === industryScopeId ||
          getPortalIndustryGroupId(st.industryId) === subGroupId
      );
      return {
        label: subState.businessName || getPortalIndustryGroupLabel(subGroupId, isMs),
        units: childAndGroupUnits.length > 0 ? childAndGroupUnits : [[industryScopeId, subState] as [string, BusinessOSState]],
      };
    }

    return null;
  }, [effectiveMode, industryBuckets, industryScopeId, isMs, unitEntries, workspacesById]);

  const initialGroupId: PortalIndustryGroupId = useMemo(() => {
    if (activeWorkspaceId !== 'default' && workspacesById[activeWorkspaceId]) {
      return getPortalIndustryGroupId(workspacesById[activeWorkspaceId].industryId);
    }
    return industryBuckets[0]?.groupId || 'automotive';
  }, [activeWorkspaceId, industryBuckets, workspacesById]);

  const [selectedIndustryGroup, setSelectedIndustryGroup] =
    useState<PortalIndustryGroupId>(initialGroupId);

  // Determine the list of Division / Kedai choices for the user
  const divisionOptions = useMemo<Array<[string, BusinessOSState]>>(() => {
    if (effectiveMode === 'unit') {
      const activeEntry = workspacesById[activeWorkspaceId];
      return activeEntry ? [[activeWorkspaceId, activeEntry]] : [];
    }
    if (effectiveMode === 'industry' && lockedIndustryInfo) {
      return lockedIndustryInfo.units;
    }
    const bucket = industryBuckets.find((b) => b.groupId === selectedIndustryGroup);
    if (bucket && bucket.units.length > 0) {
      return bucket.units;
    }
    return unitEntries;
  }, [
    activeWorkspaceId,
    effectiveMode,
    industryBuckets,
    lockedIndustryInfo,
    selectedIndustryGroup,
    unitEntries,
    workspacesById,
  ]);

  const [selectedDivisionId, setSelectedDivisionId] = useState<string>(() => {
    if (activeWorkspaceId !== 'default' && divisionOptions.some(([id]) => id === activeWorkspaceId)) {
      return activeWorkspaceId;
    }
    return divisionOptions[0]?.[0] || activeWorkspaceId;
  });

  // Keep selectedDivisionId valid whenever industry or mode changes
  useEffect(() => {
    if (effectiveMode === 'unit') {
      setSelectedDivisionId(activeWorkspaceId);
      return;
    }
    if (divisionOptions.length > 0 && !divisionOptions.some(([id]) => id === selectedDivisionId)) {
      const nextId = divisionOptions[0][0];
      setSelectedDivisionId(nextId);
      void onSelectWorkspace(nextId);
    }
  }, [activeWorkspaceId, divisionOptions, effectiveMode, onSelectWorkspace, selectedDivisionId]);

  const [staffCode, setStaffCode] = useState('');
  const [staffPin, setStaffPin] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [showBossLogin, setShowBossLogin] = useState(false);
  const [bossPin, setBossPin] = useState('');
  const [bossError, setBossError] = useState<string | null>(null);

  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<{
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
  } | null>(null);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [isStandalonePwa, setIsStandalonePwa] = useState(false);

  useEffect(() => {
    const standalone =
      typeof window !== 'undefined' &&
      (window.matchMedia('(display-mode: standalone)').matches ||
        Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone));
    setIsStandalonePwa(standalone);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(
        e as unknown as {
          prompt: () => Promise<void>;
          userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
        }
      );
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);

  const selectedUnitState = workspacesById[selectedDivisionId] || businessOS;
  const face = getIndustryFaceProfile(selectedUnitState.industryId);
  const FaceIcon = face.icon;

  const handleSelectIndustry = async (groupId: PortalIndustryGroupId) => {
    setSelectedIndustryGroup(groupId);
    setLoginError(null);
    const bucket = industryBuckets.find((b) => b.groupId === groupId);
    const firstUnitId = bucket?.units[0]?.[0];
    if (firstUnitId) {
      setSelectedDivisionId(firstUnitId);
      await onSelectWorkspace(firstUnitId);
    }
  };

  const handleSelectDivision = async (wsId: string) => {
    setSelectedDivisionId(wsId);
    setLoginError(null);
    await onSelectWorkspace(wsId);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    if (!staffCode.trim() || !staffPin.trim()) {
      setLoginError(
        isMs
          ? 'Sila masukkan ID Staf dan Kata Laluan / PIN anda.'
          : 'Please enter your Staff ID and Password / PIN.'
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await onStaffLoginSubmit(
        staffCode.trim(),
        staffPin.trim(),
        selectedDivisionId || activeWorkspaceId
      );
      if (!res.ok) {
        setLoginError(
          res.error || (isMs ? 'ID Staf atau kata laluan salah.' : 'Invalid Staff ID or PIN.')
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleBossUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    setBossError(null);
    const res = onBossUnlockSubmit(bossPin);
    if (!res.ok) {
      setBossError(res.error || (isMs ? 'PIN Pemilik salah.' : 'Invalid Owner PIN.'));
    }
  };

  return (
    <div className="min-h-[72vh] flex items-center justify-center py-6 px-2">
      <div className="w-full max-w-4xl boutique-card rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-[0.95fr_1.05fr] items-stretch">
        {/* Left Visual Welcome Panel */}
        <div className="relative min-h-[180px] lg:min-h-full bg-gradient-to-br from-[#F4EFEA] to-[#EAE5F5] dark:from-[#22212E] dark:to-[#191824]">
          <img
            src={portalWelcomeArt}
            alt={isMs ? 'Ruang kaunter mesra dan teratur' : 'Warm calm studio reception desk'}
            referrerPolicy="no-referrer"
            className="w-full h-44 lg:h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#191823]/85 via-[#191823]/30 to-transparent flex flex-col justify-end p-6 sm:p-7 text-white">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-white/85">
              <FaceIcon className="w-3.5 h-3.5" />
              <span>
                {effectiveMode === 'unit'
                  ? selectedUnitState.businessName
                  : effectiveMode === 'industry' && lockedIndustryInfo
                  ? lockedIndustryInfo.label
                  : face.systemStyle}
              </span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold leading-snug mt-1 text-balance">
              {isMs ? 'Selamat Datang & Selamat Bertugas' : 'Welcome Back to Your Workspace'}
            </h2>
            <p className="text-xs text-white/80 mt-1.5 leading-relaxed max-w-sm">
              {isMs
                ? 'Ruang kerja ringkas dan kemas untuk tugas harian, kaunter pelanggan serta chat pasukan anda.'
                : 'A calm, focused workspace tailored for your daily duties, customer care, and team chat.'}
            </p>
          </div>
        </div>

        {/* Right Sign-In Form Panel */}
        <div className="p-6 sm:p-8 space-y-5 flex flex-col justify-center">
          <div className="space-y-1.5 border-b border-[#F0EEF7] dark:border-[#262634] pb-4">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#1D1C24] dark:text-[#F4F3F8]">
              {effectiveMode === 'unit'
                ? selectedUnitState.businessName
                : isMs
                ? 'Log Masuk Staf'
                : 'Staff Sign In'}
            </h1>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {effectiveMode === 'unit'
                ? isMs
                  ? 'Masukkan ID Staf dan Kata Laluan anda untuk membuka tugas yang dibenarkan sahaja.'
                  : 'Enter your Staff ID and Password to open your assigned role workspace.'
                : effectiveMode === 'industry'
                ? isMs
                  ? 'Pilih divisyen atau kedai anda, kemudian masukkan ID Staf dan Kata Laluan.'
                  : 'Select your division or store under this industry, then sign in.'
                : isMs
                ? 'Pilih industri dan kedai anda, kemudian masukkan ID Staf serta Kata Laluan.'
                : 'Choose your industry and division/store, then sign in with your Staff ID.'}
            </p>
          </div>

          {/* Locked Context Strip for Industry or Direct Unit Link */}
          {effectiveMode === 'industry' && lockedIndustryInfo && (
            <div className="rounded-2xl border border-[#EAE7F2] dark:border-[#2C2C3A] bg-[#F8F7FC] dark:bg-[#1E1E29] px-3.5 py-2.5 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#EFEDFF] dark:bg-[#2A2654] text-[#5B52EC] dark:text-[#9D96FF] flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {isMs ? 'Industri Dipilih' : 'Selected Industry'}
                </div>
                <div className="text-xs font-bold text-[#1D1C24] dark:text-[#F4F3F8] truncate">
                  {lockedIndustryInfo.label}
                </div>
              </div>
            </div>
          )}

          {effectiveMode === 'unit' && (
            <div className="rounded-2xl border border-[#EAE7F2] dark:border-[#2C2C3A] bg-[#F8F7FC] dark:bg-[#1E1E29] px-3.5 py-2.5 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#EFEDFF] dark:bg-[#2A2654] text-[#5B52EC] dark:text-[#9D96FF] flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {isMs ? 'Kedai / Divisyen' : 'Store / Division'}
                </div>
                <div className="text-xs font-bold text-[#1D1C24] dark:text-[#F4F3F8] truncate">
                  {selectedUnitState.businessName} · {selectedUnitState.industrySubtitle}
                </div>
              </div>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {/* Step 1 (Only for General Portal): Select Industry */}
            {effectiveMode === 'general' && industryBuckets.length > 0 && (
              <div className="space-y-1.5">
                <label
                  htmlFor="portal-industry-select"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {isMs ? '1. Pilih Industri' : '1. Select Industry'}
                </label>
                <select
                  id="portal-industry-select"
                  value={selectedIndustryGroup}
                  onChange={(e) =>
                    void handleSelectIndustry(e.target.value as PortalIndustryGroupId)
                  }
                  className="w-full rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-3.5 py-2.5 text-sm font-medium text-[#1D1C24] dark:text-[#F4F3F8] focus:outline-none focus:ring-2 focus:ring-[#5B52EC]/30 min-h-[44px]"
                >
                  {industryBuckets.map((b) => (
                    <option key={b.groupId} value={b.groupId}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Step 2 (General or Industry Link): Select Division / Kedai */}
            {effectiveMode !== 'unit' && (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {effectiveMode === 'general'
                    ? isMs
                      ? '2. Pilih Divisyen / Kedai'
                      : '2. Select Division / Store'
                    : isMs
                    ? '1. Pilih Divisyen / Kedai'
                    : '1. Select Division / Store'}
                </label>
                {divisionOptions.length <= 4 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {divisionOptions.map(([wsId, st]) => {
                      const selected = wsId === selectedDivisionId;
                      return (
                        <button
                          key={wsId}
                          type="button"
                          onClick={() => void handleSelectDivision(wsId)}
                          className={`text-left rounded-2xl border px-3.5 py-2.5 transition-all min-h-[48px] ${
                            selected
                              ? 'border-[#5B52EC] bg-[#EFEDFF]/80 dark:bg-[#25224A] ring-1 ring-[#5B52EC]/25'
                              : 'border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] hover:bg-[#F3F1FA] dark:hover:bg-[#1E1E29]'
                          }`}
                        >
                          <div className="text-xs font-bold text-[#1D1C24] dark:text-[#F4F3F8] truncate">
                            {st.businessName}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {st.tier === 'division'
                              ? isMs
                                ? 'Divisyen'
                                : 'Division'
                              : isMs
                              ? 'Cawangan / Unit'
                              : 'Branch / Unit'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <select
                    value={selectedDivisionId}
                    onChange={(e) => void handleSelectDivision(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-3.5 py-2.5 text-sm font-medium text-[#1D1C24] dark:text-[#F4F3F8] focus:outline-none focus:ring-2 focus:ring-[#5B52EC]/30 min-h-[44px]"
                  >
                    {divisionOptions.map(([wsId, st]) => (
                      <option key={wsId} value={wsId}>
                        {st.businessName}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {/* Step 3: Staff ID & Password / PIN */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1">
                <label
                  htmlFor="portal-staff-code"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {isMs ? 'ID Staf' : 'Staff ID'}
                </label>
                <input
                  id="portal-staff-code"
                  type="text"
                  autoComplete="username"
                  value={staffCode}
                  onChange={(e) => setStaffCode(e.target.value)}
                  placeholder={isMs ? 'cth: STF-01' : 'e.g. STF-01'}
                  className="w-full rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-3.5 py-2.5 text-sm font-mono text-[#1D1C24] dark:text-[#F4F3F8] focus:outline-none focus:ring-2 focus:ring-[#5B52EC]/30 min-h-[44px]"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="portal-staff-pin"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {isMs ? 'Kata Laluan / PIN' : 'Password / PIN'}
                </label>
                <input
                  id="portal-staff-pin"
                  type="password"
                  autoComplete="current-password"
                  value={staffPin}
                  onChange={(e) => setStaffPin(e.target.value)}
                  placeholder="••••"
                  className="w-full rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-3.5 py-2.5 text-sm font-mono text-[#1D1C24] dark:text-[#F4F3F8] focus:outline-none focus:ring-2 focus:ring-[#5B52EC]/30 min-h-[44px]"
                />
              </div>
            </div>

            {loginError && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
                {loginError}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#5B52EC] hover:bg-[#4A41DB] disabled:opacity-60 text-white px-5 py-3 text-sm font-semibold shadow-sm shadow-[#5B52EC]/25 transition-all active:scale-[0.98] min-h-[46px]"
            >
              <KeyRound className="w-4 h-4" />
              <span>{submitting ? '...' : isMs ? 'Masuk ke Kaunter Saya' : 'Sign In'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Discreet Owner / Boss Unlock */}
          {canBossUnlock && (
            <div className="border-t border-[#F0EEF7] dark:border-[#262634] pt-3.5 space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setShowBossLogin((v) => !v);
                  setBossError(null);
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#1D1C24] dark:hover:text-slate-200 py-1"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>{isMs ? 'Akses Pemilik / Bos' : 'Owner / Boss Access'}</span>
              </button>

              {showBossLogin && (
                <form onSubmit={handleBossUnlock} className="space-y-2 pt-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    <Lock className="w-3.5 h-3.5 text-[#5B52EC]" />
                    <span>
                      {isMs
                        ? 'Masukkan PIN Admin Pemilik untuk buka paparan penuh:'
                        : 'Enter Owner Admin PIN to unlock full view:'}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={bossPin}
                      onChange={(e) => setBossPin(e.target.value)}
                      placeholder={isMs ? 'PIN Pemilik' : 'Owner PIN'}
                      className="flex-1 rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-3 py-2 text-xs font-mono min-h-[38px]"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-[#1D1C24] dark:bg-[#F4F3F8] hover:opacity-90 text-white dark:text-[#1D1C24] px-4 py-2 text-xs font-semibold min-h-[38px] whitespace-nowrap"
                    >
                      {isMs ? 'Buka Mod Pemilik' : 'Unlock Owner'}
                    </button>
                  </div>
                  {bossError && (
                    <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      {bossError}
                    </p>
                  )}
                </form>
              )}
            </div>
          )}

          {/* Non-intrusive PWA Install Button for Phone / Tablet */}
          {!isStandalonePwa && (
            <div className="border-t border-[#F0EEF7] dark:border-[#262634] pt-3 space-y-2">
              <button
                type="button"
                onClick={async () => {
                  if (deferredInstallPrompt) {
                    await deferredInstallPrompt.prompt();
                    await deferredInstallPrompt.userChoice;
                    setDeferredInstallPrompt(null);
                  } else {
                    setShowInstallGuide((v) => !v);
                  }
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] hover:border-[#5B52EC]/50 text-slate-600 dark:text-slate-300 px-3 py-2 text-xs font-medium transition-colors"
              >
                {deferredInstallPrompt ? (
                  <Download className="w-3.5 h-3.5 text-[#5B52EC]" />
                ) : (
                  <Smartphone className="w-3.5 h-3.5 text-[#5B52EC]" />
                )}
                <span>
                  {isMs ? 'Pasang App di Telefon (PWA)' : 'Install App to Phone (PWA)'}
                </span>
              </button>
              {showInstallGuide && !deferredInstallPrompt && (
                <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400 bg-[#F7F5FC] dark:bg-[#1B1A26] rounded-xl px-3 py-2">
                  {isMs
                    ? 'Android Chrome/Samsung: Tekan menu ⋮ di penjuru atas dan pilih "Add to Home screen" / "Pasang apl". iPhone Safari: Tekan ikon Kongsi (↑) dan pilih "Add to Home Screen".'
                    : 'Android Chrome/Samsung: Tap the top menu ⋮ and choose "Install app". iPhone Safari: Tap Share (↑) and choose "Add to Home Screen".'}
                </p>
              )}
            </div>
          )}
        </div>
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
    <div className="boutique-card rounded-3xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#F0EEF7] dark:border-[#262634] pb-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-[#EFEDFF] dark:bg-[#26224F] text-[#5B52EC] dark:text-[#9D96FF] flex items-center justify-center shrink-0">
            <FaceIcon className="w-5 h-5" />
          </div>
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-[#5B52EC] dark:text-[#9D96FF]">
                {face.systemStyle}
              </span>
              <span aria-hidden="true">·</span>
              <span>{loggedInStaff.role}</span>
              <span aria-hidden="true">·</span>
              <span>{loggedInStaff.department}</span>
            </div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
              {isMs
                ? `Hai ${loggedInStaff.name} — ${face.titleMs}`
                : `Hi ${loggedInStaff.name} — ${face.titleEn}`}
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenJobsOrPos}
            className="rounded-xl bg-[#5B52EC] hover:bg-[#4A41DB] text-white px-4 py-2 text-xs font-semibold shadow-sm shadow-[#5B52EC]/20 min-h-[40px] whitespace-nowrap"
          >
            {isMs ? 'Buka Tugasan Saya' : 'Go to My Operations'}
          </button>
          <button
            type="button"
            onClick={onOpenChatTab}
            className="rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#F8F7FC] dark:bg-[#1E1E29] hover:bg-[#F1EFF9] dark:hover:bg-[#262635] px-4 py-2 text-xs font-semibold min-h-[40px] whitespace-nowrap"
          >
            {isMs
              ? `Chat Pasukan (${(businessOS.workChat || []).length})`
              : `Work Chat (${(businessOS.workChat || []).length})`}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-2xl border border-[#EAE7F2] dark:border-[#262634] bg-[#FBF9FD] dark:bg-[#16161F] p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
              <Wallet className="w-3.5 h-3.5 text-emerald-600" />
              <span>{isMs ? 'Komisen Saya' : 'My Commission'}</span>
            </div>
            <div className="text-base font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
              {currency} {(loggedInStaff.accruedCommission || 0).toFixed(2)}
            </div>
            <div className="text-[11px] font-mono text-slate-500">
              {loggedInStaff.commissionRatePct || 0}% · {isMs ? 'Dibayar' : 'Paid'}: {currency}{' '}
              {(loggedInStaff.paidCommission || 0).toFixed(2)}
            </div>
          </div>

          <div className="rounded-2xl border border-[#EAE7F2] dark:border-[#262634] bg-[#FBF9FD] dark:bg-[#16161F] p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
              <CalendarHeart className="w-3.5 h-3.5 text-rose-500" />
              <span>{isMs ? 'Cuti & MC' : 'Leave & MC'}</span>
            </div>
            <div className="text-base font-bold font-mono tabular-nums text-[#1D1C24] dark:text-[#F4F3F8]">
              {loggedInStaff.annualLeaveBalance}h · {loggedInStaff.mcBalance}h MC
            </div>
            <div className="text-[11px] text-slate-500 truncate">{loggedInStaff.shiftLabel}</div>
          </div>

          <div className="col-span-2 sm:col-span-1 rounded-2xl border border-[#EAE7F2] dark:border-[#262634] bg-[#FBF9FD] dark:bg-[#16161F] p-3.5 space-y-1.5">
            <div className="text-slate-500 dark:text-slate-400">{isMs ? 'Akses Tugas' : 'Role Access'}</div>
            <div className="text-[11px] text-slate-700 dark:text-slate-300 space-y-1">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${perms.canKeyInSale ? 'text-emerald-600' : 'text-slate-300 dark:text-slate-600'}`} />
                <span>{isMs ? 'Kaunter Bil' : 'Billing'}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${perms.canEditStock ? 'text-emerald-600' : 'text-slate-300 dark:text-slate-600'}`} />
                <span>{isMs ? 'Ubah Stok' : 'Edit Stock'}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${perms.canEditClinicalOrJobNotes ? 'text-emerald-600' : 'text-slate-300 dark:text-slate-600'}`} />
                <span>{isMs ? 'Ubah Rekod' : 'Edit Notes'}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-[#EAE7F2] dark:border-[#262634] bg-[#FBF9FD] dark:bg-[#16161F] p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
            <span className="flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-[#5B52EC] dark:text-[#9D96FF]" />
              <span>
                {isMs ? `Surat Rasmi Saya (${myLetters.length})` : `My Official Letters (${myLetters.length})`}
              </span>
            </span>
          </div>

          {myLetters.length === 0 ? (
            <p className="text-[11px] text-slate-500 leading-relaxed">
              {isMs
                ? 'Tiada surat rasmi dikeluarkan atas nama anda buat masa ini.'
                : 'No personal letters issued to your profile yet.'}
            </p>
          ) : (
            <div className="divide-y divide-[#EAE7F2] dark:divide-[#262634] max-h-28 overflow-y-auto">
              {myLetters.map((ltr) => (
                <button
                  key={ltr.id}
                  type="button"
                  onClick={() => setReadingLetter((cur) => (cur?.id === ltr.id ? null : ltr))}
                  className="w-full text-left py-1.5 text-xs hover:underline"
                >
                  <div className="font-semibold text-[#1D1C24] dark:text-[#F4F3F8] truncate">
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
            <div className="border-t border-[#EAE7F2] dark:border-[#262634] pt-2 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold truncate">{readingLetter.letterNo}</span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(`${readingLetter.subject}\n\n${readingLetter.body}`);
                      onNotify(isMs ? 'Surat disalin.' : 'Letter copied.');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E5E2EE] dark:border-[#2C2C3A] bg-white dark:bg-[#191922] px-2 py-0.5 text-[11px]"
                  >
                    <ClipboardCopy className="w-3 h-3" />
                    <span>{isMs ? 'Salin' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E5E2EE] dark:border-[#2C2C3A] bg-white dark:bg-[#191922] px-2 py-0.5 text-[11px]"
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
