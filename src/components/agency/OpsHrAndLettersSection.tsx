import React, { useMemo, useState } from 'react';
import {
  Award,
  CalendarPlus,
  Check,
  ClipboardCopy,
  Clock,
  Download,
  FileText,
  KeyRound,
  Printer,
  RefreshCw,
  Shield,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { ALL_MODULE_CODES, getEffectiveStaffActionPermissions } from '../../data/businessBlueprints';
import {
  AppLanguage,
  BusinessOSState,
  OpsApprovalTask,
  OpsAttendanceLog,
  OpsLeaveRequest,
  OpsLetterCategory,
  OpsLetterRecord,
  OpsModuleCode,
  OpsStaffActionPermissions,
  OpsStaffMember,
} from '../../types/agency';
import { generateOfficialLetter } from '../../utils/aiClient';

interface OpsHrAndLettersSectionProps {
  businessOS: BusinessOSState;
  language: AppLanguage;
  currency: string;
  today: string;
  isAdminEffective: boolean;
  loggedInStaff: OpsStaffMember | null;
  onUpdateState: (patch: Partial<BusinessOSState>, toast?: string) => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
  onOpenApprovalsTab: () => void;
}

const LETTER_CATEGORIES: ReadonlyArray<{ value: OpsLetterCategory; ms: string; en: string }> = [
  { value: 'Offer', ms: 'Surat Tawaran Kerja (Offer Letter)', en: 'Employment Offer Letter' },
  { value: 'Confirmation', ms: 'Surat Pengesahan Jawatan', en: 'Confirmation of Employment' },
  { value: 'Commission', ms: 'Penyata & Pengesahan Komisen', en: 'Commission Statement Letter' },
  { value: 'Promotion', ms: 'Surat Kenaikan Pangkat / Gaji', en: 'Promotion / Salary Increment' },
  { value: 'Warning', ms: 'Surat Amaran (Warning Letter)', en: 'Disciplinary Warning Letter' },
  { value: 'Termination', ms: 'Surat Penamatan Perkhidmatan', en: 'Termination / Notice Letter' },
  { value: 'Legal Notice', ms: 'Notis Undang-Undang / Tuntutan', en: 'Formal Legal Notice' },
  { value: 'ISO/OSH Memo', ms: 'Memo Pematuhan ISO / OSH / SOP', en: 'ISO / OSH Compliance Memo' },
  { value: 'SaaS / Client Agreement', ms: 'Perjanjian Lesen Sistem / Klien SaaS', en: 'SaaS / System License Agreement' },
  { value: 'PDPA & App Policy', ms: 'Notis Privasi PDPA & Polisi Aplikasi', en: 'PDPA Privacy & App Policy Notice' },
];

function formatRm(currency: string, val: number): string {
  return `${currency} ${val.toFixed(2)}`;
}

function buildInstantLetterDraft(params: {
  businessName: string;
  currency: string;
  today: string;
  category: OpsLetterCategory;
  recipientName: string;
  staff?: OpsStaffMember;
  notes: string;
  isMs: boolean;
}): { subject: string; body: string } {
  const { businessName, currency, today, category, recipientName, staff, notes, isMs } = params;
  const ref = `LTR-${today.replace(/-/g, '')}-${Math.floor(100 + Math.random() * 899)}`;
  const roleLabel = staff?.role || (isMs ? 'Kakitangan / Penerima' : 'Personnel / Recipient');
  const salaryText = staff ? formatRm(currency, staff.baseSalary + staff.allowance) : '-';
  const commText = staff ? `${staff.commissionRatePct || 0}% (${formatRm(currency, staff.accruedCommission || 0)})` : '-';

  if (isMs) {
    switch (category) {
      case 'Offer':
        return {
          subject: `TAWARAN PEKERJAAN SEBAGAI ${roleLabel.toUpperCase()} — ${businessName.toUpperCase()}`,
          body: `Rujukan: ${ref}\nTarikh: ${today}\n\nKepada:\n${recipientName}\n\nTuan/Puan,\n\nTAWARAN PELANTIKAN JAWATAN ${roleLabel.toUpperCase()}\n\nSukacita dimaklumkan bahawa ${businessName} menawarkan pelantikan kepada Tuan/Puan bagi jawatan di atas mengikut butiran berikut:\n\n1. Jawatan & Jabatan: ${roleLabel} (${staff?.department || 'Operasi'})\n2. Gaji Asas & Elaun: ${salaryText} sebulan\n3. Skim Komisen: ${staff?.commissionRatePct || 0}% atas jualan/servis yang direkodkan\n4. Waktu Bekerja: ${staff?.shiftLabel || 'Mengikut jadual syif'}\n5. Cuti Tahunan & MC: ${staff?.annualLeaveBalance ?? 12} hari cuti tahunan / ${staff?.mcBalance ?? 10} hari cuti sakit\n${notes ? `\nCatatan Tambahan:\n${notes}\n` : ''}\nSila tandatangani salinan surat ini sebagai tanda persetujuan.\n\nYang benar,\nPengurusan Utama\n${businessName}`,
        };
      case 'Confirmation':
        return {
          subject: `PENGESAHAN JAWATAN KAKITANGAN (${recipientName.toUpperCase()})`,
          body: `Rujukan: ${ref}\nTarikh: ${today}\n\nKepada: ${recipientName} (${staff?.staffCode || '-'})\n\nTuan/Puan,\n\nDengan sukacitanya pihak pengurusan ${businessName} mengesahkan pelantikan Tuan/Puan dalam jawatan ${roleLabel} berkuat kuasa mulai ${today}.\n\nSemua faedah kakitangan tetap termasuk caruman KWSP, PERKESO, EIS, kelayakan cuti dan kadar komisen ${staff?.commissionRatePct || 0}% adalah terpakai.\n${notes ? `\nNota: ${notes}\n` : ''}\nTahniah dan selamat maju jaya.\n\nPengurusan Sumber Manusia,\n${businessName}`,
        };
      case 'Commission':
        return {
          subject: `PENYATA KOMISEN & INSENTIF JUALAN (${recipientName.toUpperCase()})`,
          body: `Rujukan: ${ref}\nTarikh: ${today}\n\nKepada: ${recipientName} (${staff?.staffCode || '-'})\nJawatan: ${roleLabel}\n\nBerikut ialah pengesahan rekod komisen jualan anda dalam sistem ${businessName}:\n- Kadar Komisen Ditetapkan: ${staff?.commissionRatePct || 0}%\n- Komisen Terkumpul Belum Dibayar: ${formatRm(currency, staff?.accruedCommission || 0)}\n- Jumlah Komisen Telah Dibayar: ${formatRm(currency, staff?.paidCommission || 0)}\n${notes ? `\nPerincian:\n${notes}\n` : ''}\nBayaran komisen akan diproses selepas kelulusan pemindahan pihak Boss/Owner.\n\nUnit Kewangan & Pengurusan,\n${businessName}`,
        };
      case 'Warning':
        return {
          subject: `SURAT AMARAN TATATERTIB / PRESTASI KERJA`,
          body: `Rujukan: ${ref} (SULIT)\nTarikh: ${today}\n\nKepada: ${recipientName} (${staff?.staffCode || '-'})\nJawatan: ${roleLabel}\n\nTuan/Puan,\n\nPihak pengurusan ${businessName} memandang serius isu berikut yang telah direkodkan:\n\n${notes || 'Kelewatan kehadiran / kegagalan mematuhi SOP operasi yang ditetapkan.'}\n\nTuan/Puan dikehendaki memperbaiki prestasi serta mematuhi peraturan syarikat dengan serta-merta. Kegagalan berbuat demikian boleh menyebabkan tindakan tatatertib lebih tegas diambil.\n\nPengurusan Sumber Manusia,\n${businessName}`,
        };
      case 'Promotion':
        return {
          subject: `SURAT KENAIKAN PANGKAT / PENYELARASAN GAJI`,
          body: `Rujukan: ${ref}\nTarikh: ${today}\n\nKepada: ${recipientName}\n\nTahniah! Berdasarkan prestasi cemerlang (KPI: ${staff?.kpiScore || 90}/100), ${businessName} bersetuju menaikkan pangkat / menyelaraskan imbuhan Tuan/Puan.\n\nButiran Terkini:\n- Jawatan / Jabatan: ${roleLabel} · ${staff?.department || '-'}\n- Imbuhan Terkini: ${salaryText} | Komisen: ${commText}\n${notes ? `\nCatatan:\n${notes}\n` : ''}\nTerima kasih atas sumbangan anda.\n\nBos / Pengarah Urusan,\n${businessName}`,
        };
      case 'Termination':
        return {
          subject: `NOTIS PENAMATAN PERKHIDMATAN`,
          body: `Rujukan: ${ref} (SULIT)\nTarikh: ${today}\n\nKepada: ${recipientName}\n\nAdalah dimaklumkan bahawa perkhidmatan Tuan/Puan bersama ${businessName} akan ditamatkan berkuat kuasa mengikut tempoh notis yang ditetapkan.\n\nSebab / Catatan: ${notes || 'Mengikut terma perjanjian perkhidmatan.'}\n\nSila serahkan semula semua aset, kunci, kad akses dan dokumen syarikat sebelum hari terakhir bertugas.\n\nPengurusan Utama,\n${businessName}`,
        };
      case 'Legal Notice':
        return {
          subject: `NOTIS RASMI GUAMAN / TUNTUTAN PEMATUHAN`,
          body: `Rujukan: ${ref}\nTarikh: ${today}\n\nKepada:\n${recipientName}\n\nTuan/Puan,\n\nNOTIS RASMI BAGI PIHAK ${businessName.toUpperCase()}\n\nDengan ini dimaklumkan bahawa pihak kami memberi notis rasmi berkaitan perkara berikut:\n\n${notes || 'Sila selesaikan baki bayaran tertunggak atau pematuhan terma kontrak dalam tempoh 14 hari dari tarikh surat ini.'}\n\nSekiranya tiada maklum balas bertulis dalam tempoh 14 hari, pihak kami berhak merujuk perkara ini kepada penasihat undang-undang tanpa notis lanjut.\n\nUnit Pengurusan & Pematuhan,\n${businessName}`,
        };
      case 'ISO/OSH Memo':
        return {
          subject: `MEMO PEMATUHAN PIAWAIAN ISO / KESELAMATAN OSH`,
          body: `Rujukan: ${ref}\nTarikh: ${today}\n\nKepada: ${recipientName}\nDaripada: Pejabat Pengurusan & Keselamatan (${businessName})\n\nSemua staf dan penyelia unit wajib mematuhi arahan keselamatan OSH/DOSH serta rekod SOP ISO 9001:\n\n${notes || '1. Pakai PPE lengkap di zon operasi.\n2. Rekod setiap transaksi & stok masuk sistem.\n3. Laporkan sebarang kerosakan alat atau insiden keselamatan dalam log harian.'}\n\nKerjasama semua amat dihargai demi kelulusan audit ISO & keselamatan tempat kerja.\n\nPengurus Operasi & OSH,\n${businessName}`,
        };
      case 'SaaS / Client Agreement':
        return {
          subject: `PERJANJIAN LESEN PENGGUNAAN SISTEM & SLA — ${businessName.toUpperCase()}`,
          body: `Rujukan: ${ref}\nTarikh: ${today}\n\nANTARA: ${businessName} (Pemilik Sistem)\nDAN: ${recipientName} (Klien / Pengguna Berlesen)\n\n1. SKOP LESEN: Pemilik memberi hak penggunaan sistem operasi perniagaan mengikut modul & cawangan yang dipersetujui.\n2. KESELAMATAN DATA & AKSES: Setiap pengguna wajib menjaga kerahsiaan PIN Admin, ID Staf, dan token integrasi.\n3. PENGGUNAAN AI & PENGESAHAN MANUSIA: Cadangan atau draf AI adalah alat bantu pengurusan; keputusan kewangan, cukai & pemindahan wang kekal di bawah semakan dan kelulusan pihak Klien.\n4. PEMBAYARAN & PENYELENGGARAAN: ${notes || 'Mengikut pelan langganan / projek yang dipersetujui bertulis.'}\n\nTandatangan Pemilik Sistem,\n${businessName}`,
        };
      case 'PDPA & App Policy':
        return {
          subject: `NOTIS PRIVASI DATA PERIBADI (PDPA 2010) & TERMA PLATFORM`,
          body: `Rujukan: ${ref}\nTarikh: ${today}\n\nKepada: ${recipientName} & Pengguna Sistem ${businessName}\n\nSelaras dengan Akta Perlindungan Data Peribadi 2010 (PDPA), ${businessName} memaklumkan bahawa:\n\n1. TUJUAN DATA: Nama, nombor telefon, rekod transaksi, kehadiran staf dan maklumat kenderaan/pesakit/pesanan diproses hanya untuk operasi, bil, susulan pembaharuan dan pematuhan undang-undang.\n2. KERAHSIAAN & KAWALAN AKSES: Akses dihadkan mengikut peranan staf (RBAC) dan dilindungi pengesahan akaun.\n3. HAK PENGGUNA: Anda boleh memohon semakan atau kemas kini data pada bila-bila masa.\n${notes ? `\nPerincian Tambahan:\n${notes}\n` : ''}\nDikeluarkan oleh,\nPegawai Pematuhan Data (${businessName})`,
        };
      default:
        return {
          subject: `SURAT RASMI — ${businessName.toUpperCase()}`,
          body: `Rujukan: ${ref}\nTarikh: ${today}\n\nKepada: ${recipientName}\n\n${notes || 'Surat makluman rasmi daripada pihak pengurusan.'}\n\nYang benar,\n${businessName}`,
        };
    }
  }

  return {
    subject: `${category.toUpperCase()} NOTICE — ${recipientName.toUpperCase()}`,
    body: `Ref: ${ref}\nDate: ${today}\n\nTo: ${recipientName} (${roleLabel})\nFrom: ${businessName}\n\nSubject: Official ${category} Documentation\n\n${notes || `This letter serves as official ${category.toLowerCase()} documentation for ${recipientName}. Current compensation reference: ${salaryText} | Commission rate: ${staff?.commissionRatePct || 0}%.`}\n\nIssued by Management Office,\n${businessName}`,
  };
}

export const OpsHrAndLettersSection: React.FC<OpsHrAndLettersSectionProps> = ({
  businessOS,
  language,
  currency,
  today,
  isAdminEffective,
  loggedInStaff,
  onUpdateState,
  onNotify,
  onError,
  onOpenApprovalsTab,
}) => {
  const isMs = language === 'ms';

  // Verified Attendance Punch State
  const [punchStaffCode, setPunchStaffCode] = useState(loggedInStaff?.staffCode || businessOS.staff[0]?.staffCode || '');
  const [punchPin, setPunchPin] = useState('');
  const [punchKioskInput, setPunchKioskInput] = useState('');

  // Leave / MC Form
  const [leaveStaffId, setLeaveStaffId] = useState(loggedInStaff?.id || businessOS.staff[0]?.id || '');
  const [leaveType, setLeaveType] = useState<'Annual' | 'MC' | 'Emergency'>('Annual');
  const [leaveStart, setLeaveStart] = useState(today);
  const [leaveDays, setLeaveDays] = useState('1');
  const [leaveReason, setLeaveReason] = useState('');

  // Auto-Generated Official Letters Studio
  const [letterCategory, setLetterCategory] = useState<OpsLetterCategory>('Offer');
  const [letterRecipientId, setLetterRecipientId] = useState<string>(businessOS.staff[0]?.id || 'custom');
  const [letterCustomRecipient, setLetterCustomRecipient] = useState('');
  const [letterNotes, setLetterNotes] = useState('');
  const [letterSubject, setLetterSubject] = useState('');
  const [letterBody, setLetterBody] = useState('');
  const [generatingAiLetter, setGeneratingAiLetter] = useState(false);
  const [selectedLetterPreview, setSelectedLetterPreview] = useState<OpsLetterRecord | null>(null);

  const attendanceLogs = businessOS.attendanceLogs || [];
  const leaveRequests = businessOS.leaveRequests || [];
  const allLetters = businessOS.letters || [];
  const visibleLetters =
    !isAdminEffective && loggedInStaff
      ? allLetters.filter((l) => l.recipientStaffId === loggedInStaff.id)
      : allLetters;

  const kioskCode = businessOS.kioskPunchCode || '4821';

  const handleVerifiedPunch = async (action: 'IN' | 'OUT') => {
    const cleanCode = (
      !isAdminEffective && loggedInStaff ? loggedInStaff.staffCode || loggedInStaff.name : punchStaffCode
    )
      .trim()
      .toUpperCase();
    const target = businessOS.staff.find(
      (s) => (s.staffCode || '').toUpperCase() === cleanCode || s.name.toLowerCase() === cleanCode.toLowerCase()
    );
    if (!target) {
      onError(isMs ? 'Kod staf tidak ditemui.' : 'Staff ID not found.');
      return;
    }
    if (!isAdminEffective && loggedInStaff && target.id !== loggedInStaff.id) {
      onError(
        isMs
          ? 'Anda tidak dibenarkan punch bagi pihak staf lain.'
          : 'You cannot punch attendance for another staff member.'
      );
      return;
    }
    if ((target.pinCode || '1111') !== punchPin.trim()) {
      onError(isMs ? 'PIN peribadi staf tidak sah.' : 'Invalid personal staff PIN.');
      return;
    }

    const usedKiosk = Boolean(punchKioskInput.trim());
    if (usedKiosk && punchKioskInput.trim() !== kioskCode) {
      onError(isMs ? 'Kod Kaunter Kiosk salah. Sila semak skrin kaunter premis.' : 'Wrong Counter Kiosk Code.');
      return;
    }

    const now = new Date();
    const nowIso = now.toISOString();
    // Late calculation vs 09:10 AM grace threshold when punching IN
    const minsNow = now.getHours() * 60 + now.getMinutes();
    const lateMins = action === 'IN' && minsNow > 9 * 60 + 10 ? minsNow - (9 * 60 + 10) : 0;

    const log: OpsAttendanceLog = {
      id: `att-${Date.now()}`,
      staffId: target.id,
      staffName: target.name,
      action,
      timestamp: nowIso,
      method: usedKiosk ? 'Kiosk Code' : 'Staff PIN',
      lateMinutes: lateMins > 0 ? lateMins : undefined,
      note: lateMins > 0 ? (isMs ? `Lewat ${lateMins} minit` : `${lateMins}m late`) : undefined,
    };

    setPunchPin('');
    setPunchKioskInput('');
    await onUpdateState(
      {
        staff: businessOS.staff.map((s) =>
          s.id === target.id ? { ...s, clockedIn: action === 'IN', lastClockAt: nowIso } : s
        ),
        attendanceLogs: [log, ...attendanceLogs].slice(0, 200),
      },
      `${target.name} Punch ${action} (${log.method}) · ${now.toLocaleTimeString()}`
    );
  };

  const handleExportAttendanceCsv = () => {
    const header = ['Timestamp', 'StaffName', 'Action', 'Method', 'LateMinutes', 'Note'];
    const rows = attendanceLogs.map((l) => [
      l.timestamp,
      `"${l.staffName.replace(/"/g, '""')}"`,
      l.action,
      l.method,
      String(l.lateMinutes || 0),
      `"${(l.note || '').replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wayline-punchcard-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(isMs ? 'Rekod Punch Card CSV dimuat turun.' : 'Punch Card Timesheet CSV exported.');
  };

  const handleToggleStaffModule = async (staff: OpsStaffMember, mod: OpsModuleCode) => {
    const current = staff.allowedModules || ALL_MODULE_CODES;
    const exists = current.includes(mod);
    if (exists && current.length <= 1) {
      onError(isMs ? 'Sekurang-kurangnya 1 modul mesti dibenarkan.' : 'At least 1 module must stay enabled.');
      return;
    }
    const nextMods = exists ? current.filter((m) => m !== mod) : ALL_MODULE_CODES.filter((m) => current.includes(m) || m === mod);
    await onUpdateState({
      staff: businessOS.staff.map((s) => (s.id === staff.id ? { ...s, allowedModules: nextMods } : s)),
    });
  };

  const handleUpdateStaffField = async (staffId: string, patch: Partial<OpsStaffMember>) => {
    await onUpdateState({
      staff: businessOS.staff.map((s) => (s.id === staffId ? { ...s, ...patch } : s)),
    });
  };

  const handleToggleStaffActionPerm = async (
    staff: OpsStaffMember,
    key: keyof OpsStaffActionPermissions
  ) => {
    const current = getEffectiveStaffActionPermissions(staff, false);
    await handleUpdateStaffField(staff.id, {
      actionPermissions: {
        ...current,
        [key]: !current[key],
      },
    });
  };

  const handleClaimStaffCommission = async (staff: OpsStaffMember) => {
    const amount = Math.round((staff.accruedCommission || 0) * 100) / 100;
    if (amount <= 0) return;

    const task: OpsApprovalTask = {
      id: `tsk-comm-${Date.now()}`,
      deadline: today,
      title: `Transfer Komisen Staf: ${staff.name} (${staff.staffCode || ''})`,
      source: 'Staf',
      department: 'HR & Staff',
      priority: 'transfer-due',
      amountRm: amount,
      recipientLabel: staff.name,
      aiDraftNote: `Tuntutan komisen ${staff.commissionRatePct || 0}% terkumpul daripada jualan POS unit ${businessOS.businessName}.`,
      linkedStaffCommissionId: staff.id,
      status: 'Menunggu Kelulusan',
      createdAt: new Date().toISOString(),
    };

    await onUpdateState(
      {
        tasks: [task, ...businessOS.tasks],
      },
      isMs
        ? `Tuntutan komisen ${formatRm(currency, amount)} dihantar ke Kelulusan Owner.`
        : `Commission payout claim (${formatRm(currency, amount)}) queued for Owner approval.`
    );
    onOpenApprovalsTab();
  };

  const handleSubmitLeaveRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const staff =
      !isAdminEffective && loggedInStaff
        ? loggedInStaff
        : businessOS.staff.find((s) => s.id === leaveStaffId) || loggedInStaff || businessOS.staff[0];
    if (!staff) return;
    const days = Math.max(1, Number(leaveDays) || 1);
    const leaveId = `lv-${Date.now()}`;

    const req: OpsLeaveRequest = {
      id: leaveId,
      staffId: staff.id,
      staffName: staff.name,
      type: leaveType,
      startDate: leaveStart || today,
      days,
      reason: leaveReason.trim() || (isMs ? 'Permohonan cuti melalui sistem' : 'Leave application'),
      status: 'Pending',
      createdAt: new Date().toISOString(),
    };

    const task: OpsApprovalTask = {
      id: `tsk-lv-${Date.now()}`,
      deadline: leaveStart || today,
      title: `Kelulusan Cuti ${leaveType} (${days} hari) · ${staff.name}`,
      source: 'Staf',
      department: 'HR & Staff',
      priority: 'approval-required',
      amountRm: 0,
      recipientLabel: staff.name,
      aiDraftNote: `Tarikh mula: ${leaveStart} · Sebab: ${req.reason}`,
      linkedLeaveId: leaveId,
      status: 'Menunggu Kelulusan',
      createdAt: new Date().toISOString(),
    };

    setLeaveReason('');
    await onUpdateState(
      {
        leaveRequests: [req, ...leaveRequests],
        tasks: [task, ...businessOS.tasks],
      },
      isMs ? 'Permohonan cuti dihantar ke Owner.' : 'Leave request submitted for approval.'
    );
  };

  const handleResolveLeave = async (req: OpsLeaveRequest, approve: boolean) => {
    const nextLeaves = leaveRequests.map((r) =>
      r.id === req.id ? { ...r, status: approve ? ('Approved' as const) : ('Rejected' as const) } : r
    );
    const nextStaff = approve
      ? businessOS.staff.map((s) => {
          if (s.id !== req.staffId) return s;
          if (req.type === 'MC') {
            return { ...s, mcBalance: Math.max(0, s.mcBalance - req.days) };
          }
          return { ...s, annualLeaveBalance: Math.max(0, s.annualLeaveBalance - req.days) };
        })
      : businessOS.staff;

    const nextTasks = businessOS.tasks.map((t) =>
      t.linkedLeaveId === req.id
        ? { ...t, status: 'Diluluskan & Selesai' as const, approvedAt: new Date().toISOString() }
        : t
    );

    await onUpdateState(
      { leaveRequests: nextLeaves, staff: nextStaff, tasks: nextTasks },
      approve ? `Cuti ${req.staffName} diluluskan.` : `Cuti ${req.staffName} ditolak.`
    );
  };

  const selectedRecipientStaff = useMemo(
    () => businessOS.staff.find((s) => s.id === letterRecipientId),
    [businessOS.staff, letterRecipientId]
  );

  const resolvedRecipientName =
    letterRecipientId === 'custom'
      ? letterCustomRecipient.trim() || (isMs ? 'Pihak Berkenaan' : 'Recipient')
      : selectedRecipientStaff?.name || (isMs ? 'Kakitangan' : 'Staff');

  const handleFillInstantTemplate = () => {
    const draft = buildInstantLetterDraft({
      businessName: businessOS.businessName,
      currency,
      today,
      category: letterCategory,
      recipientName: resolvedRecipientName,
      staff: selectedRecipientStaff,
      notes: letterNotes.trim(),
      isMs,
    });
    setLetterSubject(draft.subject);
    setLetterBody(draft.body);
  };

  const handleGenerateAiLetter = async () => {
    if (generatingAiLetter) return;
    setGeneratingAiLetter(true);
    try {
      const res = await generateOfficialLetter({
        businessName: businessOS.businessName,
        industrySubtitle: businessOS.industrySubtitle,
        category: letterCategory,
        recipientName: resolvedRecipientName,
        recipientRole: selectedRecipientStaff?.role,
        contextNotes: [
          letterNotes.trim(),
          selectedRecipientStaff
            ? `Gaji Asas+Elaun: ${formatRm(currency, selectedRecipientStaff.baseSalary + selectedRecipientStaff.allowance)}, Komisen: ${selectedRecipientStaff.commissionRatePct || 0}% (Terkumpul ${formatRm(currency, selectedRecipientStaff.accruedCommission || 0)})`
            : '',
        ]
          .filter(Boolean)
          .join(' | '),
        language,
      });
      setLetterSubject(res.subject);
      setLetterBody(res.body);
      onNotify(isMs ? 'Surat rasmi berjaya digubah oleh AI.' : 'Official letter generated by AI.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to generate letter.');
    } finally {
      setGeneratingAiLetter(false);
    }
  };

  const handleSaveLetter = async () => {
    if (!letterSubject.trim() || !letterBody.trim()) {
      onError(isMs ? 'Sila jana atau isi tajuk & kandungan surat dahulu.' : 'Please fill letter subject and body first.');
      return;
    }
    const rec: OpsLetterRecord = {
      id: `ltr-${Date.now()}`,
      letterNo: `DOC-${today.replace(/-/g, '')}-${String(allLetters.length + 1).padStart(3, '0')}`,
      category: letterCategory,
      recipientName: resolvedRecipientName,
      recipientStaffId: letterRecipientId !== 'custom' ? letterRecipientId : undefined,
      subject: letterSubject.trim(),
      body: letterBody.trim(),
      issuedAt: today,
      issuedBy: isAdminEffective ? 'Owner / Pengurusan' : loggedInStaff?.name || 'Admin',
    };
    setSelectedLetterPreview(rec);
    await onUpdateState(
      { letters: [rec, ...allLetters] },
      isMs ? `Surat ${rec.letterNo} disimpan ke fail kakitangan/syarikat.` : `Letter ${rec.letterNo} saved.`
    );
  };

  const rotateKioskCode = async () => {
    const fresh = String(Math.floor(1000 + Math.random() * 9000));
    await onUpdateState(
      { kioskPunchCode: fresh },
      isMs ? `Kod Kaunter Kiosk dikemas kini: ${fresh}` : `Counter Kiosk Code updated: ${fresh}`
    );
  };

  return (
    <div className="space-y-6">
      {/* 1. Verified Punch Card & Kiosk Attendance System */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                {isMs
                  ? 'Sistem Kehadiran Punch Card Disahkan (PIN Staf + Kod Kaunter Premis)'
                  : 'Verified Punch Card Attendance (Staff PIN + Counter Kiosk Code)'}
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {isMs
                ? 'Cadangan terbaik tanpa beli mesin luar: Staf key-in menggunakan Kod Staf + PIN Peribadi serta Kod Kaunter Premis 4-digit untuk elak penipuan punch dari rumah.'
                : 'Best practice with zero extra hardware: Staff check in with Personal PIN + rotating 4-digit Counter Code so you get verified punch logs inside this app.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isAdminEffective && (
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs font-mono">
                <span className="text-slate-500">{isMs ? 'Kod Kaunter' : 'Kiosk Code'}:</span>
                <span className="font-bold text-sm text-blue-600 dark:text-blue-400">{kioskCode}</span>
                <button
                  type="button"
                  onClick={() => void rotateKioskCode()}
                  className="text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 ml-1"
                  title={isMs ? 'Tukar kod kaunter baru' : 'Generate new kiosk code'}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleExportAttendanceCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold min-h-[38px] whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isMs ? 'Eksport Punch Card CSV' : 'Export Punch Card CSV'}</span>
            </button>
          </div>
        </div>

        {/* Punch Input Form */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
          <input
            type="text"
            value={!isAdminEffective && loggedInStaff ? loggedInStaff.staffCode || loggedInStaff.name : punchStaffCode}
            readOnly={!isAdminEffective && Boolean(loggedInStaff)}
            onChange={(e) => setPunchStaffCode(e.target.value)}
            placeholder={isMs ? 'Kod Staf (cth: STF-01)' : 'Staff Code (e.g. STF-01)'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono min-h-[40px]"
          />
          <input
            type="password"
            value={punchPin}
            onChange={(e) => setPunchPin(e.target.value)}
            placeholder={isMs ? 'PIN Staf (cth: 1111)' : 'Staff PIN (e.g. 1111)'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono min-h-[40px]"
          />
          <input
            type="text"
            value={punchKioskInput}
            onChange={(e) => setPunchKioskInput(e.target.value)}
            placeholder={isMs ? 'Kod Kaunter Premis (pilihan)' : 'Counter Kiosk Code (optional)'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono min-h-[40px]"
          />
          <button
            type="button"
            onClick={() => void handleVerifiedPunch('IN')}
            className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-semibold min-h-[40px]"
          >
            Punch IN
          </button>
          <button
            type="button"
            onClick={() => void handleVerifiedPunch('OUT')}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-900 dark:bg-slate-800 text-white px-4 py-2 text-xs font-semibold min-h-[40px]"
          >
            Punch OUT
          </button>
        </div>

        {/* Punch Card Log History */}
        <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-48 overflow-y-auto">
          {attendanceLogs.length === 0 ? (
            <div className="py-3 text-xs text-slate-500">
              {isMs
                ? 'Belum ada rekod punch card hari ini. Gunakan Kod Staf & PIN di atas.'
                : 'No punch card logs recorded yet.'}
            </div>
          ) : (
            attendanceLogs.slice(0, 20).map((log) => (
              <div key={log.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{log.staffName}</span>
                  <span className="text-slate-500 ml-2">
                    Punch {log.action} · {log.method}
                    {log.lateMinutes ? (
                      <span className="text-amber-600 dark:text-amber-400 font-semibold ml-1.5">
                        · {log.note}
                      </span>
                    ) : null}
                  </span>
                </div>
                <span className="font-mono tabular-nums text-slate-500 shrink-0">
                  {new Date(log.timestamp).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 2. Per-Staff Role Access Matrix & Commission Wallet (Boss / Admin) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
            {isMs
              ? 'Log Masuk Staf, Akses Modul Mengikut Jawatan & Komisen Individu'
              : 'Staff Logins, Role-Based Tab Permissions & Individual Commissions'}
          </h3>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          {isAdminEffective
            ? isMs
              ? 'Tetapkan ID Staf, PIN, kadar komisen jualan (%), dan modul mana (A–G) setiap staf boleh nampak apabila mereka log masuk.'
              : 'Assign each staff ID, PIN, sales commission %, and which tabs (A–G) they are permitted to see when logged in.'
            : isMs
            ? 'Ringkasan rekod peranan, komisen terkumpul & kebenaran modul anda.'
            : 'Your personal role permissions and accumulated sales commission summary.'}
        </p>

        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {(isAdminEffective ? businessOS.staff : loggedInStaff ? [loggedInStaff] : []).map((stf) => {
            const mods = stf.allowedModules || ALL_MODULE_CODES;
            const accrued = stf.accruedCommission || 0;
            const paid = stf.paidCommission || 0;

            return (
              <div key={stf.id} className="py-4 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {stf.name} · {stf.role}
                    </div>
                    <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                      ID: {stf.staffCode || 'STF-01'} · PIN: {isAdminEffective ? stf.pinCode || '1111' : '••••'} ·{' '}
                      {isMs ? 'Komisen' : 'Comm'}: {stf.commissionRatePct || 0}% ·{' '}
                      {isMs ? 'Belum Bayar' : 'Accrued'}:{' '}
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        {formatRm(currency, accrued)}
                      </span>{' '}
                      · {isMs ? 'Sudah Dibayar' : 'Paid'}: {formatRm(currency, paid)}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={accrued <= 0}
                      onClick={() => void handleClaimStaffCommission(stf)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-600 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 disabled:opacity-40 px-3 py-1.5 text-xs font-semibold min-h-[36px] whitespace-nowrap"
                    >
                      <Award className="w-3.5 h-3.5" />
                      <span>
                        {isMs ? `Tuntut Komisen (${formatRm(currency, accrued)})` : `Claim Commission (${formatRm(currency, accrued)})`}
                      </span>
                    </button>
                  </div>
                </div>

                {isAdminEffective && (
                  <div className="space-y-3 bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
                      <div className="lg:col-span-5 grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] text-slate-500 mb-0.5">Staff ID</label>
                          <input
                            type="text"
                            value={stf.staffCode || ''}
                            onChange={(e) =>
                              void handleUpdateStaffField(stf.id, { staffCode: e.target.value.toUpperCase() })
                            }
                            className="w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500 mb-0.5">PIN</label>
                          <input
                            type="text"
                            value={stf.pinCode || ''}
                            onChange={(e) => void handleUpdateStaffField(stf.id, { pinCode: e.target.value })}
                            className="w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500 mb-0.5">
                            {isMs ? 'Komisen %' : 'Comm %'}
                          </label>
                          <input
                            type="number"
                            step="0.5"
                            value={stf.commissionRatePct ?? 0}
                            onChange={(e) =>
                              void handleUpdateStaffField(stf.id, {
                                commissionRatePct: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-mono"
                          />
                        </div>
                      </div>

                      <div className="lg:col-span-7 flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-slate-500 mr-1 flex items-center gap-1">
                          <KeyRound className="w-3 h-3" />
                          {isMs ? 'Tab Dibenarkan:' : 'Visible Tabs:'}
                        </span>
                        {ALL_MODULE_CODES.map((code) => {
                          const active = mods.includes(code);
                          return (
                            <button
                              key={code}
                              type="button"
                              onClick={() => void handleToggleStaffModule(stf, code)}
                              className={`px-2.5 py-1 rounded text-xs font-mono font-bold transition-colors ${
                                active
                                  ? 'bg-blue-600 text-white'
                                  : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-400'
                              }`}
                            >
                              {code}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Webmax-Style Granular Action Controls */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                      <span className="text-[11px] text-slate-500 mr-1">
                        {isMs ? 'Kebenaran Operasi:' : 'Action Permissions:'}
                      </span>
                      {(
                        [
                          { key: 'canKeyInSale', ms: 'Key-in Jualan', en: 'Key-in Sales' },
                          { key: 'canEditPrice', ms: 'Tukar Harga', en: 'Edit Prices' },
                          { key: 'canEditStock', ms: 'Ubah Stok', en: 'Edit Stock' },
                          { key: 'canVoidOrDiscount', ms: 'Void / Batal', en: 'Void Receipts' },
                          { key: 'canViewCustomerPhone', ms: 'Lihat Tel CRM', en: 'View CRM Phone' },
                        ] as ReadonlyArray<{ key: keyof OpsStaffActionPermissions; ms: string; en: string }>
                      ).map((perm) => {
                        const resolved = getEffectiveStaffActionPermissions(stf, false);
                        const enabled = resolved[perm.key];
                        return (
                          <button
                            key={perm.key}
                            type="button"
                            onClick={() => void handleToggleStaffActionPerm(stf, perm.key)}
                            className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                              enabled
                                ? 'bg-emerald-600 text-white'
                                : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-400'
                            }`}
                          >
                            {isMs ? perm.ms : perm.en}: {enabled ? 'ON' : 'OFF'}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Leave & MC Requests Workflow */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <CalendarPlus className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
            {isMs ? 'Permohonan Cuti Tahunan & MC' : 'Annual Leave & MC Applications'}
          </h3>
        </div>

        <form onSubmit={(e) => void handleSubmitLeaveRequest(e)} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
          <select
            value={!isAdminEffective && loggedInStaff ? loggedInStaff.id : leaveStaffId}
            onChange={(e) => setLeaveStaffId(e.target.value)}
            disabled={!isAdminEffective && Boolean(loggedInStaff)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
          >
            {businessOS.staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            value={leaveType}
            onChange={(e) => setLeaveType(e.target.value as 'Annual' | 'MC' | 'Emergency')}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
          >
            <option value="Annual">{isMs ? 'Cuti Tahunan' : 'Annual Leave'}</option>
            <option value="MC">MC / Sakit</option>
            <option value="Emergency">{isMs ? 'Cuti Kecemasan' : 'Emergency Leave'}</option>
          </select>
          <input
            type="date"
            value={leaveStart}
            onChange={(e) => setLeaveStart(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs font-mono min-h-[38px]"
          />
          <input
            type="number"
            min="1"
            value={leaveDays}
            onChange={(e) => setLeaveDays(e.target.value)}
            placeholder={isMs ? 'Bil. hari' : 'Days'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs font-mono min-h-[38px]"
          />
          <input
            type="text"
            value={leaveReason}
            onChange={(e) => setLeaveReason(e.target.value)}
            placeholder={isMs ? 'Sebab / Nota...' : 'Reason...'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs min-h-[38px]"
          />
          <button
            type="submit"
            className="rounded-lg bg-slate-900 dark:bg-blue-600 text-white px-3 py-2 text-xs font-semibold min-h-[38px]"
          >
            {isMs ? 'Mohon Cuti' : 'Apply Leave'}
          </button>
        </form>

        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {leaveRequests.slice(0, 12).map((req) => (
            <div key={req.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-semibold text-slate-900 dark:text-slate-100">{req.staffName}</span>
                <span className="text-slate-500 ml-2">
                  {req.type} ({req.days}d @ {req.startDate}) · {req.reason} ·{' '}
                  <span
                    className={
                      req.status === 'Approved'
                        ? 'text-emerald-600 font-semibold'
                        : req.status === 'Rejected'
                        ? 'text-red-600 font-semibold'
                        : 'text-amber-600 font-semibold'
                    }
                  >
                    {req.status}
                  </span>
                </span>
              </div>
              {isAdminEffective && req.status === 'Pending' && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleResolveLeave(req, true)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-2.5 py-1 text-xs font-semibold"
                  >
                    <Check className="w-3 h-3" />
                    <span>{isMs ? 'Lulus' : 'Approve'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleResolveLeave(req, false)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-300 text-red-600 px-2.5 py-1 text-xs font-semibold"
                  >
                    <X className="w-3 h-3" />
                    <span>{isMs ? 'Tolak' : 'Reject'}</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 4. Auto-Generated Official Letters Studio (HR, Commission, Legal, ISO/OSH) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                {isMs
                  ? 'Penjana Surat Rasmi Automatik (HR, Komisen, Guaman & ISO/OSH)'
                  : 'Auto-Generated Official Letters (HR, Commission, Legal & ISO/OSH)'}
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isMs
                ? 'Hasilkan Surat Tawaran, Pengesahan, Amaran, Penyata Komisen, Notis Guaman atau Memo OSH dalam satu klik, simpan & cetak A4.'
                : 'Auto-draft Offer, Confirmation, Warning, Commission Statement, Legal Notice, or ISO/OSH Memo letters and print A4.'}
            </p>
          </div>
        </div>

        {isAdminEffective && (
          <div className="space-y-3 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={letterCategory}
                onChange={(e) => setLetterCategory(e.target.value as OpsLetterCategory)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
              >
                {LETTER_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {isMs ? c.ms : c.en}
                  </option>
                ))}
              </select>

              <select
                value={letterRecipientId}
                onChange={(e) => setLetterRecipientId(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
              >
                {businessOS.staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.staffCode || s.role})
                  </option>
                ))}
                <option value="custom">{isMs ? 'Penerima Luar / Vendor / Pelanggan...' : 'External Recipient / Vendor...'}</option>
              </select>

              {letterRecipientId === 'custom' ? (
                <input
                  type="text"
                  value={letterCustomRecipient}
                  onChange={(e) => setLetterCustomRecipient(e.target.value)}
                  placeholder={isMs ? 'Nama penuh syarikat / individu penerima' : 'Recipient full name / company'}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
                />
              ) : (
                <input
                  type="text"
                  value={letterNotes}
                  onChange={(e) => setLetterNotes(e.target.value)}
                  placeholder={isMs ? 'Butiran khas / sebab / tarikh mula / jumlah...' : 'Specific terms / reason / figures...'}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[40px]"
                />
              )}
            </div>

            {letterRecipientId === 'custom' && (
              <input
                type="text"
                value={letterNotes}
                onChange={(e) => setLetterNotes(e.target.value)}
                placeholder={isMs ? 'Butiran surat / rujukan kontrak / tuntutan...' : 'Letter details / contract reference / notice terms...'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs min-h-[38px]"
              />
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleFillInstantTemplate}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold min-h-[38px] whitespace-nowrap"
              >
                {isMs ? 'Auto-Isi Templat Pantas' : 'Fill Instant Template'}
              </button>
              <button
                type="button"
                disabled={generatingAiLetter}
                onClick={() => void handleGenerateAiLetter()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-3.5 py-2 text-xs font-semibold min-h-[38px] whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {generatingAiLetter
                    ? isMs
                      ? 'Menulis Surat...'
                      : 'Drafting Letter...'
                    : isMs
                    ? 'AI Tulis Surat Rasmi'
                    : 'AI Draft Official Letter'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => void handleSaveLetter()}
                className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-semibold min-h-[38px] whitespace-nowrap"
              >
                {isMs ? 'Simpan & Rekod Surat' : 'Save Official Letter'}
              </button>
            </div>

            <input
              type="text"
              value={letterSubject}
              onChange={(e) => setLetterSubject(e.target.value)}
              placeholder={isMs ? 'Tajuk Rasmi Surat...' : 'Official Letter Subject...'}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-semibold min-h-[38px]"
            />
            <textarea
              rows={7}
              value={letterBody}
              onChange={(e) => setLetterBody(e.target.value)}
              placeholder={isMs ? 'Isi kandungan surat rasmi...' : 'Official letter body text...'}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono leading-relaxed"
            />
          </div>
        )}

        {/* Saved Letters Archive + Printable A4 View */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-72 overflow-y-auto">
            {visibleLetters.length === 0 ? (
              <div className="py-4 text-xs text-slate-500">
                {isMs ? 'Tiada rekod surat rasmi lagi.' : 'No saved official letters yet.'}
              </div>
            ) : (
              visibleLetters.map((ltr) => (
                <div key={ltr.id} className="py-2.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedLetterPreview(ltr)}
                    className="text-left min-w-0 flex-1 hover:underline"
                  >
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {ltr.subject}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {ltr.letterNo} · {ltr.category} · {ltr.recipientName} · {ltr.issuedAt}
                    </div>
                  </button>
                  {isAdminEffective && (
                    <button
                      type="button"
                      onClick={() =>
                        void onUpdateState({
                          letters: allLetters.filter((x) => x.id !== ltr.id),
                        })
                      }
                      className="text-slate-400 hover:text-red-600 p-1.5"
                      aria-label="Delete letter"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          {selectedLetterPreview && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  {selectedLetterPreview.letterNo} · {selectedLetterPreview.category}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(
                        `${selectedLetterPreview.subject}\n\n${selectedLetterPreview.body}`
                      );
                      onNotify(isMs ? 'Teks surat disalin.' : 'Letter copied.');
                    }}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] font-medium"
                  >
                    <ClipboardCopy className="w-3 h-3" />
                    <span>{isMs ? 'Salin' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] font-medium"
                  >
                    <Printer className="w-3 h-3" />
                    <span>{isMs ? 'Cetak A4' : 'Print A4'}</span>
                  </button>
                </div>
              </div>
              <div className="text-xs font-bold text-slate-900 dark:text-slate-100 border-b border-slate-200 dark:border-slate-800 pb-2">
                {selectedLetterPreview.subject}
              </div>
              <pre className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap font-sans leading-relaxed max-h-60 overflow-y-auto">
                {selectedLetterPreview.body}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
