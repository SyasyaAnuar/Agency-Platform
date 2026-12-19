import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Building2,
  Calculator,
  CalendarClock,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Clock,
  Download,
  FileText,
  KeyRound,
  Lock,
  LockOpen,
  LogOut,
  Megaphone,
  MessageCircle,
  MessageSquare,
  Package,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingCart,
  Sparkles,
  Trash2,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import { useAgency } from '../../context/AgencyContext';
import {
  ALL_MODULE_CODES,
  computeStatutoryPayroll,
  createBlueprintState,
  DEFAULT_FRIDAY_BREAK,
  getEffectiveStaffActionPermissions,
  INDUSTRY_BLUEPRINT_OPTIONS,
  normalizeBusinessOS,
} from '../../data/businessBlueprints';
import { OPS_COPY } from '../../data/i18n';
import {
  BusinessOSState,
  FridayBreakConfig,
  IndustryBlueprintId,
  OpsApprovalTask,
  OpsCatalogItem,
  OpsCustomerProfile,
  OpsEntitySlot,
  OpsItemCategory,
  OpsJobBooking,
  OpsModuleCode,
  OpsPaymentMethod,
  OpsSaleLine,
  OpsSaleRecord,
  OpsSupplierBill,
  PublicSiteBooking,
} from '../../types/agency';
import {
  createGoogleTask,
  decidePublicSiteBooking,
  draftRenewalFollowup,
  fetchPublicSiteBookings,
  generateIndustryBlueprint,
  runOpsAutopilot,
  scanIcOrVinWithAi,
  verifyProofPhotoWithAi,
} from '../../utils/aiClient';
import {
  allocateNextTaskCode,
  computeBusinessHoursDeadline,
  compressImageFileToDataUrl,
  deriveUnitCodePrefix,
  OfficeDeadlineRule,
} from '../../utils/opsEngineHelpers';
import { MarkdownBlock } from './MarkdownBlock';
import { OpsAdminExtras } from './OpsAdminExtras';
import { OpsAiStockIntake } from './OpsAiStockIntake';
import { OpsBarcodeScannerModal } from './OpsBarcodeScannerModal';
import { OpsCarwashKeysAndPhotos } from './OpsCarwashKeysAndPhotos';
import { OpsComplianceHub } from './OpsComplianceHub';
import { OpsFinancePocketBook } from './OpsFinancePocketBook';
import { OpsForemanAndChecklistModal } from './OpsForemanAndChecklistModal';
import { OpsGroupConsole } from './OpsGroupConsole';
import { OpsHrAndLettersSection } from './OpsHrAndLettersSection';
import { OpsJobsAndCrmTab } from './OpsJobsAndCrmTab';
import { OpsMarketingTab } from './OpsMarketingTab';
import { OpsQuotesSection } from './OpsQuotesSection';
import { OpsSmartScanTerminal } from './OpsSmartScanTerminal';
import { OpsTeamInboxAndAutomation } from './OpsTeamInboxAndAutomation';
import { OpsTeegaAndKnowledgeTab } from './OpsTeegaAndKnowledgeTab';
import { OpsIndustryFaceStrip, OpsUnitPortalGate } from './OpsUnitPortalGate';
import { OpsWorkChatPanel } from './OpsWorkChatPanel';

type OpsSubTab =
  | 'approvals'
  | 'scanTerminal'
  | 'pos'
  | 'jobs'
  | 'teamInbox'
  | 'foreman'
  | 'operations'
  | 'teega'
  | 'marketing'
  | 'hr'
  | 'finance'
  | 'chat';

function parseHhMmToMinutes(hhmm: string, fallbackMins: number): number {
  const m = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallbackMins;
  return Number(m[1]) * 60 + Number(m[2]);
}

function isWithinFridayBreak(cfg?: FridayBreakConfig): boolean {
  if (!cfg?.enabled) return false;
  const now = new Date();
  if (now.getDay() !== 5) return false;
  const curMins = now.getHours() * 60 + now.getMinutes();
  const startMins = parseHhMmToMinutes(cfg.startTime || '12:45', 12 * 60 + 45);
  const endMins = parseHhMmToMinutes(cfg.endTime || '14:45', 14 * 60 + 45);
  return curMins >= startMins && curMins < endMins;
}

