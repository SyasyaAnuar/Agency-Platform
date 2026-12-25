import {
  ChannelPlatform,
  ChannelStateResponse,
  ChannelThread,
  ChatTurn,
  DivisionId,
  PlatformAutoReplySettings,
  RoomMessage,
  WorkspaceOverview,
  WorkspaceSheetPreview,
} from '../types/agency';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

async function postJson<T>(url: string, body: unknown, bearerToken?: string | null): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (bearerToken) {
    headers.Authorization = `Bearer ${bearerToken}`;
  }
  return requestJson<T>(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

export async function runAgentChat(params: {
  agentName: string;
  systemPrompt: string;
  history: ChatTurn[];
  message: string;
  mobileCompact?: boolean;
}): Promise<string> {
  const data = await postJson<{ reply: string }>('/api/ai/agent-chat', {
    agentName: params.agentName,
    systemPrompt: params.systemPrompt,
    history: params.history.map((t) => ({ role: t.role, text: t.text })),
    message: params.message,
    mobileCompact: Boolean(params.mobileCompact),
  });
  return data.reply;
}

export async function runSquadStep(params: {
  agentName: string;
  systemPrompt: string;
  brief: string;
  stepIndex: number;
  totalSteps: number;
  priorOutputs: Array<{ agentName: string; output: string }>;
}): Promise<string> {
  const data = await postJson<{ output: string }>('/api/ai/squad-step', params);
  return data.output;
}

export async function runRoomStep(params: {
  roomTitle: string;
  projectContext: string;
  workspaceSummary?: string;
  agentName: string;
  systemPrompt: string;
  otherParticipants: string[];
  threadHistory: Array<Pick<RoomMessage, 'senderName' | 'senderType' | 'content'>>;
  userPrompt: string;
}): Promise<string> {
  const data = await postJson<{ reply: string }>('/api/ai/room-step', params);
  return data.reply;
}

export interface DraftedAgentSpec {
  name: string;
  division: DivisionId;
  tagline: string;
  personality: string;
  processes: string[];
  deliverableTitle: string;
  deliverablePrompt: string;
  androidHighlight: string;
  systemPrompt: string;
}

export async function draftCustomAgent(params: {
  idea: string;
  division: DivisionId;
}): Promise<DraftedAgentSpec> {
  return postJson<DraftedAgentSpec>('/api/ai/draft-agent', params);
}

// ============================================================================
// Google Workspace API Client Helpers (Bearer Workspace OAuth token)
// ============================================================================
export async function fetchWorkspaceOverview(workspaceToken: string): Promise<WorkspaceOverview> {
  return requestJson<WorkspaceOverview>('/api/workspace/overview', {
    headers: { Authorization: `Bearer ${workspaceToken}` },
  });
}

export async function fetchWorkspaceSheet(
  workspaceToken: string,
  spreadsheetId: string,
  sheetName?: string
): Promise<WorkspaceSheetPreview> {
  const qs = new URLSearchParams({ spreadsheetId });
  if (sheetName) qs.set('sheetName', sheetName);
  return requestJson<WorkspaceSheetPreview>(`/api/workspace/sheet?${qs.toString()}`, {
    headers: { Authorization: `Bearer ${workspaceToken}` },
  });
}

export async function generateWorkspaceBriefing(params: {
  overview: WorkspaceOverview;
  focusPrompt?: string;
  specialistName?: string;
  specialistPrompt?: string;
}): Promise<string> {
  const data = await postJson<{ briefing: string }>('/api/workspace/ai-brief', params);
  return data.briefing;
}

export async function createGmailDraft(
  workspaceToken: string,
  payload: { to: string; subject: string; body: string }
): Promise<void> {
  await postJson('/api/workspace/gmail/draft', payload, workspaceToken);
}

export async function sendGmailMessage(
  workspaceToken: string,
  payload: { to: string; subject: string; body: string }
): Promise<void> {
  await postJson('/api/workspace/gmail/send', payload, workspaceToken);
}

export async function createCalendarEvent(
  workspaceToken: string,
  payload: {
    summary: string;
    startIso: string;
    endIso: string;
    description?: string;
    location?: string;
  }
): Promise<void> {
  await postJson('/api/workspace/calendar/event', payload, workspaceToken);
}

export async function createGoogleTask(
  workspaceToken: string,
  payload: { title: string; notes?: string; dueIso?: string; taskListId?: string }
): Promise<void> {
  await postJson('/api/workspace/tasks/create', payload, workspaceToken);
}

export async function saveGoogleDriveDoc(
  workspaceToken: string,
  payload: { title: string; content: string }
): Promise<{ id?: string; name?: string; webViewLink?: string }> {
  const res = await postJson<{ file: { id?: string; name?: string; webViewLink?: string } }>(
    '/api/workspace/drive/save-doc',
    payload,
    workspaceToken
  );
  return res.file;
}

// ============================================================================
// WhatsApp & Telegram Customer Inbox Client Helpers (Bearer Firebase ID Token)
// ============================================================================
export async function fetchChannelsState(idToken: string): Promise<ChannelStateResponse> {
  return requestJson<ChannelStateResponse>('/api/channels/state', {
    headers: { Authorization: `Bearer ${idToken}` },
  });
}

export async function saveChannelConfig(
  idToken: string,
  platform: ChannelPlatform,
  settings: PlatformAutoReplySettings
): Promise<void> {
  await postJson('/api/channels/config', { platform, settings }, idToken);
}

export async function sendChannelReply(
  idToken: string,
  threadId: string,
  text: string
): Promise<{ thread: ChannelThread; deliveredExternally: boolean; deliveryNote?: string }> {
  return postJson('/api/channels/reply', { threadId, text }, idToken);
}

export async function simulateInboundChannelMessage(
  idToken: string,
  params: { platform: ChannelPlatform; customerName: string; messageText: string }
): Promise<{ thread: ChannelThread }> {
  return postJson('/api/channels/test-inbound', params, idToken);
}

export async function deleteChannelThread(idToken: string, threadId: string): Promise<void> {
  await requestJson(`/api/channels/threads/${encodeURIComponent(threadId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${idToken}` },
  });
}

