import { AppLanguage } from '../types/agency';

export interface NavLabels {
  ops: string;
  directory: string;
  rooms: string;
  admin: string;
  inbox: string;
  studio: string;
  squads: string;
  saved: string;
  newAgent: string;
  localModeLink: string;
  cloudSyncActive: string;
  syncing: string;
  light: string;
  dark: string;
}

export const NAV_COPY: Record<AppLanguage, NavLabels> = {
  ms: {
    ops: 'Sistem',
    directory: 'Ejen AI',
    rooms: 'Bilik',
    admin: 'Pejabat',
    inbox: 'Mesej',
    studio: 'Studio',
    squads: 'Skuad',
    saved: 'Disimpan',
    newAgent: 'Ejen Baru',
    localModeLink: 'Mod Tempatan · Log masuk Google untuk segerak & buka Mesej',
    cloudSyncActive: 'Segerak awan aktif',
    syncing: 'Menyegerak...',
    light: 'Cerah',
    dark: 'Gelap',
  },
  en: {
    ops: 'System',
    directory: 'Agents',
    rooms: 'Rooms',
    admin: 'Workspace',
    inbox: 'Inbox',
    studio: 'Studio',
    squads: 'Squads',
    saved: 'Saved',
    newAgent: 'New Agent',
    localModeLink: 'Local Mode · Sign in with Google to sync & unlock Inbox',
    cloudSyncActive: 'Cloud sync active',
    syncing: 'Syncing...',
    light: 'Light',
    dark: 'Dark',
  },
};

export interface OpsLabels {
  headerKicker: string;
  ownerUnlocked: string;
  staffLocked: string;
  switchIndustryBtn: string;
  lockAdminBtn: string;
  unlockAdminBtn: string;
  industryPanelTitle: string;
  industryPanelDesc: string;
  close: string;
  customIndustryLabel: string;
  customIndustryPlaceholder: string;
  generatingIndustry: string;
  generateIndustryBtn: string;
  kpiTodaySales: string;
  kpiTodayJobs: string;
  kpiTotalRecords: string;
  kpiExpiring: string;
  kpiLowStock: string;
  kpiOutOfStockItems: (n: number) => string;
  kpiPendingApprovals: string;
  kpiEstimated: string;
  tabApprovals: (n: number) => string;
  tabPos: string;
  tabJobs: string;
  tabOps: string;
  tabMarketing: string;
  tabHr: string;
  tabFinance: string;
  tabFinanceLocked: string;
  autopilotTitle: string;
  autopilotDesc: string;
  autopilotScanning: string;
  autopilotScanBtn: string;
  autopilotPlaceholder: string;
  executiveBrief: string;
  updatedLabel: string;
  tasksTitle: (n: number) => string;
  tasksDesc: string;
  emptyTasks: string;
  copyNote: string;
  sending: string;
  approveTransfer: string;
  approveDone: string;
  addTaskPlaceholder: string;
  recipientPlaceholder: string;
  amountPlaceholder: (c: string) => string;
  prioApproval: string;
  prioTransfer: string;
  prioRestock: string;
  prioRoutine: string;
  posTitle: string;
  posSubtitle: string;
  addCatalogPlaceholder: string;
  pricePlaceholder: (c: string) => string;
  addCatalogBtn: string;
  currentBill: (n: number) => string;
  emptyBill: string;
  customerName: string;
  phoneNumber: string;
  payCash: string;
  payQr: string;
  payTransfer: string;
  payCard: string;
  totalBill: string;
  confirmReceiptBtn: string;
  receiptTitle: string;
  printBtn: string;
  closeCounterTitle: string;
  systemCashToday: string;
  drawerCashPlaceholder: (c: string) => string;
  shiftNotePlaceholder: string;
  saveCloseCounterBtn: string;
  searchRecordTitle: string;
  searchRecordPlaceholder: string;
  noMatchingSales: string;
  stockTitle: string;
  stockSubtitle: string;
  colItemSupplier: string;
  colBalance: string;
  colMin: string;
  colAction: string;
  newStockName: string;
  supplierPlaceholder: string;
  addStockBtn: string;
  vendorTitle: string;
  vendorUnpaid: string;
  vendorComm: string;
  vendorNetPay: string;
  vendorExpiry: string;
  sendTransferToOwner: string;
  vendorNamePlaceholder: string;
  vendorProductPlaceholder: string;
  commissionPctPlaceholder: string;
  addVendorBtn: string;
  expiryTitle: string;
  whatsappDraftFor: (name: string) => string;
  copyMsgBtn: string;
  expiryDateLabel: string;
  estValueLabel: string;
  aiDraftWhatsappBtn: string;
  draftingBtn: string;
  addExpiryBtn: string;
  hrTitle: string;
  clockOutBtn: string;
  clockInBtn: string;
  addStaffName: string;
  addStaffRole: string;
  baseSalaryPlaceholder: string;
  allowancePlaceholder: string;
  addStaffBtn: string;
  hrLockedNotice: string;
  calcTitle: string;
  simGrossLabel: (c: string) => string;
  epfEmp: string;
  epfEr: string;
  socsoBoth: string;
  eisBoth: string;
  netSalaryLabel: string;
  totalStatutoryLabel: string;
  queuePayrollBtn: string;
  payslipTitle: string;
  grossAllowanceLabel: string;
  deductionsLabel: string;
  netPayUpper: string;
  employerContribNote: string;
  noStaffYet: string;
  adminLockedTitle: string;
  adminLockedDesc: string;
  enterPinPlaceholder: string;
  unlockBtn: string;
  financeTitle: string;
  exportCsvBtn: string;
  expenseItemPlaceholder: string;
  addExpenseBtn: string;
  settingsTitle: string;
  businessNameLabel: string;
  entityALabelInput: string;
  entityBLabelInput: string;
  pinLabel: string;
  savePinBtn: string;
}

