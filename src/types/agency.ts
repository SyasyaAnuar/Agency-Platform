export type DivisionId =
  | 'engineering'
  | 'design'
  | 'marketing'
  | 'product'
  | 'project-management'
  | 'research'
  | 'sales'
  | 'finance'
  | 'paid-media'
  | 'game-development'
  | 'gis'
  | 'healthcare'
  | 'academic'
  | 'integrations';

export interface DivisionMeta {
  id: DivisionId;
  label: string;
  shortLabel: string;
  description: string;
}

export interface AgentDeliverable {
  id: string;
  title: string;
  description: string;
  promptTemplate: string;
}

export interface AgentSpec {
  id: string;
  name: string;
  division: DivisionId;
  tagline: string;
  personality: string;
  processes: string[];
  deliverables: AgentDeliverable[];
  androidHighlight: string;
  systemPrompt: string;
  isCustom?: boolean;
  createdAt?: string;
}

export interface SquadPreset {
  id: string;
  name: string;
  summary: string;
  targetUseCase: string;
  agentIds: string[];
  sampleBrief: string;
}

export interface ChatTurn {
  id: string;
  role: 'user' | 'agent';
  text: string;
  timestamp: string;
}

export interface SavedAgentRun {
  id: string;
  agentId: string;
  agentName: string;
  division: DivisionId;
  title: string;
  prompt: string;
  output: string;
  mode: 'single' | 'squad';
  createdAt: string;
}

export interface DiscussionRoom {
  id: string;
  title: string;
  projectContext: string;
  agentIds: string[];
  useWorkspaceContext: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RoomMessage {
  id: string;
  roomId: string;
  senderType: 'user' | 'agent';
  senderId: string;
  senderName: string;
  content: string;
  createdAt: string;
}

export interface WorkspaceEmailItem {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  snippet: string;
  date: string;
}

export interface WorkspaceEventItem {
  id: string;
  summary: string;
  start: string;
  end: string;
  location?: string;
  htmlLink?: string;
}

export interface WorkspaceFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string;
  webViewLink?: string;
}

export interface WorkspaceTaskItem {
  id: string;
  title: string;
  notes?: string;
  due?: string;
  status: string;
  taskListId: string;
}

export interface WorkspaceOverview {
  emails: WorkspaceEmailItem[];
  events: WorkspaceEventItem[];
  files: WorkspaceFileItem[];
  tasks: WorkspaceTaskItem[];
  fetchedAt: string;
}

export interface WorkspaceSheetPreview {
  spreadsheetId: string;
  title: string;
  sheetNames: string[];
  activeSheetName: string;
  rows: string[][];
}

export type ChannelPlatform = 'whatsapp' | 'telegram' | 'messenger';

export type ChannelDepartment =
  | 'Sales'
  | 'Admin & Scheduling'
  | 'Finance & Payment'
  | 'HR & Staff'
  | 'Media & Socials'
  | 'Technical'
  | 'General';

export type ChannelUrgency = 'routine' | 'needs-owner-info' | 'urgent-escalation';

export interface PlatformAutoReplySettings {
  autoReplyEnabled: boolean;
  assignedAgentId: string;
  assignedAgentName: string;
  assignedAgentPrompt: string;
  businessContext: string;
  departmentDirectory: string;
  signatureLine: string;
  displayLabel: string;
  externalId: string;
}

export interface ChannelConfig {
  whatsapp: PlatformAutoReplySettings;
  telegram: PlatformAutoReplySettings;
  messenger: PlatformAutoReplySettings;
}

export interface ChannelMessage {
  id: string;
  direction: 'inbound' | 'outbound';
  text: string;
  senderName: string;
  agentId?: string;
  agentName?: string;
  status: 'received' | 'draft' | 'sent' | 'failed';
  timestamp: string;
  errorNote?: string;
}

export interface ChannelThread {
  id: string;
  platform: ChannelPlatform;
  customerId: string;
  customerName: string;
  customerHandle: string;
  lastMessageAt: string;
  unreadCount: number;
  senderRole?: 'customer' | 'staff';
  department?: ChannelDepartment;
  urgency?: ChannelUrgency;
  ownerBrief?: string;
  pendingDraft: string | null;
  pendingAgentName: string | null;
  messages: ChannelMessage[];
}