export async function registerTelegramWebhook(
  idToken: string
): Promise<{ ok: boolean; webhookUrl: string; description?: string }> {
  return postJson('/api/channels/telegram/register-webhook', {}, idToken);
}

// ============================================================================
// Multi-Industry Business OS AI Helpers
// ============================================================================
export interface OpsAutopilotResponse {
  executiveSummary: string;
  suggestedTasks: Array<{
    title: string;
    deadline: string;
    department: string;
    priority: 'approval-required' | 'transfer-due' | 'expiry-followup' | 'restock' | 'routine';
    amountRm: number;
    recipientLabel: string;
    aiDraftNote: string;
  }>;
}

export async function runOpsAutopilot(params: {
  businessName: string;
  industrySubtitle: string;
  currency: string;
  ownerInstruction?: string;
  language?: 'ms' | 'en';
  snapshot: Record<string, unknown>;
}): Promise<OpsAutopilotResponse> {
  return postJson<OpsAutopilotResponse>('/api/ops/ai-autopilot', params);
}

export async function draftRenewalFollowup(params: {
  businessName: string;
  customerName: string;
  referenceCode: string;
  expiryType: string;
  expiryDate: string;
  estimatedValue: number;
  currency: string;
  language?: 'ms' | 'en';
}): Promise<string> {
  const res = await postJson<{ message: string }>('/api/ops/draft-renewal-message', params);
  return res.message;
}

export interface GeneratedIndustryBlueprint {
  businessName: string;
  industrySubtitle: string;
  entityALabel: string;
  entityBLabel: string;
  recordCodeLabel: string;
  expiryCategoryLabel: string;
  catalog: Array<{
    name: string;
    category: 'service' | 'product' | 'vendor';
    price: number;
    entitySlot: 'entityA' | 'entityB';
  }>;
  stock: Array<{
    name: string;
    unit: string;
    quantity: number;
    minLevel: number;
    unitCost: number;
    supplierName: string;
  }>;
  vendors: Array<{
    name: string;
    productType: string;
    contact: string;
    commissionRatePct: number;
  }>;
  staff: Array<{
    name: string;
    role: string;
    department: string;
    baseSalary: number;
    allowance: number;
    shiftLabel: string;
  }>;
}

export async function generateIndustryBlueprint(
  industryDescription: string,
  language: 'ms' | 'en' = 'ms'
): Promise<GeneratedIndustryBlueprint> {
  return postJson<GeneratedIndustryBlueprint>('/api/ops/industry-blueprint', {
    industryDescription,
    language,
  });
}

export interface GeneratedSocialCampaignBundle {
  title: string;
  caption: string;
  hashtags: string;
  posterSpec: {
    badgeText: string;
    headline: string;
    subheadline: string;
    priceTag: string;
    ctaText: string;
    footerContact: string;
    bullets: string[];
    theme: 'ocean-blue' | 'emerald-fresh' | 'sunset-promo' | 'midnight-gold' | 'crimson-urgent';
    motif: 'carwash' | 'workshop' | 'clinic' | 'food' | 'promo' | 'service';
    aspectRatio: '9:16' | '1:1' | '4:5' | '16:9';
  };
  videoScenes: Array<{
    id: string;
    label: string;
    headline: string;
    subtext: string;
    highlightBadge?: string;
    durationSec: number;
  }>;
  voiceoverScript: string;
}