export const OPS_COPY: Record<AppLanguage, OpsLabels> = {
  ms: {
    headerKicker: 'Sistem Operasi Perniagaan',
    ownerUnlocked: 'Mod Owner / Admin Dibuka',
    staffLocked: 'Mod Harian Staf (Admin Dikunci)',
    switchIndustryBtn: 'Tukar Industri / AI Setup',
    lockAdminBtn: 'Kunci Tab Admin',
    unlockAdminBtn: 'Buka Kunci Admin',
    industryPanelTitle: 'Sesuaikan Sistem untuk Semua Jenis Industri',
    industryPanelDesc:
      'Pilih templat siap sedia atau taip jenis perniagaan anda dan biarkan AI membina katalog POS, stok, pembekal & senarai semak khas.',
    close: 'Tutup',
    customIndustryLabel:
      'Atau Bina Blueprint Industri Custom dengan AI (contoh: "Kedai Jahit & Butik Pengantin", "Logistik & Kurier", "Agensi Hartanah")',
    customIndustryPlaceholder: 'Nyatakan jenis perniagaan, servis & produk anda...',
    generatingIndustry: 'Menjana Sistem...',
    generateIndustryBtn: 'Jana Sistem AI',
    kpiTodaySales: 'Kutipan Hari Ini',
    kpiTodayJobs: 'Rekod / Servis Hari Ini',
    kpiTotalRecords: 'Jumlah rekod',
    kpiExpiring: 'Akan Luput (≤30 Hari)',
    kpiLowStock: 'Stok Rendah',
    kpiOutOfStockItems: (n) => `Daripada ${n} item bekalan`,
    kpiPendingApprovals: 'Perlu Kelulusan / Transfer',
    kpiEstimated: 'Anggaran',
    tabApprovals: (n) => `Kelulusan Owner (${n})`,
    tabPos: 'Jualan POS & Invois',
    tabJobs: 'Tempahan · Kerja · CRM',
    tabOps: 'Stok · Vendor · Luput',
    tabMarketing: 'Media & Sosial',
    tabHr: 'Staf · Syif · Gaji',
    tabFinance: 'Admin · P&L · Tetapan',
    tabFinanceLocked: 'Admin (Dikunci)',
    autopilotTitle: 'AI Autopilot — Sistem Buat Kerja, Owner Lulus & Transfer',
    autopilotDesc:
      'AI menyemak jualan, stok rendah, tarikh luput, konsainan vendor, dan gaji staf secara automatik supaya anda hanya fokus pada kelulusan dan pindahan bank.',
    autopilotScanning: 'AI Sedang Menganalisis...',
    autopilotScanBtn: 'Imbas Operasi & Sediakan Kelulusan',
    autopilotPlaceholder:
      "Arahan khas kepada AI (pilihan, cth: 'Utamakan bayaran pembekal minggu ini & semak stok kritikal')",
    executiveBrief: 'Ringkasan Eksekutif Owner',
    updatedLabel: 'Dikemas kini',
    tasksTitle: (n) => `Tugasan, Kelulusan & Peringatan Transfer (${n})`,
    tasksDesc:
      'Ditambah automatik oleh sistem (gaji, KWSP/PERKESO/EIS, vendor, stok rendah, tarikh luput) dan penyelia.',
    emptyTasks: 'Tiada tugasan atau kelulusan tertunda. Semua operasi terkawal.',
    copyNote: 'Salin Nota',
    sending: 'Menghantar...',
    approveTransfer: 'Lulus & Transfer',
    approveDone: 'Lulus & Siap',
    addTaskPlaceholder: 'Tambah tugasan / kelulusan baru...',
    recipientPlaceholder: 'Penerima / pembekal',
    amountPlaceholder: (c) => `Jumlah (${c})`,
    prioApproval: 'Perlu Kelulusan',
    prioTransfer: 'Perlu Transfer',
    prioRestock: 'Order Stok',
    prioRoutine: 'Tugasan Biasa',
    posTitle: 'Jualan Baru (Bil POS Multi-Item)',
    posSubtitle: 'Stok & hasil vendor dikira automatik',
    addCatalogPlaceholder: 'Tambah servis/produk...',
    pricePlaceholder: (c) => `Harga (${c})`,
    addCatalogBtn: '+ Katalog',
    currentBill: (n) => `Bil Semasa (${n} item)`,
    emptyBill: 'Ketik mana-mana servis atau produk di atas untuk mula membina bil pelanggan.',
    customerName: 'Nama Pelanggan',
    phoneNumber: 'No. Telefon',
    payCash: 'Tunai (Cash)',
    payQr: 'QR / DuitNow',
    payTransfer: 'Bank Transfer',
    payCard: 'Kad Debit / Kredit',
    totalBill: 'Jumlah Bil',
    confirmReceiptBtn: 'Sahkan & Keluarkan Resit',
    receiptTitle: 'Resit A4 / Penyata Gabungan',
    printBtn: 'Cetak',
    closeCounterTitle: 'Tutup Kaunter (Kira Tunai Laci)',
    systemCashToday: 'Tunai Sistem Hari Ini',
    drawerCashPlaceholder: (c) => `Tunai laci (${c})`,
    shiftNotePlaceholder: 'Catatan syif / laci',
    saveCloseCounterBtn: 'Simpan Tutup Kaunter Hari Ini',
    searchRecordTitle: 'Cari Rekod',
    searchRecordPlaceholder: 'Cari nama, telefon, no. plat atau no. resit...',
    noMatchingSales: 'Tiada rekod jualan sepadan.',
    stockTitle: 'Stok Bekalan & Paras Minimum',
    stockSubtitle: 'Sistem akan tambah tugasan Order automatik apabila baki menyentuh paras minimum.',
    colItemSupplier: 'Item & Pembekal',
    colBalance: 'Baki',
    colMin: 'Min',
    colAction: 'Tindakan',
    newStockName: 'Nama stok baru',
    supplierPlaceholder: 'Pembekal',
    addStockBtn: '+ Stok',
    vendorTitle: 'Vendor Konsainan & Penyata Bayaran',
    vendorUnpaid: 'Jualan belum bayar',
    vendorComm: 'Komisen',
    vendorNetPay: 'Bersih bayar',
    vendorExpiry: 'Tamat',
    sendTransferToOwner: 'Hantar Transfer ke Owner',
    vendorNamePlaceholder: 'Nama Vendor',
    vendorProductPlaceholder: 'Produk konsainan',
    commissionPctPlaceholder: 'Komisen %',
    addVendorBtn: '+ Vendor',
    expiryTitle: 'Senarai Luput & Susulan Automatik',
    whatsappDraftFor: (name) => `Draf WhatsApp untuk ${name}`,
    copyMsgBtn: 'Salin Mesej',
    expiryDateLabel: 'Tarikh luput',
    estValueLabel: 'Anggaran',
    aiDraftWhatsappBtn: 'AI Draf WhatsApp',
    draftingBtn: 'Menulis...',
    addExpiryBtn: '+ Luput',
    hrTitle: 'Kehadiran Harian, Jadual Syif, Cuti/MC & KPI Staf',
    clockOutBtn: 'Sedang Bertugas (Clock Out)',
    clockInBtn: 'Clock In Masuk',
    addStaffName: 'Nama staf baru',
    addStaffRole: 'Jawatan',
    baseSalaryPlaceholder: 'Gaji asas',
    allowancePlaceholder: 'Elaun',
    addStaffBtn: '+ Staf',
    hrLockedNotice:
      'Bahagian Gaji, Slip Gaji & Caruman KWSP/PERKESO/EIS dikunci untuk Admin sahaja. Buka kunci melalui tab Admin atau butang di atas.',
    calcTitle: 'Kalkulator Gaji & Hantar Transfer Owner',
    simGrossLabel: (c) => `Simulasi Gaji Kasar (${c})`,
    epfEmp: 'KWSP Pekerja (11%)',
    epfEr: 'KWSP Majikan (13%/12%)',
    socsoBoth: 'PERKESO Pekerja / Majikan',
    eisBoth: 'EIS Pekerja / Majikan',
    netSalaryLabel: 'Gaji Bersih Pekerja',
    totalStatutoryLabel: 'Jumlah Caruman Badan Berkanun',
    queuePayrollBtn: 'Hantar Kelulusan Gaji & KWSP',
    payslipTitle: 'Slip Gaji Staf',
    grossAllowanceLabel: 'Gaji Asas + Elaun',
    deductionsLabel: 'Tolakan (KWSP + PERKESO + EIS)',
    netPayUpper: 'GAJI BERSIH',
    employerContribNote: 'Caruman Majikan',
    noStaffYet: 'Tiada rekod staf lagi.',
    adminLockedTitle: 'Admin Sahaja (Dikunci)',
    adminLockedDesc:
      'Masukkan PIN Admin untuk membuka Laporan Bulanan, Rekod Belanja, Syarikat A/B dan Tetapan.',
    enterPinPlaceholder: 'Masukkan PIN Admin',
    unlockBtn: 'Buka',
    financeTitle: 'Belanja & Asingkan Kutipan',
    exportCsvBtn: 'Eksport CSV',
    expenseItemPlaceholder: 'Perkara belanja',
    addExpenseBtn: '+ Belanja',
    settingsTitle: 'Tetapan Perniagaan & Kunci Tab Admin',
    businessNameLabel: 'Nama Perniagaan',
    entityALabelInput: 'Label Syarikat A',
    entityBLabelInput: 'Label Syarikat B',
    pinLabel: 'PIN Kunci Tab Admin (kosongkan jika tiada kunci)',
    savePinBtn: 'Simpan PIN',
  },
  en: {
    headerKicker: 'Business Operations OS',
    ownerUnlocked: 'Owner / Admin Unlocked',
    staffLocked: 'Staff Daily Mode (Admin Locked)',
    switchIndustryBtn: 'Switch Industry / AI Setup',
    lockAdminBtn: 'Lock Admin Tabs',
    unlockAdminBtn: 'Unlock Admin',
    industryPanelTitle: 'Adapt System for Any Business Industry',
    industryPanelDesc:
      'Pick a ready-made blueprint or describe your business and let AI configure your POS catalog, stock, suppliers & checklists.',
    close: 'Close',
    customIndustryLabel:
      'Or Generate a Custom Industry Blueprint with AI (e.g., "Bridal Boutique", "Logistics & Courier", "Real Estate Agency")',
    customIndustryPlaceholder: 'Describe your business industry, services & products...',
    generatingIndustry: 'Generating System...',
    generateIndustryBtn: 'Generate AI System',
    kpiTodaySales: "Today's Collection",
    kpiTodayJobs: 'Jobs / Sales Today',
    kpiTotalRecords: 'Total records',
    kpiExpiring: 'Expiring (≤30 Days)',
    kpiLowStock: 'Low Stock',
    kpiOutOfStockItems: (n) => `Out of ${n} supply items`,
    kpiPendingApprovals: 'Needs Approval / Transfer',
    kpiEstimated: 'Estimated',
    tabApprovals: (n) => `Owner Approvals (${n})`,
    tabPos: 'POS Sales & Invoices',
    tabJobs: 'Bookings · Jobs · CRM',
    tabOps: 'Stock · Vendors · Expiries',
    tabMarketing: 'Media & Socials',
    tabHr: 'Staff · Shifts · Payroll',
    tabFinance: 'Admin · P&L · Settings',
    tabFinanceLocked: 'Admin (Locked)',
    autopilotTitle: 'AI Autopilot — System Works, Owner Approves & Transfers',
    autopilotDesc:
      'AI monitors sales, low stock, expiring dates, vendor consignments, and staff payroll automatically so you only focus on approvals and bank transfers.',
    autopilotScanning: 'AI Scanning Operations...',
    autopilotScanBtn: 'Scan Operations & Queue Approvals',
    autopilotPlaceholder:
      "Special instruction for AI (optional, e.g. 'Prioritize supplier payouts this week & urgent renewals')",
    executiveBrief: 'Owner Executive Summary',
    updatedLabel: 'Updated',
    tasksTitle: (n) => `Tasks, Approvals & Transfer Reminders (${n})`,
    tasksDesc:
      'Auto-added by the system (payroll, EPF/SOCSO/EIS, vendors, low stock, expiries) and supervisors.',
    emptyTasks: 'No pending tasks or approvals. Operations are on track.',
    copyNote: 'Copy Note',
    sending: 'Sending...',
    approveTransfer: 'Approve & Transfer',
    approveDone: 'Approve & Done',
    addTaskPlaceholder: 'Add manual task or approval...',
    recipientPlaceholder: 'Recipient / supplier',
    amountPlaceholder: (c) => `Amount (${c})`,
    prioApproval: 'Approval Required',
    prioTransfer: 'Transfer Due',
    prioRestock: 'Order Stock',
    prioRoutine: 'Routine Task',
    posTitle: 'New Sale (Multi-Item POS)',
    posSubtitle: 'Stock & vendor payouts update automatically',
    addCatalogPlaceholder: 'Add service/product...',
    pricePlaceholder: (c) => `Price (${c})`,
    addCatalogBtn: '+ Catalog',
    currentBill: (n) => `Current Bill (${n} items)`,
    emptyBill: 'Tap any service or product above to start building a customer bill.',
    customerName: 'Customer Name',
    phoneNumber: 'Phone Number',
    payCash: 'Cash',
    payQr: 'QR / DuitNow',
    payTransfer: 'Bank Transfer',
    payCard: 'Debit / Credit Card',
    totalBill: 'Bill Total',
    confirmReceiptBtn: 'Confirm & Issue Receipt',
    receiptTitle: 'A4 Receipt / Combined Statement',
    printBtn: 'Print',
    closeCounterTitle: 'Close Counter (Cash Drawer Audit)',
    systemCashToday: "Today's System Cash",
    drawerCashPlaceholder: (c) => `Counted cash (${c})`,
    shiftNotePlaceholder: 'Shift / drawer note',
    saveCloseCounterBtn: "Save Today's Counter Close",
    searchRecordTitle: 'Search Records',
    searchRecordPlaceholder: 'Search name, phone, plate or receipt no...',
    noMatchingSales: 'No matching sales records.',
    stockTitle: 'Supply Stock & Minimum Levels',
    stockSubtitle: 'System auto-creates a restock approval task whenever stock drops to minimum.',
    colItemSupplier: 'Item & Supplier',
    colBalance: 'Balance',
    colMin: 'Min',
    colAction: 'Action',
    newStockName: 'New stock item',
    supplierPlaceholder: 'Supplier',
    addStockBtn: '+ Stock',
    vendorTitle: 'Consignment Vendors & Payout Statements',
    vendorUnpaid: 'Unpaid sales',
    vendorComm: 'Commission',
    vendorNetPay: 'Net payable',
    vendorExpiry: 'Ends',
    sendTransferToOwner: 'Send Transfer to Owner',
    vendorNamePlaceholder: 'Vendor Name',
    vendorProductPlaceholder: 'Consignment product',
    commissionPctPlaceholder: 'Commission %',
    addVendorBtn: '+ Vendor',
    expiryTitle: 'Expiry Watchlist & Auto Follow-Up',
    whatsappDraftFor: (name) => `WhatsApp Draft for ${name}`,
    copyMsgBtn: 'Copy Message',
    expiryDateLabel: 'Expiry date',
    estValueLabel: 'Est. value',
    aiDraftWhatsappBtn: 'AI Draft WhatsApp',
    draftingBtn: 'Drafting...',
    addExpiryBtn: '+ Expiry',
    hrTitle: 'Daily Attendance, Shift Roster, Leave/MC & Staff KPI',
    clockOutBtn: 'On Duty (Clock Out)',
    clockInBtn: 'Clock In',
    addStaffName: 'New staff name',
    addStaffRole: 'Role',
    baseSalaryPlaceholder: 'Base salary',
    allowancePlaceholder: 'Allowance',
    addStaffBtn: '+ Staff',
    hrLockedNotice:
      'Payroll, Payslips & EPF/SOCSO/EIS contributions are locked for Admin only. Unlock via the Admin tab or header button.',
    calcTitle: 'Payroll Calculator & Send Transfer to Owner',
    simGrossLabel: (c) => `Gross Salary Simulation (${c})`,
    epfEmp: 'EPF Employee (11%)',
    epfEr: 'EPF Employer (13%/12%)',
    socsoBoth: 'SOCSO Employee / Employer',
    eisBoth: 'EIS Employee / Employer',
    netSalaryLabel: 'Employee Net Pay',
    totalStatutoryLabel: 'Total Statutory Remittance',
    queuePayrollBtn: 'Queue Salary & EPF Approvals',
    payslipTitle: 'Staff Payslip',
    grossAllowanceLabel: 'Base Salary + Allowance',
    deductionsLabel: 'Deductions (EPF + SOCSO + EIS)',
    netPayUpper: 'NET PAY',
    employerContribNote: 'Employer Contributions',
    noStaffYet: 'No staff records yet.',
    adminLockedTitle: 'Admin Only (Locked)',
    adminLockedDesc:
      'Enter Admin PIN to unlock Monthly Reports, Expenses, Entity Split and Settings.',
    enterPinPlaceholder: 'Enter Admin PIN',
    unlockBtn: 'Unlock',
    financeTitle: 'Expenses & Entity Revenue Split',
    exportCsvBtn: 'Export CSV',
    expenseItemPlaceholder: 'Expense item',
    addExpenseBtn: '+ Expense',
    settingsTitle: 'Business Settings & Admin Tab Lock',
    businessNameLabel: 'Business Name',
    entityALabelInput: 'Entity A Label',
    entityBLabelInput: 'Entity B Label',
    pinLabel: 'Admin Tab Lock PIN (leave blank to disable lock)',
    savePinBtn: 'Save PIN',
  },
};