export interface ChannelStatusInfo {
  whatsappConfigured: boolean;
  whatsappVerifyConfigured: boolean;
  whatsappSignatureConfigured: boolean;
  telegramConfigured: boolean;
  telegramSecretConfigured: boolean;
  messengerConfigured: boolean;
  messengerVerifyConfigured: boolean;
  messengerSignatureConfigured: boolean;
  appOrigin: string;
}

export interface ChannelStateResponse {
  config: ChannelConfig;
  threads: ChannelThread[];
  status: ChannelStatusInfo;
}

export type IndustryBlueprintId =
  | 'neutral-hq'
  | 'automotive-car'
  | 'automotive-moto'
  | 'carwash-detailing'
  | 'clinic-wellness'
  | 'agriculture-agro'
  | 'warehouse-logistics'
  | 'fnb-retail-vendor'
  | 'workshop-field'
  | 'carwash-roadtax-cafe'
  | 'custom-industry';

export type OpsModuleCode = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';
export type OpsOrgTier = 'hq' | 'subsidiary' | 'division';

export type OpsItemCategory = 'service' | 'product' | 'vendor';
export type OpsEntitySlot = 'entityA' | 'entityB';
export type OpsPaymentMethod = 'Cash' | 'QR / DuitNow' | 'Bank Transfer' | 'Card';

export interface OpsCatalogItem {
  id: string;
  sku?: string;
  name: string;
  category: OpsItemCategory;
  price: number;
  entitySlot: OpsEntitySlot;
  linkedStockId?: string;
  linkedVendorId?: string;
  active: boolean;
}

export type OpsDocumentType = 'quote' | 'invoice';
export type OpsDocumentStatus = 'Draft' | 'Sent' | 'Paid' | 'Overdue';

export interface OpsDocumentRecord {
  id: string;
  docNo: string;
  docType: OpsDocumentType;
  status: OpsDocumentStatus;
  createdAt: string;
  dueDate: string;
  customerName: string;
  customerPhone: string;
  referenceCode: string;
  lines: OpsSaleLine[];
  subtotal: number;
  taxRatePct: number;
  taxAmount: number;
  totalAmount: number;
  paymentLinkUrl?: string;
  notes?: string;
}

export type OpsJobStage = 'Booked' | 'In Progress' | 'Quality Check' | 'Ready' | 'Completed';

export interface OpsJobBooking {
  id: string;
  ticketNo: string;
  customerName: string;
  customerPhone: string;
  referenceCode: string;
  serviceTitle: string;
  scheduledAt: string; // YYYY-MM-DD HH:mm or ISO-like string
  assignedStaff: string;
  stage: OpsJobStage;
  estimatedAmount: number;
  notes?: string;
}

export interface OpsCustomerProfile {
  id: string;
  name: string;
  phone: string;
  email?: string;
  referenceCode: string;
  loyaltyPoints: number;
  creditBalance: number;
  totalSpent: number;
  visitCount: number;
  lastVisitAt: string;
  tags: string;
  notes?: string;
}

export type OpsSocialPlatform = 'TikTok' | 'Instagram' | 'Facebook' | 'WhatsApp Broadcast';
export type OpsSocialStatus = 'Idea' | 'Scheduled' | 'Published';

export interface OpsSocialCampaign {
  id: string;
  platform: OpsSocialPlatform;
  title: string;
  caption: string;
  hashtags: string;
  scheduledDate: string;
  status: OpsSocialStatus;
  linkedPromo?: string;
}

export interface OpsSupplierBill {
  id: string;
  supplierName: string;
  billNo: string;
  dueDate: string;
  amount: number;
  category: string;
  status: 'Unpaid' | 'Queued' | 'Paid';
}

export interface OpsAuditEntry {
  id: string;
  at: string;
  actor: string;
  action: string;
  detail: string;
}

