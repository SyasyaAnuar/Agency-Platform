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
  invitedStaffCodes?: string[];
  sharedOrgId?: string;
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
  isMotoWash?: boolean;
  customizablePrice?: boolean;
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
  clinicalNote?: string;
  clinicalUpdatedBy?: string;
  source?: 'counter' | 'public-site';
}

export interface OpsCustomerProfile {
  id: string;
  name: string;
  phone: string;
  email?: string;
  companyName?: string;
  leadSource?: string;
  dealStage?: string;
  referenceCode: string;
  loyaltyPoints: number;
  loyaltyWashStamps?: number;
  creditBalance: number;
  totalSpent: number;
  visitCount: number;
  lastVisitAt: string;
  tags: string;
  notes?: string;
}

export type OpsSocialPlatform = 'TikTok' | 'Instagram' | 'Facebook' | 'WhatsApp Broadcast';
export type OpsSocialStatus = 'Idea' | 'Scheduled' | 'Published';
export type OpsMediaAspect = '9:16' | '1:1' | '4:5' | '16:9';
export type OpsPosterTheme = 'ocean-blue' | 'emerald-fresh' | 'sunset-promo' | 'midnight-gold' | 'crimson-urgent';
export type OpsVisualMotif = 'carwash' | 'workshop' | 'clinic' | 'food' | 'promo' | 'service';

export interface OpsPosterSpec {
  badgeText: string;
  headline: string;
  subheadline: string;
  priceTag: string;
  ctaText: string;
  footerContact: string;
  bullets: string[];
  theme: OpsPosterTheme;
  motif: OpsVisualMotif;
  aspectRatio: OpsMediaAspect;
}

export interface OpsVideoScene {
  id: string;
  label: string;
  headline: string;
  subtext: string;
  highlightBadge?: string;
  durationSec: number;
}