export async function generateSocialCampaignPost(params: {
  businessName: string;
  industrySubtitle: string;
  platform: string;
  topic: string;
  catalogHighlights: string;
  contactInfo?: string;
  preferredAspect?: '9:16' | '1:1' | '4:5' | '16:9';
  language: 'ms' | 'en';
}): Promise<GeneratedSocialCampaignBundle> {
  return postJson<GeneratedSocialCampaignBundle>('/api/ops/generate-social-post', params);
}

export async function draftJobOrInvoiceWhatsapp(params: {
  businessName: string;
  kind: 'quote' | 'invoice' | 'job-ready';
  customerName: string;
  referenceCode: string;
  docOrTicketNo: string;
  amount: number;
  currency: string;
  paymentLinkUrl?: string;
  language: 'ms' | 'en';
}): Promise<string> {
  const res = await postJson<{ message: string }>('/api/ops/draft-job-or-invoice-msg', params);
  return res.message;
}

export async function generateOfficialLetter(params: {
  businessName: string;
  industrySubtitle: string;
  category: string;
  recipientName: string;
  recipientRole?: string;
  contextNotes: string;
  language: 'ms' | 'en';
}): Promise<{ subject: string; body: string }> {
  return postJson<{ subject: string; body: string }>('/api/ops/generate-letter', params);
}

export interface OpsComplianceAuditResult {
  summary: string;
  missingRequirements: Array<{
    standard:
      | 'ISO 9001'
      | 'ISO 45001 / OSH'
      | 'ISO 14001'
      | 'ISO 22000 / Halal'
      | 'Building & Architect'
      | 'Legal & Licensing'
      | 'App Build & PDPA Security';
    requirement: string;
    requiredEvidence: string;
    ownerDept: string;
  }>;
}

export async function runComplianceAudit(params: {
  businessName: string;
  industrySubtitle: string;
  existingItems: Array<{ standard: string; requirement: string; status: string }>;
  focusArea?: string;
  language: 'ms' | 'en';
}): Promise<OpsComplianceAuditResult> {
  return postJson<OpsComplianceAuditResult>('/api/ops/audit-compliance', params);
}

// ============================================================================
// Public Customer Website & MyKad / VIN Gemini OCR Helpers
// ============================================================================
export interface PublicSiteFetchResponse {
  config: {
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
  };
  matches: Array<{
    ticketNo: string;
    plateOrRef: string;
    serviceRequested: string;
    stage: string;
    updatedAt: string;
  }>;
}

export async function fetchPublicSite(queryStr?: string): Promise<PublicSiteFetchResponse> {
  const qs = queryStr ? `?q=${encodeURIComponent(queryStr)}` : '';
  return requestJson<PublicSiteFetchResponse>(`/api/public/site${qs}`);
}

export async function submitPublicSiteBooking(payload: {
  unitSlug: 'carwash-roadtax' | 'workshop' | 'teega';
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  plateOrRef: string;
  serviceRequested: string;
  preferredDateTime: string;
  notes: string;
}): Promise<{
  ok: boolean;
  booking: { id: string; bookingNo: string; customerEmail?: string };
  confirmationSubject?: string;
  confirmationEmailText?: string;
}> {
  return postJson('/api/public/booking', payload);
}

export async function syncPublicSiteConfig(
  idToken: string,
  payload: {
    config: PublicSiteFetchResponse['config'];
    tickets: Array<{
      ticketNo: string;
      plateOrRef: string;
      serviceRequested: string;
      stage: string;
      updatedAt: string;
    }>;
  }
): Promise<void> {
  await postJson('/api/public/site/sync-config', payload, idToken);
}

export async function fetchPublicSiteBookings(idToken: string): Promise<{
  bookings: Array<{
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
  }>;
}> {
  return requestJson('/api/public/bookings', {
    headers: { Authorization: `Bearer ${idToken}` },
  });
}

export async function decidePublicSiteBooking(
  idToken: string,
  bookingId: string,
  decision: 'approved' | 'rejected'
): Promise<void> {
  await postJson(`/api/public/bookings/${encodeURIComponent(bookingId)}/decision`, { decision }, idToken);
}