export interface BusinessWorkspaceSummary {
  id: string;
  businessName: string;
  industryId: IndustryBlueprintId;
  tier?: OpsOrgTier;
  parentWorkspaceId?: string;
  allowedModules?: OpsModuleCode[];
  updatedAt: string;
}

export interface OpsStockItem {
  id: string;
  name: string;
  unit: string;
  quantity: number;
  minLevel: number;
  unitCost: number;
  supplierName: string;
}

export interface OpsVendorItem {
  id: string;
  name: string;
  productType: string;
  contact: string;
  commissionRatePct: number;
  accruedSales: number;
  paidOutTotal: number;
  contractExpiry: string;
}

export interface OpsExpiryRecord {
  id: string;
  customerName: string;
  phone: string;
  referenceCode: string; // Vehicle plate, permit ID, membership no.
  expiryType: string; // e.g. License, Insurance, Contract, Permit
  expiryDate: string; // YYYY-MM-DD
  estimatedValue: number;
  notes: string;
  remindedAt?: string;
}

export interface OpsSaleLine {
  itemId: string;
  name: string;
  qty: number;
  unitPrice: number;
  entitySlot: OpsEntitySlot;
  category: OpsItemCategory;
  linkedStockId?: string;
  linkedVendorId?: string;
}

export interface OpsSaleRecord {
  id: string;
  receiptNo: string;
  createdAt: string;
  customerName: string;
  customerPhone: string;
  referenceCode: string;
  paymentMethod: OpsPaymentMethod;
  lines: OpsSaleLine[];
  totalAmount: number;
  entityATotal: number;
  entityBTotal: number;
  staffId?: string;
  staffName?: string;
  voided?: boolean;
  voidReason?: string;
  notes?: string;
}

export interface OpsExpenseRecord {
  id: string;
  date: string;
  title: string;
  category: 'Supplies' | 'Utilities' | 'Payroll' | 'Vendor Payout' | 'Rent' | 'Other';
  amount: number;
  entitySlot: OpsEntitySlot;
  approvedBy: string;
}

export interface OpsStaffActionPermissions {
  canKeyInSale: boolean;
  canEditPrice: boolean;
  canEditStock: boolean;
  canVoidOrDiscount: boolean;
  canViewCustomerPhone: boolean;
}

export interface OpsStaffMember {
  id: string;
  name: string;
  role: string;
  department: string;
  baseSalary: number;
  allowance: number;
  shiftLabel: string;
  clockedIn: boolean;
  lastClockAt?: string;
  annualLeaveBalance: number;
  mcBalance: number;
  kpiScore: number;
  staffCode?: string;
  pinCode?: string;
  allowedModules?: OpsModuleCode[];
  actionPermissions?: OpsStaffActionPermissions;
  commissionRatePct?: number;
  accruedCommission?: number;
  paidCommission?: number;
}

export interface OpsAttendanceLog {
  id: string;
  staffId: string;
  staffName: string;
  action: 'IN' | 'OUT';
  timestamp: string;
  method: 'Staff PIN' | 'Kiosk Code' | 'Admin Override';
  lateMinutes?: number;
  note?: string;
}

export interface OpsLeaveRequest {
  id: string;
  staffId: string;
  staffName: string;
  type: 'Annual' | 'MC' | 'Emergency';
  startDate: string;
  days: number;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  createdAt: string;
}

export type OpsLetterCategory =
  | 'Offer'
  | 'Confirmation'
  | 'Warning'
  | 'Commission'
  | 'Promotion'
  | 'Termination'
  | 'Legal Notice'
  | 'ISO/OSH Memo'
  | 'SaaS / Client Agreement'
  | 'PDPA & App Policy'
  | 'General';

export interface OpsLetterRecord {
  id: string;
  letterNo: string;
  category: OpsLetterCategory;
  recipientName: string;
  recipientStaffId?: string;
  subject: string;
  body: string;
  issuedAt: string;
  issuedBy: string;
}

export type OpsComplianceStandard =
  | 'ISO 9001'
  | 'ISO 45001 / OSH'
  | 'ISO 14001'
  | 'ISO 22000 / Halal'
  | 'Building & Architect'
  | 'Legal & Licensing'
  | 'App Build & PDPA Security';

