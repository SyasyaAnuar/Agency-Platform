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

export async function generateSocialCampaignPost(params: {
  businessName: string;
  industrySubtitle: string;
  platform: string;
  topic: string;
  catalogHighlights: string;
  language: 'ms' | 'en';
}): Promise<{ title: string; caption: string; hashtags: string }> {
  return postJson<{ title: string; caption: string; hashtags: string }>('/api/ops/generate-social-post', params);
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