export async function scanIcOrVinWithAi(params: {
  imageBase64: string;
  mimeType: string;
  scanMode: 'mykad' | 'vin';
}): Promise<{
  fullName: string;
  icNumber: string;
  address: string;
  plateNo: string;
  vinChassis: string;
  confidenceNote: string;
}> {
  return postJson('/api/ops/scan-ic-vin', params);
}

export async function verifyProofPhotoWithAi(params: {
  imageBase64: string;
  mimeType: string;
  contextType: 'attendance' | 'task';
  label: string;
  gpsSummary?: string;
  language: 'ms' | 'en';
}): Promise<{ status: 'Verified' | 'Flagged'; reason: string }> {
  return postJson('/api/ops/verify-proof-photo', params);
}

export interface QueuedTeamInboxEvent {
  id: string;
  unitId: string;
  customerName: string;
  customerPhone: string;
  companyName?: string;
  referenceCode?: string;
  channel: 'whatsapp' | 'whatsapp-call' | 'public-web' | 'walkin';
  text: string;
  callDurationSec?: number;
  receivedAt: string;
}

export async function fetchTeamInboxWebhookEvents(unitId: string): Promise<QueuedTeamInboxEvent[]> {
  const res = await requestJson<{ events: QueuedTeamInboxEvent[] }>(
    `/api/ops/team-inbox-events?unitId=${encodeURIComponent(unitId)}`
  );
  return Array.isArray(res.events) ? res.events : [];
}

export async function ackTeamInboxWebhookEvents(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await postJson('/api/ops/team-inbox-events/ack', { ids });
}

export async function dispatchAutomationWebhook(params: {
  webhookUrl: string;
  secret?: string;
  eventName: string;
  payload: Record<string, unknown>;
}): Promise<{ ok: boolean; statusCode: number; responsePreview: string }> {
  return postJson('/api/ops/webhook-dispatch', params);
}

export async function requestInboxAiAssist(params: {
  businessName: string;
  customerName: string;
  referenceCode?: string;
  conversationTranscript: string;
  catalogSummary: string;
  currency: string;
  language: 'ms' | 'en';
}): Promise<{
  replyDraft: string;
  callSummary: string;
  suggestedDealStage: string;
  suggestedQuoteTitle: string;
  suggestedQuoteAmount: number;
}> {
  return postJson('/api/ops/inbox-ai-assist', params);
}

export async function scanVehiclePlateAndPhotoWithAi(params: {
  imageBase64: string;
  mimeType: string;
}): Promise<{
  plateNo: string;
  makeModel: string;
  vehicleColor: string;
  conditionNote: string;
}> {
  return postJson('/api/ops/scan-vehicle', params);
}

export interface ScannedProductResult {
  productName: string;
  brand: string;
  category: string;
  skuCode: string;
  barcode: string;
  unit: string;
  packSize: string;
  batchNo: string;
  expiryDate: string;
  compatibleModels: string;
  suggestedSupplier: string;
  suggestedMinLevel: number;
  detectedPrice: number;
  descriptionNote: string;
}

export async function scanProductPhotoWithAi(params: {
  imageBase64: string;
  mimeType: string;
  industryHint?: string;
}): Promise<ScannedProductResult> {
  return postJson('/api/ops/scan-product', params);
}

export interface OnlineBizRemixResult {
  captionPost: string;
  posterCopy: string;
  videoScript916: string;
  voiceoverScript: string;
  replyPaymentScript: string;
  objectionFaq: string;
  paymentConfirmAndHqOrder: string;
  platformVariants?: string;
  commentReplies?: string;
}

export async function remixOnlineBizContentWithAi(params: {
  brandName: string;
  brandTone: string;
  mode: string;
  fulfillmentMode: string;
  hqWebsiteUrl: string;
  agentCode: string;
  affiliateUrl: string;
  rawMaterialText: string;
  productFocus: string;
  bankName: string;
  accountNo: string;
  accountHolder: string;
  duitNowNote: string;
  postageSm: number;
  postageSs: number;
  imageBase64?: string;
  mimeType?: string;
  language: 'ms' | 'en';
}): Promise<OnlineBizRemixResult> {
  return postJson('/api/ops/online-biz-remix', params);
}

export interface HqUrlCheckResult {
  url: string;
  httpStatus: number;
  pageTitle: string;
  stockStatus: 'in-stock' | 'low-stock' | 'out-of-stock' | 'unknown';
  stockSummary: string;
  detectedPriceText: string;
  extractedHighlights: string;
  suggestedPostAngle: string;
  checkedAt: string;
}

export async function checkHqUrlWithAi(params: {
  url: string;
  brandName?: string;
  language: 'ms' | 'en';
}): Promise<HqUrlCheckResult> {
  return postJson('/api/ops/check-hq-url', params);
}
