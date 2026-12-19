import {
  BusinessOSState,
  IndustryBlueprintId,
  OpsAutomationRule,
  OpsComplianceItem,
  OpsModuleCode,
  OpsStaffActionPermissions,
  OpsStaffMember,
  OpsWebhookIntegrationConfig,
  OpsWorkChatMessage,
} from '../types/agency';
import { DEFAULT_MONEY_ACCOUNTS, deriveUnitCodePrefix } from '../utils/opsEngineHelpers';

function isoDaysFromToday(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

export const ALL_MODULE_CODES: OpsModuleCode[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];

export function buildStarterComplianceItems(id: IndustryBlueprintId): OpsComplianceItem[] {
  const base: OpsComplianceItem[] = [
    {
      id: 'cmp-iso9001-1',
      standard: 'ISO 9001',
      requirement: 'Dasar Kualiti, Carta Organisasi & Rekod SOP Terkini',
      requiredEvidence: 'Manual Kualiti / SOP Operasi Bertauliah & Rekod Semakan Tahunan',
      ownerDept: 'Admin & Management',
      status: 'In Review',
      documentRef: 'QMS-SOP-01',
      expiryDate: isoDaysFromToday(180),
      notes: 'Audit ISO 9001 wajib tunjuk SOP dipatuhi & bukti rekod kerja harian.',
    },
    {
      id: 'cmp-iso9001-2',
      standard: 'ISO 9001',
      requirement: 'Log Aduan Pelanggan, CAPA (Tindakan Pembetulan) & Audit Dalaman',
      requiredEvidence: 'Rekod Audit Dalaman + Minit Management Review + Borang CAPA',
      ownerDept: 'Management Office',
      status: 'Missing',
      documentRef: 'QMS-CAPA-02',
      expiryDate: isoDaysFromToday(90),
    },
    {
      id: 'cmp-osh-1',
      standard: 'ISO 45001 / OSH',
      requirement: 'Penilaian Risiko Tempat Kerja (HIRARC), PPE & Jawatankuasa OSH/DOSH',
      requiredEvidence: 'Jadual HIRARC ditandatangani, Rekod Serahan PPE & Latihan Keselamatan',
      ownerDept: 'Operasi & Keselamatan',
      status: 'In Review',
      documentRef: 'OSH-HIRARC-01',
      expiryDate: isoDaysFromToday(120),
    },
    {
      id: 'cmp-bld-1',
      standard: 'Building & Architect',
      requirement: 'Pelan Lantai Diluluskan, CCC/CFO, Sijil BOMBA & Lesen Premis PBT',
      requiredEvidence: 'Salinan Pelan Arkitek Diluluskan, Sijil BOMBA Tahunan & Lesen Papan Tanda PBT',
      ownerDept: 'Premis & Pentadbiran',
      status: 'In Review',
      documentRef: 'BLD-CCC-PBT',
      expiryDate: isoDaysFromToday(60),
    },
    {
      id: 'cmp-leg-1',
      standard: 'Legal & Licensing',
      requirement: 'Pendaftaran SSM / LHDN e-Invoice / Notis PDPA & Kontrak Staf/Vendor',
      requiredEvidence: 'Sijil SSM Terkini, Tetapan TIN/e-Invoice LHDN, Polisi PDPA & Surat Tawaran Staf',
      ownerDept: 'Guaman & Kewangan',
      status: 'Compliant',
      documentRef: 'LEG-SSM-PDPA',
      expiryDate: isoDaysFromToday(240),
    },
    {
      id: 'cmp-app-1',
      standard: 'App Build & PDPA Security',
      requirement: 'Keselamatan Kunci API Server, Akses Peranan Staf (RBAC A–G) & Pemisahan Data Unit',
      requiredEvidence: 'Semua token AI/WhatsApp disimpan di Secrets server; PIN Admin + Kod Staf diaktifkan',
      ownerDept: 'Senibina Sistem & Keselamatan',
      status: 'Compliant',
      documentRef: 'SEC-RBAC-ARCH',
      expiryDate: isoDaysFromToday(365),
    },
    {
      id: 'cmp-app-2',
      standard: 'App Build & PDPA Security',
      requirement: 'Polisi Privasi PDPA 2010, Persetujuan Pelanggan & Perjanjian Lesen SaaS Klien',
      requiredEvidence: 'Notis Privasi PDPA + Terma Penggunaan & SLA jika sistem dijual kepada klien lain',
      ownerDept: 'Guaman & Pemilik Platform',
      status: 'In Review',
      documentRef: 'PDPA-SAAS-SLA',
      expiryDate: isoDaysFromToday(180),
    },
  ];

  if (id === 'automotive-car' || id === 'automotive-moto' || id === 'carwash-detailing' || id === 'carwash-roadtax-cafe') {
    base.push(
      {
        id: 'cmp-iso14001-auto',
        standard: 'ISO 14001',
        requirement: 'Pengurusan Sisa Terjadual (Minyak Hitam/Bateri) & Perangkap Minyak JAS/DOE',
        requiredEvidence: 'Resit Kontraktor Berlesen Kualiti Alam / Log Pelupusan Sisa Bengkel',
        ownerDept: 'Operasi Bengkel',
        status: 'Missing',
        documentRef: 'DOE-SW305',
        expiryDate: isoDaysFromToday(45),
      },
      {
        id: 'cmp-bld-hoist',
        standard: 'Building & Architect',
        requirement: 'Sijil Jentera Angkat/Kompresor (PMA/PMT DOSH) & Pendawaian Elektrik',
        requiredEvidence: 'Sijil Kelayakan Mesin (CF DOSH) untuk Lift Kereta & Tangki Angin',
        ownerDept: 'Operasi & Keselamatan',
        status: 'Missing',
        documentRef: 'DOSH-PMA-01',
        expiryDate: isoDaysFromToday(30),
      }
    );
  } else if (id === 'clinic-wellness') {
    base.push(
      {
        id: 'cmp-leg-med',
        standard: 'Legal & Licensing',
        requirement: 'Lesen KPJKS/CKAPS KKM, APC Pengamal & Kontrak Sisa Klinikal (Biohazard)',
        requiredEvidence: 'Sijil APC Doktor Tahunan, Lesen Farmasi & Rekod Kutipan Sisa Klinikal',
        ownerDept: 'Klinikal & Admin',
        status: 'In Review',
        documentRef: 'KKM-CKAPS-01',
        expiryDate: isoDaysFromToday(60),
      }
    );
  } else if (id === 'fnb-retail-vendor' || id === 'agriculture-agro') {
    base.push(
      {
        id: 'cmp-iso22000-halal',
        standard: 'ISO 22000 / Halal',
        requirement: 'Sijil Halal JAKIM / MeSTI / MyGAP / Suntikan Pengendali Makanan (Typhoid)',
        requiredEvidence: 'Rekod Kad Suntikan Typhoid Staf, Kursus Pengendali Makanan & Rekod Kebersihan',
        ownerDept: 'Operasi & Kualiti',
        status: 'In Review',
        documentRef: 'HALAL-MESTI-01',
        expiryDate: isoDaysFromToday(40),
      }
    );
  } else if (id === 'warehouse-logistics' || id === 'workshop-field') {
    base.push(
      {
        id: 'cmp-bld-cidb',
        standard: 'Building & Architect',
        requirement: 'Sijil CIDB / Permit Kerja Tinggi / Sijil Keselamatan Rak & Forklift (DOSH)',
        requiredEvidence: 'Kad Hijau CIDB Pekerja, Pemeriksaan Rak Gudang & Lesen Operator Forklift',
        ownerDept: 'Projek & Gudang',
        status: 'Missing',
        documentRef: 'CIDB-DOSH-01',
        expiryDate: isoDaysFromToday(50),
      }
    );
  }

  return base;
}

export const DEFAULT_LEAD_ACTION_PERMS: OpsStaffActionPermissions = {
  canKeyInSale: true,
  canEditPrice: true,
  canEditStock: true,
  canVoidOrDiscount: true,
  canViewCustomerPhone: true,
  canEditClinicalOrJobNotes: true,
};

export const DEFAULT_OPERATOR_ACTION_PERMS: OpsStaffActionPermissions = {
  canKeyInSale: true,
  canEditPrice: false,
  canEditStock: false,
  canVoidOrDiscount: false,
  canViewCustomerPhone: true,
  canEditClinicalOrJobNotes: false,
};

export interface StaffRolePreset {
  id: string;
  labelMs: string;
  labelEn: string;
  roleTitle: string;
  allowedModules: OpsModuleCode[];
  actionPermissions: OpsStaffActionPermissions;
  isManager?: boolean;
}

export const STAFF_ROLE_PRESETS: ReadonlyArray<StaffRolePreset> = [
  {
    id: 'cashier',
    labelMs: 'Juruwang / Billing',
    labelEn: 'Cashier / Billing',
    roleTitle: 'Juruwang & Kaunter',
    allowedModules: ['B', 'F'],
    actionPermissions: {
      canKeyInSale: true,
      canEditPrice: false,
      canEditStock: false,
      canVoidOrDiscount: false,
      canViewCustomerPhone: true,
      canEditClinicalOrJobNotes: false,
    },
    isManager: false,
  },
  {
    id: 'foreman',
    labelMs: 'Foreman / Mekanik / Kru',
    labelEn: 'Foreman / Technician',
    roleTitle: 'Foreman / Teknikal',
    allowedModules: ['C', 'F'],
    actionPermissions: {
      canKeyInSale: false,
      canEditPrice: false,
      canEditStock: false,
      canVoidOrDiscount: false,
      canViewCustomerPhone: false,
      canEditClinicalOrJobNotes: true,
    },
    isManager: false,
  },
  {
    id: 'purchasing',
    labelMs: 'Purchasing / Stok',
    labelEn: 'Purchasing / Inventory',
    roleTitle: 'Stok & Pembelian',
    allowedModules: ['D', 'F'],
    actionPermissions: {
      canKeyInSale: false,
      canEditPrice: false,
      canEditStock: true,
      canVoidOrDiscount: false,
      canViewCustomerPhone: false,
      canEditClinicalOrJobNotes: false,
    },
    isManager: false,
  },
  {
    id: 'roadtax',
    labelMs: 'Roadtax / Insurans / Kaunter',
    labelEn: 'Roadtax / Counter Services',
    roleTitle: 'Pegawai Roadtax & Insurans',
    allowedModules: ['B', 'C', 'F'],
    actionPermissions: {
      canKeyInSale: true,
      canEditPrice: true,
      canEditStock: false,
      canVoidOrDiscount: false,
      canViewCustomerPhone: true,
      canEditClinicalOrJobNotes: true,
    },
    isManager: false,
  },
  {
    id: 'nurse',
    labelMs: 'Jururawat (Baca Rekod Sahaja)',
    labelEn: 'Nurse (View Rx Only)',
    roleTitle: 'Jururawat / Pembantu Klinik',
    allowedModules: ['B', 'C', 'F'],
    actionPermissions: {
      canKeyInSale: true,
      canEditPrice: false,
      canEditStock: false,
      canVoidOrDiscount: false,
      canViewCustomerPhone: true,
      canEditClinicalOrJobNotes: false,
    },
    isManager: false,
  },
  {
    id: 'doctor',
    labelMs: 'Doktor / Pengamal Klinikal',
    labelEn: 'Doctor / Clinician',
    roleTitle: 'Doktor / Pengamal',
    allowedModules: ['C', 'F'],
    actionPermissions: {
      canKeyInSale: false,
      canEditPrice: false,
      canEditStock: false,
      canVoidOrDiscount: false,
      canViewCustomerPhone: true,
      canEditClinicalOrJobNotes: true,
    },
    isManager: false,
  },
  {
    id: 'manager',
    labelMs: 'Pengurus / Manager Industri',
    labelEn: 'Industry / Branch Manager',
    roleTitle: 'Pengurus Operasi',
    allowedModules: ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
    actionPermissions: {
      canKeyInSale: true,
      canEditPrice: true,
      canEditStock: true,
      canVoidOrDiscount: true,
      canViewCustomerPhone: true,
      canEditClinicalOrJobNotes: true,
    },
    isManager: true,
  },
];

export type PortalIndustryGroupId =
  | 'automotive'
  | 'healthcare'
  | 'agriculture'
  | 'warehouse'
  | 'fnb-retail'
  | 'services';

export function getPortalIndustryGroupId(industryId: IndustryBlueprintId): PortalIndustryGroupId {
  switch (industryId) {
    case 'automotive-car':
    case 'automotive-moto':
    case 'carwash-detailing':
    case 'carwash-roadtax-cafe':
    case 'workshop-field':
      return 'automotive';
    case 'clinic-wellness':
      return 'healthcare';
    case 'agriculture-agro':
      return 'agriculture';
    case 'warehouse-logistics':
      return 'warehouse';
    case 'fnb-retail-vendor':
      return 'fnb-retail';
    default:
      return 'services';
  }
}

export function getPortalIndustryGroupLabel(groupId: PortalIndustryGroupId, isMs: boolean): string {
  switch (groupId) {
    case 'automotive':
      return isMs ? 'Automotif (Kereta, Motor, Carwash & Roadtax)' : 'Automotive (Car, Moto, Carwash & Roadtax)';
    case 'healthcare':
      return isMs ? 'Kesihatan & Klinik / Pergigian' : 'Healthcare & Clinic / Wellness';
    case 'agriculture':
      return isMs ? 'Pertanian, Ladang & Agro' : 'Agriculture & Agro Supply';
    case 'warehouse':
      return isMs ? 'Gudang, B2B & Logistik' : 'Warehouse, B2B & Logistics';
    case 'fnb-retail':
      return isMs ? 'Makanan, Kafe & Runcit' : 'F&B, Cafe & Retail';
    default:
      return isMs ? 'Servis & Operasi Lain' : 'Services & General Operations';
  }
}

export function getEffectiveStaffActionPermissions(
  staff: OpsStaffMember | null,
  isAdminEffective: boolean
): OpsStaffActionPermissions {
  if (isAdminEffective || !staff) {
    return DEFAULT_LEAD_ACTION_PERMS;
  }
  return {
    canKeyInSale: staff.actionPermissions?.canKeyInSale ?? true,
    canEditPrice: staff.actionPermissions?.canEditPrice ?? false,
    canEditStock: staff.actionPermissions?.canEditStock ?? false,
    canVoidOrDiscount: staff.actionPermissions?.canVoidOrDiscount ?? false,
    canViewCustomerPhone: staff.actionPermissions?.canViewCustomerPhone ?? true,
    canEditClinicalOrJobNotes:
      staff.actionPermissions?.canEditClinicalOrJobNotes ?? Boolean(staff.isManager),
  };
}

export function buildStarterWorkChat(businessName: string): OpsWorkChatMessage[] {
  return [
    {
      id: 'chat-welcome-1',
      senderId: 'owner',
      senderName: 'Pengurusan / Bos',
      senderRole: 'HQ Admin',
      channel: 'Umum',
      text: `Selamat datang ke Saluran Kerja Rasmi ${businessName}. Semua arahan kerja, semakan harga/stok, status bay/pesakit & rujukan surat rasmi diselaraskan di sini (bukan WhatsApp peribadi).`,
      createdAt: new Date().toISOString(),
    },
  ];
}

function enrichStaffDefaults(staffList: OpsStaffMember[]): OpsStaffMember[] {
  return staffList.map((s, idx) => {
    const isResigned = s.employmentStatus === 'Resigned';
    const code = s.staffCode || `STF-${String(idx + 1).padStart(2, '0')}`;
    const pin = isResigned ? '' : s.pinCode || String((idx + 1) * 1111).slice(0, 4);
    const defaultPerms = idx === 0 ? DEFAULT_LEAD_ACTION_PERMS : DEFAULT_OPERATOR_ACTION_PERMS;
    const inferredManager =
      typeof s.isManager === 'boolean'
        ? s.isManager
        : /pengurus|manager|supervisor|penyelia|doktor|doctor/i.test(s.role || '') || idx === 0;
    return {
      ...s,
      employmentStatus: isResigned ? 'Resigned' : 'Active',
      staffCode: code,
      pinCode: pin,
      clockedIn: isResigned ? false : Boolean(s.clockedIn),
      isManager: inferredManager,
      allowedModules: isResigned
        ? []
        : Array.isArray(s.allowedModules) && s.allowedModules.length > 0
        ? s.allowedModules
        : idx === 0
        ? ['A', 'B', 'C', 'D', 'E', 'F', 'G']
        : ['B', 'C', 'D', 'F'],
      actionPermissions: s.actionPermissions
        ? {
            canKeyInSale: Boolean(s.actionPermissions.canKeyInSale),
            canEditPrice: Boolean(s.actionPermissions.canEditPrice),
            canEditStock: Boolean(s.actionPermissions.canEditStock),
            canVoidOrDiscount: Boolean(s.actionPermissions.canVoidOrDiscount),
            canViewCustomerPhone: s.actionPermissions.canViewCustomerPhone ?? true,
            canEditClinicalOrJobNotes:
              s.actionPermissions.canEditClinicalOrJobNotes ?? (idx === 0 || inferredManager),
          }
        : {
            ...defaultPerms,
            canEditClinicalOrJobNotes: idx === 0 || inferredManager,
          },
      commissionRatePct: typeof s.commissionRatePct === 'number' ? s.commissionRatePct : 0,
      accruedCommission: typeof s.accruedCommission === 'number' ? s.accruedCommission : 0,
      paidCommission: typeof s.paidCommission === 'number' ? s.paidCommission : 0,
    };
  });
}

export interface OpsModuleDescriptor {
  code: OpsModuleCode;
  shortMs: string;
  shortEn: string;
  descMs: string;
  descEn: string;
}

export const OPS_MODULE_META: OpsModuleDescriptor[] = [
  {
    code: 'A',
    shortMs: 'A · Kelulusan & AI',
    shortEn: 'A · Approvals & AI',
    descMs: 'AI Autopilot, kelulusan kerja & peringatan transfer owner',
    descEn: 'AI Autopilot, task approvals & owner transfer queue',
  },
  {
    code: 'B',
    shortMs: 'B · POS, Invois & Bil',
    shortEn: 'B · POS & Invoices',
    descMs: 'Jualan kaunter, imbas SKU, sebut harga B2B, invois cukai & tutup kaunter',
    descEn: 'Counter POS, SKU scan, B2B quotes, tax invoices & cash close',
  },
  {
    code: 'C',
    shortMs: 'C · Tempahan & CRM',
    shortEn: 'C · Jobs & CRM',
    descMs: 'Temujanji, giliran kerja langsung, profil pelanggan, mata ganjaran & kredit',
    descEn: 'Bookings, live job pipeline, customer CRM, loyalty & credit ledger',
  },
  {
    code: 'D',
    shortMs: 'D · Stok, Vendor & Luput',
    shortEn: 'D · Stock & Expiry',
    descMs: 'Inventori paras minimum, konsainan vendor & susulan tarikh luput',
    descEn: 'Par-level inventory, consignment vendor payouts & renewal watch',
  },
  {
    code: 'E',
    shortMs: 'E · Media & Sosial',
    shortEn: 'E · Media & Socials',
    descMs: 'Penjana kapsyen/kempen AI untuk TikTok, IG, FB & WhatsApp Broadcast',
    descEn: 'AI social content studio & campaign calendar across channels',
  },
  {
    code: 'F',
    shortMs: 'F · Staf, Syif & Gaji',
    shortEn: 'F · HR & Payroll',
    descMs: 'Kehadiran clock in/out, jadual syif, kalkulator KWSP/PERKESO & CSV bank',
    descEn: 'Attendance clock-in, shift roster, statutory payroll & bank transfer CSV',
  },
  {
    code: 'G',
    shortMs: 'G · Kewangan, P&L & Admin',
    shortEn: 'G · Finance & Admin',
    descMs: 'Laporan Untung Rugi, bil pembekal, kawalan akses syarikat & log audit',
    descEn: 'P&L statement, supplier bills, entity access matrix & audit trail',
  },
];

export interface IndustryBlueprintOption {
  id: IndustryBlueprintId;
  name: string;
  tagline: string;
}

export const INDUSTRY_BLUEPRINT_OPTIONS: IndustryBlueprintOption[] = [
  {
    id: 'neutral-hq',
    name: 'Pejabat Pengurusan & Operasi Umum (Neutral)',
    tagline: 'Templat neutral untuk Ibu Pejabat, admin manusia + AI, atau mana-mana industri baru.',
  },
  {
    id: 'automotive-car',
    name: 'Automotif · Servis Kereta & Alat Ganti',
    tagline: 'Servis kereta, alat ganti OEM, jadual giliran bay, sejarah plat & pembaharuan.',
  },
  {
    id: 'automotive-moto',
    name: 'Automotif · Servis Motor & Aksesori',
    tagline: 'Penyelenggaraan motosikal, tayar & minyak enjin, stok pantas SKU & tempahan bay.',
  },
  {
    id: 'carwash-detailing',
    name: 'Automotif · Carwash & Auto Detailing',
    tagline: 'Cuci kenderaan, coating/detailing, giliran bay langsung & mesej WhatsApp siap.',
  },
  {
    id: 'clinic-wellness',
    name: 'Healthcare · Klinik, Farmasi & Wellness',
    tagline: 'Pendaftaran pesakit, konsultasi & terapi, stok ubat/suplemen & susulan rawatan.',
  },
  {
    id: 'agriculture-agro',
    name: 'Agriculture · Ladang, Ternakan & Hasil Tani',
    tagline: 'Jualan borong hasil tani, stok baja/benih, pembekal ladang & bil kontrak B2B.',
  },
  {
    id: 'warehouse-logistics',
    name: 'Warehouse · Gudang, Stok B2B & Logistik',
    tagline: 'Pengurusan gudang, SKU palet, pesanan borong B2B, bil pembekal & penghantaran.',
  },
  {
    id: 'fnb-retail-vendor',
    name: 'F&B / Retail · Kafe, Kedai & Vendor Konsainan',
    tagline: 'Kaunter POS runcit/kafe, stok dapur, kiraan komisen vendor rak & tutup kaunter.',
  },
  {
    id: 'workshop-field',
    name: 'Kontraktor / Servis Lapangan & Teknikal',
    tagline: 'Kerja tapak, sebut harga projek, inventori peralatan & penjejakan permit/waranti.',
  },
  {
    id: 'carwash-roadtax-cafe',
    name: 'One-Stop Multi-Servis (Roadtax · Servis · Kafe)',
    tagline: 'Gabungan dua entiti syarikat dengan penjejakan insurans/roadtax & konsainan vendor.',
  },
];

export interface StatutoryPayrollBreakdown {
  gross: number;
  kwspEmployee: number;
  kwspEmployer: number;
  perkesoEmployee: number;
  perkesoEmployer: number;
  eisEmployee: number;
  eisEmployer: number;
  totalEmployeeDeductions: number;
  totalEmployerContributions: number;
  netPay: number;
  totalStatutoryRemittance: number;
}

export function computeStatutoryPayroll(gross: number): StatutoryPayrollBreakdown {
  const safeGross = Math.max(0, Number(gross) || 0);
  const kwspEmployee = Math.round(safeGross * 0.11 * 100) / 100;
  const kwspEmployer = Math.round(safeGross * (safeGross <= 5000 ? 0.13 : 0.12) * 100) / 100;
  const perkesoBase = Math.min(safeGross, 5000);
  const perkesoEmployee = Math.round(perkesoBase * 0.005 * 100) / 100;
  const perkesoEmployer = Math.round(perkesoBase * 0.0175 * 100) / 100;
  const eisEmployee = Math.round(perkesoBase * 0.002 * 100) / 100;
  const eisEmployer = Math.round(perkesoBase * 0.002 * 100) / 100;

  const totalEmployeeDeductions =
    Math.round((kwspEmployee + perkesoEmployee + eisEmployee) * 100) / 100;
  const totalEmployerContributions =
    Math.round((kwspEmployer + perkesoEmployer + eisEmployer) * 100) / 100;
  const netPay = Math.round((safeGross - totalEmployeeDeductions) * 100) / 100;
  const totalStatutoryRemittance =
    Math.round((totalEmployeeDeductions + totalEmployerContributions) * 100) / 100;

  return {
    gross: safeGross,
    kwspEmployee,
    kwspEmployer,
    perkesoEmployee,
    perkesoEmployer,
    eisEmployee,
    eisEmployer,
    totalEmployeeDeductions,
    totalEmployerContributions,
    netPay,
    totalStatutoryRemittance,
  };
}

function createRawBlueprintState(id: IndustryBlueprintId): BusinessOSState {
  const nowIso = new Date().toISOString();

  if (id === 'automotive-car') {
    return {
      businessName: 'Automotif · Servis Kereta',
      industryId: 'automotive-car',
      industrySubtitle: 'Penyelenggaraan Kereta · Alat Ganti OEM · Pemeriksaan Berkala',
      currency: 'RM',
      entityALabel: 'Unit Servis & Upah',
      entityBLabel: 'Unit Alat Ganti',
      recordCodeLabel: 'No. Plat Kenderaan',
      expiryCategoryLabel: 'Servis Berjadual / Roadtax / Insurans',
      adminPin: '',
      tier: 'division',
      allowedModules: ['A', 'B', 'C', 'D', 'F'],
      allowPayrollInHr: true,
      catalog: [
        { id: 'cat-1', sku: 'CAR-01', name: 'Servis Minyak Hitam + Filter (Kereta)', category: 'service', price: 185, entitySlot: 'entityB', linkedStockId: 'stk-1', active: true },
        { id: 'cat-2', sku: 'CAR-02', name: 'Diagnostik Enjin & Brek Lengkap', category: 'service', price: 95, entitySlot: 'entityA', active: true },
        { id: 'cat-3', sku: 'CAR-03', name: 'Servis Aircond Kereta & Flushing', category: 'service', price: 210, entitySlot: 'entityA', active: true },
        { id: 'cat-4', sku: 'CAR-04', name: 'Bateri Kereta NS60 / DIN55', category: 'product', price: 265, entitySlot: 'entityB', linkedStockId: 'stk-2', active: true },
      ],
      stock: [
        { id: 'stk-1', name: 'Minyak Enjin Fully Synthetic 4L', unit: 'tong', quantity: 4, minLevel: 6, unitCost: 96, supplierName: 'AutoParts Nasional' },
        { id: 'stk-2', name: 'Bateri Kereta NS60L / DIN55', unit: 'unit', quantity: 5, minLevel: 3, unitCost: 185, supplierName: 'BateriPro Supply' },
      ],
      vendors: [],
      expiries: [
        { id: 'exp-1', customerName: 'Encik Hafizuddin', phone: '012-6677889', referenceCode: 'VAB 8821', expiryType: 'Servis 10,000km Seterusnya', expiryDate: isoDaysFromToday(8), estimatedValue: 185, notes: 'Minyak 5W-30 + semakan pad brek.' },
      ],
      sales: [],
      expenses: [],
      staff: [
        { id: 'stf-1', name: 'Azhar Mekanik', role: 'Ketua Mekanik Kereta', department: 'Operasi Bengkel', baseSalary: 3200, allowance: 400, shiftLabel: 'Isnin-Sabtu (9am - 6pm)', clockedIn: true, lastClockAt: nowIso, annualLeaveBalance: 12, mcBalance: 10, kpiScore: 92 },
        { id: 'stf-2', name: 'Farah Servis Advisor', role: 'Kaunter & Tempahan', department: 'Admin Unit', baseSalary: 2200, allowance: 200, shiftLabel: 'Isnin-Sabtu (9am - 6pm)', clockedIn: true, lastClockAt: nowIso, annualLeaveBalance: 12, mcBalance: 10, kpiScore: 90 },
      ],
      tasks: [
        {
          id: 'tsk-1',
          deadline: isoDaysFromToday(2),
          title: 'Order Minyak Enjin 4L (Stok Kereta Rendah)',
          source: 'SISTEM',
          department: 'Stok & Bekalan',
          priority: 'restock',
          amountRm: 576,
          recipientLabel: 'AutoParts Nasional (6 tong)',
          status: 'Menunggu Kelulusan',
          createdAt: nowIso,
        },
      ],
      cashCloses: [],
      taxRatePct: 0,
      documents: [],
      jobs: [
        {
          id: 'job-1',
          ticketNo: 'CAR-101',
          customerName: 'Encik Hafizuddin',
          customerPhone: '012-6677889',
          referenceCode: 'VAB 8821',
          serviceTitle: 'Servis Berkala 10,000km & Pemeriksaan Brek',
          scheduledAt: `${isoDaysFromToday(0)} 10:30`,
          assignedStaff: 'Azhar Mekanik',
          stage: 'In Progress',
          estimatedAmount: 280,
        },
      ],
      customers: [],
      campaigns: [],
      supplierBills: [],
      auditLogs: [],
      updatedAt: nowIso,
    };
  }

  if (id === 'automotive-moto') {
    return {
      businessName: 'Automotif · Servis Motor',
      industryId: 'automotive-moto',
      industrySubtitle: 'Penyelenggaraan Motosikal · Tayar, Rantai & Aksesori',
      currency: 'RM',
      entityALabel: 'Upah & Servis Motor',
      entityBLabel: 'Alat Ganti & Aksesori',
      recordCodeLabel: 'No. Plat Motor / Model',
      expiryCategoryLabel: 'Servis Minyak / Roadtax Motor',
      adminPin: '',
      tier: 'division',
      allowedModules: ['A', 'B', 'D', 'F'],
      allowPayrollInHr: false,
      catalog: [
        { id: 'cat-1', sku: 'MOT-01', name: 'Minyak Hitam 4T + Tukar Plug', category: 'service', price: 48, entitySlot: 'entityB', linkedStockId: 'stk-1', active: true },
        { id: 'cat-2', sku: 'MOT-02', name: 'Tukar Tayar Tubeless Belakang', category: 'product', price: 115, entitySlot: 'entityB', linkedStockId: 'stk-2', active: true },
        { id: 'cat-3', sku: 'MOT-03', name: 'Servis CVT Skuter & Belting', category: 'service', price: 75, entitySlot: 'entityA', active: true },
      ],
      stock: [
        { id: 'stk-1', name: 'Minyak Enjin 4T 10W-40 (1L)', unit: 'botol', quantity: 8, minLevel: 10, unitCost: 24, supplierName: 'MotoDistribuor KL' },
        { id: 'stk-2', name: 'Tayar Tubeless 90/80-17', unit: 'biji', quantity: 6, minLevel: 4, unitCost: 68, supplierName: 'TayarHebat Trading' },
      ],
      vendors: [],
      expiries: [],
      sales: [],
      expenses: [],
      staff: [
        { id: 'stf-1', name: 'Zul Mekanik 2-Roda', role: 'Mekanik Motosikal', department: 'Operasi Motor', baseSalary: 2100, allowance: 250, shiftLabel: '9am - 6pm', clockedIn: true, lastClockAt: nowIso, annualLeaveBalance: 12, mcBalance: 10, kpiScore: 91 },
      ],
      tasks: [
        {
          id: 'tsk-1',
          deadline: isoDaysFromToday(2),
          title: 'Order Minyak 4T 1L (Stok Divisyen Motor: 8 botol)',
          source: 'SISTEM',
          department: 'Stok',
          priority: 'restock',
          amountRm: 288,
          recipientLabel: 'MotoDistributor KL (12 botol)',
          status: 'Menunggu Kelulusan',
          createdAt: nowIso,
        },
      ],
      cashCloses: [],
      taxRatePct: 0,
      documents: [],
      jobs: [],
      customers: [],
      campaigns: [],
      supplierBills: [],
      auditLogs: [],
      updatedAt: nowIso,
    };
  }

  if (id === 'carwash-detailing') {
    return {
      businessName: 'Automotif · Carwash & Detailing',
      industryId: 'carwash-detailing',
      industrySubtitle: 'Cuci Kenderaan · Polish & Coating · Giliran Bay',
      currency: 'RM',
      entityALabel: 'Pakej Cuci & Detailing',
      entityBLabel: 'Produk Penjagaan Kenderaan',
      recordCodeLabel: 'No. Plat / Bay',
      expiryCategoryLabel: 'Penyelenggaraan Coating / Langganan',
      adminPin: '',
      tier: 'division',
      allowedModules: ['A', 'B', 'C', 'E'],
      allowPayrollInHr: false,
      catalog: [
        { id: 'cat-1', sku: 'CW-01', name: 'Cuci Snow Wash + Vacuum Dalaman', category: 'service', price: 20, entitySlot: 'entityA', linkedStockId: 'stk-1', active: true },
        { id: 'cat-2', sku: 'CW-02', name: 'Waterwax + Polish Badan', category: 'service', price: 95, entitySlot: 'entityA', active: true },
        { id: 'cat-3', sku: 'CW-03', name: 'Ceramic Coating 9H Pakej', category: 'service', price: 650, entitySlot: 'entityA', active: true },
        { id: 'cat-4', sku: 'CW-04', name: 'Pewangi & Semburan Anti-Bakteria', category: 'product', price: 28, entitySlot: 'entityB', active: true },
      ],
      stock: [
        { id: 'stk-1', name: 'Sabun Snow Wash Pekat (20L)', unit: 'tong', quantity: 2, minLevel: 4, unitCost: 75, supplierName: 'AutoShine Chemical' },
      ],
      vendors: [],
      expiries: [],
      sales: [],
      expenses: [],
      staff: [
        { id: 'stf-1', name: 'Amir Ketua Bay', role: 'Penyelia Bay Carwash', department: 'Operasi Cuci', baseSalary: 1950, allowance: 200, shiftLabel: '9am - 6pm', clockedIn: true, lastClockAt: nowIso, annualLeaveBalance: 10, mcBalance: 10, kpiScore: 89 },
      ],
      tasks: [],
      cashCloses: [],
      taxRatePct: 0,
      documents: [],
      jobs: [
        {
          id: 'job-1',
          ticketNo: 'WASH-01',
          customerName: 'Puan Nurul Huda',
          customerPhone: '019-2211334',
          referenceCode: 'JKL 7720',
          serviceTitle: 'Snow Wash + Waterwax',
          scheduledAt: `${isoDaysFromToday(0)} 11:00`,
          assignedStaff: 'Amir Ketua Bay',
          stage: 'Ready',
          estimatedAmount: 45,
        },
      ],
      customers: [],
      campaigns: [
        {
          id: 'cmp-1',
          platform: 'TikTok',
          title: 'Promosi Hujung Minggu Coating & Snow Wash',
          caption: 'Kereta berkilat seperti baharu! Tempah slot detailing anda hari ini tanpa beratur panjang.',
          hashtags: '#detailing #carwash #autoshine',
          scheduledDate: isoDaysFromToday(1),
          status: 'Scheduled',
        },
      ],
      supplierBills: [],
      auditLogs: [],
      updatedAt: nowIso,
    };
  }

  if (id === 'agriculture-agro') {
    return {
      businessName: 'Agriculture · Ladang & Hasil Tani',
      industryId: 'agriculture-agro',
      industrySubtitle: 'Hasil Tani Segar · Input Baja & Benih · Kontrak Pembekalan',
      currency: 'RM',
      entityALabel: 'Jualan Hasil Ladang',
      entityBLabel: 'Input Baja & Konsainan Pekebun',
      recordCodeLabel: 'No. Lot / Bil Ladang',
      expiryCategoryLabel: 'Permit Tani / Kontrak Pembekal / Kitaran Tuai',
      adminPin: '',
      tier: 'subsidiary',
      allowedModules: ['A', 'B', 'D', 'F'],
      allowPayrollInHr: true,
      catalog: [
        { id: 'cat-1', sku: 'AGR-01', name: 'Hasil Segar Gred A (Bakul 20kg)', category: 'product', price: 85, entitySlot: 'entityA', active: true },
        { id: 'cat-2', sku: 'AGR-02', name: 'Baja Organik Kompaun 50kg', category: 'product', price: 110, entitySlot: 'entityB', linkedStockId: 'stk-1', active: true },
        { id: 'cat-3', sku: 'AGR-03', name: 'Anak Benih Polibeg Terpilih (100 unit)', category: 'product', price: 140, entitySlot: 'entityA', active: true },
      ],
      stock: [
        { id: 'stk-1', name: 'Baja NPK 15:15:15 (50kg)', unit: 'beg', quantity: 12, minLevel: 15, unitCost: 82, supplierName: 'AgroKimia Pembekal' },
        { id: 'stk-2', name: 'Bakul Plastik Gred Eksport', unit: 'unit', quantity: 40, minLevel: 20, unitCost: 14, supplierName: 'PlastikBorong MY' },
      ],
      vendors: [
        { id: 'ven-1', name: 'Koperasi Pekebun Kecil Daerah', productType: 'Hasil Sayur & Buah Tempatan', contact: '013-7788991', commissionRatePct: 12, accruedSales: 1420, paidOutTotal: 6400, contractExpiry: isoDaysFromToday(60) },
      ],
      expiries: [
        { id: 'exp-1', customerName: 'Permit Eksport & MyGAP Ladang', phone: 'Admin Ladang', referenceCode: 'MYGAP-402', expiryType: 'Sijil MyGAP', expiryDate: isoDaysFromToday(24), estimatedValue: 500, notes: 'Sedia audit tapak bersama pegawai jabatan.' },
      ],
      sales: [],
      expenses: [],
      staff: [
        { id: 'stf-1', name: 'Encik Roslan Mandor', role: 'Penyelia Ladang & Logistik', department: 'Operasi Ladang', baseSalary: 2600, allowance: 300, shiftLabel: '7:30am - 4:30pm', clockedIn: true, lastClockAt: nowIso, annualLeaveBalance: 12, mcBalance: 10, kpiScore: 91 },
      ],
      tasks: [
        {
          id: 'tsk-1',
          deadline: isoDaysFromToday(2),
          title: 'Order Baja NPK 50kg (Bawah paras 15 beg)',
          source: 'SISTEM',
          department: 'Stok Ladang',
          priority: 'restock',
          amountRm: 1476,
          recipientLabel: 'AgroKimia Pembekal (18 beg)',
          status: 'Menunggu Kelulusan',
          createdAt: nowIso,
        },
      ],
      cashCloses: [],
      taxRatePct: 0,
      documents: [],
      jobs: [],
      customers: [],
      campaigns: [],
      supplierBills: [],
      auditLogs: [],
      updatedAt: nowIso,
    };
  }

  if (id === 'warehouse-logistics') {
    return {
      businessName: 'Warehouse · Gudang & Logistik',
      industryId: 'warehouse-logistics',
      industrySubtitle: 'Pengurusan Inventori B2B · Penghantaran & Pembekalan',
      currency: 'RM',
      entityALabel: 'Kos Pengendalian & Penghantaran',
      entityBLabel: 'Stok Borong & Palet',
      recordCodeLabel: 'No. DO / Tracking',
      expiryCategoryLabel: 'Insurans Gudang / Permit Lori / Kontrak Sewa',
      adminPin: '',
      tier: 'subsidiary',
      allowedModules: ['A', 'B', 'C', 'D', 'G'],
      allowPayrollInHr: false,
      catalog: [
        { id: 'cat-1', sku: 'WH-01', name: 'Sewa Simpanan Palet Bulanan', category: 'service', price: 120, entitySlot: 'entityA', active: true },
        { id: 'cat-2', sku: 'WH-02', name: 'Penghantaran Lori 3-Tan (Zon Tengah)', category: 'service', price: 380, entitySlot: 'entityA', active: true },
        { id: 'cat-3', sku: 'WH-03', name: 'Pek Pembungkusan Karton + Stretch Film', category: 'product', price: 45, entitySlot: 'entityB', linkedStockId: 'stk-1', active: true },
      ],
      stock: [
        { id: 'stk-1', name: 'Kotak Karton Tebal 5-Ply', unit: 'ikat (25)', quantity: 18, minLevel: 10, unitCost: 28, supplierName: 'KartonMaju Kilang' },
        { id: 'stk-2', name: 'Palet Kayu Standard', unit: 'unit', quantity: 64, minLevel: 25, unitCost: 22, supplierName: 'LogistikPalet Sdn Bhd' },
      ],
      vendors: [],
      expiries: [
        { id: 'exp-1', customerName: 'Lori Isuzu 3-Tan (WYY 5102)', phone: 'Logistik', referenceCode: 'WYY 5102', expiryType: 'Puspakom & Permit APAD', expiryDate: isoDaysFromToday(15), estimatedValue: 680, notes: 'Jadualkan pemeriksaan Puspakom sebelum 15 hari.' },
      ],
      sales: [],
      expenses: [],
      staff: [
        { id: 'stf-1', name: 'Firdaus Gudang', role: 'Pengurus Gudang & DO', department: 'Operasi Gudang', baseSalary: 3000, allowance: 350, shiftLabel: '8:30am - 5:30pm', clockedIn: true, lastClockAt: nowIso, annualLeaveBalance: 12, mcBalance: 10, kpiScore: 93 },
      ],
      tasks: [],
      cashCloses: [],
      taxRatePct: 0,
      documents: [
        {
          id: 'doc-1',
          docNo: 'INV-WH-101',
          docType: 'invoice',
          status: 'Sent',
          createdAt: nowIso,
          dueDate: isoDaysFromToday(14),
          customerName: 'Pembekal Runcit Timur',
          customerPhone: '012-8877661',
          referenceCode: 'DO-2026-88',
          lines: [
            { itemId: 'cat-1', name: 'Sewa Simpanan Palet Bulanan', qty: 10, unitPrice: 120, entitySlot: 'entityA', category: 'service' },
            { itemId: 'cat-2', name: 'Penghantaran Lori 3-Tan (Zon Tengah)', qty: 2, unitPrice: 380, entitySlot: 'entityA', category: 'service' },
          ],
          subtotal: 1960,
          taxRatePct: 0,
          taxAmount: 0,
          totalAmount: 1960,
          notes: 'Penghantaran minggu ini ke cawangan Klang & Shah Alam.',
        },
      ],
      jobs: [
        {
          id: 'job-1',
          ticketNo: 'DO-881',
          customerName: 'Pembekal Runcit Timur',
          customerPhone: '012-8877661',
          referenceCode: 'TRK-5102',
          serviceTitle: 'Muatan 10 Palet · Penghantaran Zon Tengah',
          scheduledAt: `${isoDaysFromToday(0)} 15:00`,
          assignedStaff: 'Firdaus Gudang',
          stage: 'In Progress',
          estimatedAmount: 760,
        },
      ],
      customers: [],
      campaigns: [],
      supplierBills: [
        {
          id: 'bill-1',
          supplierName: 'KartonMaju Kilang',
          billNo: 'KM-4402',
          dueDate: isoDaysFromToday(7),
          amount: 560,
          category: 'Supplies',
          status: 'Unpaid',
        },
      ],
      auditLogs: [],
      updatedAt: nowIso,
    };
  }

  if (id === 'fnb-retail-vendor') {
    return {
      businessName: 'Kafe & Retail Vendor Hub',
      industryId: 'fnb-retail-vendor',
      industrySubtitle: 'Kaunter Runcit & F&B · Stok Dapur · Konsainan Vendor',
      currency: 'RM',
      entityALabel: 'Operasi Utama',
      entityBLabel: 'Rak Vendor Konsainan',
      recordCodeLabel: 'No. Meja / Resit',
      expiryCategoryLabel: 'Lesen Premis / Halal / Kontrak Vendor',
      adminPin: '',
      tier: 'subsidiary',
      allowedModules: ALL_MODULE_CODES,
      allowPayrollInHr: true,
      catalog: [
        { id: 'cat-1', sku: 'FNB-01', name: 'Iced Latte Signature', category: 'service', price: 11, entitySlot: 'entityA', linkedStockId: 'stk-1', active: true },
        { id: 'cat-2', sku: 'FNB-02', name: 'Matcha Oat Cream', category: 'service', price: 13, entitySlot: 'entityA', linkedStockId: 'stk-2', active: true },
        { id: 'cat-3', sku: 'VEN-01', name: 'Produk Bakeri Kotak (Vendor)', category: 'vendor', price: 15, entitySlot: 'entityB', linkedVendorId: 'ven-1', active: true },
      ],
      stock: [
        { id: 'stk-1', name: 'Biji Kopi Arabica (1kg)', unit: 'beg', quantity: 2, minLevel: 4, unitCost: 68, supplierName: 'Roastery KL' },
        { id: 'stk-2', name: 'Susu Segar / Oat Carton', unit: 'kotak', quantity: 14, minLevel: 6, unitCost: 9.5, supplierName: 'Pembekal Tenusu' },
      ],
      vendors: [
        { id: 'ven-1', name: 'SweetBake Studio', productType: 'Pastry & Kek Kotak', contact: '019-7788990', commissionRatePct: 20, accruedSales: 480, paidOutTotal: 1200, contractExpiry: isoDaysFromToday(45) },
      ],
      expiries: [],
      sales: [],
      expenses: [],
      staff: [
        { id: 'stf-1', name: 'Nadia Hakim', role: 'Penyelia Kaunter & Kafe', department: 'Operasi', baseSalary: 2200, allowance: 250, shiftLabel: 'Pagi (8am - 5pm)', clockedIn: true, lastClockAt: nowIso, annualLeaveBalance: 10, mcBalance: 8, kpiScore: 92 },
      ],
      tasks: [],
      cashCloses: [],
      taxRatePct: 0,
      documents: [],
      jobs: [],
      customers: [],
      campaigns: [],
      supplierBills: [],
      auditLogs: [],
      updatedAt: nowIso,
    };
  }

  if (id === 'clinic-wellness') {
    return {
      businessName: 'Healthcare · Klinik & Terapi',
      industryId: 'clinic-wellness',
      industrySubtitle: 'Rawatan Klinik · Farmasi & Suplemen · Terapi Wellness',
      currency: 'RM',
      entityALabel: 'Unit Klinikal & Farmasi',
      entityBLabel: 'Unit Terapi & Wellness',
      recordCodeLabel: 'No. Fail Pesakit / IC',
      expiryCategoryLabel: 'Follow-Up Rawatan / Lesen APC / Panel Insurans',
      adminPin: '',
      tier: 'subsidiary',
      allowedModules: ['A', 'B', 'C', 'D', 'F', 'G'],
      allowPayrollInHr: true,
      catalog: [
        { id: 'cat-1', sku: 'MED-01', name: 'Konsultasi Doktor Umum', category: 'service', price: 45, entitySlot: 'entityA', active: true },
        { id: 'cat-2', sku: 'MED-02', name: 'Sesi Fisioterapi & Urutan Terapi', category: 'service', price: 140, entitySlot: 'entityB', active: true },
        { id: 'cat-3', sku: 'SUP-01', name: 'Vitamin C + Zinc Pack', category: 'product', price: 38, entitySlot: 'entityA', linkedStockId: 'stk-1', active: true },
        { id: 'cat-4', sku: 'LAB-01', name: 'Ujian Darah Panel Lengkap', category: 'service', price: 180, entitySlot: 'entityA', active: true },
      ],
      stock: [
        { id: 'stk-1', name: 'Vitamin C + Zinc Botol', unit: 'botol', quantity: 4, minLevel: 6, unitCost: 21, supplierName: 'PharmaDist Sdn Bhd' },
        { id: 'stk-2', name: 'Sarung Tangan Nitrile', unit: 'kotak', quantity: 12, minLevel: 5, unitCost: 18, supplierName: 'MedSupply MY' },
      ],
      vendors: [],
      expiries: [
        { id: 'exp-1', customerName: 'Puan Salmah Idris', phone: '017-8812345', referenceCode: 'PT-1042', expiryType: 'Follow-Up Ujian Darah', expiryDate: isoDaysFromToday(6), estimatedValue: 180, notes: 'Ujian ulangan kolesterol & gula 3 bulan.' },
      ],
      sales: [],
      expenses: [],
      staff: [
        { id: 'stf-1', name: 'Nurse Aina Sofea', role: 'Admin Klinik & Kaunter', department: 'Admin & Scheduling', baseSalary: 2400, allowance: 300, shiftLabel: 'Pagi (8:30am - 5:30pm)', clockedIn: true, lastClockAt: nowIso, annualLeaveBalance: 12, mcBalance: 10, kpiScore: 95 },
        { id: 'stf-2', name: 'Dr. Arif Firdaus', role: 'Pegawai Perubatan', department: 'Klinikal', baseSalary: 7500, allowance: 800, shiftLabel: 'Penuh (9am - 6pm)', clockedIn: true, lastClockAt: nowIso, annualLeaveBalance: 14, mcBalance: 10, kpiScore: 94 },
      ],
      tasks: [
        {
          id: 'tsk-1',
          deadline: isoDaysFromToday(3),
          title: 'Order Vitamin C + Zinc (Stok Farmasi Rendah)',
          source: 'SISTEM',
          department: 'Stok & Farmasi',
          priority: 'restock',
          amountRm: 420,
          recipientLabel: 'PharmaDist Sdn Bhd (20 botol)',
          status: 'Menunggu Kelulusan',
          createdAt: nowIso,
        },
      ],
      cashCloses: [],
      taxRatePct: 0,
      documents: [],
      jobs: [
        {
          id: 'job-1',
          ticketNo: 'APT-201',
          customerName: 'Puan Salmah Idris',
          customerPhone: '017-8812345',
          referenceCode: 'PT-1042',
          serviceTitle: 'Temujanji Ujian Darah & Konsultasi',
          scheduledAt: `${isoDaysFromToday(0)} 10:30`,
          assignedStaff: 'Dr. Arif Firdaus',
          stage: 'Booked',
          estimatedAmount: 225,
        },
      ],
      customers: [],
      campaigns: [],
      supplierBills: [],
      auditLogs: [],
      updatedAt: nowIso,
    };
  }

  if (id === 'workshop-field') {
    return {
      businessName: 'Kejuruteraan & Servis Lapangan',
      industryId: 'workshop-field',
      industrySubtitle: 'Projek Teknikal · Penyelenggaraan · Kontrak B2B',
      currency: 'RM',
      entityALabel: 'Kos Upah & Projek',
      entityBLabel: 'Alat Ganti & Peralatan',
      recordCodeLabel: 'No. Job Order / Projek',
      expiryCategoryLabel: 'Servis Berjadual / Waranti / Sijil CIDB',
      adminPin: '',
      tier: 'subsidiary',
      allowedModules: ALL_MODULE_CODES,
      allowPayrollInHr: true,
      catalog: [
        { id: 'cat-1', sku: 'ENG-01', name: 'Pemeriksaan Diagnostik & Laporan Tapak', category: 'service', price: 150, entitySlot: 'entityA', active: true },
        { id: 'cat-2', sku: 'ENG-02', name: 'Servis Berkala Peralatan Komersial', category: 'service', price: 320, entitySlot: 'entityA', active: true },
      ],
      stock: [
        { id: 'stk-1', name: 'Komponen Penggantian Standard', unit: 'unit', quantity: 5, minLevel: 4, unitCost: 90, supplierName: 'TechSupply Nasional' },
      ],
      vendors: [],
      expiries: [],
      sales: [],
      expenses: [],
      staff: [
        { id: 'stf-1', name: 'Azman Juruteknik', role: 'Ketua Pasukan Lapangan', department: 'Teknikal', baseSalary: 3100, allowance: 400, shiftLabel: 'Isnin-Sabtu (9am - 6pm)', clockedIn: true, lastClockAt: nowIso, annualLeaveBalance: 11, mcBalance: 9, kpiScore: 90 },
      ],
      tasks: [],
      cashCloses: [],
      taxRatePct: 0,
      documents: [],
      jobs: [],
      customers: [],
      campaigns: [],
      supplierBills: [],
      auditLogs: [],
      updatedAt: nowIso,
    };
  }

  if (id === 'carwash-roadtax-cafe') {
    return {
      businessName: 'One-Stop Multi-Servis',
      industryId: 'carwash-roadtax-cafe',
      industrySubtitle: 'Servis Kenderaan · Roadtax & Insurans (En Asri) · Kafe Vendor',
      currency: 'RM',
      entityALabel: 'Syarikat A (Carwash & Kafe Vendor)',
      entityBLabel: 'Syarikat B (Roadtax, Insurans & Puspakom)',
      recordCodeLabel: 'No. Plat / Rujukan',
      expiryCategoryLabel: 'Roadtax / Insurans / Puspakom',
      adminPin: '',
      tier: 'division',
      allowedModules: ALL_MODULE_CODES,
      allowPayrollInHr: true,
      commissionEnabled: false,
      staffDiscountPct: 10,
      fridayBreak: {
        enabled: true,
        startTime: '12:45',
        endTime: '14:45',
        blockCashierCheckout: true,
        fridayAfternoonShiftStart: '13:00',
        operatingHoursLabel: '10:00 - 22:00 (Jumaat Rehat 12:45 - 14:45 · ~82 jam/minggu)',
        weeklyHoursEstimate: 82,
      },
      catalog: [
        { id: 'cat-1', sku: 'CW-01', name: 'Cuci Snow Wash + Vacuum (Kereta)', category: 'service', price: 18, entitySlot: 'entityA', linkedStockId: 'stk-1', active: true },
        { id: 'cat-moto', sku: 'CW-MOTO', name: 'Cuci Motosikal Standard', category: 'service', price: 8, entitySlot: 'entityA', linkedStockId: 'stk-1', active: true, isMotoWash: true, customizablePrice: true },
        { id: 'cat-2', sku: 'RT-01', name: 'Renew Roadtax JPJ (Isi Harga Jualan)', category: 'service', price: 90, entitySlot: 'entityB', active: true, customizablePrice: true },
        { id: 'cat-ins', sku: 'INS-01', name: 'Insurans Kenderaan / Takaful (Isi Harga)', category: 'service', price: 420, entitySlot: 'entityB', active: true, customizablePrice: true },
        { id: 'cat-pus', sku: 'PSK-01', name: 'Servis Pemeriksaan Puspakom (Runner)', category: 'service', price: 150, entitySlot: 'entityB', active: true, customizablePrice: true },
        { id: 'cat-3', sku: 'KF-01', name: 'Minuman & Kuih Kafe (Vendor)', category: 'vendor', price: 8, entitySlot: 'entityA', linkedVendorId: 'ven-1', active: true },
      ],
      stock: [
        { id: 'stk-1', name: 'Sabun Snow Wash Pekat (20L)', unit: 'tong', quantity: 2, minLevel: 4, unitCost: 75, supplierName: 'Pembekal Bahan Cuci', skuCode: 'SKU-CW-20L' },
      ],
      vendors: [
        { id: 'ven-1', name: 'Vendor Kafe Tempatan', productType: 'Makanan & Minuman', contact: '012-4455667', commissionRatePct: 20, accruedSales: 320, paidOutTotal: 890, contractExpiry: isoDaysFromToday(14) },
      ],
      expiries: [],
      sales: [],
      expenses: [],
      staff: [
        { id: 'stf-1', name: 'Juruwang Kaunter 1', role: 'Juruwang', department: 'Kaunter', baseSalary: 1700, allowance: 150, shiftLabel: '10:00 - 22:00 (Ikut Syif)', clockedIn: true, lastClockAt: nowIso, annualLeaveBalance: 12, mcBalance: 10, kpiScore: 91, commissionRatePct: 0 },
        { id: 'stf-2', name: 'Tukang Cuci 1', role: 'Kru Bay Cuci', department: 'Bay Cuci', baseSalary: 1650, allowance: 150, shiftLabel: '10:00 - 22:00 (Ikut Syif)', clockedIn: true, lastClockAt: nowIso, annualLeaveBalance: 12, mcBalance: 10, kpiScore: 90, commissionRatePct: 0 },
        { id: 'stf-3', name: 'Tukang Cuci 2', role: 'Kru Bay Cuci', department: 'Bay Cuci', baseSalary: 1650, allowance: 150, shiftLabel: '10:00 - 22:00 (Ikut Syif)', clockedIn: true, lastClockAt: nowIso, annualLeaveBalance: 12, mcBalance: 10, kpiScore: 89, commissionRatePct: 0 },
      ],
      tasks: [],
      cashCloses: [],
      taxRatePct: 0,
      documents: [],
      jobs: [],
      customers: [],
      campaigns: [],
      supplierBills: [],
      auditLogs: [],
      medicalClaims: [],
      pettyCashVouchers: [],
      washKeys: [],
      inspections: [],
      updatedAt: nowIso,
    };
  }

  // DEFAULT NEUTRAL HQ & MANAGEMENT OFFICE (Fits any industry anytime)
  return {
    businessName: 'Pejabat Utama & Pengurusan Kumpulan',
    industryId: 'neutral-hq',
    industrySubtitle: 'Pusat Kawalan Bos · Admin Manusia & AI · Semua Bisnes Bawahan',
    currency: 'RM',
    entityALabel: 'Operasi Utama',
    entityBLabel: 'Unit Sekunder / Konsainan',
    recordCodeLabel: 'No. Rujukan / Pesanan',
    expiryCategoryLabel: 'Lesen / Kontrak / Pembaharuan',
    adminPin: '',
    tier: 'hq',
    allowedModules: ALL_MODULE_CODES,
    allowPayrollInHr: true,
    catalog: [
      { id: 'cat-1', sku: 'SRV-01', name: 'Pakej Perkhidmatan Standard', category: 'service', price: 150, entitySlot: 'entityA', active: true },
      { id: 'cat-2', sku: 'PRD-01', name: 'Produk / Bekalan Utama', category: 'product', price: 80, entitySlot: 'entityA', linkedStockId: 'stk-1', active: true },
      { id: 'cat-3', sku: 'B2B-01', name: 'Yuran Pengurusan & Admin Unit', category: 'service', price: 500, entitySlot: 'entityB', active: true },
    ],
    stock: [
      { id: 'stk-1', name: 'Bekalan Operasi Teras', unit: 'unit', quantity: 10, minLevel: 4, unitCost: 35, supplierName: 'Pembekal Induk' },
    ],
    vendors: [],
    expiries: [
      { id: 'exp-1', customerName: 'Lesen Induk Syarikat & SST', phone: 'Pejabat Admin', referenceCode: 'SSM-HQ-01', expiryType: 'Lesen Perniagaan Tahunan', expiryDate: isoDaysFromToday(28), estimatedValue: 600, notes: 'Diselaraskan oleh pejabat pengurusan bersama ejen AI.' },
    ],
    sales: [],
    expenses: [
      { id: 'exp-hq-1', date: isoDaysFromToday(-2), title: 'Langganan Awan & Bil Pejabat Utama', category: 'Utilities', amount: 390, entitySlot: 'entityA', approvedBy: 'Owner' },
    ],
    staff: [
      { id: 'stf-1', name: 'Nurul Pengurus Admin', role: 'Pegawai Pengurusan & Kewangan (Manusia)', department: 'Management Office', baseSalary: 3500, allowance: 500, shiftLabel: 'Isnin-Jumaat (9am - 6pm)', clockedIn: true, lastClockAt: nowIso, annualLeaveBalance: 14, mcBalance: 10, kpiScore: 95 },
      { id: 'stf-2', name: 'Syafiq Eksekutif Operasi', role: 'Penyelaras Bisnes & HR (Manusia)', department: 'Management Office', baseSalary: 2800, allowance: 350, shiftLabel: 'Isnin-Jumaat (9am - 6pm)', clockedIn: true, lastClockAt: nowIso, annualLeaveBalance: 12, mcBalance: 10, kpiScore: 92 },
    ],
    tasks: [
      {
        id: 'tsk-hq-1',
        deadline: isoDaysFromToday(2),
        title: 'Semak & sahkan jadual gaji staf pengurusan + bisnes bawahan',
        source: 'AI Autopilot',
        department: 'Management Office',
        priority: 'transfer-due',
        amountRm: 6300,
        recipientLabel: 'Pasukan Pejabat Utama & Unit',
        aiDraftNote: 'Semua bil dan bayaran cawangan disemak admin sebelum bos klik Lulus & Transfer.',
        status: 'Menunggu Kelulusan',
        createdAt: nowIso,
      },
      {
        id: 'tsk-hq-2',
        deadline: isoDaysFromToday(3),
        title: 'Tetapkan akses modul (A–G) untuk setiap cawangan & divisyen',
        source: 'SISTEM',
        department: 'Admin',
        priority: 'approval-required',
        amountRm: 0,
        recipientLabel: 'Bos / Pengurusan Utama',
        aiDraftNote: 'Gunakan tab Utama (Semua Bisnes) untuk melaras apa yang setiap bisnes dan divisyen boleh lihat.',
        status: 'Menunggu Kelulusan',
        createdAt: nowIso,
      },
    ],
    cashCloses: [],
    taxRatePct: 0,
    documents: [],
    jobs: [],
    customers: [],
    campaigns: [],
    supplierBills: [],
    auditLogs: [
      {
        id: 'aud-hq-1',
        at: nowIso,
        actor: 'SISTEM',
        action: 'Pejabat Pengurusan Dimulakan',
        detail: 'Struktur neutral Ibu Pejabat, Syarikat Bawahan & Divisyen sedia digunakan untuk semua industri.',
      },
    ],
    updatedAt: nowIso,
  };
}

export function createBlueprintState(id: IndustryBlueprintId): BusinessOSState {
  const base = createRawBlueprintState(id);
  return {
    ...base,
    commissionEnabled: base.commissionEnabled ?? false,
    staffDiscountPct: base.staffDiscountPct ?? 10,
    fridayBreak: base.fridayBreak ? { ...DEFAULT_FRIDAY_BREAK, ...base.fridayBreak } : { ...DEFAULT_FRIDAY_BREAK },
    whatsappBusinessPhone: base.whatsappBusinessPhone ?? DEFAULT_PUBLIC_SITE.whatsappPhone,
    publicSite: base.publicSite ? { ...DEFAULT_PUBLIC_SITE, ...base.publicSite } : { ...DEFAULT_PUBLIC_SITE, siteName: base.businessName },
    medicalClaims: base.medicalClaims || [],
    pettyCashVouchers: base.pettyCashVouchers || [],
    washKeys: base.washKeys || [],
    inspections: base.inspections || [],
    partFitments: base.partFitments || DEFAULT_PART_FITMENTS,
    unitCodePrefix: base.unitCodePrefix || deriveUnitCodePrefix(base.businessName, base.industryId),
    taskSequenceCounter: base.taskSequenceCounter ?? (base.tasks?.length || 0),
    requireGeoPhotoAttendance: base.requireGeoPhotoAttendance ?? false,
    moneyAccounts: base.moneyAccounts && base.moneyAccounts.length > 0 ? base.moneyAccounts : DEFAULT_MONEY_ACCOUNTS,
    pocketLedger: base.pocketLedger || [],
    teamInboxThreads: base.teamInboxThreads || [],
    automationRules: base.automationRules && base.automationRules.length > 0 ? base.automationRules : DEFAULT_AUTOMATION_RULES,
    webhookConfig: base.webhookConfig || { ...DEFAULT_WEBHOOK_CONFIG },
    staff: enrichStaffDefaults(base.staff),
  };
}

export const DEFAULT_AUTOMATION_RULES: OpsAutomationRule[] = [
  {
    id: 'auto-rule-inbound',
    name: 'Mesej Baru → Auto-Agih Staf & Sync CRM',
    enabled: true,
    trigger: 'inbound_message',
    autoAssignDept: 'Sales / Kaunter',
    autoUpdateCrmStage: 'New Lead',
    autoGenerateQuote: false,
    autoNotifyTeamChat: true,
    dispatchWebhook: true,
  },
  {
    id: 'auto-rule-call-quote',
    name: 'Tamat Panggilan / Minta Harga → Kemaskini CRM & Jana Sebut Harga',
    enabled: true,
    trigger: 'call_ended',
    autoAssignDept: 'Service / Teknikal',
    autoUpdateCrmStage: 'Quote Sent',
    autoGenerateQuote: true,
    autoNotifyTeamChat: true,
    dispatchWebhook: true,
  },
  {
    id: 'auto-rule-quote-req',
    name: 'Status Sebut Harga → Hantar Slip PDF & Maklum Pasukan',
    enabled: true,
    trigger: 'quote_requested',
    autoAssignDept: 'Billing',
    autoUpdateCrmStage: 'Quote Requested',
    autoGenerateQuote: true,
    autoNotifyTeamChat: true,
    dispatchWebhook: true,
  },
];

export const DEFAULT_WEBHOOK_CONFIG: OpsWebhookIntegrationConfig = {
  sharedNumberLabel: 'Nombor Utama Pasukan',
  webhookSecret: '',
  n8nWebhookUrl: '',
  crmWebhookUrl: '',
  crmProviderLabel: 'Zoho CRM / API Webhook',
  autoSyncCrm: true,
  autoAssignRoundRobin: true,
  whatsappCloudPhoneId: '',
};

export const DEFAULT_PART_FITMENTS = [
  {
    id: 'fit-myvi-15',
    modelName: 'Perodua Myvi G3 / Alza 1.5 (2NR-VE)',
    engineCode: '2NR-VE Dual VVT-i',
    engineOilGrade: '0W-20 / 5W-30 Fully Synthetic',
    oilCapacityL: '3.5L',
    oilFilterCode: '15601-BZ010 / PF-101',
    airFilterCode: '17801-BZ140',
    sparkPlugCode: 'SC16HR11 (Iridium)',
    batterySize: 'M42 EFB / NS40ZL',
    keywords: ['myvi', 'alza', '2nr', 'perodua', '1.5'],
    compatibleSkus: ['15601-BZ010', 'PF-101', '17801-BZ140', '0W-20', '5W-30', 'M42'],
  },
  {
    id: 'fit-axia-bezza',
    modelName: 'Perodua Axia / Bezza 1.0 (1KR-VE)',
    engineCode: '1KR-VE 3-Silinder',
    engineOilGrade: '0W-20 Fully Synthetic',
    oilCapacityL: '3.0L',
    oilFilterCode: '15601-BZ030 / PF-102',
    airFilterCode: '17801-BZ100',
    sparkPlugCode: 'XU22HDR9',
    batterySize: 'M42 / NS40ZL',
    keywords: ['axia', 'bezza', '1kr', '1.0', 'perodua'],
    compatibleSkus: ['15601-BZ030', 'PF-102', '17801-BZ100', '0W-20', 'NS40ZL'],
  },
  {
    id: 'fit-saga-blm',
    modelName: 'Proton Saga VVT / Persona / Iriz 1.3–1.6',
    engineCode: 'CamPro VVT',
    engineOilGrade: '5W-30 / 10W-40 Semi/Full',
    oilCapacityL: '4.0L',
    oilFilterCode: 'PW811577 / PF-201',
    airFilterCode: 'PW812606',
    sparkPlugCode: 'BKR6EGP / ZFR6F-11',
    batterySize: 'NS60L / DIN55L',
    keywords: ['saga', 'persona', 'iriz', 'proton', 'campro', 'blm', 'flx'],
    compatibleSkus: ['PW811577', 'PF-201', 'PW812606', '5W-30', '10W-40', 'NS60L'],
  },
  {
    id: 'fit-x50-x70',
    modelName: 'Proton X50 / X70 (Turbo)',
    engineCode: '1.5 TGDi / 1.8 TDGi',
    engineOilGrade: '0W-20 / 5W-30 API SP (Wajib Turbo)',
    oilCapacityL: '4.5L–5.6L',
    oilFilterCode: '8889187185 / PF-205',
    airFilterCode: '8888557941',
    sparkPlugCode: 'ILKAR7J7G (Iridium)',
    batterySize: 'DIN55L / DIN65 AGM',
    keywords: ['x50', 'x70', 'tgdi', 'turbo', 'proton'],
    compatibleSkus: ['8889187185', 'PF-205', '8888557941', '0W-20', '5W-30', 'DIN65'],
  },
  {
    id: 'fit-city-vios',
    modelName: 'Honda City / Jazz / Toyota Vios 1.5',
    engineCode: 'L15Z / 2NR-FE',
    engineOilGrade: '0W-20 / 5W-30 Synthetic',
    oilCapacityL: '3.7L–4.0L',
    oilFilterCode: '15400-RAF-T01 / 90915-YZZE1',
    airFilterCode: '17220-55A-Z01',
    sparkPlugCode: 'IZFR6K11S / SC20HR11',
    batterySize: 'NS40ZL / NS60L',
    keywords: ['honda', 'city', 'jazz', 'toyota', 'vios', 'yaris'],
    compatibleSkus: ['15400-RAF-T01', '90915-YZZE1', '17220-55A-Z01', '0W-20', 'NS40ZL'],
  },
];

export const DEFAULT_FRIDAY_BREAK = {
  enabled: true,
  startTime: '12:45',
  endTime: '14:45',
  blockCashierCheckout: true,
  fridayAfternoonShiftStart: '13:00',
  operatingHoursLabel: '10:00 - 22:00 (Jumaat Rehat 12:45 - 14:45 · ~82 jam/minggu)',
  weeklyHoursEstimate: 82,
};

export const DEFAULT_PUBLIC_SITE = {
  enabled: true,
  siteName: 'Pusat Servis, Cuci Kereta & Roadtax Sungai Bertih',
  tagline: 'Tempahan cuci kereta, bengkel 45-titik pemeriksaan, pembaharuan roadtax/Puspakom & rak snek Teega.',
  locationLabel: 'Sungai Bertih, Klang, Selangor',
  whatsappPhone: '60123456789',
  telegramHandle: '',
  operatingHoursText: 'Setiap hari 10:00 pagi – 10:00 malam (Jumaat rehat solat Jumaat 12:45 – 14:45)',
  carwashSpotlight: 'Snow Wash + Vacuum · Gambar 4 sisi sebelum mula kerja · Siap hantar kunci dalam bakul kaunter · Kad setia cuci percuma.',
  workshopSpotlight: 'Pemeriksaan Foreman 45-Titik · Sedia semakan Puspakom 21-Titik · Padanan minyak enjin & alat ganti ikut model tepat.',
  teegaSpotlight: 'Snek Teega House of Snack (Harga Semenanjung RM & Sabah/Sarawak RM SS) · Pertanyaan ejen & konsainan.',
};

/**
 * Starter multi-tier group layout:
 * - default: Neutral Group HQ & Management Office (Boss + Human Admin + AI)
 * - sub-auto: Automotive Subsidiary (parent: default)
 *   - div-auto-car: Automotive -> Kereta (A, B, C, D, F)
 *   - div-auto-moto: Automotive -> Motor (A, B, D, F)
 *   - div-auto-wash: Automotive -> Carwash (A, B, C, E)
 * - sub-health: Healthcare Subsidiary (A, B, C, D, F, G)
 * - sub-agro: Agriculture Subsidiary (A, B, D, F)
 * - sub-warehouse: Warehouse Subsidiary (A, B, C, D, G)
 */
export function createStarterGroupOrganization(): Record<string, BusinessOSState> {
  const hq = createBlueprintState('neutral-hq');
  const auto = createBlueprintState('automotive-car');
  auto.businessName = 'Kumpulan Automotif';
  auto.industrySubtitle = 'Kereta · Motor · Carwash & Detailing';
  auto.tier = 'subsidiary';
  auto.parentWorkspaceId = 'default';
  auto.allowedModules = ['A', 'B', 'C', 'D', 'F', 'G'];

  const autoCar = createBlueprintState('automotive-car');
  autoCar.tier = 'division';
  autoCar.parentWorkspaceId = 'sub-auto';
  autoCar.allowedModules = ['A', 'B', 'C', 'D', 'F'];

  const autoMoto = createBlueprintState('automotive-moto');
  autoMoto.tier = 'division';
  autoMoto.parentWorkspaceId = 'sub-auto';
  autoMoto.allowedModules = ['A', 'B', 'D', 'F'];

  const autoWash = createBlueprintState('carwash-roadtax-cafe');
  autoWash.businessName = 'One-Stop Carwash, Roadtax & Kafe';
  autoWash.tier = 'division';
  autoWash.parentWorkspaceId = 'sub-auto';
  autoWash.allowedModules = ALL_MODULE_CODES;

  const health = createBlueprintState('clinic-wellness');
  health.tier = 'subsidiary';
  health.parentWorkspaceId = 'default';
  health.allowedModules = ['A', 'B', 'C', 'D', 'F', 'G'];

  const agro = createBlueprintState('agriculture-agro');
  agro.tier = 'subsidiary';
  agro.parentWorkspaceId = 'default';
  agro.allowedModules = ['A', 'B', 'D', 'F'];

  const warehouse = createBlueprintState('warehouse-logistics');
  warehouse.tier = 'subsidiary';
  warehouse.parentWorkspaceId = 'default';
  warehouse.allowedModules = ['A', 'B', 'C', 'D', 'G'];

  return {
    default: hq,
    'sub-auto': auto,
    'div-auto-car': autoCar,
    'div-auto-moto': autoMoto,
    'div-auto-wash': autoWash,
    'sub-health': health,
    'sub-agro': agro,
    'sub-warehouse': warehouse,
  };
}

export function normalizeBusinessOS(raw: Partial<BusinessOSState> | null | undefined): BusinessOSState {
  const fallback = createBlueprintState(raw?.industryId || 'neutral-hq');
  if (!raw || typeof raw.businessName !== 'string') {
    return {
      ...fallback,
      kioskPunchCode: fallback.kioskPunchCode || '4821',
      commissionEnabled: fallback.commissionEnabled ?? false,
      staffDiscountPct: fallback.staffDiscountPct ?? 10,
      fridayBreak: fallback.fridayBreak || DEFAULT_FRIDAY_BREAK,
      publicSite: fallback.publicSite || { ...DEFAULT_PUBLIC_SITE, siteName: fallback.businessName },
      staff: enrichStaffDefaults(fallback.staff),
      complianceItems: buildStarterComplianceItems(fallback.industryId),
      attendanceLogs: fallback.attendanceLogs || [],
      leaveRequests: fallback.leaveRequests || [],
      medicalClaims: fallback.medicalClaims || [],
      pettyCashVouchers: fallback.pettyCashVouchers || [],
      washKeys: fallback.washKeys || [],
      inspections: fallback.inspections || [],
      partFitments: DEFAULT_PART_FITMENTS,
      letters: fallback.letters || [],
      workChat: buildStarterWorkChat(fallback.businessName),
    };
  }
  const rawModules = Array.isArray(raw.allowedModules)
    ? raw.allowedModules.filter((m): m is OpsModuleCode => ALL_MODULE_CODES.includes(m))
    : [];

  const resolvedIndustry = raw.industryId || fallback.industryId;
  const nowMs = Date.now();
  const safeWashKeys = Array.isArray(raw.washKeys)
    ? raw.washKeys.map((wk) => ({
        ...wk,
        photos: Array.isArray(wk.photos)
          ? wk.photos.filter((p) => {
              const exp = Date.parse(p.expiresAt);
              return Number.isNaN(exp) || exp > nowMs;
            })
          : [],
      }))
    : [];

  return {
    ...fallback,
    ...raw,
    tier: raw.tier === 'hq' || raw.tier === 'subsidiary' || raw.tier === 'division' ? raw.tier : fallback.tier || 'subsidiary',
    parentWorkspaceId: typeof raw.parentWorkspaceId === 'string' ? raw.parentWorkspaceId : fallback.parentWorkspaceId,
    allowedModules: rawModules.length > 0 ? rawModules : fallback.allowedModules || ALL_MODULE_CODES,
    allowPayrollInHr: typeof raw.allowPayrollInHr === 'boolean' ? raw.allowPayrollInHr : fallback.allowPayrollInHr ?? true,
    kioskPunchCode: raw.kioskPunchCode || fallback.kioskPunchCode || '4821',
    commissionEnabled: typeof raw.commissionEnabled === 'boolean' ? raw.commissionEnabled : fallback.commissionEnabled ?? false,
    staffDiscountPct: typeof raw.staffDiscountPct === 'number' ? raw.staffDiscountPct : fallback.staffDiscountPct ?? 10,
    fridayBreak: raw.fridayBreak ? { ...DEFAULT_FRIDAY_BREAK, ...raw.fridayBreak } : fallback.fridayBreak || DEFAULT_FRIDAY_BREAK,
    publicSite: raw.publicSite
      ? { ...DEFAULT_PUBLIC_SITE, ...raw.publicSite }
      : fallback.publicSite || { ...DEFAULT_PUBLIC_SITE, siteName: raw.businessName || fallback.businessName },
    whatsappBusinessPhone: typeof raw.whatsappBusinessPhone === 'string' ? raw.whatsappBusinessPhone : DEFAULT_PUBLIC_SITE.whatsappPhone,
    catalog: Array.isArray(raw.catalog) ? raw.catalog : fallback.catalog,
    stock: Array.isArray(raw.stock) ? raw.stock : fallback.stock,
    vendors: Array.isArray(raw.vendors) ? raw.vendors : fallback.vendors,
    expiries: Array.isArray(raw.expiries) ? raw.expiries : fallback.expiries,
    sales: Array.isArray(raw.sales) ? raw.sales : fallback.sales,
    expenses: Array.isArray(raw.expenses) ? raw.expenses : fallback.expenses,
    staff: enrichStaffDefaults(Array.isArray(raw.staff) ? raw.staff : fallback.staff),
    tasks: Array.isArray(raw.tasks) ? raw.tasks : fallback.tasks,
    cashCloses: Array.isArray(raw.cashCloses) ? raw.cashCloses : fallback.cashCloses,
    documents: Array.isArray(raw.documents) ? raw.documents : fallback.documents,
    jobs: Array.isArray(raw.jobs) ? raw.jobs : fallback.jobs,
    customers: Array.isArray(raw.customers) ? raw.customers : fallback.customers,
    campaigns: Array.isArray(raw.campaigns) ? raw.campaigns : fallback.campaigns,
    supplierBills: Array.isArray(raw.supplierBills) ? raw.supplierBills : fallback.supplierBills,
    auditLogs: Array.isArray(raw.auditLogs) ? raw.auditLogs : fallback.auditLogs,
    attendanceLogs: Array.isArray(raw.attendanceLogs) ? raw.attendanceLogs : [],
    leaveRequests: Array.isArray(raw.leaveRequests) ? raw.leaveRequests : [],
    medicalClaims: Array.isArray(raw.medicalClaims) ? raw.medicalClaims : [],
    pettyCashVouchers: Array.isArray(raw.pettyCashVouchers) ? raw.pettyCashVouchers : [],
    washKeys: safeWashKeys,
    inspections: Array.isArray(raw.inspections) ? raw.inspections : [],
    partFitments: Array.isArray(raw.partFitments) && raw.partFitments.length > 0 ? raw.partFitments : DEFAULT_PART_FITMENTS,
    letters: Array.isArray(raw.letters) ? raw.letters : [],
    workChatGroups: Array.isArray(raw.workChatGroups) ? raw.workChatGroups.slice(0, 50) : [],
    workChat:
      Array.isArray(raw.workChat) && raw.workChat.length > 0
        ? raw.workChat.slice(0, 120)
        : buildStarterWorkChat(raw.businessName || fallback.businessName),
    complianceItems: (() => {
      const existing = Array.isArray(raw.complianceItems) ? raw.complianceItems : [];
      if (existing.length === 0) return buildStarterComplianceItems(resolvedIndustry);
      const hasBuildSec = existing.some((i) => i.standard === 'App Build & PDPA Security');
      if (hasBuildSec) return existing;
      const appDefaults = buildStarterComplianceItems(resolvedIndustry).filter(
        (i) => i.standard === 'App Build & PDPA Security'
      );
      return [...existing, ...appDefaults];
    })(),
    taxRatePct: typeof raw.taxRatePct === 'number' ? raw.taxRatePct : 0,
    unitCodePrefix:
      typeof raw.unitCodePrefix === 'string' && raw.unitCodePrefix.trim()
        ? raw.unitCodePrefix.trim().toUpperCase()
        : deriveUnitCodePrefix(raw.businessName || fallback.businessName, resolvedIndustry),
    taskSequenceCounter:
      typeof raw.taskSequenceCounter === 'number'
        ? raw.taskSequenceCounter
        : Array.isArray(raw.tasks)
        ? raw.tasks.length
        : fallback.tasks.length,
    requireGeoPhotoAttendance:
      typeof raw.requireGeoPhotoAttendance === 'boolean' ? raw.requireGeoPhotoAttendance : false,
    moneyAccounts:
      Array.isArray(raw.moneyAccounts) && raw.moneyAccounts.length > 0
        ? raw.moneyAccounts
        : DEFAULT_MONEY_ACCOUNTS,
    pocketLedger: Array.isArray(raw.pocketLedger) ? raw.pocketLedger : [],
    teamInboxThreads: Array.isArray(raw.teamInboxThreads) ? raw.teamInboxThreads.slice(0, 80) : [],
    automationRules:
      Array.isArray(raw.automationRules) && raw.automationRules.length > 0
        ? raw.automationRules
        : DEFAULT_AUTOMATION_RULES,
    webhookConfig: raw.webhookConfig
      ? { ...DEFAULT_WEBHOOK_CONFIG, ...raw.webhookConfig }
      : { ...DEFAULT_WEBHOOK_CONFIG },
    stockReorders: Array.isArray(raw.stockReorders) ? raw.stockReorders.slice(0, 100) : [],
    vehicleProfiles: Array.isArray(raw.vehicleProfiles) ? raw.vehicleProfiles.slice(0, 120) : [],
    onlineBiz: raw.onlineBiz,
  };
}