export interface OpsComplianceItem {
  id: string;
  standard: OpsComplianceStandard;
  requirement: string;
  requiredEvidence: string;
  ownerDept: string;
  status: 'Missing' | 'In Review' | 'Compliant';
  documentRef?: string;
  expiryDate?: string;
  notes?: string;
}

export type OpsTaskPriority = 'approval-required' | 'transfer-due' | 'expiry-followup' | 'restock' | 'routine';
export type OpsTaskStatus = 'Baru' | 'Sedang dibuat' | 'Menunggu Kelulusan' | 'Diluluskan & Selesai';

export interface OpsApprovalTask {
  id: string;
  deadline: string; // YYYY-MM-DD
  title: string;
  source: 'SISTEM' | 'AI Autopilot' | 'Penyelia' | 'Staf';
  department: string;
  priority: OpsTaskPriority;
  amountRm?: number;
  recipientLabel?: string;
  aiDraftNote?: string;
  linkedStockId?: string;
  restockQty?: number;
  linkedLeaveId?: string;
  linkedStaffCommissionId?: string;
  status: OpsTaskStatus;
  createdAt: string;
  approvedAt?: string;
}

export interface OpsCashCloseRecord {
  id: string;
  closedAt: string;
  systemCash: number;
  countedCash: number;
  variance: number;
  note: string;
  closedBy: string;
}

export type OpsWorkChatChannel =
  | 'Umum'
  | 'Kerja / Servis'
  | 'Stok & Harga'
  | 'HR / Admin'
  | 'Urgent Bos';

export interface OpsWorkChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  channel: OpsWorkChatChannel;
  text: string;
  refTag?: string;
  escalatedToOwner?: boolean;
  createdAt: string;
}

export interface BusinessOSState {
  businessName: string;
  industryId: IndustryBlueprintId;
  industrySubtitle: string;
  currency: string;
  entityALabel: string;
  entityBLabel: string;
  recordCodeLabel: string; // e.g., "Reference / Order ID", "Patient ID", "Lot / Batch No"
  expiryCategoryLabel: string; // e.g., "License / Permit / Renewal"
  adminPin: string; // Optional numeric PIN (4-6 digits) to lock Admin tabs on shared counter devices
  taxRatePct?: number; // Optional SST/Tax % for quotes & invoices
  tier?: OpsOrgTier; // 'hq' | 'subsidiary' | 'division'
  parentWorkspaceId?: string; // Parent company workspace ID (for divisions under a subsidiary)
  allowedModules?: OpsModuleCode[]; // Granular A-G module access list
  allowPayrollInHr?: boolean; // Optional sub-permission inside F (Staff) to show/hide payroll values
  kioskPunchCode?: string; // Rotating 4-digit counter punch code for verified on-site attendance
  catalog: OpsCatalogItem[];
  stock: OpsStockItem[];
  vendors: OpsVendorItem[];
  expiries: OpsExpiryRecord[];
  sales: OpsSaleRecord[];
  expenses: OpsExpenseRecord[];
  staff: OpsStaffMember[];
  tasks: OpsApprovalTask[];
  cashCloses: OpsCashCloseRecord[];
  documents?: OpsDocumentRecord[];
  jobs?: OpsJobBooking[];
  customers?: OpsCustomerProfile[];
  campaigns?: OpsSocialCampaign[];
  supplierBills?: OpsSupplierBill[];
  auditLogs?: OpsAuditEntry[];
  attendanceLogs?: OpsAttendanceLog[];
  leaveRequests?: OpsLeaveRequest[];
  letters?: OpsLetterRecord[];
  complianceItems?: OpsComplianceItem[];
  workChat?: OpsWorkChatMessage[];
  lastComplianceAuditAt?: string;
  lastComplianceAuditNote?: string;
  lastAiAutopilotReport?: string;
  lastAiAutopilotAt?: string;
  updatedAt: string;
}

export type AppLanguage = 'ms' | 'en';

export type AppTab =
  | 'directory'
  | 'ops'
  | 'rooms'
  | 'studio'
  | 'admin'
  | 'inbox'
  | 'squads'
  | 'saved';