export interface OpsSocialCampaign {
  id: string;
  platform: OpsSocialPlatform;
  title: string;
  caption: string;
  hashtags: string;
  scheduledDate: string;
  status: OpsSocialStatus;
  linkedPromo?: string;
  posterSpec?: OpsPosterSpec;
  videoScenes?: OpsVideoScene[];
  voiceoverScript?: string;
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
  isAiAction?: boolean;
  undoPatch?: Partial<BusinessOSState>;
  undoneAt?: string;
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
  skuCode?: string;
  fitmentModels?: string;
  rackLocation?: string;
  brand?: string;
  category?: string;
  barcode?: string;
  packSize?: string;
  batchNo?: string;
  expiryDate?: string;
  sellPrice?: number;
  imageDataUrl?: string;
  notes?: string;
  lastCountedAt?: string;
  lastPhysicalCount?: number;
  lastCountVariance?: number;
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
  secondaryPaymentMethod?: OpsPaymentMethod;
  paidAmountPrimary?: number;
  paidAmountSecondary?: number;
  balanceDue?: number;
  discountAmount?: number;
  staffDiscountApplied?: boolean;
  loyaltyFreeWashUsed?: boolean;
  workerStaffIds?: string[];
  workerNames?: string[];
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
  canEditClinicalOrJobNotes?: boolean;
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
  isManager?: boolean;
  commissionRatePct?: number;
  accruedCommission?: number;
  paidCommission?: number;
  employmentStatus?: 'Active' | 'Resigned';
  resignedAt?: string;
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
  gpsLat?: number;
  gpsLng?: number;
  gpsAccuracyM?: number;
  gpsLabel?: string;
  photoDataUrl?: string;
  duplicateWarning?: string;
  aiVerifyStatus?: 'Verified' | 'Flagged' | 'Pending';
  aiVerifyNote?: string;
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

export interface OpsMedicalClaim {
  id: string;
  claimNo: string;
  staffId: string;
  staffName: string;
  clinicName: string;
  visitDate: string;
  submittedAt: string;
  receiptRef: string;
  amount: number;
  approvedAmount: number;
  status: 'Pending' | 'Approved' | 'Rejected';
  approvedByStaffId?: string;
  approvedByName?: string;
  notes?: string;
  paidInPayrollMonth?: string;
}

export interface OpsPettyCashVoucher {
  id: string;
  voucherNo: string;
  date: string;
  requestedBy: string;
  purpose: string;
  receiptRef: string;
  amount: number;
  status: 'Pending' | 'Approved' | 'Rejected';
  approvedBy?: string;
  createdAt: string;
}

export type OpsWashKeyStage = 'Mula' | 'Bantu' | 'Siap' | 'Serah';

export interface OpsVehiclePhotoSide {
  side: 'Depan' | 'Belakang' | 'Kiri' | 'Kanan';
  dataUrl: string;
  capturedAt: string;
  expiresAt: string;
}

export interface OpsWashKeyRecord {
  id: string;
  keyTagNo: string;
  plateNo: string;
  vehicleModel: string;
  customerName: string;
  customerPhone: string;
  serviceName: string;
  price: number;
  stage: OpsWashKeyStage;
  startedAtMs: number;
  completedAtMs?: number;
  pausedBreakMinutes?: number;
  targetMinutes: number;
  workerStaffIds: string[]; // max 2 workers, split commission 50/50
  workerNames: string[];
  basketPaidVerified: boolean;
  photos: OpsVehiclePhotoSide[];
  notes?: string;
  receiptNo?: string;
}

export interface OpsInspectionRecord {
  id: string;
  plateNo: string;
  vinChassis: string;
  vehicleModel: string;
  mileageKm: string;
  foremanName: string;
  mode: 'workshop-45' | 'puspakom-21';
  checkedIds: string[];
  notes: string;
  createdAt: string;
}

export interface OpsPartFitmentSpec {
  id: string;
  modelName: string;
  engineCode: string;
  engineOilGrade: string;
  oilCapacityL: string;
  oilFilterCode: string;
  airFilterCode: string;
  sparkPlugCode: string;
  batterySize: string;
  keywords?: string[];
  compatibleSkus?: string[];
}

export type OpsStockReorderStatus = 'Pending Store' | 'Ordered' | 'Stock Received';

export interface OpsStockReorderRequest {
  id: string;
  reqNo: string;
  stockId?: string;
  partName: string;
  skuCode?: string;
  rackLocation?: string;
  plateNo: string;
  vehicleModel: string;
  requestedQty: number;
  currentQty: number;
  requestedBy: string;
  status: OpsStockReorderStatus;
  note?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface OpsVehicleProfile {
  id: string;
  plateNo: string;
  makeModel: string;
  fitmentId?: string;
  vehicleColor?: string;
  vinChassis?: string;
  customerName: string;
  customerPhone: string;
  lastMileageKm?: string;
  photoDataUrl?: string;
  lastVisitAt: string;
  notes?: string;
}

export interface FridayBreakConfig {
  enabled: boolean;
  startTime: string; // "12:45"
  endTime: string; // "14:45"
  blockCashierCheckout: boolean;
  fridayAfternoonShiftStart: string; // "13:00" or "12:00"
  operatingHoursLabel: string; // "10:00 - 22:00 (Jumaat Rehat 12:45 - 14:45)"
  weeklyHoursEstimate: number; // ~82
}

export interface PublicSiteConfig {
  enabled: boolean;
  siteName: string;
  tagline: string;
  locationLabel: string;
  whatsappPhone: string;
  telegramHandle: string;
  operatingHoursText: string;
  carwashSpotlight: string;
  workshopSpotlight: string;
  teegaSpotlight: string;
}

export interface PublicSiteBooking {
  id: string;
  bookingNo: string;
  unitSlug: 'carwash-roadtax' | 'workshop' | 'teega';
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  plateOrRef: string;
  serviceRequested: string;
  preferredDateTime: string;
  notes: string;
  status: 'pending-owner-approval' | 'approved' | 'rejected';
  createdAt: string;
}

export interface SharedOrgSummary {
  orgId: string;
  name: string;
  ownerUid: string;
  memberEmails: string[];
  role: 'owner' | 'admin' | 'staff';
  linkedStaffId: string;
}

export interface SharedOrgMemberItem {
  uid: string;
  email: string;
  displayName: string;
  role: 'owner' | 'admin' | 'staff';
  linkedStaffId: string;
  updatedAt: string;
}

export interface SharedOrgEventItem {
  id: string;
  orgId: string;
  unitId: string;
  createdByUid: string;
  createdByName: string;
  eventType: 'sale' | 'washKey' | 'medicalClaim' | 'pettyCash' | 'job' | 'approval';
  refNo: string;
  summary: string;
  amount: number;
  status: string;
  customerName: string;
  plateOrRef: string;
  workerNames: string[];
  paymentSummary: string;
  createdAt: string;
  updatedAt: string;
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
  taskCode?: string; // Hierarchical code e.g. KLG-CUC-0001
  deadline: string; // YYYY-MM-DD
  deadlineRuleNote?: string;
  title: string;
  source: 'SISTEM' | 'AI Autopilot' | 'Penyelia' | 'Staf';
  department: string;
  assignedTo?: string;
  priority: OpsTaskPriority;
  amountRm?: number;
  recipientLabel?: string;
  aiDraftNote?: string;
  proofPhotoDataUrl?: string;
  aiProofStatus?: 'Verified' | 'Flagged' | 'Pending';
  aiProofNote?: string;
  linkedStockId?: string;
  restockQty?: number;
  linkedLeaveId?: string;
  linkedMedicalClaimId?: string;
  linkedPettyCashId?: string;
  linkedPublicBookingId?: string;
  linkedStaffCommissionId?: string;
  status: OpsTaskStatus;
  createdAt: string;
  approvedAt?: string;
}

export type OpsMoneyAccountType = 'cash' | 'bank' | 'ewallet' | 'savings';

export interface OpsMoneyAccount {
  id: string;
  name: string;
  type: OpsMoneyAccountType;
  openingBalance: number;
}

export type OpsPocketEntryType = 'Pendapatan' | 'Perbelanjaan' | 'Simpanan' | 'Pindah Akaun';

export interface OpsPocketLedgerEntry {
  id: string;
  date: string; // YYYY-MM-DD
  accountId: string;
  toAccountId?: string;
  entryType: OpsPocketEntryType;
  needOrWant?: 'Keperluan' | 'Kehendak' | '-';
  description: string;
  amount: number;
  note?: string;
  createdAt: string;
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

export type OpsWorkChatAutoScope = 'division' | 'industry' | 'all' | 'custom';

export interface OpsWorkChatGroup {
  id: string;
  name: string;
  description?: string;
  autoScope: OpsWorkChatAutoScope;
  divisionId?: string;
  divisionName?: string;
  industryId?: IndustryBlueprintId;
  memberStaffCodes: string[];
  createdByName: string;
  createdByStaffCode?: string;
  createdAt: string;
  isSystemDefault?: boolean;
}

export interface OpsWorkChatMessage {
  id: string;
  groupId?: string;
  divisionId?: string;
  divisionName?: string;
  industryId?: IndustryBlueprintId;
  senderId: string;
  senderStaffCode?: string;
  senderName: string;
  senderRole: string;
  channel: OpsWorkChatChannel;
  text: string;
  refTag?: string;
  escalatedToOwner?: boolean;
  createdAt: string;
}

export type OpsTeamInboxChannel = 'whatsapp' | 'whatsapp-call' | 'public-web' | 'walkin';
export type OpsTeamInboxStatus = 'Open' | 'Waiting' | 'Quoted' | 'Resolved';
export type OpsTeamInboxMessageKind =
  | 'customer-msg'
  | 'staff-reply'
  | 'internal-note'
  | 'call-log'
  | 'quote-sent'
  | 'system-sync';

export interface OpsTeamInboxMessage {
  id: string;
  kind: OpsTeamInboxMessageKind;
  senderName: string;
  senderRole?: string;
  text: string;
  mentionedStaffNames?: string[];
  callDurationSec?: number;
  quoteDocNo?: string;
  createdAt: string;
}

export interface OpsTeamInboxThread {
  id: string;
  customerName: string;
  customerPhone: string;
  companyName?: string;
  referenceCode?: string;
  channel: OpsTeamInboxChannel;
  status: OpsTeamInboxStatus;
  dealStage?: 'New Lead' | 'Slot Check' | 'Quote Requested' | 'Quote Sent' | 'Confirmed' | 'Won';
  estimatedValue?: number;
  assignedStaffId?: string;
  assignedStaffName?: string;
  assignedDept?: string;
  unreadCount: number;
  linkedCustomerId?: string;
  lastSyncedCrmAt?: string;
  lastMessagePreview: string;
  lastMessageAt: string;
  messages: OpsTeamInboxMessage[];
}

export type OpsAutomationTrigger =
  | 'inbound_message'
  | 'call_ended'
  | 'quote_requested'
  | 'payment_paid';

export interface OpsAutomationRule {
  id: string;
  name: string;
  enabled: boolean;
  trigger: OpsAutomationTrigger;
  autoAssignDept?: string;
  autoUpdateCrmStage?: string;
  autoGenerateQuote?: boolean;
  autoNotifyTeamChat?: boolean;
  dispatchWebhook?: boolean;
  lastRunAt?: string;
  lastRunSummary?: string;
}

export interface OpsWebhookIntegrationConfig {
  sharedNumberLabel?: string;
  webhookSecret?: string;
  n8nWebhookUrl?: string;
  crmWebhookUrl?: string;
  crmProviderLabel?: string;
  autoSyncCrm?: boolean;
  autoAssignRoundRobin?: boolean;
  whatsappCloudPhoneId?: string;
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
  unitCodePrefix?: string; // Hierarchical task/record prefix e.g. "KLG-CUC"
  taskSequenceCounter?: number; // Auto-incrementing numeric sequence for taskCode
  requireGeoPhotoAttendance?: boolean; // Enforce GPS + selfie photo capture on punch IN/OUT
  taxRatePct?: number; // Optional SST/Tax % for quotes & invoices
  tier?: OpsOrgTier; // 'hq' | 'subsidiary' | 'division'
  parentWorkspaceId?: string; // Parent company workspace ID (for divisions under a subsidiary)
  allowedModules?: OpsModuleCode[]; // Granular A-G module access list
  allowPayrollInHr?: boolean; // Optional sub-permission inside F (Staff) to show/hide payroll values
  kioskPunchCode?: string; // Rotating 4-digit counter punch code for verified on-site attendance
  commissionEnabled?: boolean; // Toggle to 0% / disable staff commissions to save budget
  staffDiscountPct?: number; // Optional staff discount % policy
  fridayBreak?: FridayBreakConfig;
  publicSite?: PublicSiteConfig;
  whatsappBusinessPhone?: string;
  catalog: OpsCatalogItem[];
  stock: OpsStockItem[];
  vendors: OpsVendorItem[];
  expiries: OpsExpiryRecord[];
  sales: OpsSaleRecord[];
  expenses: OpsExpenseRecord[];
  staff: OpsStaffMember[];
  tasks: OpsApprovalTask[];
  cashCloses: OpsCashCloseRecord[];
  moneyAccounts?: OpsMoneyAccount[];
  pocketLedger?: OpsPocketLedgerEntry[];
  documents?: OpsDocumentRecord[];
  jobs?: OpsJobBooking[];
  customers?: OpsCustomerProfile[];
  campaigns?: OpsSocialCampaign[];
  supplierBills?: OpsSupplierBill[];
  auditLogs?: OpsAuditEntry[];
  attendanceLogs?: OpsAttendanceLog[];
  leaveRequests?: OpsLeaveRequest[];
  medicalClaims?: OpsMedicalClaim[];
  pettyCashVouchers?: OpsPettyCashVoucher[];
  washKeys?: OpsWashKeyRecord[];
  inspections?: OpsInspectionRecord[];
  partFitments?: OpsPartFitmentSpec[];
  stockReorders?: OpsStockReorderRequest[];
  vehicleProfiles?: OpsVehicleProfile[];
  letters?: OpsLetterRecord[];
  complianceItems?: OpsComplianceItem[];
  workChatGroups?: OpsWorkChatGroup[];
  workChat?: OpsWorkChatMessage[];
  teamInboxThreads?: OpsTeamInboxThread[];
  automationRules?: OpsAutomationRule[];
  webhookConfig?: OpsWebhookIntegrationConfig;
  lastComplianceAuditAt?: string;
  lastComplianceAuditNote?: string;
  lastAiAutopilotReport?: string;
  lastAiAutopilotAt?: string;
  onlineBiz?: PersonalOnlineBizHub;
  updatedAt: string;
}

export type OnlineFulfillmentMode = 'direct-hq' | 'hold-stock' | 'vendor-consignment';

export type OnlineOrderStatus =
  | 'lead'
  | 'awaiting-payment'
  | 'paid-need-hq'
  | 'ordered-hq'
  | 'shipped'
  | 'done';

export interface OnlinePaymentSettings {
  bankName: string;
  accountNo: string;
  accountHolder: string;
  duitNowNote: string;
  ownerWhatsapp: string;
  postageSm: number;
  postageSs: number;
}

export interface OnlineOrderRecord {
  id: string;
  businessId: string;
  customerName: string;
  customerPhone: string;
  address: string;
  region: 'SM' | 'SS';
  itemsSummary: string;
  qty: number;
  sellTotal: number;
  hqCostTotal: number;
  paymentRef: string;
  status: OnlineOrderStatus;
  hqOrderNo?: string;
  courierName?: string;
  trackingNo?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OnlineLocalStockItem {
  id: string;
  businessId: string;
  name: string;
  costPrice: number;
  sellPriceSm: number;
  sellPriceSs: number;
  quantity: number;
  minLevel: number;
}

export interface OnlineVendorPlacement {
  id: string;
  businessId: string;
  shopName: string;
  shopContact: string;
  productName: string;
  qtyPlaced: number;
  qtySold: number;
  unitPrice: number;
  commissionPct: number;
  paidOutAmount: number;
  lastRestockDate: string;
  notes?: string;
}

export interface OnlineAffiliateLink {
  id: string;
  businessId: string;
  title: string;
  platform: 'Shopee' | 'TikTok Shop' | 'Web Rasmi HQ' | 'Lain-lain';
  url: string;
  commissionNote: string;
  rawNotes: string;
  postsCreated: number;
  createdAt: string;
}

export interface OnlineRemixDraft {
  id: string;
  businessId: string;
  sourceLabel: string;
  sourceUrl?: string;
  captionPost: string;
  posterCopy: string;
  videoScript916: string;
  voiceoverScript: string;
  replyPaymentScript: string;
  objectionFaq: string;
  paymentConfirmAndHqOrder: string;
  platformVariants?: string;
  commentReplies?: string;
  createdAt: string;
}

export interface OnlineHqCheckRecord {
  id: string;
  businessId: string;
  url: string;
  pageTitle: string;
  stockStatus: 'in-stock' | 'low-stock' | 'out-of-stock' | 'unknown';
  stockSummary: string;
  detectedPriceText: string;
  extractedHighlights: string;
  suggestedPostAngle: string;
  checkedAt: string;
}

export type OnlineSocialPlatform =
  | 'TikTok'
  | 'Instagram'
  | 'Facebook'
  | 'WhatsApp Status'
  | 'Telegram';

export interface OnlinePublishItem {
  id: string;
  businessId: string;
  title: string;
  caption: string;
  posterCopy: string;
  videoScript916: string;
  sourceUrl?: string;
  platforms: OnlineSocialPlatform[];
  status: 'draft' | 'approved' | 'published';
  scheduledLabel?: string;
  createdAt: string;
  publishedAt?: string;
}

export interface OnlineBusinessProfile {
  id: string;
  brandName: string;
  tagline: string;
  mode: 'dropship-brand' | 'affiliate' | 'hybrid';
  fulfillmentMode: OnlineFulfillmentMode;
  hqWebsiteUrl: string;
  agentCode: string;
  defaultAffiliateUrl: string;
  socialWebhookUrl?: string;
  brandTone: string;
  activeTargetMonthlyRm: number;
  payment: OnlinePaymentSettings;
}

export interface PersonalOnlineBizHub {
  activeBusinessId: string;
  profiles: OnlineBusinessProfile[];
  orders: OnlineOrderRecord[];
  localStock: OnlineLocalStockItem[];
  vendorPlacements: OnlineVendorPlacement[];
  affiliateLinks: OnlineAffiliateLink[];
  savedDrafts: OnlineRemixDraft[];
  publishQueue?: OnlinePublishItem[];
  hqChecks?: OnlineHqCheckRecord[];
  updatedAt: string;
}

export type AppLanguage = 'ms' | 'en';

export type AppTab =
  | 'directory'
  | 'ops'
  | 'onlineBiz'
  | 'rooms'
  | 'studio'
  | 'admin'
  | 'inbox'
  | 'squads'
  | 'saved';