function buildWaHref(phone: string, text: string): string {
  const digits = phone.replace(/[^0-9]/g, '');
  const intl = digits.startsWith('0') ? `60${digits.slice(1)}` : digits;
  const encoded = encodeURIComponent(text);
  return intl.length >= 9 ? `https://wa.me/${intl}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

function formatRm(currency: string, val: number): string {
  return `${currency} ${val.toFixed(2)}`;
}

function daysUntil(dateStr: string): number {
  const target = new Date(`${dateStr}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function todayDateStr(): string {
  return new Date().toISOString().slice(0, 10);
}

export const BusinessOSView: React.FC = () => {
  const {
    user,
    businessOS,
    saveBusinessOS,
    workspaceToken,
    language,
    workspaces,
    workspacesById,
    activeWorkspaceId,
    standaloneUnitId,
    setStandaloneUnitId,
    portalMode,
    industryScopeId,
    loggedInStaff,
    isOwnerSession,
    requiresPortalLogin,
    signInStaffByCredentials,
    unlockBossPortal,
    signOutStaffSession,
    enterPortalMode,
    exitPortalToHQ,
    switchBusinessWorkspace,
    getAuthIdToken,
    allocateUniqueReceiptNo,
    publishSharedOrgEvent,
    sharedOrg,
  } = useAgency();
  const t = OPS_COPY[language];

  const [viewScope, setViewScope] = useState<'group' | 'unit'>(() =>
    standaloneUnitId || activeWorkspaceId !== 'default' ? 'unit' : 'group'
  );
  const [subTab, setSubTab] = useState<OpsSubTab>('approvals');
  const [adminUnlocked, setAdminUnlocked] = useState<boolean>(() => !businessOS.adminPin);
  const [pinInput, setPinInput] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // AI Autopilot
  const [autopilotFocus, setAutopilotFocus] = useState('');
  const [runningAutopilot, setRunningAutopilot] = useState(false);

  // Industry switcher / AI customizer
  const [showIndustryPanel, setShowIndustryPanel] = useState(false);
  const [customIndustryDesc, setCustomIndustryDesc] = useState('');
  const [generatingIndustry, setGeneratingIndustry] = useState(false);

  // Approval Queue manual add & proof review
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDeadline, setNewTaskDeadline] = useState(todayDateStr());
  const [newTaskDeadlineNote, setNewTaskDeadlineNote] = useState('');
  const [newTaskAssignedTo, setNewTaskAssignedTo] = useState('');
  const [newTaskAmount, setNewTaskAmount] = useState('');
  const [newTaskRecipient, setNewTaskRecipient] = useState('');
  const [newTaskPriority, setNewTaskPriority] =
    useState<OpsApprovalTask['priority']>('approval-required');
  const [pushingTaskId, setPushingTaskId] = useState<string | null>(null);
  const [taskProofTargetId, setTaskProofTargetId] = useState<string | null>(null);
  const [verifyingTaskProofId, setVerifyingTaskProofId] = useState<string | null>(null);
  const taskProofInputRef = useRef<HTMLInputElement | null>(null);

  // POS & Records
  const [posSkuQuery, setPosSkuQuery] = useState('');
  const [cartLines, setCartLines] = useState<OpsSaleLine[]>([]);
  const [posCustomerName, setPosCustomerName] = useState('');
  const [posCustomerPhone, setPosCustomerPhone] = useState('');
  const [posRefCode, setPosRefCode] = useState('');
  const [posPayment, setPosPayment] = useState<OpsPaymentMethod>('Cash');
  const [posSplitEnabled, setPosSplitEnabled] = useState(false);
  const [posSecondaryPayment, setPosSecondaryPayment] = useState<OpsPaymentMethod>('QR / DuitNow');
  const [posPaidPrimary, setPosPaidPrimary] = useState('');
  const [posPaidSecondary, setPosPaidSecondary] = useState('');
  const [posWorkerIds, setPosWorkerIds] = useState<string[]>([]);
  const [posApplyStaffDiscount, setPosApplyStaffDiscount] = useState(false);
  const [posUseFreeWash, setPosUseFreeWash] = useState(false);
  const [posStaffId, setPosStaffId] = useState<string>('');
  const [recordSearch, setRecordSearch] = useState('');
  const [selectedReceipt, setSelectedReceipt] = useState<OpsSaleRecord | null>(null);
  const [countedCashInput, setCountedCashInput] = useState('');
  const [cashCloseNote, setCashCloseNote] = useState('');
  const [showPosQuickCust, setShowPosQuickCust] = useState(false);
  const [posQuickCustName, setPosQuickCustName] = useState('');
  const [posQuickCustPhone, setPosQuickCustPhone] = useState('');
  const [posQuickCustRef, setPosQuickCustRef] = useState('');
  const [posQuickCustTags, setPosQuickCustTags] = useState('');

  // Public site booking approval queue & MyKad/VIN Gemini OCR
  const [publicBookings, setPublicBookings] = useState<PublicSiteBooking[]>([]);
  const [loadingPublicBookings, setLoadingPublicBookings] = useState(false);
  const [decidingBookingId, setDecidingBookingId] = useState<string | null>(null);
  const [scanningDocMode, setScanningDocMode] = useState<'mykad' | 'vin' | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrConfidenceNote, setOcrConfidenceNote] = useState<string | null>(null);
  const ocrFileInputRef = useRef<HTMLInputElement | null>(null);

  // Quick Add Catalog Item & Retail Scanner
  const [newCatSku, setNewCatSku] = useState('');
  const [newCatName, setNewCatName] = useState('');
  const [newCatPrice, setNewCatPrice] = useState('');
  const [newCatCategory, setNewCatCategory] = useState<OpsItemCategory>('service');
  const [newCatEntity, setNewCatEntity] = useState<OpsEntitySlot>('entityA');
  const [scannerMode, setScannerMode] = useState<'pos' | 'register' | null>(null);

  // Stock / Vendor / Expiry Forms & Stock Take
  const [stockQuery, setStockQuery] = useState('');
  const [stockTakeMode, setStockTakeMode] = useState(false);
  const [showAiStockIntake, setShowAiStockIntake] = useState(false);
  const [stockCountDrafts, setStockCountDrafts] = useState<Record<string, string>>({});
  const [newStockName, setNewStockName] = useState('');
  const [newStockSku, setNewStockSku] = useState('');
  const [newStockRack, setNewStockRack] = useState('');
  const [newStockUnit, setNewStockUnit] = useState('unit');
  const [newStockQty, setNewStockQty] = useState('10');
  const [newStockMin, setNewStockMin] = useState('3');
  const [newStockCost, setNewStockCost] = useState('25');
  const [newStockSupplier, setNewStockSupplier] = useState('');

  const [newVendorName, setNewVendorName] = useState('');
  const [newVendorType, setNewVendorType] = useState('');
  const [newVendorContact, setNewVendorContact] = useState('');
  const [newVendorComm, setNewVendorComm] = useState('20');

  const [newExpName, setNewExpName] = useState('');
  const [newExpPhone, setNewExpPhone] = useState('');
  const [newExpRef, setNewExpRef] = useState('');
  const [newExpType, setNewExpType] = useState('Lesen / Pembaharuan');
  const [newExpDate, setNewExpDate] = useState(todayDateStr());
  const [newExpValue, setNewExpValue] = useState('450');
  const [draftingExpiryId, setDraftingExpiryId] = useState<string | null>(null);
  const [draftedRenewalMsg, setDraftedRenewalMsg] = useState<{
    id: string;
    customerName: string;
    phone?: string;
    text: string;
  } | null>(null);

  // HR & Payroll
  const [calcGrossInput, setCalcGrossInput] = useState('2500');
  const [selectedPayslipStaffId, setSelectedPayslipStaffId] = useState<string>('');
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffRole, setNewStaffRole] = useState('');
  const [newStaffSalary, setNewStaffSalary] = useState('1800');
  const [newStaffAllowance, setNewStaffAllowance] = useState('150');

  // Finance Expenses & Settings
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState<
    'Supplies' | 'Utilities' | 'Payroll' | 'Vendor Payout' | 'Rent' | 'Other'
  >('Supplies');
  const [expAmount, setExpAmount] = useState('');
  const [expEntity, setExpEntity] = useState<OpsEntitySlot>('entityA');
  const [settingsPinInput, setSettingsPinInput] = useState(businessOS.adminPin || '');

  const isAdminEffective = isOwnerSession && (!businessOS.adminPin || adminUnlocked);
  const staffPerms = useMemo(
    () => getEffectiveStaffActionPermissions(loggedInStaff, isAdminEffective),
    [isAdminEffective, loggedInStaff]
  );
  const currency = businessOS.currency || 'RM';

  const today = todayDateStr();
  const todaySales = useMemo(
    () => businessOS.sales.filter((s) => !s.voided && s.createdAt.slice(0, 10) === today),
    [businessOS.sales, today]
  );

  const todayTotal = useMemo(
    () => todaySales.reduce((sum, s) => sum + s.totalAmount, 0),
    [todaySales]
  );
  const todayEntityATotal = useMemo(
    () => todaySales.reduce((sum, s) => sum + s.entityATotal, 0),
    [todaySales]
  );
  const todayEntityBTotal = useMemo(
    () => todaySales.reduce((sum, s) => sum + s.entityBTotal, 0),
    [todaySales]
  );
  const todayCashSystemTotal = useMemo(
    () =>
      todaySales
        .filter((s) => s.paymentMethod === 'Cash')
        .reduce((sum, s) => sum + s.totalAmount, 0),
    [todaySales]
  );

  const lowStockItems = useMemo(
    () => businessOS.stock.filter((item) => item.quantity <= item.minLevel),
    [businessOS.stock]
  );

  const upcomingExpiries = useMemo(
    () => businessOS.expiries.filter((ex) => daysUntil(ex.expiryDate) <= 30),
    [businessOS.expiries]
  );

  const pendingApprovals = useMemo(
    () => businessOS.tasks.filter((t) => t.status !== 'Diluluskan & Selesai'),
    [businessOS.tasks]
  );

  const pendingTransferTotal = useMemo(
    () => pendingApprovals.reduce((sum, t) => sum + (Number(t.amountRm) || 0), 0),
    [pendingApprovals]
  );

  const fridayBreakCfg = businessOS.fridayBreak || DEFAULT_FRIDAY_BREAK;
  const isFridayBreakNow = isWithinFridayBreak(fridayBreakCfg);

  const currentMonthKey = today.slice(0, 7);
  const getStaffMedReimburseMonth = (staffId: string): number =>
    (businessOS.medicalClaims || [])
      .filter(
        (mc) =>
          mc.staffId === staffId &&
          mc.status === 'Approved' &&
          (mc.paidInPayrollMonth || mc.submittedAt.slice(0, 7)) === currentMonthKey
      )
      .reduce((sum, mc) => sum + (mc.approvedAmount || 0), 0);

  const payrollSummary = useMemo(() => {
    return businessOS.staff.reduce(
      (acc, member) => {
        const calc = computeStatutoryPayroll(member.baseSalary + member.allowance);
        const medReimburse = (businessOS.medicalClaims || [])
          .filter(
            (mc) =>
              mc.staffId === member.id &&
              mc.status === 'Approved' &&
              (mc.paidInPayrollMonth || mc.submittedAt.slice(0, 7)) === currentMonthKey
          )
          .reduce((sum, mc) => sum + (mc.approvedAmount || 0), 0);
        return {
          totalGross: acc.totalGross + calc.gross,
          totalNet: acc.totalNet + calc.netPay + medReimburse,
          totalMedicalReimburse: acc.totalMedicalReimburse + medReimburse,
          totalStatutory: acc.totalStatutory + calc.totalStatutoryRemittance,
        };
      },
      { totalGross: 0, totalNet: 0, totalMedicalReimburse: 0, totalStatutory: 0 }
    );
  }, [businessOS.medicalClaims, businessOS.staff, currentMonthKey]);

  const filteredSales = useMemo(() => {
    const q = recordSearch.trim().toLowerCase();
    if (!q) return businessOS.sales.slice(0, 30);
    return businessOS.sales.filter(
      (s) =>
        s.customerName.toLowerCase().includes(q) ||
        s.customerPhone.toLowerCase().includes(q) ||
        s.referenceCode.toLowerCase().includes(q) ||
        s.receiptNo.toLowerCase().includes(q)
    );
  }, [businessOS.sales, recordSearch]);

  const cartTotals = useMemo(() => {
    return cartLines.reduce(
      (acc, line) => {
        const sub = line.qty * line.unitPrice;
        return {
          total: acc.total + sub,
          entityA: acc.entityA + (line.entitySlot === 'entityA' ? sub : 0),
          entityB: acc.entityB + (line.entitySlot === 'entityB' ? sub : 0),
        };
      },
      { total: 0, entityA: 0, entityB: 0 }
    );
  }, [cartLines]);

  const updateState = async (patch: Partial<BusinessOSState>, toast?: string) => {
    setError(null);
    try {
      await saveBusinessOS({
        ...businessOS,
        ...patch,
      });
      if (toast) setNotice(toast);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save business workspace.');
    }
  };

  const handleUnlockAdmin = () => {
    if (!isOwnerSession) {
      setError(language === 'ms' ? 'Hanya Pemilik dibenarkan membuka mod Admin.' : 'Owner only.');
      return;
    }
    if (!businessOS.adminPin || pinInput.trim() === businessOS.adminPin) {
      setAdminUnlocked(true);
      setPinInput('');
      setError(null);
      setNotice('Mod Admin Owner dibuka.');
    } else {
      setError('PIN Admin salah.');
    }
  };

  const handleQuickAddPosCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!posQuickCustName.trim()) {
      setError(language === 'ms' ? 'Masukkan nama pelanggan baru.' : 'Enter new customer name.');
      return;
    }
    const cust: OpsCustomerProfile = {
      id: `cust-${Date.now()}`,
      name: posQuickCustName.trim(),
      phone: posQuickCustPhone.trim() || '-',
      referenceCode: posQuickCustRef.trim().toUpperCase() || '-',
      loyaltyPoints: 0,
      creditBalance: 0,
      totalSpent: 0,
      visitCount: 0,
      lastVisitAt: today,
      tags: posQuickCustTags.trim() || 'Kaunter',
    };
    setPosCustomerName(cust.name);
    setPosCustomerPhone(cust.phone === '-' ? '' : cust.phone);
    setPosRefCode(cust.referenceCode === '-' ? '' : cust.referenceCode);
    setPosQuickCustName('');
    setPosQuickCustPhone('');
    setPosQuickCustRef('');
    setPosQuickCustTags('');
    setShowPosQuickCust(false);
    await updateState(
      { customers: [cust, ...(businessOS.customers || [])] },
      language === 'ms'
        ? `Pelanggan "${cust.name}" didaftarkan & dipilih ke bil POS.`
        : `Customer "${cust.name}" registered & selected for checkout.`
    );
  };

  // ============================================================================
  // AI Autopilot & Approval Queue Handlers
  // ============================================================================
  const handleRunAutopilot = async () => {
    if (runningAutopilot) return;
    setRunningAutopilot(true);
    setError(null);
    setNotice(null);
    try {
      const snapshot = {
        today,
        todaySalesCount: todaySales.length,
        todayTotal,
        entityATotal: todayEntityATotal,
        entityBTotal: todayEntityBTotal,
        lowStockItems: lowStockItems.map((s) => ({
          name: s.name,
          qty: s.quantity,
          minLevel: s.minLevel,
          supplier: s.supplierName,
          estRestockCost: Math.max(1, s.minLevel * 2 - s.quantity) * s.unitCost,
        })),
        upcomingExpiries: upcomingExpiries.map((e) => ({
          customer: e.customerName,
          ref: e.referenceCode,
          type: e.expiryType,
          date: e.expiryDate,
          daysLeft: daysUntil(e.expiryDate),
          estValue: e.estimatedValue,
        })),
        vendorsWithPayables: businessOS.vendors.map((v) => ({
          name: v.name,
          accruedSales: v.accruedSales,
          netPayable: Math.round(v.accruedSales * (1 - v.commissionRatePct / 100) * 100) / 100,
          contractExpiry: v.contractExpiry,
        })),
        payrollEstimate: payrollSummary,
        pendingTasksExisting: pendingApprovals.map((t) => t.title),
      };

      const res = await runOpsAutopilot({
        businessName: businessOS.businessName,
        industrySubtitle: businessOS.industrySubtitle,
        currency,
        ownerInstruction: autopilotFocus.trim() || undefined,
        language,
        snapshot,
      });

      const existingTitles = new Set(businessOS.tasks.map((t) => t.title.toLowerCase()));
      const filteredSuggestions = (res.suggestedTasks || [])
        .filter((st) => st.title && !existingTitles.has(st.title.toLowerCase()))
        .slice(0, 5);
      const alloc = allocateNextTaskCode(businessOS, filteredSuggestions.length);
      const newlyQueued: OpsApprovalTask[] = filteredSuggestions.map((st, idx) => ({
        id: `ai-tsk-${Date.now()}-${idx}`,
        taskCode: alloc.codes[idx],
        deadline: st.deadline || today,
        title: st.title,
        source: 'AI Autopilot',
        department: st.department || 'Admin',
        priority: st.priority || 'approval-required',
        amountRm: Number(st.amountRm) || 0,
        recipientLabel: st.recipientLabel || '',
        aiDraftNote: st.aiDraftNote || '',
        status:
          st.priority === 'transfer-due' || st.priority === 'approval-required'
            ? 'Menunggu Kelulusan'
            : 'Baru',
        createdAt: new Date().toISOString(),
      }));

      const prevSnapshot: Partial<BusinessOSState> = {
        tasks: businessOS.tasks,
        taskSequenceCounter: businessOS.taskSequenceCounter,
        lastAiAutopilotReport: businessOS.lastAiAutopilotReport,
        lastAiAutopilotAt: businessOS.lastAiAutopilotAt,
      };

      await updateState(
        {
          unitCodePrefix: businessOS.unitCodePrefix || alloc.prefix,
          taskSequenceCounter: alloc.nextCounter,
          lastAiAutopilotReport: res.executiveSummary,
          lastAiAutopilotAt: new Date().toISOString(),
          tasks: [...newlyQueued, ...businessOS.tasks],
          auditLogs: [
            {
              id: `aud-ai-auto-${Date.now()}`,
              at: new Date().toISOString(),
              actor: 'AI Autopilot',
              action: `Jana ${newlyQueued.length} Tugasan & Ringkasan Bos`,
              detail: `${alloc.prefix} · ${newlyQueued.map((x) => x.taskCode).join(', ') || 'Ringkasan sahaja'}`,
              isAiAction: true,
              undoPatch: prevSnapshot,
            },
            ...(businessOS.auditLogs || []).slice(0, 59),
          ],
        },
        newlyQueued.length > 0
          ? `AI Autopilot selesai: ${newlyQueued.length} tugasan/kelulusan baru ditambah (${alloc.codes.join(', ')}).`
          : 'AI Autopilot selesai: Ringkasan Owner dikemas kini.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI Autopilot gagal dijalankan.');
    } finally {
      setRunningAutopilot(false);
    }
  };

  const handleLoadPublicBookings = async () => {
    if (!user) return;
    setLoadingPublicBookings(true);
    try {
      const token = await getAuthIdToken();
      if (!token) return;
      const res = await fetchPublicSiteBookings(token);
      setPublicBookings(res.bookings || []);
    } catch {
      // ignore background fetch errors on unconfigured environments
    } finally {
      setLoadingPublicBookings(false);
    }
  };

  useEffect(() => {
    if (user && subTab === 'approvals') {
      void handleLoadPublicBookings();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, subTab]);

  const handleDecidePublicBooking = async (
    booking: PublicSiteBooking,
    decision: 'approved' | 'rejected'
  ) => {
    setDecidingBookingId(booking.id);
    setError(null);
    try {
      const token = await getAuthIdToken();
      if (!token) {
        setError('Sila log masuk akaun Google di bahagian atas untuk mengesahkan tempahan laman web.');
        return;
      }
      await decidePublicSiteBooking(token, booking.id, decision);
      setPublicBookings((prev) =>
        prev.map((b) => (b.id === booking.id ? { ...b, status: decision } : b))
      );

      if (decision === 'approved') {
        const job: OpsJobBooking = {
          id: `job-web-${Date.now()}`,
          ticketNo: booking.bookingNo || `WEB-${Date.now().toString().slice(-4)}`,
          customerName: booking.customerName,
          customerPhone: booking.customerPhone,
          referenceCode: booking.plateOrRef || '-',
          serviceTitle: booking.serviceRequested,
          scheduledAt: booking.preferredDateTime || `${today} 10:00`,
          assignedStaff: businessOS.staff[0]?.name || 'Kaunter',
          stage: 'Booked',
          estimatedAmount: 0,
          notes: `Laman Web (${booking.unitSlug})${booking.notes ? ` · ${booking.notes}` : ''}`,
          source: 'public-site',
        };
        await updateState(
          {
            jobs: [job, ...(businessOS.jobs || [])],
            auditLogs: [
              {
                id: `aud-web-${Date.now()}`,
                at: new Date().toISOString(),
                actor: 'Owner',
                action: 'Public Booking Approved',
                detail: `${booking.bookingNo} · ${booking.customerName} (${booking.plateOrRef || '-'})`,
              },
              ...(businessOS.auditLogs || []).slice(0, 49),
            ],
          },
          `Tempahan laman web ${booking.bookingNo} diluluskan & dimasukkan ke Baris Gilir Kerja.`
        );
        if (sharedOrg) {
          void publishSharedOrgEvent({
            unitId: activeWorkspaceId,
            eventType: 'job',
            refNo: job.ticketNo,
            summary: `Tempahan Web Diluluskan: ${booking.serviceRequested}`,
            amount: 0,
            status: 'Booked',
            customerName: booking.customerName,
            plateOrRef: booking.plateOrRef,
          });
        }
      } else {
        setNotice(`Tempahan laman web ${booking.bookingNo} ditolak.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses tempahan laman web.');
    } finally {
      setDecidingBookingId(null);
    }
  };

  const handleScanDocImage = async (file: File | null, mode: 'mykad' | 'vin') => {
    if (!file) return;
    setOcrLoading(true);
    setError(null);
    setOcrConfidenceNote(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Gagal membaca gambar dokumen.'));
        reader.readAsDataURL(file);
      });
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      const res = await scanIcOrVinWithAi({
        imageBase64: base64,
        mimeType: file.type || 'image/jpeg',
        scanMode: mode,
      });
      if (mode === 'mykad') {
        if (res.fullName) setPosCustomerName(res.fullName);
        if (res.icNumber && !posRefCode.trim()) setPosRefCode(res.icNumber);
        setOcrConfidenceNote(
          `OCR MyKad (Kamera AI): ${res.fullName || '-'} · IC: ${res.icNumber || '-'}${res.confidenceNote ? ` · ${res.confidenceNote}` : ''}`
        );
      } else {
        const plateOrVin = res.plateNo || res.vinChassis;
        if (plateOrVin) setPosRefCode(plateOrVin.toUpperCase());
        setOcrConfidenceNote(
          `OCR VIN/Plat (Kamera AI): Plat ${res.plateNo || '-'} · Chasis/VIN ${res.vinChassis || '-'}${res.confidenceNote ? ` · ${res.confidenceNote}` : ''}`
        );
      }
      setNotice(
        mode === 'mykad'
          ? 'Maklumat MyKad dibaca melalui kamera AI. Sila semak sebelum simpan.'
          : 'Nombor plat/VIN dibaca melalui kamera AI. Sila semak sebelum simpan.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imbasan AI gagal.');
    } finally {
      setOcrLoading(false);
      setScanningDocMode(null);
    }
  };

  const handleApproveTask = async (task: OpsApprovalTask) => {
    const nowIso = new Date().toISOString();

    // Anti-self-approval integrity guard on medical claims
    let updatedMedicalClaims = businessOS.medicalClaims || [];
    if (task.linkedMedicalClaimId) {
      const targetClaim = updatedMedicalClaims.find((mc) => mc.id === task.linkedMedicalClaimId);
      if (targetClaim && loggedInStaff && targetClaim.staffId === loggedInStaff.id) {
        setError(
          'Sekatan integriti: Admin atau staf tidak boleh meluluskan tuntutan perubatan sendiri. Minta penyelia atau pemilik lain sahkan.'
        );
        return;
      }
      if (targetClaim && targetClaim.status === 'Pending') {
        updatedMedicalClaims = updatedMedicalClaims.map((mc) =>
          mc.id === task.linkedMedicalClaimId
            ? {
                ...mc,
                status: 'Approved' as const,
                approvedByStaffId: loggedInStaff?.id || 'owner',
                approvedByName: loggedInStaff?.name || 'Pemilik',
                paidInPayrollMonth: currentMonthKey,
              }
            : mc
        );
      }
    }

    let updatedPettyCash = businessOS.pettyCashVouchers || [];
    if (task.linkedPettyCashId) {
      updatedPettyCash = updatedPettyCash.map((pc) =>
        pc.id === task.linkedPettyCashId && pc.status === 'Pending'
          ? { ...pc, status: 'Approved' as const, approvedBy: loggedInStaff?.name || 'Pemilik' }
          : pc
      );
    }

    const updatedTasks = businessOS.tasks.map((t) =>
      t.id === task.id ? { ...t, status: 'Diluluskan & Selesai' as const, approvedAt: nowIso } : t
    );

    // Apply stock replenishment if task is linked to a restock PO
    let updatedStock = businessOS.stock;
    if (task.linkedStockId && (task.restockQty || 0) > 0) {
      updatedStock = businessOS.stock.map((stk) =>
        stk.id === task.linkedStockId ? { ...stk, quantity: stk.quantity + (task.restockQty || 0) } : stk
      );
    }

    // Apply Leave/MC balance deduction if linked to a leave request
    let updatedLeaves = businessOS.leaveRequests || [];
    let updatedStaff = businessOS.staff;
    if (task.linkedLeaveId) {
      const targetLeave = updatedLeaves.find((r) => r.id === task.linkedLeaveId);
      if (targetLeave && targetLeave.status === 'Pending') {
        updatedLeaves = updatedLeaves.map((r) =>
          r.id === task.linkedLeaveId ? { ...r, status: 'Approved' as const } : r
        );
        updatedStaff = updatedStaff.map((s) => {
          if (s.id !== targetLeave.staffId) return s;
          return targetLeave.type === 'MC'
            ? { ...s, mcBalance: Math.max(0, s.mcBalance - targetLeave.days) }
            : { ...s, annualLeaveBalance: Math.max(0, s.annualLeaveBalance - targetLeave.days) };
        });
      }
    }

    // Apply staff commission payout settlement if linked
    if (task.linkedStaffCommissionId && (task.amountRm || 0) > 0) {
      const amt = Number(task.amountRm) || 0;
      updatedStaff = updatedStaff.map((s) =>
        s.id === task.linkedStaffCommissionId
          ? {
              ...s,
              accruedCommission: Math.max(0, Math.round(((s.accruedCommission || 0) - amt) * 100) / 100),
              paidCommission: Math.round(((s.paidCommission || 0) + amt) * 100) / 100,
            }
          : s
      );
    }

    let updatedExpenses = businessOS.expenses;
    if ((task.amountRm || 0) > 0) {
      const cat: 'Supplies' | 'Utilities' | 'Payroll' | 'Vendor Payout' | 'Rent' | 'Other' =
        task.department.toLowerCase().includes('hr') ||
        task.title.toLowerCase().includes('gaji') ||
        task.title.toLowerCase().includes('komisen') ||
        task.title.toLowerCase().includes('kwsp')
          ? 'Payroll'
          : task.title.toLowerCase().includes('vendor')
          ? 'Vendor Payout'
          : task.priority === 'restock'
          ? 'Supplies'
          : 'Other';

      updatedExpenses = [
        {
          id: `exp-auto-${Date.now()}`,
          date: today,
          title: `${task.title}${task.recipientLabel ? ` (${task.recipientLabel})` : ''}`,
          category: cat,
          amount: Number(task.amountRm),
          entitySlot: 'entityA',
          approvedBy: 'Owner',
        },
        ...businessOS.expenses,
      ];
    }

    await updateState(
      {
        tasks: updatedTasks,
        stock: updatedStock,
        leaveRequests: updatedLeaves,
        medicalClaims: updatedMedicalClaims,
        pettyCashVouchers: updatedPettyCash,
        staff: updatedStaff,
        expenses: updatedExpenses,
        auditLogs: [
          {
            id: `aud-tsk-${Date.now()}`,
            at: nowIso,
            actor: 'Owner',
            action: 'Task Approved & Executed',
            detail: task.title,
          },
          ...(businessOS.auditLogs || []).slice(0, 49),
        ],
      },
      `Diluluskan: ${task.title}`
    );
  };

  const handleDeleteTask = async (taskId: string) => {
    await updateState({
      tasks: businessOS.tasks.filter((t) => t.id !== taskId),
    });
  };

  const handleAddManualTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    const alloc = allocateNextTaskCode(businessOS, 1);
    const item: OpsApprovalTask = {
      id: `tsk-${Date.now()}`,
      taskCode: alloc.codes[0],
      deadline: newTaskDeadline || today,
      deadlineRuleNote: newTaskDeadlineNote || undefined,
      title: newTaskTitle.trim(),
      source: 'Penyelia',
      department: 'Admin & Operasi',
      assignedTo: newTaskAssignedTo || undefined,
      priority: newTaskPriority,
      amountRm: Number(newTaskAmount) || 0,
      recipientLabel: newTaskRecipient.trim(),
      status:
        newTaskPriority === 'approval-required' || newTaskPriority === 'transfer-due'
          ? 'Menunggu Kelulusan'
          : 'Baru',
      createdAt: new Date().toISOString(),
    };
    setNewTaskTitle('');
    setNewTaskAmount('');
    setNewTaskRecipient('');
    setNewTaskDeadlineNote('');
    await updateState(
      {
        unitCodePrefix: businessOS.unitCodePrefix || alloc.prefix,
        taskSequenceCounter: alloc.nextCounter,
        tasks: [item, ...businessOS.tasks],
      },
      `Tugasan ${item.taskCode} ditambah ke senarai.`
    );
  };

  const handleApplyOfficeDeadlineRule = (rule: OfficeDeadlineRule) => {
    const res = computeBusinessHoursDeadline(rule, businessOS.fridayBreak?.enabled !== false);
    setNewTaskDeadline(res.date);
    setNewTaskDeadlineNote(res.note);
  };

  const handleUploadTaskProofPhoto = async (taskId: string, file: File | null) => {
    if (!file) return;
    try {
      const compressed = await compressImageFileToDataUrl(file, 520, 0.6);
      await updateState(
        {
          tasks: businessOS.tasks.map((tk) =>
            tk.id === taskId
              ? { ...tk, proofPhotoDataUrl: compressed, aiProofStatus: 'Pending' }
              : tk
          ),
        },
        language === 'ms' ? 'Foto bukti tugasan dimuat naik.' : 'Task proof photo uploaded.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses foto bukti.');
    } finally {
      setTaskProofTargetId(null);
    }
  };

  const handleVerifyTaskProofAi = async (task: OpsApprovalTask) => {
    if (!task.proofPhotoDataUrl || verifyingTaskProofId) return;
    setVerifyingTaskProofId(task.id);
    try {
      const res = await verifyProofPhotoWithAi({
        imageBase64: task.proofPhotoDataUrl,
        mimeType: 'image/jpeg',
        contextType: 'task',
        label: `${task.taskCode || task.id} · ${task.title}`,
        language,
      });
      await updateState(
        {
          tasks: businessOS.tasks.map((tk) =>
            tk.id === task.id
              ? { ...tk, aiProofStatus: res.status, aiProofNote: res.reason }
              : tk
          ),
          auditLogs: [
            {
              id: `aud-tsk-ai-${Date.now()}`,
              at: new Date().toISOString(),
              actor: 'AI Semak Bukti (Bos)',
              action: `Semak Bukti Tugasan: ${res.status}`,
              detail: `${task.taskCode || task.id} · ${task.title} — ${res.reason}`,
              isAiAction: true,
            },
            ...(businessOS.auditLogs || []).slice(0, 59),
          ],
        },
        language === 'ms' ? `Semakan foto AI: ${res.status}` : `AI verification: ${res.status}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyemak gambar bukti.');
    } finally {
      setVerifyingTaskProofId(null);
    }
  };

  const handlePushToGoogleTasks = async (task: OpsApprovalTask) => {
    if (!workspaceToken) {
      setError('Sila sambungkan Google Workspace di tab Admin dahulu untuk hantar ke Google Tasks.');
      return;
    }
    setPushingTaskId(task.id);
    try {
      await createGoogleTask(workspaceToken, {
        title: `${task.title}${task.amountRm ? ` (${currency} ${task.amountRm.toFixed(2)})` : ''}`,
        notes: [
          `Perniagaan: ${businessOS.businessName}`,
          `Jabatan: ${task.department}`,
          task.recipientLabel ? `Penerima: ${task.recipientLabel}` : '',
          task.aiDraftNote ? `Nota AI: ${task.aiDraftNote}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
        dueIso: task.deadline ? `${task.deadline}T09:00:00Z` : undefined,
      });
      setNotice(`"${task.title}" berjaya dihantar ke Google Tasks.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghantar ke Google Tasks.');
    } finally {
      setPushingTaskId(null);
    }
  };

  // ============================================================================
  // POS, Stock, Vendor & Cash Close Handlers
  // ============================================================================
  const handleAddToCart = (item: OpsCatalogItem) => {
    setCartLines((prev) => {
      const idx = prev.findIndex((l) => l.itemId === item.id);
      if (idx >= 0) {
        return prev.map((l, i) => (i === idx ? { ...l, qty: l.qty + 1 } : l));
      }
      return [
        ...prev,
        {
          itemId: item.id,
          name: item.name,
          qty: 1,
          unitPrice: item.price,
          entitySlot: item.entitySlot,
          category: item.category,
          linkedStockId: item.linkedStockId,
          linkedVendorId: item.linkedVendorId,
        },
      ];
    });
  };

  const handleAdjustCartQty = (itemId: string, delta: number) => {
    setCartLines((prev) =>
      prev
        .map((l) => (l.itemId === itemId ? { ...l, qty: l.qty + delta } : l))
        .filter((l) => l.qty > 0)
    );
  };

  const handleUpdateCartLinePrice = (itemId: string, rawPrice: string) => {
    const val = Math.max(0, Number(rawPrice) || 0);
    setCartLines((prev) => prev.map((l) => (l.itemId === itemId ? { ...l, unitPrice: val } : l)));
  };

  const handleTogglePosWorker = (staffId: string) => {
    setPosWorkerIds((prev) => {
      if (prev.includes(staffId)) return prev.filter((id) => id !== staffId);
      if (prev.length >= 2) return [prev[1], staffId];
      return [...prev, staffId];
    });
  };

  const matchedPosCustomer = useMemo(() => {
    const p = posCustomerPhone.trim();
    const n = posCustomerName.trim().toLowerCase();
    const ref = posRefCode.trim().toUpperCase();
    return (businessOS.customers || []).find(
      (c) =>
        (p && c.phone === p) ||
        (n && c.name.toLowerCase() === n) ||
        (ref && ref !== '-' && c.referenceCode.toUpperCase() === ref)
    );
  }, [businessOS.customers, posCustomerName, posCustomerPhone, posRefCode]);

  const posDiscountPreview = useMemo(() => {
    let freeWashDeduction = 0;
    if (posUseFreeWash) {
      const washLine = cartLines.find(
        (l) => l.category === 'service' && /cuci|wash|moto|polish/i.test(l.name)
      );
      if (washLine) freeWashDeduction = washLine.unitPrice;
    }
    const afterFreeWash = Math.max(0, cartTotals.total - freeWashDeduction);
    const staffDiscPct = posApplyStaffDiscount ? Math.max(0, businessOS.staffDiscountPct || 0) : 0;
    const staffDiscAmt =
      staffDiscPct > 0 ? Math.round(afterFreeWash * (staffDiscPct / 100) * 100) / 100 : 0;
    const totalDiscount = Math.round((freeWashDeduction + staffDiscAmt) * 100) / 100;
    const netTotal = Math.max(0, Math.round((cartTotals.total - totalDiscount) * 100) / 100);
    return { freeWashDeduction, staffDiscAmt, totalDiscount, netTotal };
  }, [businessOS.staffDiscountPct, cartLines, cartTotals.total, posApplyStaffDiscount, posUseFreeWash]);

  const handleCheckoutPOS = async () => {
    if (!staffPerms.canKeyInSale) {
      setError(
        language === 'ms'
          ? 'Akaun staf ini tidak mempunyai kebenaran Key-in jualan.'
          : 'Your staff account is not permitted to key-in sales.'
      );
      return;
    }
    if (isFridayBreakNow && fridayBreakCfg.blockCashierCheckout && !isAdminEffective) {
      setError(
        `Waktu Rehat Jumaat (${fridayBreakCfg.startTime}–${fridayBreakCfg.endTime}): Juruwang disekat daripada menyimpan bil. Admin boleh buka mod Admin jika perlu rekod kecemasan.`
      );
      return;
    }
    if (cartLines.length === 0) return;

    const nowIso = new Date().toISOString();
    const receiptNo = await allocateUniqueReceiptNo(activeWorkspaceId, 'RES');

    const selectedWorkers = businessOS.staff.filter((s) => posWorkerIds.includes(s.id)).slice(0, 2);
    const creditedStaff =
      selectedWorkers[0] ||
      loggedInStaff ||
      businessOS.staff.find((s) => s.id === posStaffId) ||
      businessOS.staff[0] ||
      null;

    const netTotal = posDiscountPreview.netTotal;
    const ratio = cartTotals.total > 0 ? netTotal / cartTotals.total : 1;
    const paidPrimary = posSplitEnabled ? Math.max(0, Number(posPaidPrimary) || 0) : netTotal;
    const paidSecondary = posSplitEnabled ? Math.max(0, Number(posPaidSecondary) || 0) : 0;
    const balanceDue = Math.max(0, Math.round((netTotal - paidPrimary - paidSecondary) * 100) / 100);

    const sale: OpsSaleRecord = {
      id: `sale-${Date.now()}`,
      receiptNo,
      createdAt: nowIso,
      customerName: posCustomerName.trim() || 'Pelanggan Tunai',
      customerPhone: posCustomerPhone.trim(),
      referenceCode: posRefCode.trim().toUpperCase(),
      paymentMethod: posPayment,
      secondaryPaymentMethod: posSplitEnabled && paidSecondary > 0 ? posSecondaryPayment : undefined,
      paidAmountPrimary: Math.round(paidPrimary * 100) / 100,
      paidAmountSecondary: paidSecondary > 0 ? Math.round(paidSecondary * 100) / 100 : undefined,
      balanceDue: balanceDue > 0 ? balanceDue : undefined,
      discountAmount: posDiscountPreview.totalDiscount > 0 ? posDiscountPreview.totalDiscount : undefined,
      staffDiscountApplied: posApplyStaffDiscount || undefined,
      loyaltyFreeWashUsed: posUseFreeWash || undefined,
      workerStaffIds: selectedWorkers.length > 0 ? selectedWorkers.map((w) => w.id) : creditedStaff ? [creditedStaff.id] : [],
      workerNames:
        selectedWorkers.length > 0
          ? selectedWorkers.map((w) => w.name)
          : creditedStaff
          ? [creditedStaff.name]
          : [],
      lines: cartLines,
      totalAmount: netTotal,
      entityATotal: Math.round(cartTotals.entityA * ratio * 100) / 100,
      entityBTotal: Math.round(cartTotals.entityB * ratio * 100) / 100,
      staffId: creditedStaff?.id,
      staffName:
        selectedWorkers.length > 0
          ? selectedWorkers.map((w) => w.name).join(' & ')
          : creditedStaff?.name,
    };

    // Auto-deduct stock & generate restock alert tasks if threshold crossed
    const autoRestockTasks: OpsApprovalTask[] = [];
    const existingPendingTitles = new Set(pendingApprovals.map((t) => t.title.toLowerCase()));

    const nextStock = businessOS.stock.map((stk) => {
      const usedQty = cartLines
        .filter((l) => l.linkedStockId === stk.id)
        .reduce((sum, l) => sum + l.qty, 0);
      if (usedQty <= 0) return stk;
      const newQty = Math.max(0, stk.quantity - usedQty);
      if (newQty <= stk.minLevel) {
        const orderTitle = `Order ${stk.name} (Stok rendah: ${newQty} ${stk.unit})`;
        if (!existingPendingTitles.has(orderTitle.toLowerCase())) {
          existingPendingTitles.add(orderTitle.toLowerCase());
          const orderCount = Math.max(2, stk.minLevel * 2 - newQty);
          autoRestockTasks.push({
            id: `tsk-stk-${Date.now()}-${stk.id}`,
            deadline: today,
            title: orderTitle,
            source: 'SISTEM',
            department: 'Stok & Bekalan',
            priority: 'restock',
            amountRm: orderCount * stk.unitCost,
            recipientLabel: `${stk.supplierName || 'Pembekal'} (${orderCount} ${stk.unit})`,
            aiDraftNote: `Mohon restock ${orderCount} ${stk.unit} ${stk.name}.`,
            linkedStockId: stk.id,
            restockQty: orderCount,
            status: 'Menunggu Kelulusan',
            createdAt: nowIso,
          });
        }
      }
      return { ...stk, quantity: newQty };
    });

    // Auto-credit vendor accrued sales
    const nextVendors = businessOS.vendors.map((v) => {
      const vendorGross = cartLines
        .filter((l) => l.linkedVendorId === v.id)
        .reduce((sum, l) => sum + l.qty * l.unitPrice, 0);
      if (vendorGross <= 0) return v;
      return {
        ...v,
        accruedSales: Math.round((v.accruedSales + vendorGross) * 100) / 100,
      };
    });

    // Auto-credit staff sales commission (0% if commissionEnabled === false, or split equally across max 2 workers)
    const commTargetIds =
      selectedWorkers.length > 0
        ? selectedWorkers.map((w) => w.id)
        : creditedStaff
        ? [creditedStaff.id]
        : [];
    const commissionActive = businessOS.commissionEnabled !== false;
    const nextStaff =
      commissionActive && commTargetIds.length > 0
        ? businessOS.staff.map((stf) => {
            if (!commTargetIds.includes(stf.id)) return stf;
            const pct = stf.commissionRatePct || 0;
            if (pct <= 0) return stf;
            const commAmt = Math.round(((netTotal * (pct / 100)) / commTargetIds.length) * 100) / 100;
            return {
              ...stf,
              accruedCommission: Math.round(((stf.accruedCommission || 0) + commAmt) * 100) / 100,
            };
          })
        : businessOS.staff;

    // Auto-sync CRM Customer Directory, Loyalty Wash Stamps & Partial Balance Due
    const existingCustomers = businessOS.customers || [];
    const cleanCustName = posCustomerName.trim();
    const cleanCustPhone = posCustomerPhone.trim();
    const earnedPoints = Math.max(1, Math.floor(sale.totalAmount / 10));
    const washLinesCount = cartLines
      .filter((l) => l.category === 'service' && /cuci|wash|moto|polish/i.test(l.name))
      .reduce((s, l) => s + l.qty, 0);
    let nextCustomers: OpsCustomerProfile[] = existingCustomers;

    if (cleanCustName || cleanCustPhone || posRefCode.trim()) {
      const idx = existingCustomers.findIndex(
        (c) =>
          (cleanCustPhone && c.phone === cleanCustPhone) ||
          (cleanCustName && c.name.toLowerCase() === cleanCustName.toLowerCase()) ||
          (posRefCode.trim() && c.referenceCode.toUpperCase() === posRefCode.trim().toUpperCase())
      );
      if (idx >= 0) {
        nextCustomers = existingCustomers.map((c, i) => {
          if (i !== idx) return c;
          const prevStamps = c.loyaltyWashStamps || 0;
          const nextStamps = posUseFreeWash
            ? Math.max(0, prevStamps - 9) + Math.max(0, washLinesCount - 1)
            : prevStamps + washLinesCount;
          return {
            ...c,
            visitCount: c.visitCount + 1,
            totalSpent: Math.round((c.totalSpent + sale.totalAmount) * 100) / 100,
            loyaltyPoints: c.loyaltyPoints + earnedPoints,
            loyaltyWashStamps: nextStamps,
            creditBalance: Math.round(((c.creditBalance || 0) + balanceDue) * 100) / 100,
            lastVisitAt: today,
            referenceCode: posRefCode.trim().toUpperCase() || c.referenceCode,
          };
        });
      } else {
        nextCustomers = [
          {
            id: `cust-${Date.now()}`,
            name: cleanCustName || 'Pelanggan Tunai',
            phone: cleanCustPhone || '-',
            referenceCode: posRefCode.trim().toUpperCase() || '-',
            loyaltyPoints: earnedPoints,
            loyaltyWashStamps: washLinesCount,
            visitCount: 1,
            totalSpent: sale.totalAmount,
            creditBalance: balanceDue,
            lastVisitAt: today,
            tags: 'POS',
          },
          ...existingCustomers,
        ];
      }
    }

    setCartLines([]);
    setPosCustomerName('');
    setPosCustomerPhone('');
    setPosRefCode('');
    setPosSplitEnabled(false);
    setPosPaidPrimary('');
    setPosPaidSecondary('');
    setPosWorkerIds([]);
    setPosApplyStaffDiscount(false);
    setPosUseFreeWash(false);
    setSelectedReceipt(sale);

    await updateState(
      {
        sales: [sale, ...businessOS.sales],
        stock: nextStock,
        vendors: nextVendors,
        staff: nextStaff,
        customers: nextCustomers,
        tasks: [...autoRestockTasks, ...businessOS.tasks],
        auditLogs: [
          {
            id: `aud-pos-${Date.now()}`,
            at: nowIso,
            actor: sale.staffName || (isAdminEffective ? 'Admin / Kaunter' : 'Juruwang'),
            action: 'POS Sale Recorded',
            detail: `${receiptNo} · ${sale.customerName} (${formatRm(currency, sale.totalAmount)})${
              balanceDue > 0 ? ` · Baki ${formatRm(currency, balanceDue)}` : ''
            }`,
          },
          ...(businessOS.auditLogs || []).slice(0, 49),
        ],
      },
      `Jualan ${receiptNo} (${formatRm(currency, sale.totalAmount)}) disimpan.`
    );

    if (sharedOrg) {
      void publishSharedOrgEvent({
        unitId: activeWorkspaceId,
        eventType: 'sale',
        refNo: receiptNo,
        summary: sale.lines.map((l) => `${l.name}×${l.qty}`).join(', '),
        amount: sale.totalAmount,
        status: balanceDue > 0 ? `Baki ${formatRm(currency, balanceDue)}` : 'Selesai',
        customerName: sale.customerName,
        plateOrRef: sale.referenceCode,
        workerNames: sale.workerNames,
        paymentSummary: sale.secondaryPaymentMethod
          ? `${sale.paymentMethod} + ${sale.secondaryPaymentMethod}`
          : sale.paymentMethod,
      });
    }
  };

  const handleVoidReceipt = async (sale: OpsSaleRecord) => {
    if (sale.voided) return;
    const nowIso = new Date().toISOString();
    const nextSales = businessOS.sales.map((s) =>
      s.id === sale.id ? { ...s, voided: true, voidReason: 'Dibatalkan oleh Admin/Owner' } : s
    );

    // Restore stock
    const nextStock = businessOS.stock.map((stk) => {
      const restoreQty = sale.lines
        .filter((l) => l.linkedStockId === stk.id)
        .reduce((sum, l) => sum + l.qty, 0);
      return restoreQty > 0 ? { ...stk, quantity: stk.quantity + restoreQty } : stk;
    });

    // Reverse vendor accrued sales
    const nextVendors = businessOS.vendors.map((v) => {
      const vendorGross = sale.lines
        .filter((l) => l.linkedVendorId === v.id)
        .reduce((sum, l) => sum + l.qty * l.unitPrice, 0);
      return vendorGross > 0
        ? { ...v, accruedSales: Math.max(0, Math.round((v.accruedSales - vendorGross) * 100) / 100) }
        : v;
    });

    // Reverse credited staff accrued commission
    const nextStaff = sale.staffId
      ? businessOS.staff.map((stf) => {
          if (stf.id !== sale.staffId) return stf;
          const pct = stf.commissionRatePct || 0;
          const commAmt = Math.round(sale.totalAmount * (pct / 100) * 100) / 100;
          return {
            ...stf,
            accruedCommission: Math.max(0, Math.round(((stf.accruedCommission || 0) - commAmt) * 100) / 100),
          };
        })
      : businessOS.staff;

    setSelectedReceipt({ ...sale, voided: true });
    await updateState(
      {
        sales: nextSales,
        stock: nextStock,
        vendors: nextVendors,
        staff: nextStaff,
        auditLogs: [
          {
            id: `aud-void-${Date.now()}`,
            at: nowIso,
            actor: 'Owner / Admin',
            action: 'Receipt Voided & Reversed',
            detail: `${sale.receiptNo} (${formatRm(currency, sale.totalAmount)}) dibatalkan; stok, vendor & komisen diselaraskan.`,
          },
          ...(businessOS.auditLogs || []).slice(0, 49),
        ],
      },
      `Resit ${sale.receiptNo} dibatalkan (Void) & stok dipulihkan.`
    );
  };

  const handleCloseCounter = async () => {
    const counted = Number(countedCashInput);
    if (Number.isNaN(counted)) {
      setError('Masukkan jumlah tunai laci yang dikira.');
      return;
    }
    const variance = Math.round((counted - todayCashSystemTotal) * 100) / 100;
    const closeRec = {
      id: `close-${Date.now()}`,
      closedAt: new Date().toISOString(),
      systemCash: Math.round(todayCashSystemTotal * 100) / 100,
      countedCash: counted,
      variance,
      note: cashCloseNote.trim() || 'Tutup kaunter harian',
      closedBy: isAdminEffective ? 'Admin / Owner' : 'Juruwang',
    };

    const extraTask: OpsApprovalTask[] =
      Math.abs(variance) >= 1
        ? [
            {
              id: `tsk-var-${Date.now()}`,
              deadline: today,
              title: `Semak perbezaan tunai Tutup Kaunter (${variance >= 0 ? '+' : ''}${formatRm(currency, variance)})`,
              source: 'SISTEM',
              department: 'Finance & Payment',
              priority: 'approval-required',
              amountRm: Math.abs(variance),
              recipientLabel: 'Kaunter Tunai',
              status: 'Menunggu Kelulusan',
              createdAt: new Date().toISOString(),
            },
          ]
        : [];

    setCountedCashInput('');
    setCashCloseNote('');
    await updateState(
      {
        cashCloses: [closeRec, ...businessOS.cashCloses],
        tasks: [...extraTask, ...businessOS.tasks],
      },
      'Laporan Tutup Kaunter direkodkan.'
    );
  };

  // ============================================================================
  // Stock, Vendor, Expiry & HR Helpers
  // ============================================================================
  const handleQueueVendorPayout = async (vendorId: string) => {
    const v = businessOS.vendors.find((item) => item.id === vendorId);
    if (!v || v.accruedSales <= 0) return;
    const netPayout = Math.round(v.accruedSales * (1 - v.commissionRatePct / 100) * 100) / 100;
    const task: OpsApprovalTask = {
      id: `tsk-ven-${Date.now()}`,
      deadline: today,
      title: `Transfer bayaran vendor ${v.name} (Jualan ${formatRm(currency, v.accruedSales)}, komisen ${v.commissionRatePct}%)`,
      source: 'SISTEM',
      department: 'Finance & Payment',
      priority: 'transfer-due',
      amountRm: netPayout,
      recipientLabel: `${v.name} (${v.contact || 'Vendor'})`,
      aiDraftNote: `Penyata Vendor ${v.name}: Jualan kasar ${formatRm(currency, v.accruedSales)} - komisen ${v.commissionRatePct}% = Bersih ${formatRm(currency, netPayout)}.`,
      status: 'Menunggu Kelulusan',
      createdAt: new Date().toISOString(),
    };
    const nextVendors = businessOS.vendors.map((item) =>
      item.id === v.id
        ? {
            ...item,
            accruedSales: 0,
            paidOutTotal: Math.round((item.paidOutTotal + netPayout) * 100) / 100,
          }
        : item
    );
    await updateState(
      {
        vendors: nextVendors,
        tasks: [task, ...businessOS.tasks],
      },
      `Permintaan transfer ${v.name} (${formatRm(currency, netPayout)}) dihantar ke Owner.`
    );
    setSubTab('approvals');
  };

  const handleDraftExpiryWhatsapp = async (recId: string) => {
    const rec = businessOS.expiries.find((e) => e.id === recId);
    if (!rec) return;
    setDraftingExpiryId(recId);
    setError(null);
    try {
      const msg = await draftRenewalFollowup({
        businessName: businessOS.businessName,
        customerName: rec.customerName,
        referenceCode: rec.referenceCode,
        expiryType: rec.expiryType,
        expiryDate: rec.expiryDate,
        estimatedValue: rec.estimatedValue,
        currency,
        language,
      });
      setDraftedRenewalMsg({ id: rec.id, customerName: rec.customerName, phone: rec.phone, text: msg });
      await updateState({
        expiries: businessOS.expiries.map((e) =>
          e.id === rec.id ? { ...e, remindedAt: new Date().toISOString() } : e
        ),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjana mesej WhatsApp.');
    } finally {
      setDraftingExpiryId(null);
    }
  };

  const handleQueuePayrollToOwner = async () => {
    const nowIso = new Date().toISOString();
    const monthLabel = new Date().toLocaleDateString('en-MY', { month: '2-digit', year: 'numeric' });
    const salaryTask: OpsApprovalTask = {
      id: `tsk-sal-${Date.now()}`,
      deadline: today,
      title: `Transfer gaji ${monthLabel} (${businessOS.staff.length} staf)`,
      source: 'SISTEM',
      department: 'HR & Staff',
      priority: 'transfer-due',
      amountRm: Math.round(payrollSummary.totalNet * 100) / 100,
      recipientLabel: `${businessOS.staff.length} kakitangan (Gaji bersih)`,
      aiDraftNote: `Jumlah kasar ${formatRm(currency, payrollSummary.totalGross)} · Bersih transfer ${formatRm(
        currency,
        payrollSummary.totalNet
      )}${
        payrollSummary.totalMedicalReimburse > 0
          ? ` (termasuk bayaran balik perubatan ${formatRm(
              currency,
              payrollSummary.totalMedicalReimburse
            )} luar KWSP/PERKESO/EIS)`
          : ''
      }`,
      status: 'Menunggu Kelulusan',
      createdAt: nowIso,
    };
    const statutoryTask: OpsApprovalTask = {
      id: `tsk-stat-${Date.now() + 1}`,
      deadline: today,
      title: `Bayar KWSP/PERKESO/EIS ${monthLabel}`,
      source: 'SISTEM',
      department: 'Finance & Payment',
      priority: 'transfer-due',
      amountRm: Math.round(payrollSummary.totalStatutory * 100) / 100,
      recipientLabel: 'KWSP i-Akaun & PERKESO Assist',
      aiDraftNote: 'Caruman pekerja + majikan dikira daripada modul Kalkulator Gaji.',
      status: 'Menunggu Kelulusan',
      createdAt: nowIso,
    };

    await updateState(
      { tasks: [salaryTask, statutoryTask, ...businessOS.tasks] },
      'Peringatan Transfer Gaji & KWSP/PERKESO/EIS dihantar ke Kelulusan Owner.'
    );
    setSubTab('approvals');
  };

  // ============================================================================
  // Industry Preset Switcher & AI Generator
  // ============================================================================
  const handleApplyPreset = async (id: IndustryBlueprintId) => {
    const fresh = createBlueprintState(id);
    await updateState(
      {
        ...fresh,
        tier: businessOS.tier || fresh.tier,
        parentWorkspaceId: businessOS.parentWorkspaceId,
        allowedModules: businessOS.allowedModules || fresh.allowedModules,
        allowPayrollInHr: businessOS.allowPayrollInHr ?? fresh.allowPayrollInHr,
        adminPin: businessOS.adminPin || '',
      },
      `Templat industri "${fresh.businessName}" diaktifkan.`
    );
    setShowIndustryPanel(false);
    setSelectedReceipt(null);
  };

  const handleGenerateCustomIndustry = async () => {
    if (!customIndustryDesc.trim() || generatingIndustry) return;
    setGeneratingIndustry(true);
    setError(null);
    try {
      const bp = await generateIndustryBlueprint(customIndustryDesc.trim(), language);
      const nowIso = new Date().toISOString();
      const stockMapped = (bp.stock || []).map((s, idx) => ({
        id: `stk-${Date.now()}-${idx}`,
        name: s.name,
        unit: s.unit || 'unit',
        quantity: Number(s.quantity) || 5,
        minLevel: Number(s.minLevel) || 3,
        unitCost: Number(s.unitCost) || 20,
        supplierName: s.supplierName || 'Pembekal Utama',
      }));
      const vendorsMapped = (bp.vendors || []).map((v, idx) => ({
        id: `ven-${Date.now()}-${idx}`,
        name: v.name,
        productType: v.productType || 'Pembekal',
        contact: v.contact || '',
        commissionRatePct: Number(v.commissionRatePct) || 15,
        accruedSales: 0,
        paidOutTotal: 0,
        contractExpiry: today,
      }));

      const nextState: BusinessOSState = normalizeBusinessOS({
        businessName: bp.businessName || 'Perniagaan Saya',
        industryId: 'custom-industry',
        industrySubtitle: bp.industrySubtitle || customIndustryDesc.trim(),
        currency: 'RM',
        entityALabel: bp.entityALabel || 'Operasi Utama',
        entityBLabel: bp.entityBLabel || 'Unit Sekunder',
        recordCodeLabel: bp.recordCodeLabel || 'No. Rujukan / Pesanan',
        expiryCategoryLabel: bp.expiryCategoryLabel || 'Pembaharuan / Lesen / Kontrak',
        adminPin: businessOS.adminPin || '',
        tier: businessOS.tier,
        parentWorkspaceId: businessOS.parentWorkspaceId,
        allowedModules: businessOS.allowedModules || ALL_MODULE_CODES,
        allowPayrollInHr: businessOS.allowPayrollInHr,
        catalog: (bp.catalog || []).map((c, idx) => ({
          id: `cat-${Date.now()}-${idx}`,
          name: c.name,
          category: c.category || 'service',
          price: Number(c.price) || 10,
          entitySlot: c.entitySlot || 'entityA',
          active: true,
        })),
        stock: stockMapped,
        vendors: vendorsMapped,
        expiries: [],
        sales: [],
        expenses: [],
        staff: (bp.staff || []).map((st, idx) => ({
          id: `stf-${Date.now()}-${idx}`,
          name: st.name,
          role: st.role,
          department: st.department || 'Operasi',
          baseSalary: Number(st.baseSalary) || 1800,
          allowance: Number(st.allowance) || 150,
          shiftLabel: st.shiftLabel || 'Penuh (9am - 6pm)',
          clockedIn: false,
          annualLeaveBalance: 12,
          mcBalance: 10,
          kpiScore: 90,
        })),
        tasks: [
          {
            id: `tsk-init-${Date.now()}`,
            deadline: today,
            title: `Semak tetapan awal & katalog ${bp.businessName}`,
            source: 'AI Autopilot',
            department: 'Admin',
            priority: 'approval-required',
            amountRm: 0,
            recipientLabel: 'Owner',
            status: 'Menunggu Kelulusan',
            createdAt: nowIso,
          },
        ],
        cashCloses: [],
        updatedAt: nowIso,
      });

      await updateState(nextState, `Sistem AI dijana khas untuk "${nextState.businessName}".`);
      setCustomIndustryDesc('');
      setShowIndustryPanel(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjana templat industri.');
    } finally {
      setGeneratingIndustry(false);
    }
  };

  const handleExportSalesCsv = () => {
    const header = ['ReceiptNo', 'Date', 'Customer', 'Phone', 'Reference', 'Payment', 'Total', 'EntityA', 'EntityB'];
    const rows = businessOS.sales.map((s) => [
      s.receiptNo,
      s.createdAt,
      `"${s.customerName.replace(/"/g, '""')}"`,
      `"${s.customerPhone.replace(/"/g, '""')}"`,
      `"${s.referenceCode.replace(/"/g, '""')}"`,
      s.paymentMethod,
      s.totalAmount.toFixed(2),
      s.entityATotal.toFixed(2),
      s.entityBTotal.toFixed(2),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wayline-sales-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPayrollCsv = () => {
    const header = [
      'PayeeType',
      'Name',
      'RoleOrProduct',
      'Department',
      'GrossOrAccrued',
      'EmployeeStatutory',
      'MedicalReimburseNonStatutory',
      'NetBankTransfer',
      'Reference',
    ];
    const staffRows = businessOS.staff.map((m) => {
      const calc = computeStatutoryPayroll(m.baseSalary + m.allowance);
      const medReimburse = getStaffMedReimburseMonth(m.id);
      return [
        'STAFF_SALARY',
        `"${m.name.replace(/"/g, '""')}"`,
        `"${m.role.replace(/"/g, '""')}"`,
        `"${m.department.replace(/"/g, '""')}"`,
        calc.gross.toFixed(2),
        (calc.kwspEmployee + calc.perkesoEmployee + calc.eisEmployee).toFixed(2),
        medReimburse.toFixed(2),
        (calc.netPay + medReimburse).toFixed(2),
        `SALARY-${today.slice(0, 7)}`,
      ];
    });
    const vendorRows = businessOS.vendors
      .filter((v) => v.accruedSales > 0)
      .map((v) => {
        const net = Math.round(v.accruedSales * (1 - v.commissionRatePct / 100) * 100) / 100;
        return [
          'VENDOR_PAYOUT',
          `"${v.name.replace(/"/g, '""')}"`,
          `"${v.productType.replace(/"/g, '""')}"`,
          'Consignment',
          v.accruedSales.toFixed(2),
          `${v.commissionRatePct}% Comm`,
          '0.00',
          net.toFixed(2),
          `VENDOR-${today}`,
        ];
      });
    const csv = [header.join(','), ...staffRows.map((r) => r.join(',')), ...vendorRows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wayline-bank-transfer-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice(language === 'ms' ? 'Jadual Pindahan Bank (CSV) dimuat turun.' : 'Bulk Bank Transfer CSV downloaded.');
  };

  const handleQueueBillToOwner = async (bill: OpsSupplierBill) => {
    const task: OpsApprovalTask = {
      id: `tsk-bill-${Date.now()}`,
      deadline: bill.dueDate || today,
      title: `Bayar Bil Pembekal ${bill.billNo} (${bill.supplierName})`,
      source: 'SISTEM',
      department: 'Finance & Payment',
      priority: 'transfer-due',
      amountRm: bill.amount,
      recipientLabel: bill.supplierName,
      aiDraftNote: `Invois ${bill.billNo} · Tarikh akhir ${bill.dueDate} · ${formatRm(currency, bill.amount)}`,
      status: 'Menunggu Kelulusan',
      createdAt: new Date().toISOString(),
    };
    const nextBills = (businessOS.supplierBills || []).map((b) =>
      b.id === bill.id ? { ...b, status: 'Queued' as const } : b
    );
    await updateState(
      {
        supplierBills: nextBills,
        tasks: [task, ...businessOS.tasks],
        auditLogs: [
          {
            id: `aud-bill-${Date.now()}`,
            at: new Date().toISOString(),
            actor: 'Admin',
            action: 'Supplier Bill Queued for Transfer',
            detail: `${bill.billNo} · ${bill.supplierName} (${formatRm(currency, bill.amount)})`,
          },
          ...(businessOS.auditLogs || []).slice(0, 49),
        ],
      },
      `Bil ${bill.billNo} dihantar ke Kelulusan Owner.`
    );
    setSubTab('approvals');
  };

  const calcPreview = computeStatutoryPayroll(Number(calcGrossInput) || 0);
  const payslipStaff =
    businessOS.staff.find((s) => s.id === selectedPayslipStaffId) || businessOS.staff[0] || null;

  const isStandaloneMode = Boolean(standaloneUnitId) || portalMode !== 'none';
  const effectiveScope: 'group' | 'unit' = !isOwnerSession || isStandaloneMode ? 'unit' : viewScope;
  const canBossUnlock = !sharedOrg || sharedOrg.role !== 'staff';
  const unitModules = businessOS.allowedModules || ALL_MODULE_CODES;
  const staffModules = loggedInStaff?.allowedModules;
  const intersected =
    staffModules && staffModules.length > 0
      ? unitModules.filter((m) => staffModules.includes(m))
      : unitModules;
  const activeModules = intersected.length > 0 ? intersected : (['F'] as OpsModuleCode[]);
  const workChatCount = (businessOS.workChat || []).length;
  const unreadTeamInboxCount = (businessOS.teamInboxThreads || []).reduce(
    (sum, th) => sum + (th.unreadCount || 0),
    0
  );
  const pendingStoreOrders = (businessOS.stockReorders || []).filter(
    (r) => r.status !== 'Stock Received'
  ).length;
  const moduleTabDefs: ReadonlyArray<{
    id: OpsSubTab;
    code: OpsModuleCode;
    label: string;
    icon: typeof CheckCircle2;
  }> = [
    { id: 'approvals', code: 'A', label: t.tabApprovals(pendingApprovals.length), icon: CheckCircle2 },
    {
      id: 'scanTerminal',
      code: 'B',
      label:
        language === 'ms'
          ? `Terminal Imbas${pendingStoreOrders > 0 ? ` (${pendingStoreOrders})` : ''}`
          : `Scan Terminal${pendingStoreOrders > 0 ? ` (${pendingStoreOrders})` : ''}`,
      icon: Camera,
    },
    { id: 'pos', code: 'B', label: t.tabPos, icon: ShoppingCart },
    { id: 'jobs', code: 'C', label: t.tabJobs, icon: CalendarClock },
    {
      id: 'teamInbox',
      code: 'C',
      label:
        language === 'ms'
          ? `Peti Masuk & Automasi${unreadTeamInboxCount > 0 ? ` (${unreadTeamInboxCount})` : ''}`
          : `Team Inbox & CRM${unreadTeamInboxCount > 0 ? ` (${unreadTeamInboxCount})` : ''}`,
      icon: MessageCircle,
    },
    {
      id: 'foreman',
      code: 'C',
      label: language === 'ms' ? 'Bengkel 45-Titik' : 'Foreman 45-Pt',
      icon: Wrench,
    },
    { id: 'operations', code: 'D', label: t.tabOps, icon: Package },
    {
      id: 'teega',
      code: 'D',
      label: language === 'ms' ? 'Teega & Panduan SOP' : 'Teega & SOP',
      icon: BookOpen,
    },
    { id: 'marketing', code: 'E', label: t.tabMarketing, icon: Megaphone },
    { id: 'hr', code: 'F', label: t.tabHr, icon: Users },
    { id: 'finance', code: 'G', label: isAdminEffective ? t.tabFinance : t.tabFinanceLocked, icon: Wallet },
  ];
  const chatTabDef = {
    id: 'chat' as const,
    label: language === 'ms' ? `Chat Rasmi (${workChatCount})` : `Work Chat (${workChatCount})`,
    icon: MessageSquare,
  };
  const allowedTabs: ReadonlyArray<{
    id: OpsSubTab;
    label: string;
    icon: typeof CheckCircle2;
  }> = [...moduleTabDefs.filter((tab) => activeModules.includes(tab.code)), chatTabDef];

  const effectiveSubTab: OpsSubTab = allowedTabs.some((tab) => tab.id === subTab)
    ? subTab
    : allowedTabs[0]?.id || 'chat';

  const handleOpenUnitFromGroup = async (workspaceId: string, standalone: boolean) => {
    setSelectedReceipt(null);
    if (standalone) {
      await enterPortalMode('unit', workspaceId);
    } else {
      await switchBusinessWorkspace(workspaceId);
      setStandaloneUnitId(null);
      setViewScope('unit');
    }
  };

  if (requiresPortalLogin) {
    return (
      <div className="space-y-4">
        {error && (
          <div className="max-w-md mx-auto rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-sm text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)} className="text-xs font-medium underline">
              Tutup
            </button>
          </div>
        )}
        <OpsUnitPortalGate
          portalMode={portalMode}
          industryScopeId={industryScopeId}
          businessOS={businessOS}
          activeWorkspaceId={activeWorkspaceId}
          workspacesById={workspacesById}
          language={language}
          canBossUnlock={canBossUnlock}
          onSelectWorkspace={switchBusinessWorkspace}
          onStaffLoginSubmit={signInStaffByCredentials}
          onBossUnlockSubmit={(pin) => {
            const res = unlockBossPortal(pin);
            if (res.ok) {
              setAdminUnlocked(true);
              setViewScope('unit');
              setNotice(language === 'ms' ? 'Mod Bos/Owner dibuka.' : 'Boss / Owner view unlocked.');
            }
            return res;
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6 min-w-0">
      {/* Top Business Header & Group / Unit Mode Switcher */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3.5 sm:gap-4 border-b border-[#EAE7F2] dark:border-[#262634] pb-4 min-w-0">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-[#5B52EC] dark:text-[#9D96FF]">
              {effectiveScope === 'group'
                ? language === 'ms'
                  ? 'Pusat Pengurusan Kumpulan'
                  : 'Group Management Hub'
                : t.headerKicker}
            </span>
            <span aria-hidden="true">·</span>
            <span>{today}</span>
            <span aria-hidden="true">·</span>
            <span>{isAdminEffective ? t.ownerUnlocked : t.staffLocked}</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1D1C24] dark:text-[#F4F3F8] truncate">
            {effectiveScope === 'group'
              ? language === 'ms'
                ? 'Ibu Pejabat & Semua Bisnes'
                : 'Group HQ & All Subsidiaries'
              : businessOS.businessName}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {effectiveScope === 'group'
              ? language === 'ms'
                ? 'Pantau semua syarikat dan cawangan, urus pasukan serta tetapkan akses setiap divisyen'
                : 'Oversee all subsidiaries and branches, manage teams & configure division access'
              : `${businessOS.industrySubtitle} · ${businessOS.entityALabel} & ${businessOS.entityBLabel}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto min-w-0">
          {isOwnerSession && !isStandaloneMode && (
            <div className="grid grid-cols-2 sm:inline-flex items-center w-full sm:w-auto rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#F2EFF9] dark:bg-[#1C1C27] p-0.5 min-h-[40px]">
              <button
                type="button"
                onClick={() => setViewScope('group')}
                className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors text-center truncate ${
                  effectiveScope === 'group'
                    ? 'bg-white dark:bg-[#2A2A3B] text-[#1D1C24] dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {language === 'ms' ? 'Semua Bisnes (HQ)' : 'Group HQ Overview'}
              </button>
              <button
                type="button"
                onClick={() => setViewScope('unit')}
                className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors text-center truncate ${
                  effectiveScope === 'unit'
                    ? 'bg-white dark:bg-[#2A2A3B] text-[#1D1C24] dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {language === 'ms' ? 'App Unit Semasa' : 'Unit App'}
              </button>
            </div>
          )}

          {isOwnerSession && isStandaloneMode && (
            <button
              type="button"
              onClick={async () => {
                await exitPortalToHQ();
                setViewScope('group');
              }}
              className="rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-white dark:bg-[#191922] px-3 py-2 text-xs font-semibold text-[#5B52EC] dark:text-[#9D96FF] min-h-[40px] whitespace-nowrap"
            >
              {language === 'ms' ? 'Kembali ke HQ Kumpulan' : 'Exit Unit App -> HQ'}
            </button>
          )}

          {isOwnerSession && workspaces.length > 1 && effectiveScope === 'unit' && (
            <select
              aria-label={language === 'ms' ? 'Pilih cawangan atau bisnes' : 'Switch business workspace'}
              value={activeWorkspaceId}
              onChange={(e) => void switchBusinessWorkspace(e.target.value)}
              className="rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-white dark:bg-[#191922] px-3 py-2 text-xs sm:text-sm font-medium text-[#1D1C24] dark:text-slate-200 min-h-[40px]"
            >
              {workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.tier === 'division' ? `↳ ${w.businessName}` : w.businessName}
                </option>
              ))}
            </select>
          )}

          {isOwnerSession && !isStandaloneMode && (
            <button
              type="button"
              onClick={() => setShowIndustryPanel((v) => !v)}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-white dark:bg-[#191922] hover:bg-[#F5F3FA] dark:hover:bg-[#232330] px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 min-h-[40px] whitespace-nowrap"
            >
              <Building2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-[#5B52EC] dark:text-[#9D96FF]" />
              <span className="truncate">{t.switchIndustryBtn}</span>
            </button>
          )}

          {isOwnerSession && !isStandaloneMode && effectiveScope === 'unit' && (
            <button
              type="button"
              onClick={() => void enterPortalMode('unit', activeWorkspaceId)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-white dark:bg-[#191922] hover:bg-[#F5F3FA] dark:hover:bg-[#232330] px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 min-h-[40px] whitespace-nowrap"
            >
              <KeyRound className="w-3.5 h-3.5 text-emerald-600" />
              <span>{language === 'ms' ? 'Muka Portal Staf' : 'Staff Portal View'}</span>
            </button>
          )}

          {loggedInStaff && (
            <button
              type="button"
              onClick={() => {
                signOutStaffSession();
                setNotice(language === 'ms' ? 'Sesi staf ditutup.' : 'Staff session ended.');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#5B52EC]/30 bg-[#EFEDFF] dark:bg-[#25224A] px-3.5 py-2 text-xs font-semibold text-[#4A41DB] dark:text-[#C5C0FF] min-h-[40px] whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>
                {loggedInStaff.name} · {language === 'ms' ? 'Keluar' : 'Logout'}
              </span>
            </button>
          )}

          {isOwnerSession && businessOS.adminPin ? (
            <button
              type="button"
              onClick={() => {
                if (adminUnlocked) {
                  setAdminUnlocked(false);
                  if (subTab === 'finance') setSubTab('pos');
                  setNotice(t.staffLocked);
                } else {
                  setSubTab('finance');
                  setViewScope('unit');
                }
              }}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-white dark:bg-[#191922] hover:bg-[#F5F3FA] dark:hover:bg-[#232330] px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 min-h-[40px] whitespace-nowrap"
            >
              {adminUnlocked ? (
                <>
                  <LockOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-emerald-600" />
                  <span className="truncate">{t.lockAdminBtn}</span>
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-amber-600" />
                  <span className="truncate">{t.unlockAdminBtn}</span>
                </>
              )}
            </button>
          ) : null}
        </div>
      </div>

      {/* Notices & Errors */}
      {error && (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-sm text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-xs font-medium underline">
            Tutup
          </button>
        </div>
      )}
      {notice && (
        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-3">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-xs font-medium underline">
            OK
          </button>
        </div>
      )}

      {/* Multi-Industry Blueprint Picker + AI Generator Panel (Owner Only) */}
      {isOwnerSession && showIndustryPanel && (
        <div className="boutique-card rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                {t.industryPanelTitle}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                {t.industryPanelDesc}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowIndustryPanel(false)}
              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 px-2 py-1"
            >
              {t.close}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {INDUSTRY_BLUEPRINT_OPTIONS.map((opt) => {
              const active = businessOS.industryId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => void handleApplyPreset(opt.id)}
                  className={`text-left rounded-2xl border p-4 transition-colors ${
                    active
                      ? 'border-[#5B52EC] bg-[#EFEDFF]/70 dark:bg-[#25224A]'
                      : 'border-[#EAE7F2] dark:border-[#262634] hover:bg-[#F7F5FC] dark:hover:bg-[#21212D]'
                  }`}
                >
                  <div className="font-semibold text-sm text-[#1D1C24] dark:text-[#F4F3F8]">
                    {opt.name}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                    {opt.tagline}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="border-t border-[#EAE7F2] dark:border-[#262634] pt-4 space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t.customIndustryLabel}
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={customIndustryDesc}
                onChange={(e) => setCustomIndustryDesc(e.target.value)}
                placeholder={t.customIndustryPlaceholder}
                className="flex-1 rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-[#FAFAFC] dark:bg-[#14141B] px-3 py-2 text-sm min-h-[42px]"
              />
              <button
                type="button"
                disabled={generatingIndustry || !customIndustryDesc.trim()}
                onClick={() => void handleGenerateCustomIndustry()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#5B52EC] hover:bg-[#4A41DB] disabled:opacity-50 px-4 py-2 text-xs sm:text-sm font-semibold text-white min-h-[42px] whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                <span>{generatingIndustry ? t.generatingIndustry : t.generateIndustryBtn}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {effectiveScope === 'group' ? (
        <OpsGroupConsole
          today={today}
          currency={currency}
          isAdminEffective={isAdminEffective}
          onOpenUnitWorkspace={handleOpenUnitFromGroup}
          onNotify={(msg) => setNotice(msg)}
          onError={(msg) => setError(msg)}
        />
      ) : (
        <>
          {loggedInStaff ? (
            <OpsIndustryFaceStrip
              businessOS={businessOS}
              language={language}
              currency={currency}
              loggedInStaff={loggedInStaff}
              onNotify={(msg) => setNotice(msg)}
              onOpenChatTab={() => setSubTab('chat')}
              onOpenJobsOrPos={() =>
                setSubTab(
                  activeModules.includes('C') ? 'jobs' : activeModules.includes('B') ? 'pos' : 'hr'
                )
              }
            />
          ) : (
            /* 5-Metric Executive Operational KPI Strip for Boss / Owner */
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="boutique-card rounded-2xl p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">{t.kpiTodaySales}</div>
                <div className="text-xl font-bold tabular-nums font-mono text-[#1D1C24] dark:text-[#F4F3F8] mt-1">
                  {formatRm(currency, todayTotal)}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                  {businessOS.entityALabel}: {formatRm(currency, todayEntityATotal)} · {businessOS.entityBLabel}: {formatRm(currency, todayEntityBTotal)}
                </div>
              </div>

              <div className="boutique-card rounded-2xl p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">{t.kpiTodayJobs}</div>
                <div className="text-xl font-bold tabular-nums font-mono text-[#1D1C24] dark:text-[#F4F3F8] mt-1">
                  {todaySales.length}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {t.kpiTotalRecords}: {businessOS.sales.length}
                </div>
              </div>

              <div className="boutique-card rounded-2xl p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">{t.kpiExpiring}</div>
                <div
                  className={`text-xl font-bold tabular-nums font-mono mt-1 ${
                    upcomingExpiries.length > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600'
                  }`}
                >
                  {upcomingExpiries.length}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                  {businessOS.expiryCategoryLabel}
                </div>
              </div>

              <div className="boutique-card rounded-2xl p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">{t.kpiLowStock}</div>
                <div
                  className={`text-xl font-bold tabular-nums font-mono mt-1 ${
                    lowStockItems.length > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600'
                  }`}
                >
                  {lowStockItems.length}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {t.kpiOutOfStockItems(businessOS.stock.length)}
                </div>
              </div>

              <div className="col-span-2 lg:col-span-1 boutique-card rounded-2xl p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">{t.kpiPendingApprovals}</div>
                <div
                  className={`text-xl font-bold tabular-nums font-mono mt-1 ${
                    pendingApprovals.length > 0 ? 'text-[#5B52EC] dark:text-[#9D96FF]' : 'text-emerald-600'
                  }`}
                >
                  {pendingApprovals.length}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400 mt-1">
                  {t.kpiEstimated}: {formatRm(currency, pendingTransferTotal)}
                </div>
              </div>
            </div>
          )}

          {/* Permission-Filtered Sub-navigation Tabs */}
          <div className="boutique-card flex items-center gap-1 p-1.5 rounded-2xl overflow-x-auto">
            {allowedTabs.map((tab) => {
              const Icon = tab.icon;
              const active = effectiveSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-xl transition-all whitespace-nowrap shrink-0 min-h-[40px] ${
                    active
                      ? 'bg-[#5B52EC] text-white shadow-sm font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-[#1D1C24] dark:hover:text-white hover:bg-[#F5F3FA] dark:hover:bg-[#232330]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* ==================================================================== */}
          {/* TAB 1 (MODULE A): OWNER KELULUSAN, TRANSFER & AI AUTOPILOT QUEUE     */}
          {/* ==================================================================== */}
          {effectiveSubTab === 'approvals' && (
        <div className="space-y-6">
          {/* Tempahan Masuk Dari Laman Web Pelanggan (?site=1) */}
          <div className="boutique-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                  {language === 'ms'
                    ? 'Tempahan Laman Web Pelanggan (?site=1) — Menunggu Kelulusan Pemilik'
                    : 'Public Website Bookings (?site=1) — Owner Approval Queue'}
                </h2>
                <p className="text-xs text-[#6B6A7A] dark:text-[#A4A3B5]">
                  {language === 'ms'
                    ? 'Semua tempahan pelanggan daripada laman web awam perlu diluluskan oleh pemilik dahulu sebelum masuk ke baris gilir kaunter.'
                    : 'All customer bookings submitted on the public storefront wait for Owner approval before joining counter queues.'}
                </p>
              </div>
              <button
                type="button"
                disabled={loadingPublicBookings || !user}
                onClick={() => void handleLoadPublicBookings()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8E5F1] dark:border-[#262634] px-3.5 py-2 text-xs font-semibold hover:bg-[#FAF9FC] dark:hover:bg-[#222230] disabled:opacity-50 min-h-[38px]"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingPublicBookings ? 'animate-spin' : ''}`} />
                <span>{language === 'ms' ? 'Muat Tempahan Web' : 'Refresh Web Bookings'}</span>
              </button>
            </div>

            {!user ? (
              <p className="text-xs text-[#6B6A7A] dark:text-[#A4A3B5]">
                {language === 'ms'
                  ? 'Log masuk akaun Google di bar atas untuk memuatkan dan meluluskan tempahan dari laman web awam.'
                  : 'Sign in with Google at the top bar to load and approve public website bookings.'}
              </p>
            ) : publicBookings.filter((b) => b.status === 'pending-owner-approval').length === 0 ? (
              <p className="text-xs text-[#6B6A7A] dark:text-[#A4A3B5]">
                {language === 'ms'
                  ? 'Tiada tempahan baharu dari laman web yang menunggu kelulusan.'
                  : 'No pending public website bookings right now.'}
              </p>
            ) : (
              <div className="divide-y divide-[#E8E5F1] dark:divide-[#262634]">
                {publicBookings
                  .filter((b) => b.status === 'pending-owner-approval')
                  .map((b) => (
                    <div key={b.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-0.5 text-xs">
                        <div className="font-semibold text-sm text-[#1D1C24] dark:text-[#F4F3F8]">
                          {b.bookingNo} · {b.customerName} ({b.plateOrRef || '-'})
                        </div>
                        <div className="text-[#6B6A7A] dark:text-[#A4A3B5]">
                          {b.unitSlug} · {b.serviceRequested} · {b.preferredDateTime} · Tel: {b.customerPhone}
                        </div>
                        {b.notes && <div className="text-[#6B6A7A]">{b.notes}</div>}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={decidingBookingId === b.id}
                          onClick={() => void handleDecidePublicBooking(b, 'approved')}
                          className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-semibold min-h-[38px]"
                        >
                          {language === 'ms' ? 'Lulus & Masuk Kerja' : 'Approve to Jobs'}
                        </button>
                        <button
                          type="button"
                          disabled={decidingBookingId === b.id}
                          onClick={() => void handleDecidePublicBooking(b, 'rejected')}
                          className="rounded-xl border border-rose-300 text-rose-600 px-3.5 py-2 text-xs font-semibold min-h-[38px]"
                        >
                          {language === 'ms' ? 'Tolak' : 'Reject'}
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>

          {/* AI Autopilot Runner (Owner Only) */}
          {isOwnerSession && (
            <div className="boutique-card rounded-3xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                    {t.autopilotTitle}
                  </h2>
                  <p className="text-xs text-[#6B6A7A] dark:text-[#A4A3B5] mt-0.5">
                    {t.autopilotDesc}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={runningAutopilot}
                  onClick={() => void handleRunAutopilot()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#5B52EC] hover:bg-[#4940D6] disabled:opacity-50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white min-h-[42px] whitespace-nowrap shrink-0 shadow-sm transition-colors"
                >
                  <RefreshCw className={`w-4 h-4 ${runningAutopilot ? 'animate-spin' : ''}`} />
                  <span>{runningAutopilot ? t.autopilotScanning : t.autopilotScanBtn}</span>
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={autopilotFocus}
                  onChange={(e) => setAutopilotFocus(e.target.value)}
                  placeholder={t.autopilotPlaceholder}
                  className="flex-1 rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-3.5 py-2.5 text-sm min-h-[42px]"
                />
              </div>

              {businessOS.lastAiAutopilotReport && (
                <div className="rounded-2xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs text-[#6B6A7A] dark:text-[#A4A3B5]">
                    <span className="font-semibold text-[#1D1C24] dark:text-[#F4F3F8]">
                      {t.executiveBrief}
                    </span>
                    {businessOS.lastAiAutopilotAt && (
                      <span>
                        {t.updatedLabel}: {new Date(businessOS.lastAiAutopilotAt).toLocaleString()}
                      </span>
                    )}
                  </div>
                  <div className="text-sm text-[#1D1C24] dark:text-[#E5E4F0]">
                    <MarkdownBlock content={businessOS.lastAiAutopilotReport} />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Pending Approvals & Transfers Table */}
          <div className="boutique-card rounded-3xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E8E5F1] dark:border-[#262634] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                  {t.tasksTitle(businessOS.tasks.length)}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t.tasksDesc}
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              <input
                ref={taskProofInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  e.target.value = '';
                  if (taskProofTargetId) {
                    void handleUploadTaskProofPhoto(taskProofTargetId, f);
                  }
                }}
              />
              {businessOS.tasks.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  {t.emptyTasks}
                </div>
              ) : (
                businessOS.tasks.map((task, idx) => {
                  const done = task.status === 'Diluluskan & Selesai';
                  const displayCode =
                    task.taskCode ||
                    `${(businessOS.unitCodePrefix || deriveUnitCodePrefix(businessOS.businessName, businessOS.industryId))}-${String(
                      businessOS.tasks.length - idx
                    ).padStart(4, '0')}`;
                  return (
                    <div key={task.id} className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono font-bold text-[#5B52EC] dark:text-[#A5A0FF]">
                            {displayCode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{task.deadline}</span>
                          <span aria-hidden="true">·</span>
                          <span>{task.source}</span>
                          <span aria-hidden="true">·</span>
                          <span>{task.department}</span>
                          {task.assignedTo && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-[#1D1C24] dark:text-[#F4F3F8]">
                                {task.assignedTo}
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-semibold ${
                              done
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : task.priority === 'transfer-due' || task.priority === 'approval-required'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-blue-600 dark:text-blue-400'
                            }`}
                          >
                            {task.status}
                          </span>
                        </div>
                        <div
                          className={`text-sm font-semibold ${
                            done
                              ? 'line-through text-slate-400 dark:text-slate-500'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {task.title}
                        </div>
                        {task.deadlineRuleNote && (
                          <div className="text-[11px] text-slate-500">{task.deadlineRuleNote}</div>
                        )}
                        {(task.recipientLabel || (task.amountRm || 0) > 0) && (
                          <div className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                            {task.recipientLabel ? `Penerima: ${task.recipientLabel}` : ''}
                            {task.recipientLabel && (task.amountRm || 0) > 0 ? ' · ' : ''}
                            {(task.amountRm || 0) > 0 ? `Jumlah: ${formatRm(currency, Number(task.amountRm))}` : ''}
                          </div>
                        )}
                        {task.aiDraftNote && (
                          <div className="text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 rounded-lg px-3 py-2 mt-1">
                            {task.aiDraftNote}
                          </div>
                        )}
                        {task.proofPhotoDataUrl && (
                          <div className="flex items-center gap-2.5 pt-1">
                            <img
                              src={task.proofPhotoDataUrl}
                              alt={task.title}
                              className="w-12 h-12 rounded-xl object-cover border border-[#E8E5F1] dark:border-[#262634]"
                            />
                            <div className="text-[11px] text-slate-600 dark:text-slate-300">
                              <div className="font-semibold">
                                {language === 'ms' ? 'Bukti Foto Kerja' : 'Work Proof Photo'}
                                {task.aiProofStatus && task.aiProofStatus !== 'Pending'
                                  ? ` · AI: ${task.aiProofStatus}`
                                  : ''}
                              </div>
                              {task.aiProofNote && <div className="text-slate-500">{task.aiProofNote}</div>}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {!done && (
                          <select
                            aria-label="Task status"
                            value={task.status}
                            onChange={(e) => {
                              const nextSt = e.target.value as OpsApprovalTask['status'];
                              if (nextSt === 'Diluluskan & Selesai' && !isAdminEffective) return;
                              void updateState({
                                tasks: businessOS.tasks.map((tk) =>
                                  tk.id === task.id ? { ...tk, status: nextSt } : tk
                                ),
                              });
                            }}
                            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs min-h-[38px]"
                          >
                            <option value="Baru">Baru</option>
                            <option value="Sedang dibuat">Sedang dibuat</option>
                            <option value="Menunggu Kelulusan">Menunggu Kelulusan</option>
                          </select>
                        )}
                        {!done && (
                          <button
                            type="button"
                            onClick={() => {
                              setTaskProofTargetId(task.id);
                              taskProofInputRef.current?.click();
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px]"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>{language === 'ms' ? 'Bukti Foto' : 'Proof'}</span>
                          </button>
                        )}
                        {isOwnerSession && task.proofPhotoDataUrl && (
                          <button
                            type="button"
                            disabled={verifyingTaskProofId === task.id}
                            onClick={() => void handleVerifyTaskProofAi(task)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#5B52EC]/30 text-[#5B52EC] dark:text-[#A5A0FF] px-3 py-1.5 text-xs font-semibold hover:bg-[#EFEDFF] dark:hover:bg-[#5B52EC]/15 min-h-[38px] disabled:opacity-50"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>
                              {verifyingTaskProofId === task.id
                                ? 'Menyemak...'
                                : language === 'ms'
                                ? 'Semak Foto AI'
                                : 'AI Check'}
                            </span>
                          </button>
                        )}
                        {task.aiDraftNote && (
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard.writeText(task.aiDraftNote || '');
                              setNotice('OK');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px]"
                          >
                            <ClipboardCopy className="w-3.5 h-3.5" />
                            <span>{t.copyNote}</span>
                          </button>
                        )}
                        {workspaceToken && !done && (
                          <button
                            type="button"
                            disabled={pushingTaskId === task.id}
                            onClick={() => void handlePushToGoogleTasks(task)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px]"
                          >
                            <span>{pushingTaskId === task.id ? t.sending : 'Google Tasks'}</span>
                          </button>
                        )}
                        {!done && (
                          <button
                            type="button"
                            onClick={() => void handleApproveTask(task)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-1.5 text-xs font-semibold min-h-[38px]"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{(task.amountRm || 0) > 0 ? t.approveTransfer : t.approveDone}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDeleteTask(task.id)}
                          aria-label="Delete task"
                          className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 p-2 text-slate-400 hover:text-red-600 min-h-[38px] min-w-[38px]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Quick Add Manual Task with Office-Hours Deadline Rule */}
            <form
              onSubmit={(e) => void handleAddManualTask(e)}
              className="p-4 sm:px-5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 space-y-2.5"
            >
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                <span>{language === 'ms' ? 'Tarikh akhir ikut waktu operasi:' : 'Auto office-hours deadline:'}</span>
                <button
                  type="button"
                  onClick={() => handleApplyOfficeDeadlineRule('today-shift')}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-medium hover:border-[#5B52EC]"
                >
                  {language === 'ms' ? 'Syif Hari Ini' : 'Today Shift'}
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyOfficeDeadlineRule('1-working-day')}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-medium hover:border-[#5B52EC]"
                >
                  {language === 'ms' ? '+1 Hari Kerja' : '+1 Working Day'}
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyOfficeDeadlineRule('3-working-days')}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-medium hover:border-[#5B52EC]"
                >
                  {language === 'ms' ? '+3 Hari Kerja' : '+3 Working Days'}
                </button>
                {newTaskDeadlineNote && (
                  <span className="text-[#5B52EC] dark:text-[#A5A0FF] font-medium">· {newTaskDeadlineNote}</span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2">
                <input
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder={t.addTaskPlaceholder}
                  className="lg:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs min-h-[40px]"
                />
                <select
                  value={newTaskAssignedTo}
                  onChange={(e) => setNewTaskAssignedTo(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs min-h-[40px]"
                >
                  <option value="">{language === 'ms' ? 'Tugaskan staf (pilihan)' : 'Assign staff (optional)'}</option>
                  {businessOS.staff.map((stf) => (
                    <option key={stf.id} value={stf.name}>
                      {stf.name} ({stf.role})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newTaskRecipient}
                  onChange={(e) => setNewTaskRecipient(e.target.value)}
                  placeholder={t.recipientPlaceholder}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs min-h-[40px]"
                />
                <input
                  type="number"
                  step="0.01"
                  value={newTaskAmount}
                  onChange={(e) => setNewTaskAmount(e.target.value)}
                  placeholder={t.amountPlaceholder(currency)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono min-h-[40px]"
                />
                <input
                  type="date"
                  value={newTaskDeadline}
                  onChange={(e) => setNewTaskDeadline(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono min-h-[40px]"
                />
                <div className="flex gap-2">
                  <select
                    value={newTaskPriority}
                    onChange={(e) => setNewTaskPriority(e.target.value as OpsApprovalTask['priority'])}
                    className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-xs min-h-[40px]"
                  >
                    <option value="approval-required">{t.prioApproval}</option>
                    <option value="transfer-due">{t.prioTransfer}</option>
                    <option value="restock">{t.prioRestock}</option>
                    <option value="routine">{t.prioRoutine}</option>
                  </select>
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center rounded-xl bg-[#5B52EC] hover:bg-[#4940D6] text-white px-3.5 py-2 text-xs font-semibold min-h-[40px] transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 1B: TERMINAL IMBAS & PESANAN (WEBMAX-STYLE ZERO-CASHIER)          */}
      {/* ==================================================================== */}
      {effectiveSubTab === 'scanTerminal' && (
        <OpsSmartScanTerminal
          businessOS={businessOS}
          language={language}
          currency={currency}
          today={today}
          actorName={loggedInStaff ? `${loggedInStaff.name} (${loggedInStaff.role})` : 'Owner'}
          canEditStock={staffPerms.canEditStock || isAdminEffective}
          canKeyInSale={staffPerms.canKeyInSale || isAdminEffective}
          allocateReceiptNo={() => {
            const prefix = `TRM-${today.replace(/-/g, '').slice(2)}`;
            const existing = new Set((businessOS.sales || []).map((s) => s.receiptNo));
            let seq = (businessOS.sales || []).length + 1;
            let candidate = `${prefix}-${String(seq).padStart(3, '0')}`;
            while (existing.has(candidate)) {
              seq += 1;
              candidate = `${prefix}-${String(seq).padStart(3, '0')}`;
            }
            return candidate;
          }}
          onUpdateState={updateState}
          onNotify={(msg) => setNotice(msg)}
          onError={(msg) => setError(msg)}
        />
      )}

      {/* ==================================================================== */}
      {/* TAB 2: JUALAN POS, CARI REKOD & TUTUP KAUNTER                         */}
      {/* ==================================================================== */}
      {effectiveSubTab === 'pos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Friday Break Alert Banner */}
          {isFridayBreakNow && (
            <div className="lg:col-span-12 rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  Waktu Rehat Solat Jumaat ({fridayBreakCfg.startTime} – {fridayBreakCfg.endTime}) sedang aktif.{' '}
                  {fridayBreakCfg.blockCashierCheckout && !isAdminEffective
                    ? 'Juruwang disekat daripada menyimpan bil sehingga waktu rehat tamat (kecuali Admin).'
                    : 'Amaran waktu rehat Jumaat dipaparkan; Admin dibenarkan simpan bil jika perlu.'}
                </span>
              </div>
              <span className="font-mono text-[11px]">
                Syif Petang Jumaat: {fridayBreakCfg.fridayAfternoonShiftStart}
              </span>
            </div>
          )}

          {/* Left: Multi-item Catalog + POS Cart */}
          <div className="lg:col-span-7 space-y-5">
            <div className="boutique-card rounded-3xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base sm:text-lg font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                    {t.posTitle}
                  </h2>
                  <span className="text-xs text-[#6B6A7A] dark:text-[#A4A3B5]">
                    {t.posSubtitle}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSubTab('jobs')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8E5F1] dark:border-[#262634] px-3 py-1.5 text-xs font-semibold text-[#5B52EC] dark:text-[#A5A0FF] hover:bg-[#EFEDFF]/60 dark:hover:bg-[#5B52EC]/15"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>{language === 'ms' ? 'Kunci Cuci & Foto 4 Sisi' : 'Wash Keys & 4-Side Photos'}</span>
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={posSkuQuery}
                    onChange={(e) => setPosSkuQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && posSkuQuery.trim()) {
                        e.preventDefault();
                        const q = posSkuQuery.trim().toLowerCase();
                        const activeItems = businessOS.catalog.filter((c) => c.active);
                        const exact = activeItems.find((c) => (c.sku || '').toLowerCase() === q);
                        const filtered = activeItems.filter(
                          (c) =>
                            c.name.toLowerCase().includes(q) ||
                            (c.sku || '').toLowerCase().includes(q)
                        );
                        const target = exact || (filtered.length === 1 ? filtered[0] : null);
                        if (target) {
                          handleAddToCart(target);
                          setPosSkuQuery('');
                        }
                      }
                    }}
                    placeholder={
                      language === 'ms'
                        ? 'Imbas Barcode / SKU atau tapis produk (tekan Enter untuk tambah)...'
                        : 'Scan Barcode / SKU or filter catalog (press Enter to add)...'
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-xs min-h-[38px]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setScannerMode((m) => (m === 'pos' ? null : 'pos'))}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 min-h-[38px] whitespace-nowrap shrink-0"
                >
                  <Camera className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>{language === 'ms' ? 'Imbas Kamera' : 'Camera Scan'}</span>
                </button>
              </div>

              {scannerMode && (
                <OpsBarcodeScannerModal
                  language={language}
                  mode={scannerMode}
                  onClose={() => setScannerMode(null)}
                  onDetected={(scanned) => {
                    const clean = scanned.trim();
                    if (scannerMode === 'register') {
                      setNewCatSku(clean);
                      setNotice(
                        language === 'ms'
                          ? `Kod bar ${clean} diisi untuk daftar produk baru.`
                          : `Barcode ${clean} filled for new product.`
                      );
                      return;
                    }
                    const found = businessOS.catalog.find(
                      (c) => c.active && (c.sku || '').toLowerCase() === clean.toLowerCase()
                    );
                    if (found) {
                      handleAddToCart(found);
                      setNotice(`${found.name} (${clean}) ditambah ke bil.`);
                    } else {
                      setNewCatSku(clean);
                      setPosSkuQuery(clean);
                      setNotice(
                        language === 'ms'
                          ? `Kod bar "${clean}" belum didaftar. Lengkapkan nama & harga di bawah untuk simpan ke katalog.`
                          : `Barcode "${clean}" not in catalog yet. Fill product name & price below to register.`
                      );
                    }
                  }}
                />
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {businessOS.catalog
                  .filter((c) => {
                    if (!c.active) return false;
                    const q = posSkuQuery.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      c.name.toLowerCase().includes(q) ||
                      (c.sku || '').toLowerCase().includes(q)
                    );
                  })
                  .map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleAddToCart(item)}
                      className="text-left rounded-2xl border border-[#E8E5F1] dark:border-[#262634] hover:border-[#5B52EC] dark:hover:border-[#5B52EC] bg-[#FAF9FC] dark:bg-[#121218] p-3.5 transition-all flex items-center justify-between gap-2 min-h-[56px]"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#1D1C24] dark:text-[#F4F3F8] truncate">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-[#6B6A7A] dark:text-[#A4A3B5]">
                          {item.sku ? <span className="font-mono mr-1.5">{item.sku} ·</span> : null}
                          {item.entitySlot === 'entityA' ? businessOS.entityALabel : businessOS.entityBLabel}
                          {item.customizablePrice ? ' · Harga Boleh Ubah' : ''}
                        </div>
                      </div>
                      <div className="text-sm font-bold font-mono tabular-nums text-[#5B52EC] dark:text-[#A5A0FF] shrink-0">
                        {formatRm(currency, item.price)}
                      </div>
                    </button>
                  ))}
              </div>

              {/* Quick Add Catalog Item */}
              {staffPerms.canEditPrice ? (
                <div className="border-t border-slate-200 dark:border-slate-800 pt-3 grid grid-cols-2 sm:grid-cols-6 gap-2">
                  <div className="flex gap-1">
                    <input
                      type="text"
                      value={newCatSku}
                      onChange={(e) => setNewCatSku(e.target.value)}
                      placeholder="SKU / Barcode"
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-2 text-xs font-mono min-h-[38px]"
                    />
                    <button
                      type="button"
                      onClick={() => setScannerMode('register')}
                      title={language === 'ms' ? 'Imbas barcode produk baru' : 'Scan barcode for new item'}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 min-h-[38px]"
                    >
                      <Camera className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder={t.addCatalogPlaceholder}
                    className="col-span-2 sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={newCatPrice}
                    onChange={(e) => setNewCatPrice(e.target.value)}
                    placeholder={t.pricePlaceholder(currency)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs font-mono min-h-[38px]"
                  />
                  <select
                    value={newCatEntity}
                    onChange={(e) => setNewCatEntity(e.target.value as OpsEntitySlot)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-2 text-xs min-h-[38px]"
                  >
                    <option value="entityA">{businessOS.entityALabel}</option>
                    <option value="entityB">{businessOS.entityBLabel}</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      if (!newCatName.trim() || !newCatPrice) return;
                      const created: OpsCatalogItem = {
                        id: `cat-${Date.now()}`,
                        sku: newCatSku.trim() || undefined,
                        name: newCatName.trim(),
                        category: newCatCategory,
                        price: Number(newCatPrice) || 0,
                        entitySlot: newCatEntity,
                        active: true,
                      };
                      setNewCatSku('');
                      setNewCatName('');
                      setNewCatPrice('');
                      void updateState({ catalog: [...businessOS.catalog, created] }, t.addCatalogBtn);
                    }}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold hover:bg-slate-50 min-h-[38px]"
                  >
                    {t.addCatalogBtn}
                  </button>
                </div>
              ) : (
                <div className="border-t border-slate-200 dark:border-slate-800 pt-3 text-xs text-slate-500 dark:text-slate-400">
                  {language === 'ms'
                    ? 'Tambah item atau ubah harga katalog dikunci untuk jawatan ini. Harga Roadtax & Insurans boleh diisi terus pada baris bil jika dibenarkan.'
                    : 'Adding items or changing catalog prices is locked for your role.'}
                </div>
              )}
            </div>

            {/* Active Cart & Customer Info */}
            <div className="boutique-card rounded-3xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                  {t.currentBill(cartLines.reduce((s, l) => s + l.qty, 0))}
                </h3>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowPosQuickCust((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#5B52EC]/30 bg-[#EFEDFF] dark:bg-[#5B52EC]/15 px-3 py-1.5 text-xs font-semibold text-[#5B52EC] dark:text-[#C5C1FF] hover:bg-[#E4E0FF] dark:hover:bg-[#5B52EC]/25"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{language === 'ms' ? 'Daftar Pelanggan Baru' : 'Register New Customer'}</span>
                  </button>

                  {/* MyKad / VIN Gemini Camera OCR (Owner Only) */}
                  {isOwnerSession && (
                    <>
                      <input
                        ref={ocrFileInputRef}
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0] || null;
                          const m = scanningDocMode || 'mykad';
                          e.target.value = '';
                          void handleScanDocImage(f, m);
                        }}
                      />
                      <button
                        type="button"
                        disabled={ocrLoading}
                        onClick={() => {
                          setScanningDocMode('mykad');
                          ocrFileInputRef.current?.click();
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                      >
                        <Camera className="w-3.5 h-3.5 text-blue-600" />
                        <span>{ocrLoading && scanningDocMode === 'mykad' ? 'Membaca...' : 'Imbas MyKad (AI)'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={ocrLoading}
                        onClick={() => {
                          setScanningDocMode('vin');
                          ocrFileInputRef.current?.click();
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                      >
                        <Camera className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{ocrLoading && scanningDocMode === 'vin' ? 'Membaca...' : 'Imbas Plat/VIN'}</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {showPosQuickCust && (
                <form
                  onSubmit={(e) => void handleQuickAddPosCustomer(e)}
                  className="rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/20 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-blue-900 dark:text-blue-200">
                    <span>
                      {language === 'ms'
                        ? 'Pendaftaran Pelanggan Pantas (Kaunter POS)'
                        : 'Quick Customer Registration (POS Counter)'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowPosQuickCust(false)}
                      className="text-xs underline"
                    >
                      {t.close}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={posQuickCustName}
                      onChange={(e) => setPosQuickCustName(e.target.value)}
                      placeholder={language === 'ms' ? 'Nama penuh pelanggan *' : 'Customer full name *'}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs min-h-[36px]"
                    />
                    <input
                      type="text"
                      value={posQuickCustPhone}
                      onChange={(e) => setPosQuickCustPhone(e.target.value)}
                      placeholder={language === 'ms' ? 'No. Telefon' : 'Phone Number'}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs min-h-[36px]"
                    />
                    <input
                      type="text"
                      value={posQuickCustRef}
                      onChange={(e) => setPosQuickCustRef(e.target.value)}
                      placeholder={businessOS.recordCodeLabel}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs min-h-[36px]"
                    />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={posQuickCustTags}
                        onChange={(e) => setPosQuickCustTags(e.target.value)}
                        placeholder={language === 'ms' ? 'Tag (cth: VIP / Baru)' : 'Tag (e.g. VIP / New)'}
                        className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs min-h-[36px]"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 text-xs font-semibold whitespace-nowrap min-h-[36px]"
                      >
                        {language === 'ms' ? 'Simpan' : 'Save'}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {isOwnerSession && ocrConfidenceNote && (
                <div className="rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 px-3 py-2 text-xs text-blue-900 dark:text-blue-200">
                  {ocrConfidenceNote} · <span className="opacity-75">Nota: Android mengimbas teks MyKad melalui kamera AI (tiada pembaca cip USB terbina dalam).</span>
                </div>
              )}

              {cartLines.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t.emptyBill}
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {cartLines.map((line) => {
                    const catalogMeta = businessOS.catalog.find((c) => c.id === line.itemId);
                    const allowLinePriceEdit =
                      staffPerms.canEditPrice ||
                      Boolean(catalogMeta?.customizablePrice) ||
                      /roadtax|insurans|puspakom/i.test(line.name);
                    return (
                      <div key={line.itemId} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                        <div className="min-w-0 flex-1">
                          <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                            {line.name}
                          </div>
                          <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                            {allowLinePriceEdit ? (
                              <>
                                <span>{currency}</span>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  value={line.unitPrice}
                                  onChange={(e) => handleUpdateCartLinePrice(line.itemId, e.target.value)}
                                  className="w-24 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-1.5 py-0.5 text-xs font-mono"
                                  aria-label={`Harga ${line.name}`}
                                />
                                <span>× {line.qty}</span>
                              </>
                            ) : (
                              <span>
                                {formatRm(currency, line.unitPrice)} × {line.qty}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleAdjustCartQty(line.itemId, -1)}
                            className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 font-bold"
                          >
                            -
                          </button>
                          <span className="w-6 text-center font-mono tabular-nums">{line.qty}</span>
                          <button
                            type="button"
                            onClick={() => handleAdjustCartQty(line.itemId, 1)}
                            className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 font-bold"
                          >
                            +
                          </button>
                          <span className="w-20 text-right font-mono font-semibold tabular-nums">
                            {formatRm(currency, line.qty * line.unitPrice)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                <input
                  type="text"
                  value={posCustomerName}
                  onChange={(e) => setPosCustomerName(e.target.value)}
                  placeholder={t.customerName}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm min-h-[40px]"
                />
                <input
                  type="text"
                  value={posCustomerPhone}
                  onChange={(e) => setPosCustomerPhone(e.target.value)}
                  placeholder={t.phoneNumber}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm min-h-[40px]"
                />
                <input
                  type="text"
                  value={posRefCode}
                  onChange={(e) => setPosRefCode(e.target.value)}
                  placeholder={businessOS.recordCodeLabel}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm min-h-[40px]"
                />
                <select
                  value={posPayment}
                  onChange={(e) => setPosPayment(e.target.value as OpsPaymentMethod)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm min-h-[40px]"
                >
                  <option value="Cash">{t.payCash}</option>
                  <option value="QR / DuitNow">{t.payQr}</option>
                  <option value="Bank Transfer">{t.payTransfer}</option>
                  <option value="Card">{t.payCard}</option>
                </select>
              </div>

              {/* Loyalty Stamps, Staff Discount & Split/Deposit Payment Options */}
              <div className="space-y-2.5 pt-1 text-xs">
                {matchedPosCustomer && (
                  <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/20 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Pelanggan Setia: <strong>{matchedPosCustomer.name}</strong> · Cop Cuci:{' '}
                      <strong className="font-mono">{matchedPosCustomer.loyaltyWashStamps || 0}/9</strong>
                      {(matchedPosCustomer.creditBalance || 0) > 0
                        ? ` · Baki Hutang: ${formatRm(currency, matchedPosCustomer.creditBalance)}`
                        : ''}
                    </span>
                    {(matchedPosCustomer.loyaltyWashStamps || 0) >= 9 && (
                      <label className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={posUseFreeWash}
                          onChange={(e) => setPosUseFreeWash(e.target.checked)}
                        />
                        <span>Tebus 1x Cuci Percuma (Kad Setia)</span>
                      </label>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={posSplitEnabled}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setPosSplitEnabled(checked);
                        if (checked && !posPaidPrimary) {
                          setPosPaidPrimary(String(posDiscountPreview.netTotal));
                          setPosPaidSecondary('0');
                        }
                      }}
                    />
                    <span>Bayaran Pecahan (2 Cara / Deposit Baki)</span>
                  </label>

                  {(businessOS.staffDiscountPct || 0) > 0 && (
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={posApplyStaffDiscount}
                        onChange={(e) => setPosApplyStaffDiscount(e.target.checked)}
                      />
                      <span>Diskaun Staf ({businessOS.staffDiscountPct}%)</span>
                    </label>
                  )}
                </div>

                {posSplitEnabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        Bayar {posPayment} ({currency})
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={posPaidPrimary}
                        onChange={(e) => setPosPaidPrimary(e.target.value)}
                        className="w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Cara Bayaran Kedua</label>
                      <select
                        value={posSecondaryPayment}
                        onChange={(e) => setPosSecondaryPayment(e.target.value as OpsPaymentMethod)}
                        className="w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                      >
                        <option value="QR / DuitNow">{t.payQr}</option>
                        <option value="Cash">{t.payCash}</option>
                        <option value="Bank Transfer">{t.payTransfer}</option>
                        <option value="Card">{t.payCard}</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        Jumlah Kedua ({currency})
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={posPaidSecondary}
                        onChange={(e) => setPosPaidSecondary(e.target.value)}
                        className="w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 font-mono"
                      />
                    </div>
                  </div>
                )}

                {/* Worker selector (max 2 crew 50/50 split) */}
                {businessOS.staff.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] text-slate-500">
                      Pelaksana Kerja / Komisen (Maks 2 staf, kongsi 50/50 · Status Komisen:{' '}
                      {businessOS.commissionEnabled === false ? '0% Dimatikan' : 'Aktif'}):
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {businessOS.staff
                        .filter((stf) => stf.employmentStatus !== 'Resigned')
                        .map((stf) => {
                          const chosen = posWorkerIds.includes(stf.id);
                          return (
                            <button
                              key={stf.id}
                              type="button"
                              onClick={() => handleTogglePosWorker(stf.id)}
                              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium border transition-colors ${
                                chosen
                                  ? 'border-blue-600 bg-blue-600 text-white'
                                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {stf.name} ({businessOS.commissionEnabled === false ? '0%' : `${stf.commissionRatePct || 0}%`})
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <div className="text-xs text-slate-500">
                    {t.totalBill}
                    {posDiscountPreview.totalDiscount > 0
                      ? ` (Diskaun/Setia: -${formatRm(currency, posDiscountPreview.totalDiscount)})`
                      : ''}
                  </div>
                  <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {formatRm(currency, posDiscountPreview.netTotal)}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={
                    cartLines.length === 0 ||
                    !staffPerms.canKeyInSale ||
                    (isFridayBreakNow && fridayBreakCfg.blockCashierCheckout && !isAdminEffective)
                  }
                  onClick={() => void handleCheckoutPOS()}
                  className="rounded-xl bg-[#5B52EC] hover:bg-[#4940D6] disabled:opacity-40 text-white px-5 py-2.5 text-sm font-semibold min-h-[44px] shadow-sm transition-colors"
                >
                  {isFridayBreakNow && fridayBreakCfg.blockCashierCheckout && !isAdminEffective
                    ? 'Rehat Jumaat (Kaunter Disekat)'
                    : staffPerms.canKeyInSale
                    ? t.confirmReceiptBtn
                    : language === 'ms'
                    ? 'Key-in Jualan Dikunci'
                    : 'Sales Key-in Locked'}
                </button>
              </div>
            </div>
          </div>

          {/* Right: Receipt A4 / Lookup + Tutup Kaunter */}
          <div className="lg:col-span-5 space-y-5">
            {selectedReceipt && (
              <div className="boutique-card rounded-3xl p-5 sm:p-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-display text-base font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                    <FileText className="w-4 h-4 text-[#5B52EC] dark:text-[#A5A0FF]" />
                    <span>
                      {t.receiptTitle}
                      {selectedReceipt.voided ? ' (VOID)' : ''}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <a
                      href={buildWaHref(
                        selectedReceipt.customerPhone || '',
                        `Terima kasih ${selectedReceipt.customerName}! Resit ${selectedReceipt.receiptNo} (${selectedReceipt.referenceCode || '-'}) berjumlah ${formatRm(
                          currency,
                          selectedReceipt.totalAmount
                        )}${
                          selectedReceipt.balanceDue ? ` · Baki tertunggak: ${formatRm(currency, selectedReceipt.balanceDue)}` : ' (Lunas)'
                        }. — ${businessOS.businessName}`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 text-xs font-semibold"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                    {staffPerms.canVoidOrDiscount && !selectedReceipt.voided && (
                      <button
                        type="button"
                        onClick={() => void handleVoidReceipt(selectedReceipt)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 px-2.5 py-1.5 text-xs font-medium"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{language === 'ms' ? 'Void / Batal' : 'Void'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>{t.printBtn}</span>
                    </button>
                  </div>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1 font-mono border-y border-slate-200 dark:border-slate-800 py-3">
                  <div>{businessOS.businessName}</div>
                  <div>No: {selectedReceipt.receiptNo} · {new Date(selectedReceipt.createdAt).toLocaleString()}</div>
                  <div>{t.customerName}: {selectedReceipt.customerName} {selectedReceipt.referenceCode ? `(${selectedReceipt.referenceCode})` : ''}</div>
                  <div>
                    {selectedReceipt.paymentMethod}
                    {selectedReceipt.secondaryPaymentMethod ? ` + ${selectedReceipt.secondaryPaymentMethod}` : ''}
                    {selectedReceipt.staffName ? ` · Staf: ${selectedReceipt.staffName}` : ''}
                  </div>
                  {(selectedReceipt.balanceDue || 0) > 0 && (
                    <div className="text-amber-600 font-bold">
                      Baki Tertunggak / Deposit: {formatRm(currency, selectedReceipt.balanceDue || 0)}
                    </div>
                  )}
                </div>
                <div className="space-y-1 text-xs">
                  {selectedReceipt.lines.map((l, idx) => (
                    <div key={idx} className="flex justify-between">
                      <span>{l.name} ×{l.qty}</span>
                      <span className="font-mono tabular-nums">{formatRm(currency, l.qty * l.unitPrice)}</span>
                    </div>
                  ))}
                  <div className={`flex justify-between font-bold text-sm pt-2 border-t border-slate-200 dark:border-slate-800 ${selectedReceipt.voided ? 'line-through text-red-500' : ''}`}>
                    <span>{t.totalBill.toUpperCase()}</span>
                    <span className="font-mono tabular-nums">{formatRm(currency, selectedReceipt.totalAmount)}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Tutup Kaunter */}
            <div className="boutique-card rounded-3xl p-5 sm:p-6 space-y-3">
              <h3 className="font-display text-base font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                {t.closeCounterTitle}
              </h3>
              <div className="text-xs text-[#6B6A7A] dark:text-[#A4A3B5]">
                {t.systemCashToday}:{' '}
                <span className="font-mono font-bold text-[#1D1C24] dark:text-[#F4F3F8] tabular-nums">
                  {formatRm(currency, todayCashSystemTotal)}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="number"
                  step="0.01"
                  value={countedCashInput}
                  onChange={(e) => setCountedCashInput(e.target.value)}
                  placeholder={t.drawerCashPlaceholder(currency)}
                  className="rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-3.5 py-2 text-sm font-mono min-h-[42px]"
                />
                <input
                  type="text"
                  value={cashCloseNote}
                  onChange={(e) => setCashCloseNote(e.target.value)}
                  placeholder={t.shiftNotePlaceholder}
                  className="rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-3.5 py-2 text-sm min-h-[42px]"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleCloseCounter()}
                className="w-full rounded-xl bg-[#5B52EC] hover:bg-[#4940D6] text-white px-4 py-2.5 text-xs sm:text-sm font-semibold min-h-[42px] shadow-sm transition-colors"
              >
                {t.saveCloseCounterBtn}
              </button>
            </div>

            {/* Cari Rekod */}
            <div className="boutique-card rounded-3xl p-5 sm:p-6 space-y-3">
              <h3 className="font-display text-base font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                {t.searchRecordTitle} ({businessOS.recordCodeLabel})
              </h3>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  value={recordSearch}
                  onChange={(e) => setRecordSearch(e.target.value)}
                  placeholder={t.searchRecordPlaceholder}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-sm min-h-[40px]"
                />
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-72 overflow-y-auto">
                {filteredSales.length === 0 ? (
                  <div className="py-4 text-xs text-slate-500">{t.noMatchingSales}</div>
                ) : (
                  filteredSales.map((s) => (
                    <div
                      key={s.id}
                      className="py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/40 px-1 rounded"
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedReceipt(s)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {s.customerName} {s.referenceCode ? `· ${s.referenceCode}` : ''}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {s.receiptNo} · {s.paymentMethod}
                        </div>
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={buildWaHref(
                            s.customerPhone || '',
                            `Salam ${s.customerName}, resit ${s.receiptNo} (${s.referenceCode || '-'}) berjumlah ${formatRm(
                              currency,
                              s.totalAmount
                            )} — ${businessOS.businessName}`
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="WhatsApp pelanggan"
                          className="text-emerald-600 hover:text-emerald-700 p-1"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </a>
                        <div className="text-xs font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                          {formatRm(currency, s.totalAmount)}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Quotes, Tax Invoices & Payment Links */}
          <div className="lg:col-span-12">
            <OpsQuotesSection
              businessOS={businessOS}
              language={language}
              currency={currency}
              today={today}
              cartLines={cartLines}
              posCustomerName={posCustomerName}
              posCustomerPhone={posCustomerPhone}
              posRefCode={posRefCode}
              canKeyInSale={staffPerms.canKeyInSale}
              canEditPrice={staffPerms.canEditPrice}
              isOwnerSession={isOwnerSession}
              onUpdateState={updateState}
              onNotify={(msg) => setNotice(msg)}
              onError={(msg) => setError(msg)}
            />
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2B: KUNCI CUCI, FOTO 4 SISI, TEMPAHAN & CRM PELANGGAN            */}
      {/* ==================================================================== */}
      {effectiveSubTab === 'jobs' && (
        <div className="space-y-6">
          <OpsCarwashKeysAndPhotos
            businessOS={businessOS}
            language={language}
            currency={currency}
            onUpdateState={updateState}
            onPublishOrgEvent={
              sharedOrg
                ? (ev) =>
                    publishSharedOrgEvent({
                      unitId: activeWorkspaceId,
                      eventType: ev.eventType,
                      refNo: ev.refNo,
                      summary: ev.summary,
                      amount: ev.amount,
                      status: ev.status,
                      customerName: ev.customerName,
                      plateOrRef: ev.plateOrRef,
                      workerNames: ev.workerNames,
                    })
                : undefined
            }
            onNotify={(msg) => setNotice(msg)}
            onError={(msg) => setError(msg)}
          />
          <OpsJobsAndCrmTab
            businessOS={businessOS}
            language={language}
            currency={currency}
            today={today}
            canViewCustomerPhone={staffPerms.canViewCustomerPhone}
            canEditClinicalOrJobNotes={staffPerms.canEditClinicalOrJobNotes}
            isOwnerSession={isOwnerSession}
            actorName={loggedInStaff ? `${loggedInStaff.name} (${loggedInStaff.role})` : 'Owner'}
            onUpdateState={updateState}
            onNotify={(msg) => setNotice(msg)}
            onError={(msg) => setError(msg)}
          />
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2B-2: PETI MASUK PELANGGAN BERSAMA, PANGGILAN & AUTOMASI CRM      */}
      {/* ==================================================================== */}
      {effectiveSubTab === 'teamInbox' && (
        <OpsTeamInboxAndAutomation
          businessOS={businessOS}
          activeWorkspaceId={activeWorkspaceId}
          language={language}
          currency={currency}
          today={today}
          actorName={loggedInStaff ? loggedInStaff.name : 'Bos / Admin'}
          isOwnerSession={isOwnerSession}
          canViewCustomerPhone={staffPerms.canViewCustomerPhone}
          canKeyInSale={staffPerms.canKeyInSale}
          canEditPrice={staffPerms.canEditPrice}
          onUpdateState={updateState}
          onNotify={(msg) => setNotice(msg)}
          onError={(msg) => setError(msg)}
        />
      )}

      {/* ==================================================================== */}
      {/* TAB 2C: BENGKEL FOREMAN 45-TITIK, PUSPAKOM 21-TITIK & ALAT GANTI      */}
      {/* ==================================================================== */}
      {effectiveSubTab === 'foreman' && (
        <OpsForemanAndChecklistModal
          businessOS={businessOS}
          language={language}
          onUpdateState={updateState}
          onNotify={(msg) => setNotice(msg)}
          onError={(msg) => setError(msg)}
        />
      )}

      {/* ==================================================================== */}
      {/* TAB 3B: TEEGA HOUSE OF SNACK & PANDUAN A-Z / PDPA / OSH               */}
      {/* ==================================================================== */}
      {effectiveSubTab === 'teega' && (
        <OpsTeegaAndKnowledgeTab
          businessOS={businessOS}
          language={language}
          today={today}
          onUpdateState={updateState}
          onNotify={(msg) => setNotice(msg)}
          onOpenApprovalsTab={() => setSubTab('approvals')}
        />
      )}

      {/* ==================================================================== */}
      {/* TAB 3: STOK BEKALAN, VENDOR KONSAINAN & SENARAI LUPUT                 */}
      {/* ==================================================================== */}
      {effectiveSubTab === 'operations' && (
        <div className="space-y-6">
          {/* Stock Inventory + Rack Location + Periodic Stock Take */}
          <div className="boutique-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-[#1D1C24] dark:text-[#F4F3F8]">
                  {t.stockTitle}
                </h2>
                <p className="text-xs text-[#6B6A7A] dark:text-[#A4A3B5]">
                  {t.stockSubtitle}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={stockQuery}
                  onChange={(e) => setStockQuery(e.target.value)}
                  placeholder={language === 'ms' ? 'Cari item, SKU atau lokasi rak...' : 'Search item, SKU or rack...'}
                  className="rounded-xl border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-3 py-1.5 text-xs min-h-[38px]"
                />
                {staffPerms.canEditStock && (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowAiStockIntake((prev) => !prev)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold min-h-[38px] transition-colors ${
                        showAiStockIntake
                          ? 'bg-[#1D1C24] dark:bg-[#F4F3F8] text-white dark:text-[#1D1C24]'
                          : 'bg-[#5B52EC] hover:bg-[#4940D6] text-white'
                      }`}
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>
                        {language === 'ms' ? 'Snap Produk (AI)' : 'Snap Product (AI)'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!stockTakeMode) {
                          const init: Record<string, string> = {};
                          businessOS.stock.forEach((s) => {
                            init[s.id] = String(s.quantity);
                          });
                          setStockCountDrafts(init);
                          setStockTakeMode(true);
                        } else {
                          setStockTakeMode(false);
                        }
                      }}
                      className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold min-h-[38px] transition-colors ${
                        stockTakeMode
                          ? 'bg-[#5B52EC] text-white'
                          : 'border border-[#E8E5F1] dark:border-[#262634] text-[#1D1C24] dark:text-[#F4F3F8]'
                      }`}
                    >
                      {stockTakeMode
                        ? language === 'ms'
                          ? 'Tutup Mod Kiraan Stok'
                          : 'Close Stock Take'
                        : language === 'ms'
                        ? 'Kiraan Stok Berkala'
                        : 'Periodic Stock Take'}
                    </button>
                  </>
                )}
              </div>
            </div>

            {showAiStockIntake && staffPerms.canEditStock && (
              <OpsAiStockIntake
                businessOS={businessOS}
                language={language}
                currency={currency}
                actorName={loggedInStaff ? `${loggedInStaff.name} (${loggedInStaff.role})` : 'Owner / Admin'}
                onUpdateState={updateState}
                onNotify={(msg) => setNotice(msg)}
                onError={(msg) => setError(msg)}
                onClose={() => setShowAiStockIntake(false)}
              />
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#E8E5F1] dark:border-[#262634] text-xs text-[#6B6A7A] text-left">
                    <th className="py-2 pr-3">{t.colItemSupplier}</th>
                    <th className="py-2 px-3">{language === 'ms' ? 'Lokasi Rak / SKU' : 'Rack / SKU'}</th>
                    <th className="py-2 px-3 text-right">{t.colBalance}</th>
                    <th className="py-2 px-3 text-right">{t.colMin}</th>
                    <th className="py-2 pl-3 text-right">
                      {stockTakeMode ? (language === 'ms' ? 'Kiraan Fizikal' : 'Physical Count') : t.colAction}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E5F1] dark:divide-[#262634]">
                  {businessOS.stock
                    .filter((stk) => {
                      const q = stockQuery.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        stk.name.toLowerCase().includes(q) ||
                        (stk.skuCode || '').toLowerCase().includes(q) ||
                        (stk.barcode || '').toLowerCase().includes(q) ||
                        (stk.brand || '').toLowerCase().includes(q) ||
                        (stk.rackLocation || '').toLowerCase().includes(q) ||
                        stk.supplierName.toLowerCase().includes(q)
                      );
                    })
                    .map((stk) => {
                      const isLow = stk.quantity <= stk.minLevel;
                      const draftVal = Number(stockCountDrafts[stk.id] ?? stk.quantity);
                      const variance = draftVal - stk.quantity;
                      return (
                        <tr key={stk.id}>
                          <td className="py-2.5 pr-3">
                            <div className="flex items-start gap-2.5">
                              {stk.imageDataUrl && (
                                <img
                                  src={stk.imageDataUrl}
                                  alt={stk.name}
                                  className="w-10 h-10 rounded-lg object-cover border border-[#E8E5F1] dark:border-[#2C2C3A] shrink-0"
                                />
                              )}
                              <div>
                                <div className="font-medium text-[#1D1C24] dark:text-[#F4F3F8]">
                                  {stk.name}
                                  {stk.packSize ? (
                                    <span className="ml-1.5 text-[11px] font-normal text-[#6B6A7A]">
                                      ({stk.packSize})
                                    </span>
                                  ) : null}
                                </div>
                                <div className="text-xs text-[#6B6A7A]">
                                  {stk.brand ? `${stk.brand} · ` : ''}
                                  {stk.supplierName} · {formatRm(currency, stk.unitCost)}/{stk.unit}
                                  {isLow ? (language === 'ms' ? ' · STOK RENDAH' : ' · LOW STOCK') : ''}
                                  {stk.expiryDate ? ` · Luput: ${stk.expiryDate}` : ''}
                                  {stk.batchNo ? ` · Batch: ${stk.batchNo}` : ''}
                                  {stk.lastCountedAt
                                    ? ` · Kiraan: ${stk.lastCountedAt.slice(0, 10)} (${(stk.lastCountVariance || 0) >= 0 ? '+' : ''}${stk.lastCountVariance || 0})`
                                    : ''}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-xs font-mono text-[#6B6A7A]">
                            <div>{stk.rackLocation || (language === 'ms' ? 'Rak Umum' : 'General Rack')}</div>
                            {stk.skuCode && <div className="text-[11px] opacity-80">{stk.skuCode}</div>}
                            {stk.barcode && <div className="text-[10px] opacity-70">{stk.barcode}</div>}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-mono tabular-nums font-bold ${
                              isLow ? 'text-rose-600 dark:text-rose-400' : 'text-[#1D1C24] dark:text-[#F4F3F8]'
                            }`}
                          >
                            {stk.quantity} {stk.unit}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#6B6A7A]">
                            {stk.minLevel}
                          </td>
                          <td className="py-2.5 pl-3 text-right">
                            {stockTakeMode && staffPerms.canEditStock ? (
                              <div className="inline-flex items-center gap-2">
                                <input
                                  type="number"
                                  value={stockCountDrafts[stk.id] ?? String(stk.quantity)}
                                  onChange={(e) =>
                                    setStockCountDrafts((prev) => ({ ...prev, [stk.id]: e.target.value }))
                                  }
                                  className="w-20 rounded-lg border border-[#E8E5F1] dark:border-[#262634] bg-[#FAF9FC] dark:bg-[#121218] px-2 py-1 text-xs font-mono text-right"
                                />
                                {variance !== 0 && (
                                  <span
                                    className={`text-xs font-mono font-bold ${
                                      variance > 0 ? 'text-emerald-600' : 'text-rose-600'
                                    }`}
                                  >
                                    {variance > 0 ? `+${variance}` : variance}
                                  </span>
                                )}
                              </div>
                            ) : staffPerms.canEditStock ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void updateState({
                                      stock: businessOS.stock.map((x) =>
                                        x.id === stk.id ? { ...x, quantity: Math.max(0, x.quantity - 1) } : x
                                      ),
                                    })
                                  }
                                  className="w-8 h-8 rounded-lg border border-[#E8E5F1] dark:border-[#262634] font-bold"
                                >
                                  -
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void updateState({
                                      stock: businessOS.stock.map((x) =>
                                        x.id === stk.id ? { ...x, quantity: x.quantity + 1 } : x
                                      ),
                                    })
                                  }
                                  className="w-8 h-8 rounded-lg border border-[#E8E5F1] dark:border-[#262634] font-bold"
                                >
                                  +
                                </button>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400 font-mono">
                                {language === 'ms' ? 'Dikunci' : 'Locked'}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>

            {stockTakeMode && staffPerms.canEditStock && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#5B52EC]/30 bg-[#EFEDFF]/60 dark:bg-[#5B52EC]/15 p-3">
                <span className="text-xs text-[#1D1C24] dark:text-[#F4F3F8]">
                  {language === 'ms'
                    ? 'Masukkan kuantiti fizikal sebenar di rak, kemudian sahkan pelarasan stok (boleh undur dalam Log Audit).'
                    : 'Enter actual physical shelf counts, then apply adjustments (reversible in Audit Log).'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const prevStock = businessOS.stock;
                    const nowIso = new Date().toISOString();
                    let changedCount = 0;
                    const nextStock = businessOS.stock.map((s) => {
                      const raw = stockCountDrafts[s.id];
                      if (raw === undefined) return s;
                      const physical = Math.max(0, Number(raw) || 0);
                      const diff = physical - s.quantity;
                      if (diff !== 0) changedCount += 1;
                      return {
                        ...s,
                        quantity: physical,
                        lastCountedAt: nowIso,
                        lastPhysicalCount: physical,
                        lastCountVariance: diff,
                      };
                    });
                    setStockTakeMode(false);
                    void updateState(
                      {
                        stock: nextStock,
                        auditLogs: [
                          {
                            id: `aud-stk-${Date.now()}`,
                            at: nowIso,
                            actor: loggedInStaff ? loggedInStaff.name : 'Owner / Admin',
                            action: 'Kiraan Stok Berkala (Stock Take)',
                            detail: `${changedCount} item diselaraskan mengikut kiraan fizikal rak.`,
                            undoPatch: { stock: prevStock },
                          },
                          ...(businessOS.auditLogs || []).slice(0, 59),
                        ],
                      },
                      language === 'ms'
                        ? `Kiraan stok selesai (${changedCount} item diselaraskan).`
                        : `Stock take applied (${changedCount} adjusted).`
                    );
                  }}
                  className="rounded-xl bg-[#5B52EC] hover:bg-[#4940D6] text-white px-4 py-2 text-xs font-semibold"
                >
                  {language === 'ms' ? 'Sahkan Kiraan Stok' : 'Apply Stock Count'}
                </button>
              </div>
            )}

            {staffPerms.canEditStock ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 pt-2 border-t border-[#E8E5F1] dark:border-[#262634]">
                <input
                  type="text"
                  value={newStockName}
                  onChange={(e) => setNewStockName(e.target.value)}
                  placeholder={t.newStockName}
                  className="col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
                />
                <input
                  type="text"
                  value={newStockSku}
                  onChange={(e) => setNewStockSku(e.target.value)}
                  placeholder={language === 'ms' ? 'Kod SKU / Vendor' : 'Vendor SKU'}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs font-mono min-h-[38px]"
                />
                <input
                  type="text"
                  value={newStockRack}
                  onChange={(e) => setNewStockRack(e.target.value)}
                  placeholder={language === 'ms' ? 'Lokasi Rak (cth: Rak A-1)' : 'Rack Loc'}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
                />
                <input
                  type="text"
                  value={newStockSupplier}
                  onChange={(e) => setNewStockSupplier(e.target.value)}
                  placeholder={t.supplierPlaceholder}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
                />
                <input
                  type="number"
                  value={newStockQty}
                  onChange={(e) => setNewStockQty(e.target.value)}
                  placeholder={t.colBalance}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs font-mono min-h-[38px]"
                />
                <input
                  type="number"
                  value={newStockMin}
                  onChange={(e) => setNewStockMin(e.target.value)}
                  placeholder={t.colMin}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs font-mono min-h-[38px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newStockName.trim()) return;
                    void updateState(
                      {
                        stock: [
                          ...businessOS.stock,
                          {
                            id: `stk-${Date.now()}`,
                            name: newStockName.trim(),
                            skuCode: newStockSku.trim() || undefined,
                            rackLocation: newStockRack.trim() || undefined,
                            unit: newStockUnit.trim() || 'unit',
                            quantity: Number(newStockQty) || 0,
                            minLevel: Number(newStockMin) || 2,
                            unitCost: Number(newStockCost) || 20,
                            supplierName: newStockSupplier.trim() || t.supplierPlaceholder,
                          },
                        ],
                      },
                      t.addStockBtn
                    );
                    setNewStockName('');
                    setNewStockSku('');
                    setNewStockRack('');
                    setNewStockSupplier('');
                  }}
                  className="rounded-lg bg-slate-900 dark:bg-blue-600 text-white px-3 py-2 text-xs font-semibold min-h-[38px]"
                >
                  {t.addStockBtn}
                </button>
              </div>
            ) : (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                {language === 'ms'
                  ? 'Perubahan kuantiti stok dikunci untuk jawatan ini. Laporkan stok fizikal dalam Chat Rasmi.'
                  : 'Stock edits are locked for your role. Report stock counts in Work Chat.'}
              </div>
            )}
          </div>

          {/* Vendor Konsainan & Penyata */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              {t.vendorTitle}
            </h2>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {businessOS.vendors.map((v) => {
                const netPayable = Math.round(v.accruedSales * (1 - v.commissionRatePct / 100) * 100) / 100;
                return (
                  <div key={v.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {v.name} · {v.productType}
                      </div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                        {t.vendorUnpaid}: {formatRm(currency, v.accruedSales)} · {t.vendorComm} {v.commissionRatePct}% · {t.vendorNetPay}:{' '}
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {formatRm(currency, netPayable)}
                        </span>{' '}
                        · {t.vendorExpiry}: {v.contractExpiry}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={v.accruedSales <= 0}
                      onClick={() => void handleQueueVendorPayout(v.id)}
                      className="rounded-lg border border-blue-600 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 disabled:opacity-40 px-3.5 py-2 text-xs font-semibold whitespace-nowrap min-h-[38px]"
                    >
                      {t.sendTransferToOwner} ({formatRm(currency, netPayable)})
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <input
                type="text"
                value={newVendorName}
                onChange={(e) => setNewVendorName(e.target.value)}
                placeholder={t.vendorNamePlaceholder}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
              />
              <input
                type="text"
                value={newVendorType}
                onChange={(e) => setNewVendorType(e.target.value)}
                placeholder={t.vendorProductPlaceholder}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
              />
              <input
                type="text"
                value={newVendorContact}
                onChange={(e) => setNewVendorContact(e.target.value)}
                placeholder={t.phoneNumber}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
              />
              <input
                type="number"
                value={newVendorComm}
                onChange={(e) => setNewVendorComm(e.target.value)}
                placeholder={t.commissionPctPlaceholder}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs font-mono min-h-[38px]"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newVendorName.trim()) return;
                  void updateState(
                    {
                      vendors: [
                        ...businessOS.vendors,
                        {
                          id: `ven-${Date.now()}`,
                          name: newVendorName.trim(),
                          productType: newVendorType.trim() || t.vendorProductPlaceholder,
                          contact: newVendorContact.trim(),
                          commissionRatePct: Number(newVendorComm) || 20,
                          accruedSales: 0,
                          paidOutTotal: 0,
                          contractExpiry: today,
                        },
                      ],
                    },
                    t.addVendorBtn
                  );
                  setNewVendorName('');
                  setNewVendorType('');
                  setNewVendorContact('');
                }}
                className="rounded-lg bg-slate-900 dark:bg-blue-600 text-white px-3 py-2 text-xs font-semibold min-h-[38px]"
              >
                {t.addVendorBtn}
              </button>
            </div>
          </div>

          {/* Senarai Luput / Renewal + AI WhatsApp Draft */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              {t.expiryTitle} ({businessOS.expiryCategoryLabel})
            </h2>

            {draftedRenewalMsg && (
              <div className="rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-blue-800 dark:text-blue-300">
                  <span>{t.whatsappDraftFor(draftedRenewalMsg.customerName)}</span>
                  <div className="flex items-center gap-3">
                    <a
                      href={buildWaHref(draftedRenewalMsg.phone || '', draftedRenewalMsg.text)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-2.5 py-1 text-xs font-semibold"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Hantar WhatsApp</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(draftedRenewalMsg.text);
                        setNotice(t.copyMsgBtn);
                      }}
                      className="inline-flex items-center gap-1 underline"
                    >
                      <ClipboardCopy className="w-3.5 h-3.5" />
                      <span>{t.copyMsgBtn}</span>
                    </button>
                  </div>
                </div>
                <p className="text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap">
                  {draftedRenewalMsg.text}
                </p>
              </div>
            )}

            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {businessOS.expiries.map((ex) => {
                const d = daysUntil(ex.expiryDate);
                return (
                  <div key={ex.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {ex.customerName} ({ex.referenceCode}) · {ex.expiryType}
                      </div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                        {t.expiryDateLabel}: {ex.expiryDate} ({d < 0
                          ? language === 'ms'
                            ? `Lewat ${Math.abs(d)} hari`
                            : `${Math.abs(d)} days overdue`
                          : language === 'ms'
                          ? `${d} hari lagi`
                          : `${d} days left`}) · {t.estValueLabel} {formatRm(currency, ex.estimatedValue)} · {ex.phone}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={buildWaHref(
                          ex.phone,
                          `Salam ${ex.customerName}, peringatan mesra ${ex.expiryType} (${ex.referenceCode}) akan tamat pada ${ex.expiryDate}. Hubungi ${businessOS.businessName} untuk sebut harga pembaharuan.`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 text-xs font-semibold min-h-[38px]"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>wa.me</span>
                      </a>
                      {isOwnerSession && (
                        <button
                          type="button"
                          disabled={draftingExpiryId === ex.id}
                          onClick={() => void handleDraftExpiryWhatsapp(ex.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white px-3.5 py-2 text-xs font-semibold whitespace-nowrap min-h-[38px]"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>{draftingExpiryId === ex.id ? t.draftingBtn : t.aiDraftWhatsappBtn}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <input
                type="text"
                value={newExpName}
                onChange={(e) => setNewExpName(e.target.value)}
                placeholder={t.customerName}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
              />
              <input
                type="text"
                value={newExpRef}
                onChange={(e) => setNewExpRef(e.target.value)}
                placeholder={businessOS.recordCodeLabel}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
              />
              <input
                type="text"
                value={newExpPhone}
                onChange={(e) => setNewExpPhone(e.target.value)}
                placeholder={t.phoneNumber}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
              />
              <input
                type="text"
                value={newExpType}
                onChange={(e) => setNewExpType(e.target.value)}
                placeholder={businessOS.expiryCategoryLabel}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
              />
              <input
                type="date"
                value={newExpDate}
                onChange={(e) => setNewExpDate(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs font-mono min-h-[38px]"
              />
                <button
                  type="button"
                  onClick={() => {
                    if (!newExpName.trim()) return;
                    void updateState(
                      {
                        expiries: [
                          ...businessOS.expiries,
                          {
                            id: `exp-${Date.now()}`,
                            customerName: newExpName.trim(),
                            phone: newExpPhone.trim(),
                            referenceCode: newExpRef.trim().toUpperCase(),
                            expiryType: newExpType.trim() || 'Renewal',
                            expiryDate: newExpDate || today,
                            estimatedValue: Number(newExpValue) || 0,
                            notes: '',
                          },
                        ],
                      },
                      t.addExpiryBtn
                    );
                    setNewExpName('');
                    setNewExpPhone('');
                    setNewExpRef('');
                  }}
                  className="rounded-lg bg-blue-600 text-white px-3 py-2 text-xs font-semibold min-h-[38px]"
                >
                  {t.addExpiryBtn}
                </button>
              </div>
            </div>

            {/* Receive Restock Orders + ISO / OSH / Building / Legal Compliance Hub */}
            {pendingApprovals.some((tsk) => tsk.priority === 'restock' && tsk.linkedStockId && (tsk.restockQty || 0) > 0) && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  {language === 'ms' ? 'Terima Stok Restock (PO Masuk Gudang)' : 'Receive Restock Orders (+Inventory)'}
                </h3>
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {pendingApprovals
                    .filter((tsk) => tsk.priority === 'restock' && tsk.linkedStockId && (tsk.restockQty || 0) > 0)
                    .map((tsk) => (
                      <div key={tsk.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{tsk.title}</div>
                          <div className="text-slate-500 font-mono">
                            {tsk.recipientLabel} · +{tsk.restockQty} · {formatRm(currency, tsk.amountRm || 0)}
                          </div>
                        </div>
                        {staffPerms.canEditStock && (
                          <button
                            type="button"
                            onClick={() => void handleApproveTask(tsk)}
                            className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-semibold whitespace-nowrap min-h-[36px]"
                          >
                            {language === 'ms' ? 'Terima & Tambah Stok' : 'Receive & Add Stock'}
                          </button>
                        )}
                      </div>
                    ))}
                </div>
              </div>
            )}

            <OpsComplianceHub
              businessOS={businessOS}
              language={language}
              today={today}
              isOwnerSession={isOwnerSession}
              onUpdateState={updateState}
              onNotify={(msg) => setNotice(msg)}
              onError={(msg) => setError(msg)}
              onOpenApprovalsTab={() => setSubTab('approvals')}
            />
          </div>
        )}

      {/* ==================================================================== */}
      {/* TAB 4: STAF, KEHADIRAN, SYIF & KALKULATOR GAJI (KWSP/PERKESO/EIS)      */}
      {/* ==================================================================== */}
      {effectiveSubTab === 'hr' && (
        <div className="space-y-6">
          {/* Daily Attendance + Shift Roster */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              {t.hrTitle}
            </h2>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {businessOS.staff.map((stf) => (
                <div key={stf.id} className="py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {stf.name} · {stf.role}
                      {stf.employmentStatus === 'Resigned' && (
                        <span className="ml-2 text-xs font-mono text-red-600 dark:text-red-400">
                          ({language === 'ms' ? 'Berhenti' : 'Resigned'})
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                      {language === 'ms' ? 'Syif' : 'Shift'}: {stf.shiftLabel} · {language === 'ms' ? 'Cuti Tahunan' : 'Annual Leave'}: {stf.annualLeaveBalance}d · MC: {stf.mcBalance}d · KPI: {stf.kpiScore}/100
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {stf.employmentStatus !== 'Resigned' && (!loggedInStaff || isAdminEffective || stf.id === loggedInStaff.id) && (
                      <button
                        type="button"
                        onClick={() =>
                          void updateState(
                            {
                              staff: businessOS.staff.map((s) =>
                                s.id === stf.id
                                  ? { ...s, clockedIn: !s.clockedIn, lastClockAt: new Date().toISOString() }
                                  : s
                              ),
                            },
                            `${stf.name} ${stf.clockedIn ? 'Clock Out' : 'Clock In'}.`
                          )
                        }
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold min-h-[38px] ${
                          stf.clockedIn
                            ? 'bg-emerald-600 text-white'
                            : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>{stf.clockedIn ? t.clockOutBtn : t.clockInBtn}</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {isAdminEffective && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <input
                  type="text"
                  value={newStaffName}
                  onChange={(e) => setNewStaffName(e.target.value)}
                  placeholder={t.addStaffName}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
                />
                <input
                  type="text"
                  value={newStaffRole}
                  onChange={(e) => setNewStaffRole(e.target.value)}
                  placeholder={t.addStaffRole}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
                />
                <input
                  type="number"
                  value={newStaffSalary}
                  onChange={(e) => setNewStaffSalary(e.target.value)}
                  placeholder={t.baseSalaryPlaceholder}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs font-mono min-h-[38px]"
                />
                <input
                  type="number"
                  value={newStaffAllowance}
                  onChange={(e) => setNewStaffAllowance(e.target.value)}
                  placeholder={t.allowancePlaceholder}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs font-mono min-h-[38px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newStaffName.trim()) return;
                    void updateState(
                      {
                        staff: [
                          ...businessOS.staff,
                          {
                            id: `stf-${Date.now()}`,
                            name: newStaffName.trim(),
                            role: newStaffRole.trim() || 'Operations',
                            department: 'Operations',
                            baseSalary: Number(newStaffSalary) || 1700,
                            allowance: Number(newStaffAllowance) || 0,
                            shiftLabel: '9am - 6pm',
                            clockedIn: false,
                            annualLeaveBalance: 12,
                            mcBalance: 10,
                            kpiScore: 85,
                            staffCode: `STF-${String(businessOS.staff.length + 1).padStart(2, '0')}`,
                            pinCode: '1111',
                            allowedModules: ['B', 'C', 'D', 'F'],
                            commissionRatePct: 5,
                            accruedCommission: 0,
                            paidCommission: 0,
                          },
                        ],
                      },
                      t.addStaffBtn
                    );
                    setNewStaffName('');
                    setNewStaffRole('');
                  }}
                  className="rounded-lg bg-slate-900 dark:bg-blue-600 text-white px-3 py-2 text-xs font-semibold min-h-[38px]"
                >
                  {t.addStaffBtn}
                </button>
              </div>
            )}
          </div>

          <OpsHrAndLettersSection
            businessOS={businessOS}
            language={language}
            currency={currency}
            today={today}
            isAdminEffective={isAdminEffective}
            isOwnerSession={isOwnerSession}
            loggedInStaff={loggedInStaff}
            onUpdateState={updateState}
            onNotify={(msg) => setNotice(msg)}
            onError={(msg) => setError(msg)}
            onOpenApprovalsTab={() => setSubTab('approvals')}
          />

          {/* Admin-Locked Payroll Calculator & Slip Gaji */}
          {!isAdminEffective || !(businessOS.allowPayrollInHr ?? true) ? (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 p-5 text-sm text-amber-800 dark:text-amber-300">
              {!(businessOS.allowPayrollInHr ?? true)
                ? language === 'ms'
                  ? 'Paparan Gaji & Caruman bagi unit ini dihadkan kepada Pejabat Utama (HQ) mengikut kebenaran Boss.'
                  : 'Payroll & statutory figures for this unit are restricted to Group HQ per Boss access settings.'
                : t.hrLockedNotice}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Kalkulator Gaji Kasar -> Bersih */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <Calculator className="w-4 h-4 text-blue-600" />
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    {t.calcTitle}
                  </h3>
                </div>

                <div>
                  <label className="block text-xs text-slate-500 mb-1">
                    {t.simGrossLabel(currency)}
                  </label>
                  <input
                    type="number"
                    value={calcGrossInput}
                    onChange={(e) => setCalcGrossInput(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono min-h-[40px]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
                  <div>{t.epfEmp}:</div>
                  <div className="text-right">{formatRm(currency, calcPreview.kwspEmployee)}</div>
                  <div>{t.epfEr}:</div>
                  <div className="text-right">{formatRm(currency, calcPreview.kwspEmployer)}</div>
                  <div>{t.socsoBoth}:</div>
                  <div className="text-right">
                    {formatRm(currency, calcPreview.perkesoEmployee)} / {formatRm(currency, calcPreview.perkesoEmployer)}
                  </div>
                  <div>{t.eisBoth}:</div>
                  <div className="text-right">
                    {formatRm(currency, calcPreview.eisEmployee)} / {formatRm(currency, calcPreview.eisEmployer)}
                  </div>
                  <div className="font-bold pt-2 border-t border-slate-200 dark:border-slate-800">
                    {t.netSalaryLabel}:
                  </div>
                  <div className="text-right font-bold text-emerald-600 pt-2 border-t border-slate-200 dark:border-slate-800">
                    {formatRm(currency, calcPreview.netPay)}
                  </div>
                  <div className="font-bold">{t.totalStatutoryLabel}:</div>
                  <div className="text-right font-bold text-blue-600">
                    {formatRm(currency, calcPreview.totalStatutoryRemittance)}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs font-mono tabular-nums">
                    {t.netSalaryLabel} ({businessOS.staff.length}):{' '}
                    <span className="font-bold">{formatRm(currency, payrollSummary.totalNet)}</span> ·{' '}
                    <span className="font-bold">{formatRm(currency, payrollSummary.totalStatutory)}</span>
                    {payrollSummary.totalMedicalReimburse > 0
                      ? ` · Perubatan (luar KWSP): ${formatRm(currency, payrollSummary.totalMedicalReimburse)}`
                      : ''}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleExportPayrollCsv}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold whitespace-nowrap min-h-[40px]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{language === 'ms' ? 'CSV Transfer Bank' : 'Bank Transfer CSV'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleQueuePayrollToOwner()}
                      className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-semibold whitespace-nowrap min-h-[40px]"
                    >
                      {t.queuePayrollBtn}
                    </button>
                  </div>
                </div>
              </div>

              {/* Slip Gaji Preview */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    {t.payslipTitle}
                  </h3>
                  <select
                    value={payslipStaff?.id || ''}
                    onChange={(e) => setSelectedPayslipStaffId(e.target.value)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs min-h-[36px]"
                  >
                    {businessOS.staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                {payslipStaff ? (
                  (() => {
                    const p = computeStatutoryPayroll(payslipStaff.baseSalary + payslipStaff.allowance);
                    const medReimburse = getStaffMedReimburseMonth(payslipStaff.id);
                    return (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2 text-xs font-mono tabular-nums">
                        <div className="font-bold text-sm text-slate-900 dark:text-slate-100">
                          {businessOS.businessName} — {t.payslipTitle.toUpperCase()}
                        </div>
                        <div className="text-slate-500">
                          {payslipStaff.name} · {payslipStaff.role}
                        </div>
                        <div className="border-t border-slate-200 dark:border-slate-800 pt-2 flex justify-between">
                          <span>{t.grossAllowanceLabel}</span>
                          <span>{formatRm(currency, p.gross)}</span>
                        </div>
                        <div className="flex justify-between text-red-600 dark:text-red-400">
                          <span>{t.deductionsLabel}</span>
                          <span>-{formatRm(currency, p.totalEmployeeDeductions)}</span>
                        </div>
                        {medReimburse > 0 && (
                          <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                            <span>Bayaran Balik Klinik (Dikecualikan KWSP/PERKESO/EIS)</span>
                            <span>+{formatRm(currency, medReimburse)}</span>
                          </div>
                        )}
                        <div className="flex justify-between font-bold text-sm pt-2 border-t border-slate-200 dark:border-slate-800">
                          <span>{t.netPayUpper}</span>
                          <span>{formatRm(currency, p.netPay + medReimburse)}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 pt-1">
                          {t.employerContribNote}: EPF/KWSP {formatRm(currency, p.kwspEmployer)} · SOCSO {formatRm(currency, p.perkesoEmployer)} · EIS {formatRm(currency, p.eisEmployer)}
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <p className="text-xs text-slate-500">{t.noStaffYet}</p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 4B: MEDIA, SOSIAL & KEMPEN PEMASARAN AI                           */}
      {/* ==================================================================== */}
      {effectiveSubTab === 'marketing' && (
        <OpsMarketingTab
          businessOS={businessOS}
          language={language}
          today={today}
          isOwnerSession={isOwnerSession}
          onUpdateState={updateState}
          onNotify={(msg) => setNotice(msg)}
          onError={(msg) => setError(msg)}
        />
      )}

      {/* ==================================================================== */}
      {/* TAB 5: ADMIN LOCKED — LAPORAN BULANAN, BELANJA & TETAPAN              */}
      {/* ==================================================================== */}
      {effectiveSubTab === 'finance' && (
        <div className="space-y-6">
          {!isAdminEffective ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 max-w-md space-y-4">
              <div className="flex items-center gap-2 font-display text-lg font-bold">
                <Lock className="w-5 h-5 text-amber-600" />
                <span>{t.adminLockedTitle}</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {t.adminLockedDesc}
              </p>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder={t.enterPinPlaceholder}
                  className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm min-h-[40px]"
                />
                <button
                  type="button"
                  onClick={handleUnlockAdmin}
                  className="rounded-lg bg-blue-600 text-white px-4 py-2 text-sm font-semibold min-h-[40px]"
                >
                  {t.unlockBtn}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Belanja & Syarikat A/B Summary */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                      {t.financeTitle} ({businessOS.entityALabel} / {businessOS.entityBLabel})
                    </h2>
                    <button
                      type="button"
                      onClick={handleExportSalesCsv}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{t.exportCsvBtn}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
                    <div>
                      <div className="text-slate-500">{businessOS.entityALabel}</div>
                      <div className="text-base font-bold text-slate-900 dark:text-slate-100">
                        {formatRm(
                          currency,
                          businessOS.sales.reduce((s, r) => s + r.entityATotal, 0)
                        )}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">{businessOS.entityBLabel}</div>
                      <div className="text-base font-bold text-slate-900 dark:text-slate-100">
                        {formatRm(
                          currency,
                          businessOS.sales.reduce((s, r) => s + r.entityBTotal, 0)
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-56 overflow-y-auto">
                    {businessOS.expenses.map((ex) => (
                      <div key={ex.id} className="py-2 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{ex.title}</div>
                          <div className="text-slate-500">{ex.date} · {ex.category} · {ex.approvedBy}</div>
                        </div>
                        <div className="font-mono font-bold tabular-nums text-red-600 dark:text-red-400">
                          -{formatRm(currency, ex.amount)}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <input
                      type="text"
                      value={expTitle}
                      onChange={(e) => setExpTitle(e.target.value)}
                      placeholder={t.expenseItemPlaceholder}
                      className="col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
                    />
                    <input
                      type="number"
                      step="0.01"
                      value={expAmount}
                      onChange={(e) => setExpAmount(e.target.value)}
                      placeholder={t.amountPlaceholder(currency)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs font-mono min-h-[38px]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!expTitle.trim() || !expAmount) return;
                        void updateState(
                          {
                            expenses: [
                              {
                                id: `exp-fin-${Date.now()}`,
                                date: today,
                                title: expTitle.trim(),
                                category: expCategory,
                                amount: Number(expAmount) || 0,
                                entitySlot: expEntity,
                                approvedBy: 'Owner',
                              },
                              ...businessOS.expenses,
                            ],
                          },
                          t.addExpenseBtn
                        );
                        setExpTitle('');
                        setExpAmount('');
                      }}
                      className="rounded-lg bg-slate-900 dark:bg-blue-600 text-white px-3 py-2 text-xs font-semibold min-h-[38px]"
                    >
                      {t.addExpenseBtn}
                    </button>
                  </div>
                </div>

                {/* Tetapan Syarikat & Kunci PIN */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    {t.settingsTitle}
                  </h2>

                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="block text-slate-500 mb-1">{t.businessNameLabel}</label>
                      <input
                        type="text"
                        value={businessOS.businessName}
                        onChange={(e) => void updateState({ businessName: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm min-h-[40px]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-slate-500 mb-1">{t.entityALabelInput}</label>
                        <input
                          type="text"
                          value={businessOS.entityALabel}
                          onChange={(e) => void updateState({ entityALabel: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[38px]"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-500 mb-1">{t.entityBLabelInput}</label>
                        <input
                          type="text"
                          value={businessOS.entityBLabel}
                          onChange={(e) => void updateState({ entityBLabel: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[38px]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-slate-500 mb-1">
                        {language === 'ms' ? 'Kod ID Unit (Prefix Tugasan, cth: KLG-CUC)' : 'Unit Task ID Prefix (e.g. KLG-CUC)'}
                      </label>
                      <input
                        type="text"
                        value={businessOS.unitCodePrefix || deriveUnitCodePrefix(businessOS.businessName, businessOS.industryId)}
                        onChange={(e) => void updateState({ unitCodePrefix: e.target.value.toUpperCase() })}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono uppercase min-h-[38px]"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-500 mb-1">
                        {t.pinLabel}
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={settingsPinInput}
                          onChange={(e) => setSettingsPinInput(e.target.value)}
                          placeholder="1234"
                          className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono min-h-[40px]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const clean = settingsPinInput.trim();
                            void updateState(
                              { adminPin: clean },
                              t.savePinBtn
                            );
                          }}
                          className="rounded-lg bg-blue-600 text-white px-4 py-2 text-xs font-semibold min-h-[40px]"
                        >
                          {t.savePinBtn}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <OpsFinancePocketBook
                businessOS={businessOS}
                language={language}
                currency={currency}
                today={today}
                onUpdateState={updateState}
                onNotify={(msg) => setNotice(msg)}
              />

              <OpsAdminExtras
                businessOS={businessOS}
                language={language}
                currency={currency}
                today={today}
                onUpdateState={updateState}
                onNotify={(msg) => setNotice(msg)}
                onError={(msg) => setError(msg)}
                onQueueBillToOwner={handleQueueBillToOwner}
              />
            </div>
          )}
        </div>
      )}
      {/* ==================================================================== */}
      {/* TAB 6: CHAT RASMI KERJA DALAMAN (PENGGANTI WHATSAPP KERJA)            */}
      {/* ==================================================================== */}
      {effectiveSubTab === 'chat' && (
        <OpsWorkChatPanel
          businessOS={businessOS}
          language={language}
          today={today}
          isAdminEffective={isAdminEffective}
          loggedInStaff={loggedInStaff}
          onUpdateState={updateState}
          onOpenApprovalsTab={() => setSubTab('approvals')}
        />
      )}
        </>
      )}
    </div>
  );
};
