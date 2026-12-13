import React, { useMemo, useState } from 'react';
import {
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
} from 'lucide-react';
import { useAgency } from '../../context/AgencyContext';
import {
  ALL_MODULE_CODES,
  computeStatutoryPayroll,
  createBlueprintState,
  getEffectiveStaffActionPermissions,
  INDUSTRY_BLUEPRINT_OPTIONS,
  normalizeBusinessOS,
} from '../../data/businessBlueprints';
import { OPS_COPY } from '../../data/i18n';
import {
  BusinessOSState,
  IndustryBlueprintId,
  OpsApprovalTask,
  OpsCatalogItem,
  OpsCustomerProfile,
  OpsEntitySlot,
  OpsItemCategory,
  OpsModuleCode,
  OpsPaymentMethod,
  OpsSaleLine,
  OpsSaleRecord,
  OpsSupplierBill,
} from '../../types/agency';
import {
  createGoogleTask,
  draftRenewalFollowup,
  generateIndustryBlueprint,
  runOpsAutopilot,
} from '../../utils/aiClient';
import { MarkdownBlock } from './MarkdownBlock';
import { OpsAdminExtras } from './OpsAdminExtras';
import { OpsBarcodeScannerModal } from './OpsBarcodeScannerModal';
import { OpsComplianceHub } from './OpsComplianceHub';
import { OpsGroupConsole } from './OpsGroupConsole';
import { OpsHrAndLettersSection } from './OpsHrAndLettersSection';
import { OpsJobsAndCrmTab } from './OpsJobsAndCrmTab';
import { OpsMarketingTab } from './OpsMarketingTab';
import { OpsQuotesSection } from './OpsQuotesSection';
import { OpsIndustryFaceStrip, OpsUnitPortalGate } from './OpsUnitPortalGate';
import { OpsWorkChatPanel } from './OpsWorkChatPanel';

type OpsSubTab = 'approvals' | 'pos' | 'jobs' | 'operations' | 'marketing' | 'hr' | 'finance' | 'chat';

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
    businessOS,
    saveBusinessOS,
    workspaceToken,
    language,
    workspaces,
    workspacesById,
    activeWorkspaceId,
    standaloneUnitId,
    setStandaloneUnitId,
    switchBusinessWorkspace,
  } = useAgency();
  const t = OPS_COPY[language];

  const [viewScope, setViewScope] = useState<'group' | 'unit'>(() =>
    standaloneUnitId || activeWorkspaceId !== 'default' ? 'unit' : 'group'
  );
  const [subTab, setSubTab] = useState<OpsSubTab>('approvals');
  const [adminUnlocked, setAdminUnlocked] = useState<boolean>(() => !businessOS.adminPin);
  const [bossPortalBypass, setBossPortalBypass] = useState<boolean>(false);
  const [pinInput, setPinInput] = useState('');
  const [loggedInStaffId, setLoggedInStaffId] = useState<string | null>(null);
  const [showStaffLoginPanel, setShowStaffLoginPanel] = useState(false);
  const [staffLoginCode, setStaffLoginCode] = useState('');
  const [staffLoginPin, setStaffLoginPin] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // AI Autopilot
  const [autopilotFocus, setAutopilotFocus] = useState('');
  const [runningAutopilot, setRunningAutopilot] = useState(false);

  // Industry switcher / AI customizer
  const [showIndustryPanel, setShowIndustryPanel] = useState(false);
  const [customIndustryDesc, setCustomIndustryDesc] = useState('');
  const [generatingIndustry, setGeneratingIndustry] = useState(false);

  // Approval Queue manual add
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDeadline, setNewTaskDeadline] = useState(todayDateStr());
  const [newTaskAmount, setNewTaskAmount] = useState('');
  const [newTaskRecipient, setNewTaskRecipient] = useState('');
  const [newTaskPriority, setNewTaskPriority] =
    useState<OpsApprovalTask['priority']>('approval-required');
  const [pushingTaskId, setPushingTaskId] = useState<string | null>(null);

  // POS & Records
  const [posSkuQuery, setPosSkuQuery] = useState('');
  const [cartLines, setCartLines] = useState<OpsSaleLine[]>([]);
  const [posCustomerName, setPosCustomerName] = useState('');
  const [posCustomerPhone, setPosCustomerPhone] = useState('');
  const [posRefCode, setPosRefCode] = useState('');
  const [posPayment, setPosPayment] = useState<OpsPaymentMethod>('Cash');
  const [posStaffId, setPosStaffId] = useState<string>('');
  const [recordSearch, setRecordSearch] = useState('');
  const [selectedReceipt, setSelectedReceipt] = useState<OpsSaleRecord | null>(null);
  const [countedCashInput, setCountedCashInput] = useState('');
  const [cashCloseNote, setCashCloseNote] = useState('');

  // Quick Add Catalog Item & Retail Scanner
  const [newCatSku, setNewCatSku] = useState('');
  const [newCatName, setNewCatName] = useState('');
  const [newCatPrice, setNewCatPrice] = useState('');
  const [newCatCategory, setNewCatCategory] = useState<OpsItemCategory>('service');
  const [newCatEntity, setNewCatEntity] = useState<OpsEntitySlot>('entityA');
  const [scannerMode, setScannerMode] = useState<'pos' | 'register' | null>(null);

  // Stock / Vendor / Expiry Forms
  const [newStockName, setNewStockName] = useState('');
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

  const loggedInStaff = useMemo(
    () => (loggedInStaffId ? businessOS.staff.find((s) => s.id === loggedInStaffId) || null : null),
    [businessOS.staff, loggedInStaffId]
  );
  const isAdminEffective = !loggedInStaff && (!businessOS.adminPin || adminUnlocked);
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

  const payrollSummary = useMemo(() => {
    return businessOS.staff.reduce(
      (acc, member) => {
        const calc = computeStatutoryPayroll(member.baseSalary + member.allowance);
        return {
          totalGross: acc.totalGross + calc.gross,
          totalNet: acc.totalNet + calc.netPay,
          totalStatutory: acc.totalStatutory + calc.totalStatutoryRemittance,
        };
      },
      { totalGross: 0, totalNet: 0, totalStatutory: 0 }
    );
  }, [businessOS.staff]);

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
    if (!businessOS.adminPin || pinInput.trim() === businessOS.adminPin) {
      setAdminUnlocked(true);
      setLoggedInStaffId(null);
      setPinInput('');
      setError(null);
      setNotice('Mod Admin Owner dibuka.');
    } else {
      setError('PIN Admin salah.');
    }
  };

  const signInStaffByCredentials = (rawCode: string, rawPin: string) => {
    const code = rawCode.trim().toUpperCase();
    const pin = rawPin.trim();
    const match = businessOS.staff.find(
      (s) =>
        ((s.staffCode || '').toUpperCase() === code || s.name.toLowerCase() === code.toLowerCase()) &&
        (s.pinCode || '1111') === pin
    );
    if (!match) {
      setError(language === 'ms' ? 'Kod Staf atau PIN tidak sah.' : 'Invalid Staff ID or PIN.');
      return;
    }
    setLoggedInStaffId(match.id);
    setAdminUnlocked(false);
    setBossPortalBypass(false);
    setViewScope('unit');
    setShowStaffLoginPanel(false);
    setStaffLoginPin('');
    setNotice(
      language === 'ms'
        ? `Log masuk sebagai ${match.name} (${match.role}). Akses tab, kebenaran operasi & komisen aktif.`
        : `Logged in as ${match.name} (${match.role}). Role tabs, permissions & commission active.`
    );
  };

  const handleStaffLogin = (e: React.FormEvent) => {
    e.preventDefault();
    signInStaffByCredentials(staffLoginCode, staffLoginPin);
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
      const newlyQueued: OpsApprovalTask[] = (res.suggestedTasks || [])
        .filter((st) => st.title && !existingTitles.has(st.title.toLowerCase()))
        .slice(0, 5)
        .map((st, idx) => ({
          id: `ai-tsk-${Date.now()}-${idx}`,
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

      await updateState(
        {
          lastAiAutopilotReport: res.executiveSummary,
          lastAiAutopilotAt: new Date().toISOString(),
          tasks: [...newlyQueued, ...businessOS.tasks],
        },
        newlyQueued.length > 0
          ? `AI Autopilot selesai: ${newlyQueued.length} tugasan/kelulusan baru ditambah.`
          : 'AI Autopilot selesai: Ringkasan Owner dikemas kini.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI Autopilot gagal dijalankan.');
    } finally {
      setRunningAutopilot(false);
    }
  };

  const handleApproveTask = async (task: OpsApprovalTask) => {
    const nowIso = new Date().toISOString();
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
    const item: OpsApprovalTask = {
      id: `tsk-${Date.now()}`,
      deadline: newTaskDeadline || today,
      title: newTaskTitle.trim(),
      source: 'Penyelia',
      department: 'Admin & Operasi',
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
    await updateState({ tasks: [item, ...businessOS.tasks] }, 'Tugasan ditambah ke senarai.');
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

  const handleCheckoutPOS = async () => {
    if (!staffPerms.canKeyInSale) {
      setError(
        language === 'ms'
          ? 'Akaun staf ini tidak mempunyai kebenaran Key-in jualan.'
          : 'Your staff account is not permitted to key-in sales.'
      );
      return;
    }
    if (cartLines.length === 0) return;
    const nowIso = new Date().toISOString();
    const receiptNo = `RES-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${String(
      businessOS.sales.length + 1
    ).padStart(3, '0')}`;

    const creditedStaff =
      loggedInStaff ||
      businessOS.staff.find((s) => s.id === posStaffId) ||
      businessOS.staff[0] ||
      null;

    const totalAmt = Math.round(cartTotals.total * 100) / 100;
    const sale: OpsSaleRecord = {
      id: `sale-${Date.now()}`,
      receiptNo,
      createdAt: nowIso,
      customerName: posCustomerName.trim() || 'Pelanggan Tunai',
      customerPhone: posCustomerPhone.trim(),
      referenceCode: posRefCode.trim().toUpperCase(),
      paymentMethod: posPayment,
      lines: cartLines,
      totalAmount: totalAmt,
      entityATotal: Math.round(cartTotals.entityA * 100) / 100,
      entityBTotal: Math.round(cartTotals.entityB * 100) / 100,
      staffId: creditedStaff?.id,
      staffName: creditedStaff?.name,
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

    // Auto-credit individual staff sales commission
    const nextStaff = creditedStaff
      ? businessOS.staff.map((stf) => {
          if (stf.id !== creditedStaff.id) return stf;
          const pct = stf.commissionRatePct || 0;
          if (pct <= 0) return stf;
          const commAmt = Math.round(totalAmt * (pct / 100) * 100) / 100;
          return {
            ...stf,
            accruedCommission: Math.round(((stf.accruedCommission || 0) + commAmt) * 100) / 100,
          };
        })
      : businessOS.staff;

    // Auto-sync CRM Customer Directory & Loyalty Points
    const existingCustomers = businessOS.customers || [];
    const cleanCustName = posCustomerName.trim();
    const cleanCustPhone = posCustomerPhone.trim();
    const earnedPoints = Math.max(1, Math.floor(sale.totalAmount / 10));
    let nextCustomers: OpsCustomerProfile[] = existingCustomers;

    if (cleanCustName || cleanCustPhone) {
      const idx = existingCustomers.findIndex(
        (c) =>
          (cleanCustPhone && c.phone === cleanCustPhone) ||
          (cleanCustName && c.name.toLowerCase() === cleanCustName.toLowerCase())
      );
      if (idx >= 0) {
        nextCustomers = existingCustomers.map((c, i) =>
          i === idx
            ? {
                ...c,
                visitCount: c.visitCount + 1,
                totalSpent: Math.round((c.totalSpent + sale.totalAmount) * 100) / 100,
                loyaltyPoints: c.loyaltyPoints + earnedPoints,
                lastVisitAt: today,
                referenceCode: posRefCode.trim().toUpperCase() || c.referenceCode,
              }
            : c
        );
      } else {
        nextCustomers = [
          {
            id: `cust-${Date.now()}`,
            name: cleanCustName || 'Pelanggan Tunai',
            phone: cleanCustPhone || '-',
            referenceCode: posRefCode.trim().toUpperCase() || '-',
            loyaltyPoints: earnedPoints,
            visitCount: 1,
            totalSpent: sale.totalAmount,
            creditBalance: 0,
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
            actor: creditedStaff ? `${creditedStaff.name}` : isAdminEffective ? 'Admin / Kaunter' : 'Juruwang',
            action: 'POS Sale Recorded',
            detail: `${receiptNo} · ${sale.customerName} (${formatRm(currency, sale.totalAmount)})`,
          },
          ...(businessOS.auditLogs || []).slice(0, 49),
        ],
      },
      `Jualan ${receiptNo} (${formatRm(currency, sale.totalAmount)}) disimpan.`
    );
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
      setDraftedRenewalMsg({ id: rec.id, customerName: rec.customerName, text: msg });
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
      aiDraftNote: `Jumlah kasar ${formatRm(currency, payrollSummary.totalGross)} · Bersih transfer ${formatRm(currency, payrollSummary.totalNet)}`,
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
      'NetBankTransfer',
      'Reference',
    ];
    const staffRows = businessOS.staff.map((m) => {
      const calc = computeStatutoryPayroll(m.baseSalary + m.allowance);
      return [
        'STAFF_SALARY',
        `"${m.name.replace(/"/g, '""')}"`,
        `"${m.role.replace(/"/g, '""')}"`,
        `"${m.department.replace(/"/g, '""')}"`,
        calc.gross.toFixed(2),
        (calc.kwspEmployee + calc.perkesoEmployee + calc.eisEmployee).toFixed(2),
        calc.netPay.toFixed(2),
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

  const isStandaloneMode = Boolean(standaloneUnitId);
  const effectiveScope: 'group' | 'unit' = isStandaloneMode ? 'unit' : viewScope;
  const requiresPortalLogin = isStandaloneMode && !loggedInStaff && !bossPortalBypass;
  const unitModules = businessOS.allowedModules || ALL_MODULE_CODES;
  const staffModules = loggedInStaff?.allowedModules;
  const intersected =
    staffModules && staffModules.length > 0
      ? unitModules.filter((m) => staffModules.includes(m))
      : unitModules;
  const activeModules = intersected.length > 0 ? intersected : (['F'] as OpsModuleCode[]);
  const workChatCount = (businessOS.workChat || []).length;
  const moduleTabDefs: ReadonlyArray<{
    id: OpsSubTab;
    code: OpsModuleCode;
    label: string;
    icon: typeof CheckCircle2;
  }> = [
    { id: 'approvals', code: 'A', label: t.tabApprovals(pendingApprovals.length), icon: CheckCircle2 },
    { id: 'pos', code: 'B', label: t.tabPos, icon: ShoppingCart },
    { id: 'jobs', code: 'C', label: t.tabJobs, icon: CalendarClock },
    { id: 'operations', code: 'D', label: t.tabOps, icon: Package },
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
    setLoggedInStaffId(null);
    setBossPortalBypass(!standalone);
    await switchBusinessWorkspace(workspaceId);
    setStandaloneUnitId(standalone ? workspaceId : null);
    setViewScope('unit');
    setSelectedReceipt(null);
  };

  return (
    <div className="space-y-6">
      {/* Top Business Header & Group / Unit Mode Switcher */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              {effectiveScope === 'group'
                ? language === 'ms'
                  ? 'Pusat Kawalan Kumpulan & Admin'
                  : 'Group HQ & Management Console'
                : t.headerKicker}
            </span>
            <span aria-hidden="true">·</span>
            <span>{today}</span>
            <span aria-hidden="true">·</span>
            <span>{isAdminEffective ? t.ownerUnlocked : t.staffLocked}</span>
            {effectiveScope === 'unit' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">
                  {language === 'ms' ? 'Modul' : 'Modules'}: {activeModules.join('·')}
                </span>
              </>
            )}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 truncate">
            {effectiveScope === 'group'
              ? language === 'ms'
                ? 'Ibu Pejabat & Semua Bisnes'
                : 'Group HQ & All Subsidiaries'
              : businessOS.businessName}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {effectiveScope === 'group'
              ? language === 'ms'
                ? 'Urus pejabat pengurusan (manusia + AI), pantau syarikat bawahan & tetapkan akses modul setiap divisyen'
                : 'Manage HQ human + AI administration, oversee all subsidiaries & set module permissions per division'
              : `${businessOS.industrySubtitle} · ${businessOS.entityALabel} & ${businessOS.entityBLabel}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isStandaloneMode && (
            <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 p-0.5 min-h-[40px]">
              <button
                type="button"
                onClick={() => setViewScope('group')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  effectiveScope === 'group'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {language === 'ms' ? 'Semua Bisnes (HQ)' : 'Group HQ Overview'}
              </button>
              <button
                type="button"
                onClick={() => setViewScope('unit')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  effectiveScope === 'unit'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {language === 'ms' ? 'App Unit Semasa' : 'Unit App'}
              </button>
            </div>
          )}

          {isStandaloneMode && (
            <button
              type="button"
              onClick={async () => {
                setStandaloneUnitId(null);
                await switchBusinessWorkspace('default');
                setViewScope('group');
              }}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-blue-600 dark:text-blue-400 min-h-[40px] whitespace-nowrap"
            >
              {language === 'ms' ? 'Kembali ke HQ Kumpulan' : 'Exit Unit App -> HQ'}
            </button>
          )}

          {workspaces.length > 1 && effectiveScope === 'unit' && !loggedInStaff && (
            <select
              aria-label={language === 'ms' ? 'Pilih cawangan atau bisnes' : 'Switch business workspace'}
              value={activeWorkspaceId}
              onChange={(e) => void switchBusinessWorkspace(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 min-h-[40px]"
            >
              {workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.tier === 'division' ? `↳ ${w.businessName}` : w.businessName}
                </option>
              ))}
            </select>
          )}

          {!isStandaloneMode && (
            <button
              type="button"
              onClick={() => setShowIndustryPanel((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 min-h-[40px] whitespace-nowrap"
            >
              <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>{t.switchIndustryBtn}</span>
            </button>
          )}

          {!isStandaloneMode && effectiveScope === 'unit' && !loggedInStaff && (
            <button
              type="button"
              onClick={() => {
                setBossPortalBypass(false);
                setStandaloneUnitId(activeWorkspaceId);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 min-h-[40px] whitespace-nowrap"
            >
              <KeyRound className="w-3.5 h-3.5 text-emerald-600" />
              <span>{language === 'ms' ? 'Muka Portal Staf' : 'Staff Portal View'}</span>
            </button>
          )}

          {/* Staff ID+PIN Session Switcher */}
          {loggedInStaff ? (
            <button
              type="button"
              onClick={() => {
                setLoggedInStaffId(null);
                setBossPortalBypass(false);
                setAdminUnlocked(!businessOS.adminPin && !isStandaloneMode);
                setNotice(language === 'ms' ? 'Sesi staf ditutup.' : 'Staff session ended.');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-600 bg-blue-50 dark:bg-blue-950/30 px-3 py-2 text-xs font-semibold text-blue-700 dark:text-blue-300 min-h-[40px] whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>
                {loggedInStaff.name} ({loggedInStaff.staffCode || 'STF'}) · {language === 'ms' ? 'Keluar' : 'Logout'}
              </span>
            </button>
          ) : !requiresPortalLogin ? (
            <button
              type="button"
              onClick={() => setShowStaffLoginPanel((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 min-h-[40px] whitespace-nowrap"
            >
              <KeyRound className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>{language === 'ms' ? 'Log Masuk Staf' : 'Staff Login'}</span>
            </button>
          ) : null}

          {businessOS.adminPin ? (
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 min-h-[40px] whitespace-nowrap"
            >
              {adminUnlocked ? (
                <>
                  <LockOpen className="w-4 h-4 text-emerald-600" />
                  <span>{t.lockAdminBtn}</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4 text-amber-600" />
                  <span>{t.unlockAdminBtn}</span>
                </>
              )}
            </button>
          ) : null}
        </div>
      </div>

      {/* Notices & Errors */}
      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-sm text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-xs font-medium underline">
            Tutup
          </button>
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-3">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-xs font-medium underline">
            OK
          </button>
        </div>
      )}

      {/* Per-Staff Login Panel (ID + PIN) */}
      {showStaffLoginPanel && !loggedInStaff && (
        <form
          onSubmit={handleStaffLogin}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                {language === 'ms'
                  ? 'Log Masuk Staf Mengikut Jawatan (Akses Tab Terhad & Kiraan Komisen)'
                  : 'Staff Role Login (Role-Restricted Tabs & Personal Commission)'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {language === 'ms'
                  ? 'Contoh kod staf permulaan dalam unit ini: '
                  : 'Starter staff logins for this unit: '}
                <span className="font-mono">
                  {businessOS.staff.map((s) => `${s.staffCode || 'STF-01'} (PIN: ${s.pinCode || '1111'})`).join(' · ')}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowStaffLoginPanel(false)}
              className="text-xs text-slate-500 hover:text-slate-900"
            >
              {t.close}
            </button>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={staffLoginCode}
              onChange={(e) => setStaffLoginCode(e.target.value)}
              placeholder={language === 'ms' ? 'Kod Staf (cth: STF-01)' : 'Staff ID (e.g. STF-01)'}
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono min-h-[38px]"
            />
            <input
              type="password"
              value={staffLoginPin}
              onChange={(e) => setStaffLoginPin(e.target.value)}
              placeholder={language === 'ms' ? 'PIN Peribadi (cth: 1111)' : 'Personal PIN (e.g. 1111)'}
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono min-h-[38px]"
            />
            <button
              type="submit"
              className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-semibold min-h-[38px] whitespace-nowrap"
            >
              {language === 'ms' ? 'Masuk Sesi Staf' : 'Sign In as Staff'}
            </button>
          </div>
        </form>
      )}

      {/* Multi-Industry Blueprint Picker + AI Generator Panel */}
      {showIndustryPanel && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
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
                  className={`text-left rounded-xl border p-4 transition-colors ${
                    active
                      ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                    {opt.name}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                    {opt.tagline}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t.customIndustryLabel}
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={customIndustryDesc}
                onChange={(e) => setCustomIndustryDesc(e.target.value)}
                placeholder={t.customIndustryPlaceholder}
                className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm min-h-[42px]"
              />
              <button
                type="button"
                disabled={generatingIndustry || !customIndustryDesc.trim()}
                onClick={() => void handleGenerateCustomIndustry()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-4 py-2 text-xs sm:text-sm font-semibold text-white min-h-[42px] whitespace-nowrap"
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
      ) : requiresPortalLogin ? (
        <OpsUnitPortalGate
          businessOS={businessOS}
          activeWorkspaceId={activeWorkspaceId}
          workspacesById={workspacesById}
          language={language}
          onSwitchDivision={async (wsId) => {
            await switchBusinessWorkspace(wsId);
            setStandaloneUnitId(wsId);
          }}
          onStaffLoginSubmit={signInStaffByCredentials}
          onBossUnlockSubmit={(enteredPin) => {
            if (!businessOS.adminPin || enteredPin.trim() === businessOS.adminPin) {
              setBossPortalBypass(true);
              setAdminUnlocked(true);
              setError(null);
              setNotice(language === 'ms' ? 'Mod Bos/Owner dibuka.' : 'Boss / Owner view unlocked.');
            } else {
              setError(language === 'ms' ? 'PIN Admin Bos salah.' : 'Invalid Boss Admin PIN.');
            }
          }}
          onNotify={(msg) => setNotice(msg)}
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
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">{t.kpiTodaySales}</div>
                <div className="text-xl font-bold tabular-nums font-mono text-slate-900 dark:text-slate-100 mt-1">
                  {formatRm(currency, todayTotal)}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                  A: {formatRm(currency, todayEntityATotal)} · B: {formatRm(currency, todayEntityBTotal)}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">{t.kpiTodayJobs}</div>
                <div className="text-xl font-bold tabular-nums font-mono text-slate-900 dark:text-slate-100 mt-1">
                  {todaySales.length}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {t.kpiTotalRecords}: {businessOS.sales.length}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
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

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">{t.kpiLowStock}</div>
                <div
                  className={`text-xl font-bold tabular-nums font-mono mt-1 ${
                    lowStockItems.length > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600'
                  }`}
                >
                  {lowStockItems.length}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {t.kpiOutOfStockItems(businessOS.stock.length)}
                </div>
              </div>

              <div className="col-span-2 lg:col-span-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">{t.kpiPendingApprovals}</div>
                <div
                  className={`text-xl font-bold tabular-nums font-mono mt-1 ${
                    pendingApprovals.length > 0 ? 'text-blue-600 dark:text-blue-400' : 'text-emerald-600'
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
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            {allowedTabs.map((tab) => {
              const Icon = tab.icon;
              const active = effectiveSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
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
          {/* AI Autopilot Runner */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  {t.autopilotTitle}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  {t.autopilotDesc}
                </p>
              </div>
              <button
                type="button"
                disabled={runningAutopilot}
                onClick={() => void handleRunAutopilot()}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white min-h-[42px] whitespace-nowrap shrink-0"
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
                className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm min-h-[40px]"
              />
            </div>

            {businessOS.lastAiAutopilotReport && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {t.executiveBrief}
                  </span>
                  {businessOS.lastAiAutopilotAt && (
                    <span>
                      {t.updatedLabel}: {new Date(businessOS.lastAiAutopilotAt).toLocaleString()}
                    </span>
                  )}
                </div>
                <div className="text-sm text-slate-800 dark:text-slate-200">
                  <MarkdownBlock content={businessOS.lastAiAutopilotReport} />
                </div>
              </div>
            )}
          </div>

          {/* Pending Approvals & Transfers Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  {t.tasksTitle(businessOS.tasks.length)}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t.tasksDesc}
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {businessOS.tasks.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  {t.emptyTasks}
                </div>
              ) : (
                businessOS.tasks.map((task) => {
                  const done = task.status === 'Diluluskan & Selesai';
                  return (
                    <div key={task.id} className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono tabular-nums">{task.deadline}</span>
                          <span aria-hidden="true">·</span>
                          <span>{task.source}</span>
                          <span aria-hidden="true">·</span>
                          <span>{task.department}</span>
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
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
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

            {/* Quick Add Manual Task */}
            <form
              onSubmit={(e) => void handleAddManualTask(e)}
              className="p-4 sm:px-5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2"
            >
              <input
                type="text"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder={t.addTaskPlaceholder}
                className="lg:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs min-h-[40px]"
              />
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
                  className="inline-flex items-center justify-center rounded-lg bg-slate-900 dark:bg-blue-600 text-white px-3 py-2 text-xs font-semibold min-h-[40px]"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: JUALAN POS, CARI REKOD & TUTUP KAUNTER                         */}
      {/* ==================================================================== */}
      {effectiveSubTab === 'pos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Multi-item Catalog + POS Cart */}
          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  {t.posTitle}
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {t.posSubtitle}
                </span>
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
                      className="text-left rounded-xl border border-slate-200 dark:border-slate-800 hover:border-blue-500 dark:hover:border-blue-500 bg-slate-50/60 dark:bg-slate-950/60 p-3 transition-colors flex items-center justify-between gap-2 min-h-[54px]"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {item.sku ? <span className="font-mono mr-1.5">{item.sku} ·</span> : null}
                          {item.entitySlot === 'entityA' ? businessOS.entityALabel : businessOS.entityBLabel}
                        </div>
                      </div>
                      <div className="text-sm font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400 shrink-0">
                        {formatRm(currency, item.price)}
                      </div>
                    </button>
                  ))}
              </div>

              {/* Quick Add Catalog Item (Webmax canEditPrice controlled) */}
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
                    ? 'Tambah item atau ubah harga katalog dikunci untuk jawatan ini. Mohon perubahan harga melalui tab Chat Rasmi.'
                    : 'Adding items or changing prices is locked for your role. Request price updates in Work Chat.'}
                </div>
              )}
            </div>

            {/* Active Cart & Customer Info */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                {t.currentBill(cartLines.reduce((s, l) => s + l.qty, 0))}
              </h3>

              {cartLines.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t.emptyBill}
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {cartLines.map((line) => (
                    <div key={line.itemId} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {line.name}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-500">
                          {formatRm(currency, line.unitPrice)} × {line.qty}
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
                  ))}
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
                {businessOS.staff.length > 0 && (
                  <select
                    value={loggedInStaff?.id || posStaffId || businessOS.staff[0]?.id || ''}
                    disabled={Boolean(loggedInStaff)}
                    onChange={(e) => setPosStaffId(e.target.value)}
                    className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[38px]"
                  >
                    {businessOS.staff.map((stf) => (
                      <option key={stf.id} value={stf.id}>
                        {language === 'ms' ? 'Staf Jualan / Komisen' : 'Credited Staff'}: {stf.name} ({stf.commissionRatePct || 0}%)
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <div className="text-xs text-slate-500">{t.totalBill}</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {formatRm(currency, cartTotals.total)}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={cartLines.length === 0 || !staffPerms.canKeyInSale}
                  onClick={() => void handleCheckoutPOS()}
                  className="rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white px-5 py-2.5 text-sm font-semibold min-h-[42px]"
                >
                  {staffPerms.canKeyInSale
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
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-display text-base font-bold">
                    <FileText className="w-4 h-4 text-blue-600" />
                    <span>
                      {t.receiptTitle}
                      {selectedReceipt.voided ? ' (VOID)' : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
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
                    {selectedReceipt.staffName ? ` · Staf: ${selectedReceipt.staffName}` : ''}
                  </div>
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
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                {t.closeCounterTitle}
              </h3>
              <div className="text-xs text-slate-600 dark:text-slate-400">
                {t.systemCashToday}:{' '}
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatRm(currency, todayCashSystemTotal)}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.01"
                  value={countedCashInput}
                  onChange={(e) => setCountedCashInput(e.target.value)}
                  placeholder={t.drawerCashPlaceholder(currency)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono min-h-[40px]"
                />
                <input
                  type="text"
                  value={cashCloseNote}
                  onChange={(e) => setCashCloseNote(e.target.value)}
                  placeholder={t.shiftNotePlaceholder}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm min-h-[40px]"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleCloseCounter()}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-900 dark:bg-slate-800 text-white px-4 py-2 text-xs sm:text-sm font-semibold min-h-[40px]"
              >
                {t.saveCloseCounterBtn}
              </button>
            </div>

            {/* Cari Rekod */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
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
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSelectedReceipt(s)}
                      className="w-full text-left py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/40 px-1 rounded"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {s.customerName} {s.referenceCode ? `· ${s.referenceCode}` : ''}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {s.receiptNo} · {s.paymentMethod}
                        </div>
                      </div>
                      <div className="text-xs font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 shrink-0">
                        {formatRm(currency, s.totalAmount)}
                      </div>
                    </button>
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
              onUpdateState={updateState}
              onNotify={(msg) => setNotice(msg)}
              onError={(msg) => setError(msg)}
            />
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2B: TEMPAHAN, BARIS GILIR KERJA & CRM PELANGGAN                  */}
      {/* ==================================================================== */}
      {effectiveSubTab === 'jobs' && (
        <OpsJobsAndCrmTab
          businessOS={businessOS}
          language={language}
          currency={currency}
          today={today}
          canViewCustomerPhone={staffPerms.canViewCustomerPhone}
          onUpdateState={updateState}
          onNotify={(msg) => setNotice(msg)}
          onError={(msg) => setError(msg)}
        />
      )}

      {/* ==================================================================== */}
      {/* TAB 3: STOK BEKALAN, VENDOR KONSAINAN & SENARAI LUPUT                 */}
      {/* ==================================================================== */}
      {effectiveSubTab === 'operations' && (
        <div className="space-y-6">
          {/* Stock Inventory */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  {t.stockTitle}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t.stockSubtitle}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-left">
                    <th className="py-2 pr-3">{t.colItemSupplier}</th>
                    <th className="py-2 px-3 text-right">{t.colBalance}</th>
                    <th className="py-2 px-3 text-right">{t.colMin}</th>
                    <th className="py-2 pl-3 text-right">{t.colAction}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {businessOS.stock.map((stk) => {
                    const isLow = stk.quantity <= stk.minLevel;
                    return (
                      <tr key={stk.id}>
                        <td className="py-2.5 pr-3">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {stk.name}
                          </div>
                          <div className="text-xs text-slate-500">
                            {stk.supplierName} · {formatRm(currency, stk.unitCost)}/{stk.unit}
                            {isLow ? (language === 'ms' ? ' · STOK RENDAH' : ' · LOW STOCK') : ''}
                          </div>
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono tabular-nums font-bold ${
                            isLow ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {stk.quantity} {stk.unit}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500">
                          {stk.minLevel}
                        </td>
                        <td className="py-2.5 pl-3 text-right">
                          {staffPerms.canEditStock ? (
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
                                className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 font-bold"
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
                                className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 font-bold"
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

            {staffPerms.canEditStock ? (
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <input
                  type="text"
                  value={newStockName}
                  onChange={(e) => setNewStockName(e.target.value)}
                  placeholder={t.newStockName}
                  className="col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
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
                <div className="flex items-center justify-between text-xs font-semibold text-blue-800 dark:text-blue-300">
                  <span>{t.whatsappDraftFor(draftedRenewalMsg.customerName)}</span>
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
                    <button
                      type="button"
                      disabled={draftingExpiryId === ex.id}
                      onClick={() => void handleDraftExpiryWhatsapp(ex.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white px-3.5 py-2 text-xs font-semibold whitespace-nowrap min-h-[38px]"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{draftingExpiryId === ex.id ? t.draftingBtn : t.aiDraftWhatsappBtn}</span>
                    </button>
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
                    </div>
                    <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                      {language === 'ms' ? 'Syif' : 'Shift'}: {stf.shiftLabel} · {language === 'ms' ? 'Cuti Tahunan' : 'Annual Leave'}: {stf.annualLeaveBalance}d · MC: {stf.mcBalance}d · KPI: {stf.kpiScore}/100
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {(!loggedInStaff || isAdminEffective || stf.id === loggedInStaff.id) && (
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
                        <div className="flex justify-between font-bold text-sm pt-2 border-t border-slate-200 dark:border-slate-800">
                          <span>{t.netPayUpper}</span>
                          <span>{formatRm(currency, p.netPay)}</span>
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
