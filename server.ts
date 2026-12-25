import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { flushServerStore, getStored, initServerStore, setStored } from './serverStore.ts';

const PORT = Number(process.env.PORT || 3000);
const MODEL_NAME = 'gemini-4-hydrogen';

// Load Firebase Project ID for verifying Firebase ID Tokens on /api/channels/* management routes
let FIREBASE_PROJECT_ID = '';
let FIREBASE_DATABASE_ID = '';
try {
  const cfgPath = path.resolve(import.meta.dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
    FIREBASE_PROJECT_ID = String(parsed.projectId || '').trim();
    FIREBASE_DATABASE_ID = String((parsed as { firestoreDatabaseId?: string }).firestoreDatabaseId || '').trim();
  }
} catch {
  FIREBASE_PROJECT_ID = '';
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY was not found. Please check Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('GEMINI_API_KEY')) {
    return { status: 503, message: msg };
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'AI quota limit temporarily reached. Please try again in a moment.',
    };
  }
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'Gemini API key is invalid or unauthorized. Please check Settings > Secrets.',
    };
  }
  return {
    status: 500,
    message: msg || 'Failed to process AI agent request.',
  };
}

// ============================================================================
// Firebase ID Token Verifier (No Admin IAM needed)
// ============================================================================
interface CachedCerts {
  certs: Record<string, string>;
  expiresAt: number;
}
let cachedCerts: CachedCerts | null = null;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && cachedCerts.expiresAt > now) {
    return cachedCerts.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Failed to fetch Firebase public certificates.');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  const certs = (await resp.json()) as Record<string, string>;
  cachedCerts = {
    certs,
    expiresAt: now + Math.max(60, maxAgeSec) * 1000,
  };
  return certs;
}

function base64UrlToBuffer(b64url: string): Buffer {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

interface VerifiedFirebaseToken {
  uid: string;
  email: string;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseToken> {
  if (!FIREBASE_PROJECT_ID) {
    throw new Error('Firebase project configuration missing on server.');
  }
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid token format.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(base64UrlToBuffer(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token algorithm or missing key ID.');
  }

  const certs = await getFirebasePublicCerts();
  const pem = certs[header.kid];
  if (!pem) {
    throw new Error('Unknown signing key.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  const isValidSig = verifier.verify(pem, base64UrlToBuffer(sigB64));
  if (!isValidSig) {
    throw new Error('Invalid token signature.');
  }

  const payload = JSON.parse(base64UrlToBuffer(payloadB64).toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  };

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== FIREBASE_PROJECT_ID) {
    throw new Error('Token audience mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    throw new Error('Token issuer mismatch.');
  }
  if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) {
    throw new Error('Invalid token subject.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Token expired.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Invalid token issued-at timestamp.');
  }
  if (payload.email_verified !== true) {
    throw new Error('Email verification required.');
  }

  return {
    uid: payload.sub,
    email: String(payload.email || ''),
  };
}

interface AuthedRequest extends Request {
  firebaseUser?: VerifiedFirebaseToken;
  rawBody?: Buffer;
}

async function requireVerifiedFirebaseUser(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Please sign in with Google to access the Business Chat Inbox.' });
      return;
    }
    const token = authHeader.slice(7).trim();
    if (!token) {
      res.status(401).json({ error: 'Missing authentication token.' });
      return;
    }
    req.firebaseUser = await verifyFirebaseIdToken(token);
    next();
  } catch (err) {
    res.status(401).json({
      error: err instanceof Error ? err.message : 'Unauthorized request.',
    });
  }
}

// ============================================================================
// Google Workspace Proxy Helpers
// ============================================================================
const ALLOWED_GOOGLE_API_PREFIXES = [
  'https://gmail.googleapis.com/',
  'https://www.googleapis.com/',
  'https://sheets.googleapis.com/',
  'https://tasks.googleapis.com/',
];

function extractBearerToken(req: Request): string | null {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  return token.length > 10 ? token : null;
}

function sanitizeEmailHeader(val: string, maxLen = 200): string {
  return val.replace(/[\r\n]+/g, ' ').trim().slice(0, maxLen);
}

async function googleWorkspaceFetch(
  url: string,
  accessToken: string,
  init?: RequestInit
): Promise<globalThis.Response> {
  if (!ALLOWED_GOOGLE_API_PREFIXES.some((prefix) => url.startsWith(prefix))) {
    throw new Error('Blocked outbound request URL.');
  }
  return fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers || {}),
    },
  });
}

// ============================================================================
// WhatsApp, Telegram & Messenger Channel Persistence (Strict Path Confinement)
// ============================================================================
type ChannelPlatformServer = 'whatsapp' | 'telegram' | 'messenger';

type ChannelDepartmentServer =
  | 'Sales'
  | 'Admin & Scheduling'
  | 'Finance & Payment'
  | 'HR & Staff'
  | 'Media & Socials'
  | 'Technical'
  | 'General';

type ChannelUrgencyServer = 'routine' | 'needs-owner-info' | 'urgent-escalation';

interface StoredPlatformSettings {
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

interface StoredChannelConfig {
  whatsapp: StoredPlatformSettings;
  telegram: StoredPlatformSettings;
  messenger: StoredPlatformSettings;
}

interface StoredChannelMessage {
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

interface StoredChannelThread {
  id: string;
  platform: ChannelPlatformServer;
  customerId: string;
  customerName: string;
  customerHandle: string;
  lastMessageAt: string;
  unreadCount: number;
  senderRole?: 'customer' | 'staff';
  department?: ChannelDepartmentServer;
  urgency?: ChannelUrgencyServer;
  ownerBrief?: string;
  pendingDraft: string | null;
  pendingAgentName: string | null;
  messages: StoredChannelMessage[];
}

interface ChannelsStoreData {
  ownerUid: string | null;
  config: StoredChannelConfig;
  threads: StoredChannelThread[];
}

const DATA_DIR = path.resolve(import.meta.dirname, 'data');
const STORE_KEYS = ['channels', 'public_site', 'team_inbox_events'];

interface StoredPublicSiteConfig {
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

interface StoredPublicBooking {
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

interface StoredPublicTicketStatus {
  ticketNo: string;
  plateOrRef: string;
  serviceRequested: string;
  stage: string;
  updatedAt: string;
}

interface PublicSiteStoreData {
  ownerUid: string | null;
  config: StoredPublicSiteConfig;
  bookings: StoredPublicBooking[];
  tickets: StoredPublicTicketStatus[];
}

const DEFAULT_PUBLIC_SITE_STORE: PublicSiteStoreData = {
  ownerUid: null,
  config: {
    enabled: true,
    siteName: 'Pusat Servis, Cuci Kereta & Roadtax Sungai Bertih',
    tagline: 'Tempahan cuci kereta, bengkel 45-titik pemeriksaan, pembaharuan roadtax/Puspakom & rak snek Teega.',
    locationLabel: 'Sungai Bertih, Klang, Selangor',
    whatsappPhone: '60123456789',
    telegramHandle: '',
    operatingHoursText: 'Setiap hari 10:00 pagi – 10:00 malam (Jumaat rehat solat Jumaat 12:45 – 14:45)',
    carwashSpotlight: 'Snow Wash + Vacuum · Gambar 4 sisi sebelum mula kerja · Kunci dihantar dalam bakul kaunter · Kad setia cuci percuma.',
    workshopSpotlight: 'Pemeriksaan Foreman 45-Titik · Sedia semakan Puspakom 21-Titik · Padanan minyak enjin & alat ganti ikut model.',
    teegaSpotlight: 'Snek Teega House of Snack (Harga Semenanjung RM & Sabah/Sarawak RM SS) · Pertanyaan ejen & konsainan.',
  },
  bookings: [],
  tickets: [],
};

function readPublicSiteStore(): PublicSiteStoreData {
  try {
    const parsed = getStored<Partial<PublicSiteStoreData>>('public_site');
    if (!parsed) {
      return structuredClone(DEFAULT_PUBLIC_SITE_STORE);
    }
    return {
      ownerUid: typeof parsed.ownerUid === 'string' ? parsed.ownerUid : null,
      config: { ...DEFAULT_PUBLIC_SITE_STORE.config, ...(parsed.config || {}) },
      bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
      tickets: Array.isArray(parsed.tickets) ? parsed.tickets : [],
    };
  } catch {
    return structuredClone(DEFAULT_PUBLIC_SITE_STORE);
  }
}

function writePublicSiteStore(store: PublicSiteStoreData): void {
  const safeStore: PublicSiteStoreData = {
    ownerUid: store.ownerUid,
    config: store.config,
    bookings: store.bookings.slice(0, 120),
    tickets: store.tickets.slice(0, 120),
  };
  setStored('public_site', safeStore);
}

const DEFAULT_CHANNELS_STORE: ChannelsStoreData = {
  ownerUid: null,
  config: {
    whatsapp: {
      autoReplyEnabled: false,
      assignedAgentId: 'offer-lead-gen',
      assignedAgentName: 'Offer & Lead Gen Strategist',
      assignedAgentPrompt:
        'You act as the business AI front-desk & triage coordinator on WhatsApp. Handle customer and staff questions politely without disturbing the owner unnecessarily, match the sender language (Malay or English), route to the right department, and summarize for the owner.',
      businessContext: '',
      departmentDirectory: '',
      signatureLine: '',
      displayLabel: 'Business WhatsApp (Not Set Yet)',
      externalId: '',
    },
    telegram: {
      autoReplyEnabled: false,
      assignedAgentId: 'product-strategist',
      assignedAgentName: 'Product Strategist',
      assignedAgentPrompt:
        'You act as the business AI front-desk & triage coordinator on Telegram. Answer customer or staff questions clearly, route to the right department, and keep routine questions off the owner.',
      businessContext: '',
      departmentDirectory: '',
      signatureLine: '',
      displayLabel: 'Business Telegram Bot',
      externalId: '',
    },
    messenger: {
      autoReplyEnabled: false,
      assignedAgentId: 'offer-lead-gen',
      assignedAgentName: 'Offer & Lead Gen Strategist',
      assignedAgentPrompt:
        'You act as the business AI front-desk & triage coordinator on Facebook Messenger. Answer clearly, route to the right department, and summarize cleanly for the owner.',
      businessContext: '',
      departmentDirectory: '',
      signatureLine: '',
      displayLabel: 'Facebook Page Messenger',
      externalId: '',
    },
  },
  threads: [],
};

function readChannelsStore(): ChannelsStoreData {
  try {
    const parsed = getStored<Partial<ChannelsStoreData>>('channels');
    if (!parsed) {
      return structuredClone(DEFAULT_CHANNELS_STORE);
    }
    return {
      ownerUid: typeof parsed.ownerUid === 'string' ? parsed.ownerUid : null,
      config: {
        whatsapp: {
          ...DEFAULT_CHANNELS_STORE.config.whatsapp,
          ...(parsed.config?.whatsapp || {}),
        },
        telegram: {
          ...DEFAULT_CHANNELS_STORE.config.telegram,
          ...(parsed.config?.telegram || {}),
        },
        messenger: {
          ...DEFAULT_CHANNELS_STORE.config.messenger,
          ...(parsed.config?.messenger || {}),
        },
      },
      threads: Array.isArray(parsed.threads) ? parsed.threads : [],
    };
  } catch {
    return structuredClone(DEFAULT_CHANNELS_STORE);
  }
}

function writeChannelsStore(store: ChannelsStoreData): void {
  const clamped: ChannelsStoreData = {
    ownerUid: store.ownerUid,
    config: store.config,
    threads: store.threads.slice(0, 80).map((t) => ({
      ...t,
      messages: t.messages.slice(-50),
    })),
  };
  setStored('channels', clamped);
}

function timingSafeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

interface TriageReplyResult {
  reply: string;
  senderRole: 'customer' | 'staff';
  department: ChannelDepartmentServer;
  urgency: ChannelUrgencyServer;
  ownerBrief: string;
}

async function generateChannelSpecialistReply(params: {
  platform: ChannelPlatformServer;
  settings: StoredPlatformSettings;
  customerName: string;
  inboundText: string;
  history: StoredChannelMessage[];
}): Promise<TriageReplyResult> {
  const ai = getAiClient();
  const recentHistory = params.history
    .slice(-8)
    .map((m) => `${m.direction === 'inbound' ? params.customerName : params.settings.assignedAgentName}: ${m.text}`)
    .join('\n');

  const channelLabel =
    params.platform === 'whatsapp'
      ? 'WhatsApp Business'
      : params.platform === 'telegram'
      ? 'Telegram'
      : 'Facebook Messenger';

  const prompt = [
    `Channel: ${channelLabel}`,
    params.settings.businessContext
      ? `Business Context & FAQ:\n${params.settings.businessContext}`
      : 'Business Context: Reply professionally as the business AI front-desk coordinator. Never invent fake prices or unconfirmed policies; if details are missing, politely route or log for confirmation.',
    params.settings.departmentDirectory
      ? `Department Contacts & Handoff Rules:\n${params.settings.departmentDirectory}`
      : 'Department Directory: Mention the relevant department name clearly (Sales, Admin & Scheduling, Finance & Payment, HR & Staff, Media & Socials, or Technical).',
    recentHistory ? `Recent Thread:\n${recentHistory}` : '',
    `Latest Message from ${params.customerName}:\n"${params.inboundText}"`,
    'Detect whether the sender is a customer or internal staff member, assign the most relevant department, evaluate whether the owner genuinely needs to be notified urgently or if this is handled smoothly without disturbing the owner, write a crisp 1-sentence ownerBrief for the boss, and write the reply in the sender language (Malay or English, under 140 words, plain chat text).',
  ]
    .filter(Boolean)
    .join('\n\n');

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction:
        params.settings.assignedAgentPrompt ||
        `You are ${params.settings.assignedAgentName}, acting as the company AI receptionist & department router.`,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          senderRole: { type: Type.STRING, enum: ['customer', 'staff'] },
          department: {
            type: Type.STRING,
            enum: [
              'Sales',
              'Admin & Scheduling',
              'Finance & Payment',
              'HR & Staff',
              'Media & Socials',
              'Technical',
              'General',
            ],
          },
          urgency: {
            type: Type.STRING,
            enum: ['routine', 'needs-owner-info', 'urgent-escalation'],
          },
          ownerBrief: {
            type: Type.STRING,
            description: 'One crisp sentence summarizing the inquiry and department handoff for the business owner.',
          },
          reply: {
            type: Type.STRING,
            description: 'Exact helpful reply message to send to the customer or staff member.',
          },
        },
        required: ['senderRole', 'department', 'urgency', 'ownerBrief', 'reply'],
      },
    },
  });

  let parsed: Partial<TriageReplyResult> = {};
  try {
    parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<TriageReplyResult>;
  } catch {
    parsed = { reply: (response.text ?? '').trim() };
  }

  let reply = String(parsed.reply || '').trim() || 'Terima kasih atas mesej anda. Pasukan kami sedang meneliti permintaan ini.';
  if (params.settings.signatureLine.trim()) {
    reply = `${reply}\n\n${params.settings.signatureLine.trim()}`;
  }

  return {
    reply,
    senderRole: parsed.senderRole === 'staff' ? 'staff' : 'customer',
    department: parsed.department || 'General',
    urgency: parsed.urgency || 'routine',
    ownerBrief: String(parsed.ownerBrief || 'Handled by AI receptionist.').slice(0, 240),
  };
}

async function dispatchWhatsAppOutbound(
  toPhoneNumber: string,
  text: string,
  fallbackPhoneNumberId?: string
): Promise<{ ok: boolean; error?: string }> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID || fallbackPhoneNumberId || '';
  if (!token || !phoneNumberId) {
    return {
      ok: false,
      error: 'WHATSAPP_ACCESS_TOKEN (in Secrets) and WhatsApp Phone Number ID (in app or Secrets) are required.',
    };
  }
  const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: toPhoneNumber,
      type: 'text',
      text: { body: text.slice(0, 4000) },
    }),
  });
  if (!resp.ok) {
    const errBody = await resp.text().catch(() => '');
    return { ok: false, error: `Meta Graph API error (${resp.status}): ${errBody.slice(0, 200)}` };
  }
  return { ok: true };
}

async function dispatchTelegramOutbound(chatId: string, text: string): Promise<{ ok: boolean; error?: string }> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    return { ok: false, error: 'TELEGRAM_BOT_TOKEN is not configured on server.' };
  }
  const url = `https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: text.slice(0, 4000),
    }),
  });
  if (!resp.ok) {
    const errBody = await resp.text().catch(() => '');
    return { ok: false, error: `Telegram Bot API error (${resp.status}): ${errBody.slice(0, 200)}` };
  }
  return { ok: true };
}

async function dispatchMessengerOutbound(psid: string, text: string): Promise<{ ok: boolean; error?: string }> {
  const token = process.env.MESSENGER_PAGE_ACCESS_TOKEN;
  if (!token) {
    return { ok: false, error: 'MESSENGER_PAGE_ACCESS_TOKEN is not configured in Settings > Secrets.' };
  }
  const url = 'https://graph.facebook.com/v21.0/me/messages';
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_type: 'RESPONSE',
      recipient: { id: psid },
      message: { text: text.slice(0, 2000) },
    }),
  });
  if (!resp.ok) {
    const errBody = await resp.text().catch(() => '');
    return { ok: false, error: `Messenger API error (${resp.status}): ${errBody.slice(0, 200)}` };
  }
  return { ok: true };
}

interface IncomingHistoryItem {
  role: 'user' | 'agent';
  text: string;
}

async function startServer() {
  await initServerStore({
    dataDir: DATA_DIR,
    keys: STORE_KEYS,
    projectId: FIREBASE_PROJECT_ID,
    databaseId: FIREBASE_DATABASE_ID,
  });
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.on(signal, () => {
      flushServerStore().finally(() => process.exit(0));
    });
  }
  const app = express();
  // Health check for the host (Render pings this) - no data, no auth.
  app.get('/healthz', (_req, res) => {
    res.json({ ok: true });
  });
  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        (req as AuthedRequest).rawBody = buf;
      },
    })
  );

  // ----------------------------------------------------------------------------
  // Basic hardening: proxy-aware client IP, security headers, and a per-IP rate
  // limit on the routes that spend Gemini quota. Webhooks are exempt because
  // platforms (WhatsApp/Telegram/Messenger) retry and must never be throttled.
  // ----------------------------------------------------------------------------
  app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  const RATE_WINDOW_MS = 60_000;
  const RATE_MAX_PER_WINDOW = Number(process.env.API_RATE_LIMIT_PER_MIN || 30);
  const rateHits = new Map<string, number[]>();
  setInterval(() => {
    const cutoff = Date.now() - RATE_WINDOW_MS;
    for (const [key, hits] of rateHits) {
      const recent = hits.filter((t) => t > cutoff);
      if (recent.length === 0) rateHits.delete(key);
      else rateHits.set(key, recent);
    }
  }, RATE_WINDOW_MS).unref();

  app.use(['/api/ai', '/api/ops', '/api/workspace'], (req, res, next) => {
    if (req.method !== 'POST') {
      next();
      return;
    }
    if (req.path.includes('/webhook')) {
      next();
      return;
    }
    const key = req.ip || 'unknown';
    const now = Date.now();
    const recent = (rateHits.get(key) || []).filter((t) => t > now - RATE_WINDOW_MS);
    if (recent.length >= RATE_MAX_PER_WINDOW) {
      res.status(429).json({ error: 'Terlalu banyak permintaan. Sila cuba lagi sebentar. / Too many requests, please retry shortly.' });
      return;
    }
    recent.push(now);
    rateHits.set(key, recent);
    next();
  });

  // AI and ops routes spend Gemini quota and touch business data: require a
  // verified Firebase sign-in. Set API_ALLOW_ANON=1 only for a trusted kiosk
  // deployment that cannot sign in with Google.
  if (process.env.API_ALLOW_ANON !== '1') {
    app.use(['/api/ai', '/api/ops'], (req: AuthedRequest, res: Response, next: NextFunction) => {
      if (req.path.includes('/webhook')) {
        next();
        return;
      }
      const hasBearer = (req.headers.authorization || '').startsWith('Bearer ');
      if (!hasBearer) {
        res.status(401).json({
          error: 'Sila log masuk dengan Google dahulu untuk guna ciri AI. / Please sign in with Google to use AI features.',
        });
        return;
      }
      void requireVerifiedFirebaseUser(req, res, next);
    });
  }

  // ============================================================================
  // 1. AI Agent Studio / Squads / Discussion Rooms Routes
  // ============================================================================
  app.post('/api/ai/agent-chat', async (req, res) => {
    try {
      const agentName = String(req.body?.agentName || 'Specialist Agent').trim();
      const systemPrompt = String(req.body?.systemPrompt || '').trim();
      const message = String(req.body?.message || '').trim();
      const mobileCompact = Boolean(req.body?.mobileCompact);
      const rawHistory = Array.isArray(req.body?.history)
        ? (req.body.history as IncomingHistoryItem[])
        : [];

      if (!message) {
        res.status(400).json({ error: 'Please enter a prompt or pick a deliverable starter.' });
        return;
      }

      const historyText = rawHistory
        .slice(-10)
        .map((turn) => `${turn.role === 'user' ? 'User' : agentName}: ${String(turn.text || '').slice(0, 3000)}`)
        .join('\n\n');

      const formattingNote = mobileCompact
        ? '\n\nMobile Output Formatting Rule: Keep headings short, avoid wide markdown tables that break on 375px phone screens (use clean structured bullet lists instead), and lead with the concrete deliverable immediately.'
        : '\n\nFormatting Rule: Lead directly with the concrete deliverable using clean Markdown headings and scannable lists.';

      const contents = historyText
        ? `Previous Conversation:\n${historyText}\n\nLatest User Request:\n${message}`
        : message;

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: `${systemPrompt || `You are ${agentName}, a specialized expert AI agent.`}${formattingNote}`,
        },
      });

      res.json({ reply: (response.text ?? '').trim() });
    } catch (err) {
      const info = formatGeminiError(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  app.post('/api/ai/squad-step', async (req, res) => {
    try {
      const agentName = String(req.body?.agentName || 'Specialist').trim();
      const systemPrompt = String(req.body?.systemPrompt || '').trim();
      const brief = String(req.body?.brief || '').trim();
      const stepIndex = Number(req.body?.stepIndex || 0);
      const totalSteps = Number(req.body?.totalSteps || 1);
      const priorOutputs = Array.isArray(req.body?.priorOutputs)
        ? (req.body.priorOutputs as Array<{ agentName: string; output: string }>)
        : [];

      if (!brief) {
        res.status(400).json({ error: 'Please provide a project brief for the squad.' });
        return;
      }

      const handoffContext = priorOutputs
        .map(
          (item, idx) =>
            `--- Handoff from Step ${idx + 1}: ${String(item.agentName)} ---\n${String(item.output).slice(0, 3500)}`
        )
        .join('\n\n');

      const contents = handoffContext
        ? `Project Brief:\n${brief}\n\nPrior Squad Handoffs:\n${handoffContext}\n\nYour turn (Step ${stepIndex + 1} of ${totalSteps} as ${agentName}): Build directly on the prior handoffs without repeating them verbatim. Deliver your specialized artifact clearly and concisely for mobile and desktop reading.`
        : `Project Brief:\n${brief}\n\nYour turn (Step ${stepIndex + 1} of ${totalSteps} as ${agentName}): Produce your foundational specialized deliverable so the next agent in the squad can build on it.`;

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: `${systemPrompt}\n\nSquad Handoff Rule: Keep output focused, scannable on mobile phones (avoid wide multi-column tables), and actionable (250-450 words).`,
        },
      });

      res.json({ output: (response.text ?? '').trim() });
    } catch (err) {
      const info = formatGeminiError(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  app.post('/api/ai/room-step', async (req, res) => {
    try {
      const roomTitle = String(req.body?.roomTitle || 'Discussion Room').trim().slice(0, 120);
      const projectContext = String(req.body?.projectContext || '').trim().slice(0, 3000);
      const workspaceSummary = String(req.body?.workspaceSummary || '').trim().slice(0, 4000);
      const agentName = String(req.body?.agentName || 'Specialist').trim().slice(0, 100);
      const systemPrompt = String(req.body?.systemPrompt || '').trim().slice(0, 6000);
      const userPrompt = String(req.body?.userPrompt || '').trim().slice(0, 4000);
      const otherParticipants = Array.isArray(req.body?.otherParticipants)
        ? (req.body.otherParticipants as string[]).map((s) => String(s).slice(0, 80)).slice(0, 8)
        : [];
      const threadHistory = Array.isArray(req.body?.threadHistory)
        ? (req.body.threadHistory as Array<{
            senderName: string;
            senderType: 'user' | 'agent';
            content: string;
          }>)
        : [];

      if (!userPrompt) {
        res.status(400).json({ error: 'Please enter a message or question for the room.' });
        return;
      }

      const historyBlock = threadHistory
        .slice(-14)
        .map(
          (m) =>
            `[${m.senderType === 'user' ? 'Owner' : `AI: ${String(m.senderName)}`}]\n${String(m.content).slice(0, 2000)}`
        )
        .join('\n\n');

      const contents = [
        `Room Topic / Project: ${roomTitle}`,
        projectContext ? `Project Brief & Goals:\n${projectContext}` : '',
        workspaceSummary ? `Live Business Context (Google Workspace):\n${workspaceSummary}` : '',
        otherParticipants.length > 0
          ? `Other AI Specialists in this Room: ${otherParticipants.join(', ')}`
          : '',
        historyBlock ? `Discussion So Far:\n${historyBlock}` : '',
        `Current Prompt from Owner:\n${userPrompt}`,
        `Respond in character as ${agentName}. React directly to the owner's prompt and build on (or constructively challenge) points already raised by earlier specialists in this discussion without repeating them. Keep it scannable for Android & desktop (140-320 words, clean bullet points).`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            systemPrompt ||
            `You are ${agentName}, collaborating in a multi-specialist project discussion room.`,
        },
      });

      res.json({ reply: (response.text ?? '').trim() });
    } catch (err) {
      const info = formatGeminiError(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  app.post('/api/ai/draft-agent', async (req, res) => {
    try {
      const idea = String(req.body?.idea || '').trim();
      const preferredDivision = String(req.body?.division || 'engineering').trim();

      if (!idea) {
        res.status(400).json({ error: 'Please describe the kind of specialist agent you want to create.' });
        return;
      }

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Preferred division hint: ${preferredDivision}\nUser idea for specialist agent: "${idea}"`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You design specialized AI agency personas modeled after msitarzewski/agency-agents, tailored to be fast and practical on Android mobile and desktop. Return a complete structured agent profile.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING, description: 'Memorable 2-3 word specialist title.' },
              division: {
                type: Type.STRING,
                enum: [
                  'engineering',
                  'design',
                  'marketing',
                  'product',
                  'project-management',
                  'research',
                  'sales',
                  'finance',
                  'paid-media',
                  'game-development',
                  'gis',
                  'healthcare',
                  'academic',
                  'integrations',
                ],
              },
              tagline: { type: Type.STRING, description: 'Sharp 1-sentence value proposition under 140 chars.' },
              personality: { type: Type.STRING, description: 'Voice, mindset, and core principles (2-3 sentences).' },
              processes: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 to 4 concrete numbered workflow steps.',
              },
              deliverableTitle: { type: Type.STRING, description: 'Name of the primary deliverable template.' },
              deliverablePrompt: {
                type: Type.STRING,
                description: 'One-tap starter prompt with [bracketed placeholder] for fast mobile use.',
              },
              androidHighlight: {
                type: Type.STRING,
                description: 'Short note on why this agent works smoothly on Android mobile.',
              },
              systemPrompt: {
                type: Type.STRING,
                description: 'Complete Markdown AGENT.md system instruction with Identity, Core Process, and Deliverable Format.',
              },
            },
            required: [
              'name',
              'division',
              'tagline',
              'personality',
              'processes',
              'deliverableTitle',
              'deliverablePrompt',
              'androidHighlight',
              'systemPrompt',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const info = formatGeminiError(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  // ============================================================================
  // 1b. Multi-Industry Business OS AI Autopilot Routes
  // ============================================================================
  app.post('/api/ops/ai-autopilot', async (req, res) => {
    try {
      const businessName = String(req.body?.businessName || 'My Business').slice(0, 120);
      const industrySubtitle = String(req.body?.industrySubtitle || '').slice(0, 200);
      const currency = String(req.body?.currency || 'RM').slice(0, 10);
      const lang = req.body?.language === 'en' ? 'English' : 'Bahasa Melayu (with clear business terms)';
      const snapshotJson = JSON.stringify(req.body?.snapshot || {}).slice(0, 14000);
      const ownerInstruction = String(req.body?.ownerInstruction || '').trim().slice(0, 600);

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: [
          `Business: ${businessName} (${industrySubtitle})`,
          `Currency: ${currency}`,
          `Preferred Output Language: ${lang}`,
          ownerInstruction ? `Owner Focus Note: ${ownerInstruction}` : '',
          `Live Operations Snapshot:\n${snapshotJson}`,
          `Analyze this live operations state. Summarize cleanly in ${lang} ONLY what matters right now: (1) Routine work already handled or tracked by the system/staff, (2) Exact Transfers or Approvals the Owner must decide on (with exact amounts), and (3) Up to 4 high-priority new reminder/approval tasks that are NOT already in the existing pending tasks list.`,
        ]
          .filter(Boolean)
          .join('\n\n'),
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are an AI Operations Director & Executive Assistant built to minimize manual owner intervention. The system handles daily POS, stock deduction, vendor math, and expiry tracking automatically; your job is to brief the owner concisely and only queue genuine approvals, bank transfers, restock POs, or urgent follow-ups.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executiveSummary: {
                type: Type.STRING,
                description:
                  'Concise scannable Markdown brief for mobile/desktop: what is under control vs what requires Owner approval or bank transfer today.',
              },
              suggestedTasks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING, description: 'Clear short task title e.g. Transfer bayaran vendor ...' },
                    deadline: { type: Type.STRING, description: 'YYYY-MM-DD' },
                    department: { type: Type.STRING, description: 'Finance & Payment, HR & Staff, Admin, Sales, or Stock' },
                    priority: {
                      type: Type.STRING,
                      enum: ['approval-required', 'transfer-due', 'expiry-followup', 'restock', 'routine'],
                    },
                    amountRm: { type: Type.NUMBER, description: 'Exact amount if money transfer/approval, else 0' },
                    recipientLabel: { type: Type.STRING, description: 'Vendor, staff, supplier, or customer name' },
                    aiDraftNote: {
                      type: Type.STRING,
                      description: 'Ready-to-send WhatsApp/order message or bank transfer reference note.',
                    },
                  },
                  required: ['title', 'deadline', 'department', 'priority', 'amountRm', 'recipientLabel', 'aiDraftNote'],
                },
              },
            },
            required: ['executiveSummary', 'suggestedTasks'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const info = formatGeminiError(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  app.post('/api/ops/draft-renewal-message', async (req, res) => {
    try {
      const businessName = String(req.body?.businessName || 'One-Stop Service').slice(0, 120);
      const customerName = String(req.body?.customerName || 'Pelanggan').slice(0, 120);
      const referenceCode = String(req.body?.referenceCode || '').slice(0, 80);
      const expiryType = String(req.body?.expiryType || 'Renewal').slice(0, 80);
      const expiryDate = String(req.body?.expiryDate || '').slice(0, 40);
      const estimatedValue = Number(req.body?.estimatedValue || 0);
      const currency = String(req.body?.currency || 'RM').slice(0, 10);
      const lang = req.body?.language === 'en' ? 'polite English' : 'natural Bahasa Melayu';

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Draft a warm, clear WhatsApp message in ${lang} from "${businessName}" to customer "${customerName}" reminding them that their ${expiryType} (${referenceCode || 'record'}) expires on ${expiryDate}. Estimated renewal fee: ${currency} ${estimatedValue.toFixed(2)}. Ask them to reply "SETUJU / PROCEED" so our staff/system can process the quote and renewal.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            `Write one concise, friendly WhatsApp message in ${lang}. No markdown headers, ready to copy-paste directly into WhatsApp.`,
        },
      });

      res.json({ message: (response.text ?? '').trim() });
    } catch (err) {
      const info = formatGeminiError(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  app.post('/api/ops/industry-blueprint', async (req, res) => {
    try {
      const industryDescription = String(req.body?.industryDescription || '').trim().slice(0, 500);
      const lang = req.body?.language === 'en' ? 'English' : 'Bahasa Melayu';
      if (!industryDescription) {
        res.status(400).json({ error: 'Please describe your business industry or services.' });
        return;
      }

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Generate a complete Business OS starter configuration in ${lang} for this industry: "${industryDescription}". Support SME operations (RM currency, optional multi-unit Entity A / Entity B split, stock tracking, vendor/supplier payouts, expiry/compliance renewals, and staff roles).`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'Design an accurate, practical daily operations & admin setup that fits the requested industry. Keep item names concise and realistic.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              businessName: { type: Type.STRING },
              industrySubtitle: { type: Type.STRING },
              entityALabel: { type: Type.STRING },
              entityBLabel: { type: Type.STRING },
              recordCodeLabel: { type: Type.STRING },
              expiryCategoryLabel: { type: Type.STRING },
              catalog: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    category: { type: Type.STRING, enum: ['service', 'product', 'vendor'] },
                    price: { type: Type.NUMBER },
                    entitySlot: { type: Type.STRING, enum: ['entityA', 'entityB'] },
                  },
                  required: ['name', 'category', 'price', 'entitySlot'],
                },
              },
              stock: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    unit: { type: Type.STRING },
                    quantity: { type: Type.NUMBER },
                    minLevel: { type: Type.NUMBER },
                    unitCost: { type: Type.NUMBER },
                    supplierName: { type: Type.STRING },
                  },
                  required: ['name', 'unit', 'quantity', 'minLevel', 'unitCost', 'supplierName'],
                },
              },
              vendors: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    productType: { type: Type.STRING },
                    contact: { type: Type.STRING },
                    commissionRatePct: { type: Type.NUMBER },
                  },
                  required: ['name', 'productType', 'contact', 'commissionRatePct'],
                },
              },
              staff: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    role: { type: Type.STRING },
                    department: { type: Type.STRING },
                    baseSalary: { type: Type.NUMBER },
                    allowance: { type: Type.NUMBER },
                    shiftLabel: { type: Type.STRING },
                  },
                  required: ['name', 'role', 'department', 'baseSalary', 'allowance', 'shiftLabel'],
                },
              },
            },
            required: [
              'businessName',
              'industrySubtitle',
              'entityALabel',
              'entityBLabel',
              'recordCodeLabel',
              'expiryCategoryLabel',
              'catalog',
              'stock',
              'vendors',
              'staff',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const info = formatGeminiError(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  app.post('/api/ops/generate-social-post', async (req, res) => {
    try {
      const businessName = String(req.body?.businessName || 'Business').slice(0, 120);
      const industrySubtitle = String(req.body?.industrySubtitle || '').slice(0, 200);
      const platform = String(req.body?.platform || 'TikTok').slice(0, 60);
      const topic = String(req.body?.topic || '').trim().slice(0, 400);
      const catalogHighlights = String(req.body?.catalogHighlights || '').slice(0, 500);
      const contactInfo = String(req.body?.contactInfo || '').slice(0, 140);
      const preferredAspectRaw = String(req.body?.preferredAspect || '').trim();
      const preferredAspect =
        preferredAspectRaw === '1:1' ||
        preferredAspectRaw === '4:5' ||
        preferredAspectRaw === '16:9' ||
        preferredAspectRaw === '9:16'
          ? preferredAspectRaw
          : platform === 'TikTok'
          ? '9:16'
          : platform === 'Instagram'
          ? '4:5'
          : '1:1';
      const lang = req.body?.language === 'en' ? 'English' : 'Bahasa Melayu (natural Malaysian SME marketing tone)';

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: [
          `Create a complete ${platform} social media marketing kit in ${lang} for "${businessName}" (${industrySubtitle}).`,
          `Short Description / Promo Focus: ${topic || 'Daily service promotion'}`,
          `Featured Offerings & Prices: ${catalogHighlights || 'Core services'}`,
          contactInfo ? `Contact / Booking Info: ${contactInfo}` : '',
          `Target Poster/Video Aspect Ratio: ${preferredAspect}`,
          `Return: (1) written post title, caption, hashtags; (2) crisp poster typography & visual spec (badgeText max 24 chars, punchy headline max 42 chars, subheadline max 72 chars, clear priceTag like "RM 18" or "DISKAUN 15%", ctaText max 28 chars, 3 concise benefit bullets, matching color theme and industry motif); (3) 4 dynamic short-video scenes (Hook -> Tawaran -> Harga/Bukti -> CTA, 3 seconds each = 12s reel) plus a natural 12-second voiceoverScript.`,
        ]
          .filter(Boolean)
          .join('\n'),
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are a practical SME Social Media Creative Director & Motion Designer. Generate punchy, high-converting poster text, short-video storyboard scenes, voiceover script, and social copy that fit cleanly on mobile posters and 9:16 vertical videos without word overflow.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              caption: { type: Type.STRING },
              hashtags: { type: Type.STRING },
              voiceoverScript: { type: Type.STRING },
              posterSpec: {
                type: Type.OBJECT,
                properties: {
                  badgeText: { type: Type.STRING },
                  headline: { type: Type.STRING },
                  subheadline: { type: Type.STRING },
                  priceTag: { type: Type.STRING },
                  ctaText: { type: Type.STRING },
                  footerContact: { type: Type.STRING },
                  bullets: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  theme: {
                    type: Type.STRING,
                    enum: ['ocean-blue', 'emerald-fresh', 'sunset-promo', 'midnight-gold', 'crimson-urgent'],
                  },
                  motif: {
                    type: Type.STRING,
                    enum: ['carwash', 'workshop', 'clinic', 'food', 'promo', 'service'],
                  },
                  aspectRatio: {
                    type: Type.STRING,
                    enum: ['9:16', '1:1', '4:5', '16:9'],
                  },
                },
                required: [
                  'badgeText',
                  'headline',
                  'subheadline',
                  'priceTag',
                  'ctaText',
                  'footerContact',
                  'bullets',
                  'theme',
                  'motif',
                  'aspectRatio',
                ],
              },
              videoScenes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    label: { type: Type.STRING },
                    headline: { type: Type.STRING },
                    subtext: { type: Type.STRING },
                    highlightBadge: { type: Type.STRING },
                    durationSec: { type: Type.NUMBER },
                  },
                  required: ['id', 'label', 'headline', 'subtext', 'durationSec'],
                },
              },
            },
            required: ['title', 'caption', 'hashtags', 'voiceoverScript', 'posterSpec', 'videoScenes'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
      res.json(parsed);
    } catch (err) {
      const info = formatGeminiError(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  app.post('/api/ops/draft-job-or-invoice-msg', async (req, res) => {
    try {
      const businessName = String(req.body?.businessName || 'Business').slice(0, 120);
      const kind = String(req.body?.kind || 'invoice');
      const customerName = String(req.body?.customerName || 'Pelanggan').slice(0, 120);
      const referenceCode = String(req.body?.referenceCode || '').slice(0, 80);
      const docOrTicketNo = String(req.body?.docOrTicketNo || '').slice(0, 60);
      const amount = Number(req.body?.amount || 0);
      const currency = String(req.body?.currency || 'RM').slice(0, 10);
      const paymentLinkUrl = String(req.body?.paymentLinkUrl || '').slice(0, 300);
      const lang = req.body?.language === 'en' ? 'polite English' : 'natural Bahasa Melayu';

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Draft one concise WhatsApp message in ${lang} from "${businessName}" to "${customerName}" (${referenceCode || 'no ref'}). Context: ${kind === 'job-ready' ? `Service ticket ${docOrTicketNo} is ready for pickup/completion` : kind === 'quote' ? `Quotation ${docOrTicketNo}` : `Invoice ${docOrTicketNo}`}. Amount: ${currency} ${amount.toFixed(2)}. ${paymentLinkUrl ? `Include payment link: ${paymentLinkUrl}` : ''}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: `Write one friendly WhatsApp message in ${lang} with zero markdown headers, ready to paste directly.`,
        },
      });

      res.json({ message: (response.text ?? '').trim() });
    } catch (err) {
      const info = formatGeminiError(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  app.post('/api/ops/generate-letter', async (req, res) => {
    try {
      const businessName = String(req.body?.businessName || 'Management Office').slice(0, 120);
      const industrySubtitle = String(req.body?.industrySubtitle || '').slice(0, 200);
      const category = String(req.body?.category || 'Offer').slice(0, 60);
      const recipientName = String(req.body?.recipientName || 'Penerima').slice(0, 120);
      const recipientRole = String(req.body?.recipientRole || '').slice(0, 100);
      const contextNotes = String(req.body?.contextNotes || '').trim().slice(0, 1200);
      const lang = req.body?.language === 'en' ? 'formal English' : 'Bahasa Melayu rasmi perniagaan Malaysia';

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: [
          `Company / Unit: ${businessName} (${industrySubtitle})`,
          `Letter Category: ${category}`,
          `Recipient Name: ${recipientName}${recipientRole ? ` (${recipientRole})` : ''}`,
          `Key Details / Figures / Context: ${contextNotes || 'Standard official notice'}`,
          `Language: ${lang}`,
          `Write a complete, ready-to-print formal business/HR/legal/compliance letter. Include date placeholder, reference, proper salutation, clear numbered points, and signature block.`,
        ].join('\n'),
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are a Senior Corporate HR & Legal Documentation Officer. Draft accurate, enforceable, polite official letters for SMEs covering HR Offer/Confirmation/Warning/Promotion/Termination/Commission statements, Legal notices, and ISO/OSH memos.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              subject: { type: Type.STRING, description: 'Clear formal letter subject line' },
              body: { type: Type.STRING, description: 'Complete formatted official letter body without markdown fences' },
            },
            required: ['subject', 'body'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const info = formatGeminiError(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  app.post('/api/ops/audit-compliance', async (req, res) => {
    try {
      const businessName = String(req.body?.businessName || 'My Business').slice(0, 120);
      const industrySubtitle = String(req.body?.industrySubtitle || '').slice(0, 200);
      const existingItemsJson = JSON.stringify(req.body?.existingItems || []).slice(0, 6000);
      const focusArea = String(req.body?.focusArea || '').trim().slice(0, 300);
      const lang = req.body?.language === 'en' ? 'English' : 'Bahasa Melayu';

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: [
          `Business: ${businessName} (${industrySubtitle})`,
          focusArea ? `Focus Audit Scope: ${focusArea}` : '',
          `Existing Checklist Items:\n${existingItemsJson}`,
          `Audit this business or app build in ${lang} across ISO 9001 (QMS), ISO 45001 / OSH (DOSH), ISO 14001 / ISO 22000 / Halal (if applicable), Building & Architect (CCC/CFO, BOMBA, PBT, CIDB, PMA/PMT), Legal & Licensing (SSM, LHDN e-Invoice, PDPA, Contracts), and App Build & PDPA Security (data privacy consent, server-side secret isolation, RBAC tab permissions, multi-unit data isolation, audit logging, and SaaS Terms/SLA). Explain what auditors check and return missing or critical requirements NOT already listed.`,
        ]
          .filter(Boolean)
          .join('\n\n'),
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are a Lead ISO, OSH (DOSH), Building/Architect Regulatory, Corporate Legal, and Software Security & Architecture Compliance Auditor in Malaysia/ASEAN. Be concrete about exact documents, certificates, security controls, and legal protections.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.STRING,
                description: 'Concise Markdown readiness brief explaining certification path & missing evidence.',
              },
              missingRequirements: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    standard: {
                      type: Type.STRING,
                      enum: [
                        'ISO 9001',
                        'ISO 45001 / OSH',
                        'ISO 14001',
                        'ISO 22000 / Halal',
                        'Building & Architect',
                        'Legal & Licensing',
                        'App Build & PDPA Security',
                      ],
                    },
                    requirement: { type: Type.STRING },
                    requiredEvidence: { type: Type.STRING },
                    ownerDept: { type: Type.STRING },
                  },
                  required: ['standard', 'requirement', 'requiredEvidence', 'ownerDept'],
                },
              },
            },
            required: ['summary', 'missingRequirements'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const info = formatGeminiError(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  // ============================================================================
  // 2. Google Workspace Business Admin Proxy Routes
  // ============================================================================
  app.get('/api/workspace/overview', async (req, res) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Google Workspace session not connected. Please click Connect Google Workspace.' });
      return;
    }

    try {
      const nowIso = new Date().toISOString();
      const [gmailListRes, calRes, driveRes, taskListsRes] = await Promise.all([
        googleWorkspaceFetch(
          'https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=6',
          token
        ),
        googleWorkspaceFetch(
          `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(nowIso)}&singleEvents=true&orderBy=startTime&maxResults=8`,
          token
        ),
        googleWorkspaceFetch(
          'https://www.googleapis.com/drive/v3/files?pageSize=8&fields=files(id,name,mimeType,modifiedTime,webViewLink)&orderBy=modifiedTime%20desc&q=trashed%3Dfalse',
          token
        ),
        googleWorkspaceFetch(
          'https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=3',
          token
        ),
      ]);

      if (
        gmailListRes.status === 401 &&
        calRes.status === 401 &&
        driveRes.status === 401 &&
        taskListsRes.status === 401
      ) {
        res.status(401).json({ error: 'Google Workspace session expired. Please reconnect your Google account.' });
        return;
      }

      // 1. Parse Gmail messages
      const emails: Array<{
        id: string;
        threadId: string;
        subject: string;
        from: string;
        snippet: string;
        date: string;
      }> = [];
      if (gmailListRes.ok) {
        const listData = (await gmailListRes.json()) as {
          messages?: Array<{ id: string; threadId: string }>;
        };
        const msgRefs = (listData.messages || []).slice(0, 6);
        const msgDetails = await Promise.all(
          msgRefs.map(async (m) => {
            const detailRes = await googleWorkspaceFetch(
              `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(m.id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
              token
            );
            if (!detailRes.ok) return null;
            return detailRes.json() as Promise<{
              id: string;
              threadId: string;
              snippet?: string;
              payload?: { headers?: Array<{ name: string; value: string }> };
            }>;
          })
        );
        for (const item of msgDetails) {
          if (!item) continue;
          const headers = item.payload?.headers || [];
          const getH = (name: string) =>
            headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';
          emails.push({
            id: item.id,
            threadId: item.threadId,
            subject: getH('Subject') || '(No subject)',
            from: getH('From') || 'Unknown sender',
            date: getH('Date') || '',
            snippet: item.snippet || '',
          });
        }
      }

      // 2. Parse Calendar events
      const events: Array<{
        id: string;
        summary: string;
        start: string;
        end: string;
        location?: string;
        htmlLink?: string;
      }> = [];
      if (calRes.ok) {
        const calData = (await calRes.json()) as {
          items?: Array<{
            id: string;
            summary?: string;
            location?: string;
            htmlLink?: string;
            start?: { dateTime?: string; date?: string };
            end?: { dateTime?: string; date?: string };
          }>;
        };
        for (const ev of calData.items || []) {
          events.push({
            id: ev.id,
            summary: ev.summary || '(Untitled event)',
            start: ev.start?.dateTime || ev.start?.date || '',
            end: ev.end?.dateTime || ev.end?.date || '',
            location: ev.location,
            htmlLink: ev.htmlLink,
          });
        }
      }

      // 3. Parse Drive files
      const files: Array<{
        id: string;
        name: string;
        mimeType: string;
        modifiedTime: string;
        webViewLink?: string;
      }> = [];
      if (driveRes.ok) {
        const driveData = (await driveRes.json()) as {
          files?: Array<{
            id: string;
            name: string;
            mimeType: string;
            modifiedTime: string;
            webViewLink?: string;
          }>;
        };
        for (const f of driveData.files || []) {
          files.push({
            id: f.id,
            name: f.name,
            mimeType: f.mimeType,
            modifiedTime: f.modifiedTime,
            webViewLink: f.webViewLink,
          });
        }
      }

      // 4. Parse Tasks from primary list
      const tasks: Array<{
        id: string;
        title: string;
        notes?: string;
        due?: string;
        status: string;
        taskListId: string;
      }> = [];
      if (taskListsRes.ok) {
        const listsData = (await taskListsRes.json()) as {
          items?: Array<{ id: string; title: string }>;
        };
        const firstListId = listsData.items?.[0]?.id || '@default';
        const tasksRes = await googleWorkspaceFetch(
          `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(firstListId)}/tasks?showCompleted=false&maxResults=10`,
          token
        );
        if (tasksRes.ok) {
          const tasksData = (await tasksRes.json()) as {
            items?: Array<{
              id: string;
              title?: string;
              notes?: string;
              due?: string;
              status?: string;
            }>;
          };
          for (const t of tasksData.items || []) {
            if (!t.title) continue;
            tasks.push({
              id: t.id,
              title: t.title,
              notes: t.notes,
              due: t.due,
              status: t.status || 'needsAction',
              taskListId: firstListId,
            });
          }
        }
      }

      res.json({
        emails,
        events,
        files,
        tasks,
        fetchedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load Google Workspace overview.',
      });
    }
  });

  app.get('/api/workspace/sheet', async (req, res) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Google Workspace session not connected.' });
      return;
    }

    const spreadsheetId = String(req.query.spreadsheetId || '').trim();
    const requestedSheet = String(req.query.sheetName || '').trim();
    if (!/^[a-zA-Z0-9_-]{5,120}$/.test(spreadsheetId)) {
      res.status(400).json({ error: 'Invalid Google Spreadsheet ID.' });
      return;
    }

    try {
      const metaRes = await googleWorkspaceFetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=properties.title,sheets.properties.title`,
        token
      );
      if (!metaRes.ok) {
        const status = metaRes.status === 401 ? 401 : 400;
        res.status(status).json({ error: 'Could not read spreadsheet metadata. Check access or reconnect.' });
        return;
      }

      const metaData = (await metaRes.json()) as {
        properties?: { title?: string };
        sheets?: Array<{ properties?: { title?: string } }>;
      };
      const sheetNames = (metaData.sheets || [])
        .map((s) => s.properties?.title || '')
        .filter(Boolean);
      const activeSheetName =
        requestedSheet && sheetNames.includes(requestedSheet)
          ? requestedSheet
          : sheetNames[0] || '';

      let rows: string[][] = [];
      if (activeSheetName) {
        const range = `'${activeSheetName.replace(/'/g, "''")}'!A1:Z30`;
        const valuesRes = await googleWorkspaceFetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`,
          token
        );
        if (valuesRes.ok) {
          const valData = (await valuesRes.json()) as { values?: string[][] };
          rows = Array.isArray(valData.values) ? valData.values : [];
        }
      }

      res.json({
        spreadsheetId,
        title: metaData.properties?.title || 'Spreadsheet',
        sheetNames,
        activeSheetName,
        rows,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to read Google Sheet.',
      });
    }
  });

  app.post('/api/workspace/ai-brief', async (req, res) => {
    try {
      const focusPrompt = String(req.body?.focusPrompt || '').trim().slice(0, 1500);
      const specialistName = String(req.body?.specialistName || 'Chief of Staff').trim().slice(0, 100);
      const specialistPrompt = String(req.body?.specialistPrompt || '').trim().slice(0, 4000);
      const overview = req.body?.overview as {
        emails?: Array<{ subject: string; from: string; snippet: string }>;
        events?: Array<{ summary: string; start: string }>;
        files?: Array<{ name: string; modifiedTime: string }>;
        tasks?: Array<{ title: string; due?: string }>;
      };

      if (!overview) {
        res.status(400).json({ error: 'Workspace overview payload is required.' });
        return;
      }

      const contextText = [
        `Recent Emails:\n${(overview.emails || []).map((e) => `- From ${e.from} | Subject: ${e.subject} | ${e.snippet}`).join('\n') || 'None'}`,
        `Upcoming Calendar:\n${(overview.events || []).map((e) => `- ${e.summary} (${e.start})`).join('\n') || 'None'}`,
        `Pending Tasks:\n${(overview.tasks || []).map((t) => `- ${t.title}${t.due ? ` (Due: ${t.due})` : ''}`).join('\n') || 'None'}`,
        `Recent Drive Files:\n${(overview.files || []).map((f) => `- ${f.name}`).join('\n') || 'None'}`,
      ].join('\n\n');

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `${contextText}\n\nOwner Request:\n${focusPrompt || 'Give me an executive business administration briefing: priority emails, upcoming meetings to prep for, overdue/open tasks, and recommended next actions.'}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            specialistPrompt ||
            `You are ${specialistName}, acting as the user's AI Business Administrator. Synthesize their live Google Workspace data into a crisp, practical action plan for desktop and Android reading.`,
        },
      });

      res.json({ briefing: (response.text ?? '').trim() });
    } catch (err) {
      const info = formatGeminiError(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  app.post('/api/workspace/gmail/draft', async (req, res) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Google Workspace session not connected.' });
      return;
    }
    const to = sanitizeEmailHeader(String(req.body?.to || ''), 200);
    const subject = sanitizeEmailHeader(String(req.body?.subject || ''), 200);
    const body = String(req.body?.body || '').trim().slice(0, 20000);
    if (!to || !subject || !body) {
      res.status(400).json({ error: 'Recipient, subject, and message body are required.' });
      return;
    }

    const mime = [
      `To: ${to}`,
      `Subject: ${subject}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset="UTF-8"',
      '',
      body,
    ].join('\r\n');
    const raw = Buffer.from(mime, 'utf8').toString('base64url');

    const resp = await googleWorkspaceFetch(
      'https://gmail.googleapis.com/gmail/v1/users/me/drafts',
      token,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: { raw } }),
      }
    );
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      res.status(resp.status === 401 ? 401 : 400).json({
        error: `Failed to create Gmail draft: ${errText.slice(0, 200)}`,
      });
      return;
    }
    const data = await resp.json();
    res.json({ ok: true, draft: data });
  });

  app.post('/api/workspace/gmail/send', async (req, res) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Google Workspace session not connected.' });
      return;
    }
    const to = sanitizeEmailHeader(String(req.body?.to || ''), 200);
    const subject = sanitizeEmailHeader(String(req.body?.subject || ''), 200);
    const body = String(req.body?.body || '').trim().slice(0, 20000);
    if (!to || !subject || !body) {
      res.status(400).json({ error: 'Recipient, subject, and message body are required.' });
      return;
    }

    const mime = [
      `To: ${to}`,
      `Subject: ${subject}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset="UTF-8"',
      '',
      body,
    ].join('\r\n');
    const raw = Buffer.from(mime, 'utf8').toString('base64url');

    const resp = await googleWorkspaceFetch(
      'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
      token,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw }),
      }
    );
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      res.status(resp.status === 401 ? 401 : 400).json({
        error: `Failed to send Gmail message: ${errText.slice(0, 200)}`,
      });
      return;
    }
    const data = await resp.json();
    res.json({ ok: true, message: data });
  });

  app.post('/api/workspace/calendar/event', async (req, res) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Google Workspace session not connected.' });
      return;
    }
    const summary = String(req.body?.summary || '').trim().slice(0, 200);
    const startIso = String(req.body?.startIso || '').trim();
    const endIso = String(req.body?.endIso || '').trim();
    const description = String(req.body?.description || '').trim().slice(0, 3000);
    const location = String(req.body?.location || '').trim().slice(0, 200);

    if (!summary || !startIso || !endIso) {
      res.status(400).json({ error: 'Event title, start time, and end time are required.' });
      return;
    }

    const resp = await googleWorkspaceFetch(
      'https://www.googleapis.com/calendar/v3/calendars/primary/events',
      token,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          summary,
          description,
          location,
          start: { dateTime: new Date(startIso).toISOString() },
          end: { dateTime: new Date(endIso).toISOString() },
        }),
      }
    );
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      res.status(resp.status === 401 ? 401 : 400).json({
        error: `Failed to create Calendar event: ${errText.slice(0, 200)}`,
      });
      return;
    }
    const data = await resp.json();
    res.json({ ok: true, event: data });
  });

  app.post('/api/workspace/tasks/create', async (req, res) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Google Workspace session not connected.' });
      return;
    }
    const title = String(req.body?.title || '').trim().slice(0, 200);
    const notes = String(req.body?.notes || '').trim().slice(0, 2000);
    const dueIso = String(req.body?.dueIso || '').trim();
    const taskListId = String(req.body?.taskListId || '@default').trim().slice(0, 120);
    if (!title) {
      res.status(400).json({ error: 'Task title is required.' });
      return;
    }

    const payload: Record<string, string> = { title };
    if (notes) payload.notes = notes;
    if (dueIso) payload.due = new Date(dueIso).toISOString();

    const resp = await googleWorkspaceFetch(
      `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId || '@default')}/tasks`,
      token,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      res.status(resp.status === 401 ? 401 : 400).json({
        error: `Failed to create Google Task: ${errText.slice(0, 200)}`,
      });
      return;
    }
    const data = await resp.json();
    res.json({ ok: true, task: data });
  });

  app.post('/api/workspace/drive/save-doc', async (req, res) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Google Workspace session not connected.' });
      return;
    }
    const title = String(req.body?.title || '').trim().slice(0, 160);
    const content = String(req.body?.content || '').trim().slice(0, 50000);
    if (!title || !content) {
      res.status(400).json({ error: 'Document title and content are required.' });
      return;
    }

    const boundary = `wayline_doc_${Date.now()}`;
    const metadata = JSON.stringify({
      name: title,
      mimeType: 'application/vnd.google-apps.document',
    });
    const multipartBody = [
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      metadata,
      `--${boundary}`,
      'Content-Type: text/plain; charset=UTF-8',
      '',
      content,
      `--${boundary}--`,
    ].join('\r\n');

    const resp = await googleWorkspaceFetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
      token,
      {
        method: 'POST',
        headers: {
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body: multipartBody,
      }
    );
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      res.status(resp.status === 401 ? 401 : 400).json({
        error: `Failed to save Google Doc: ${errText.slice(0, 200)}`,
      });
      return;
    }
    const data = await resp.json();
    res.json({ ok: true, file: data });
  });

  // ============================================================================
  // 3. WhatsApp Business Cloud API & Telegram Bot Webhook + Inbox Routes
  // ============================================================================
  app.get('/api/channels/whatsapp/webhook', (req, res) => {
    const mode = String(req.query['hub.mode'] || '');
    const token = String(req.query['hub.verify_token'] || '');
    const challenge = String(req.query['hub.challenge'] || '');
    const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN || '';

    if (!verifyToken) {
      res.status(503).send('WHATSAPP_VERIFY_TOKEN is not configured.');
      return;
    }
    if (mode === 'subscribe' && timingSafeEquals(token, verifyToken)) {
      res.status(200).type('text/plain').send(challenge);
      return;
    }
    res.status(403).send('Forbidden');
  });

  app.post('/api/channels/whatsapp/webhook', async (req: AuthedRequest, res) => {
    const appSecret = process.env.WHATSAPP_APP_SECRET || '';
    if (!appSecret) {
      res.status(503).json({ error: 'WHATSAPP_APP_SECRET is not configured on server.' });
      return;
    }
    const sigHeader = String(req.headers['x-hub-signature-256'] || '');
    if (!sigHeader.startsWith('sha256=') || !req.rawBody) {
      res.status(401).json({ error: 'Missing webhook signature.' });
      return;
    }
    const expectedSig =
      'sha256=' + crypto.createHmac('sha256', appSecret).update(req.rawBody).digest('hex');
    if (!timingSafeEquals(sigHeader, expectedSig)) {
      res.status(401).json({ error: 'Invalid webhook signature.' });
      return;
    }

    // Acknowledge Meta immediately after async processing or right before return
    try {
      const store = readChannelsStore();
      const entries = Array.isArray(req.body?.entry) ? req.body.entry : [];
      for (const entry of entries) {
        const changes = Array.isArray(entry?.changes) ? entry.changes : [];
        for (const change of changes) {
          const value = change?.value;
          const contacts = Array.isArray(value?.contacts) ? value.contacts : [];
          const messages = Array.isArray(value?.messages) ? value.messages : [];

          for (const msg of messages) {
            if (msg?.type !== 'text' || !msg?.from || !msg?.text?.body) continue;
            const customerId = String(msg.from).slice(0, 64);
            const contact = contacts.find((c: { wa_id?: string }) => c.wa_id === customerId);
            const customerName = String(contact?.profile?.name || customerId).slice(0, 80);
            const inboundText = String(msg.text.body).trim().slice(0, 4000);
            if (!inboundText) continue;

            const threadId = `wa_${customerId}`;
            let thread = store.threads.find((t) => t.id === threadId);
            if (!thread) {
              thread = {
                id: threadId,
                platform: 'whatsapp',
                customerId,
                customerName,
                customerHandle: `+${customerId.replace(/^\+/, '')}`,
                lastMessageAt: new Date().toISOString(),
                unreadCount: 0,
                pendingDraft: null,
                pendingAgentName: null,
                messages: [],
              };
              store.threads.unshift(thread);
            }

            const nowIso = new Date().toISOString();
            thread.customerName = customerName;
            thread.lastMessageAt = nowIso;
            thread.unreadCount += 1;
            thread.messages.push({
              id: `wa_in_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              direction: 'inbound',
              text: inboundText,
              senderName: customerName,
              status: 'received',
              timestamp: nowIso,
            });

            try {
              const triage = await generateChannelSpecialistReply({
                platform: 'whatsapp',
                settings: store.config.whatsapp,
                customerName,
                inboundText,
                history: thread.messages,
              });
              thread.senderRole = triage.senderRole;
              thread.department = triage.department;
              thread.urgency = triage.urgency;
              thread.ownerBrief = triage.ownerBrief;

              if (store.config.whatsapp.autoReplyEnabled) {
                const sendResult = await dispatchWhatsAppOutbound(
                  customerId,
                  triage.reply,
                  store.config.whatsapp.externalId
                );
                thread.messages.push({
                  id: `wa_out_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                  direction: 'outbound',
                  text: triage.reply,
                  senderName: `${store.config.whatsapp.assignedAgentName} (${triage.department})`,
                  agentId: store.config.whatsapp.assignedAgentId,
                  agentName: store.config.whatsapp.assignedAgentName,
                  status: sendResult.ok ? 'sent' : 'failed',
                  timestamp: new Date().toISOString(),
                  errorNote: sendResult.error,
                });
                thread.pendingDraft = sendResult.ok ? null : triage.reply;
                thread.pendingAgentName = sendResult.ok ? null : store.config.whatsapp.assignedAgentName;
                if (sendResult.ok) thread.unreadCount = 0;
              } else {
                thread.pendingDraft = triage.reply;
                thread.pendingAgentName = store.config.whatsapp.assignedAgentName;
              }
            } catch (aiErr) {
              thread.pendingDraft = null;
              thread.messages.push({
                id: `wa_err_${Date.now()}`,
                direction: 'outbound',
                text: '(Auto-reply draft skipped due to AI quota/error)',
                senderName: store.config.whatsapp.assignedAgentName,
                status: 'failed',
                timestamp: new Date().toISOString(),
                errorNote: aiErr instanceof Error ? aiErr.message : 'AI generation failed',
              });
            }
          }
        }
      }
      writeChannelsStore(store);
      res.status(200).json({ received: true });
    } catch {
      res.status(200).json({ received: true });
    }
  });

  app.post('/api/channels/telegram/webhook', async (req, res) => {
    const secret = process.env.TELEGRAM_WEBHOOK_SECRET || '';
    if (!secret) {
      res.status(503).json({ error: 'TELEGRAM_WEBHOOK_SECRET is not configured on server.' });
      return;
    }
    const headerSecret = String(req.headers['x-telegram-bot-api-secret-token'] || '');
    if (!headerSecret || !timingSafeEquals(headerSecret, secret)) {
      res.status(401).json({ error: 'Invalid Telegram webhook secret.' });
      return;
    }

    try {
      const msg = req.body?.message;
      if (msg?.chat?.id && typeof msg?.text === 'string' && msg.text.trim()) {
        const store = readChannelsStore();
        const chatId = String(msg.chat.id).slice(0, 64);
        const firstName = String(msg.from?.first_name || '').trim();
        const lastName = String(msg.from?.last_name || '').trim();
        const username = String(msg.from?.username || '').trim();
        const customerName = ([firstName, lastName].filter(Boolean).join(' ') || username || `Telegram ${chatId}`).slice(0, 80);
        const customerHandle = username ? `@${username}` : `ID ${chatId}`;
        const inboundText = msg.text.trim().slice(0, 4000);

        const threadId = `tg_${chatId}`;
        let thread = store.threads.find((t) => t.id === threadId);
        if (!thread) {
          thread = {
            id: threadId,
            platform: 'telegram',
            customerId: chatId,
            customerName,
            customerHandle,
            lastMessageAt: new Date().toISOString(),
            unreadCount: 0,
            pendingDraft: null,
            pendingAgentName: null,
            messages: [],
          };
          store.threads.unshift(thread);
        }

        const nowIso = new Date().toISOString();
        thread.customerName = customerName;
        thread.customerHandle = customerHandle;
        thread.lastMessageAt = nowIso;
        thread.unreadCount += 1;
        thread.messages.push({
          id: `tg_in_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          direction: 'inbound',
          text: inboundText,
          senderName: customerName,
          status: 'received',
          timestamp: nowIso,
        });

        try {
          const triage = await generateChannelSpecialistReply({
            platform: 'telegram',
            settings: store.config.telegram,
            customerName,
            inboundText,
            history: thread.messages,
          });
          thread.senderRole = triage.senderRole;
          thread.department = triage.department;
          thread.urgency = triage.urgency;
          thread.ownerBrief = triage.ownerBrief;

          if (store.config.telegram.autoReplyEnabled) {
            const sendResult = await dispatchTelegramOutbound(chatId, triage.reply);
            thread.messages.push({
              id: `tg_out_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              direction: 'outbound',
              text: triage.reply,
              senderName: `${store.config.telegram.assignedAgentName} (${triage.department})`,
              agentId: store.config.telegram.assignedAgentId,
              agentName: store.config.telegram.assignedAgentName,
              status: sendResult.ok ? 'sent' : 'failed',
              timestamp: new Date().toISOString(),
              errorNote: sendResult.error,
            });
            thread.pendingDraft = sendResult.ok ? null : triage.reply;
            thread.pendingAgentName = sendResult.ok ? null : store.config.telegram.assignedAgentName;
            if (sendResult.ok) thread.unreadCount = 0;
          } else {
            thread.pendingDraft = triage.reply;
            thread.pendingAgentName = store.config.telegram.assignedAgentName;
          }
        } catch (aiErr) {
          thread.pendingDraft = null;
          thread.messages.push({
            id: `tg_err_${Date.now()}`,
            direction: 'outbound',
            text: '(Auto-reply draft skipped due to AI quota/error)',
            senderName: store.config.telegram.assignedAgentName,
            status: 'failed',
            timestamp: new Date().toISOString(),
            errorNote: aiErr instanceof Error ? aiErr.message : 'AI generation failed',
          });
        }
        writeChannelsStore(store);
      }
      res.status(200).json({ ok: true });
    } catch {
      res.status(200).json({ ok: true });
    }
  });

  app.get('/api/channels/messenger/webhook', (req, res) => {
    const mode = String(req.query['hub.mode'] || '');
    const token = String(req.query['hub.verify_token'] || '');
    const challenge = String(req.query['hub.challenge'] || '');
    const verifyToken = process.env.MESSENGER_VERIFY_TOKEN || '';

    if (!verifyToken) {
      res.status(503).send('MESSENGER_VERIFY_TOKEN is not configured.');
      return;
    }
    if (mode === 'subscribe' && timingSafeEquals(token, verifyToken)) {
      res.status(200).type('text/plain').send(challenge);
      return;
    }
    res.status(403).send('Forbidden');
  });

  app.post('/api/channels/messenger/webhook', async (req: AuthedRequest, res) => {
    const appSecret = process.env.MESSENGER_APP_SECRET || '';
    if (!appSecret) {
      res.status(503).json({ error: 'MESSENGER_APP_SECRET is not configured on server.' });
      return;
    }
    const sigHeader = String(req.headers['x-hub-signature-256'] || '');
    if (!sigHeader.startsWith('sha256=') || !req.rawBody) {
      res.status(401).json({ error: 'Missing webhook signature.' });
      return;
    }
    const expectedSig =
      'sha256=' + crypto.createHmac('sha256', appSecret).update(req.rawBody).digest('hex');
    if (!timingSafeEquals(sigHeader, expectedSig)) {
      res.status(401).json({ error: 'Invalid webhook signature.' });
      return;
    }

    try {
      const store = readChannelsStore();
      const entries = Array.isArray(req.body?.entry) ? req.body.entry : [];
      for (const entry of entries) {
        const events = Array.isArray(entry?.messaging) ? entry.messaging : [];
        for (const ev of events) {
          if (ev?.message?.is_echo) continue;
          const senderId = String(ev?.sender?.id || '').slice(0, 64);
          const inboundText = String(ev?.message?.text || '').trim().slice(0, 4000);
          if (!senderId || !inboundText) continue;

          const threadId = `fb_${senderId}`;
          const customerName = `Messenger ${senderId.slice(-6)}`;
          let thread = store.threads.find((t) => t.id === threadId);
          if (!thread) {
            thread = {
              id: threadId,
              platform: 'messenger',
              customerId: senderId,
              customerName,
              customerHandle: `PSID ${senderId.slice(-8)}`,
              lastMessageAt: new Date().toISOString(),
              unreadCount: 0,
              pendingDraft: null,
              pendingAgentName: null,
              messages: [],
            };
            store.threads.unshift(thread);
          }

          const nowIso = new Date().toISOString();
          thread.lastMessageAt = nowIso;
          thread.unreadCount += 1;
          thread.messages.push({
            id: `fb_in_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            direction: 'inbound',
            text: inboundText,
            senderName: thread.customerName,
            status: 'received',
            timestamp: nowIso,
          });

          try {
            const triage = await generateChannelSpecialistReply({
              platform: 'messenger',
              settings: store.config.messenger,
              customerName: thread.customerName,
              inboundText,
              history: thread.messages,
            });
            thread.senderRole = triage.senderRole;
            thread.department = triage.department;
            thread.urgency = triage.urgency;
            thread.ownerBrief = triage.ownerBrief;

            if (store.config.messenger.autoReplyEnabled) {
              const sendResult = await dispatchMessengerOutbound(senderId, triage.reply);
              thread.messages.push({
                id: `fb_out_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                direction: 'outbound',
                text: triage.reply,
                senderName: `${store.config.messenger.assignedAgentName} (${triage.department})`,
                agentId: store.config.messenger.assignedAgentId,
                agentName: store.config.messenger.assignedAgentName,
                status: sendResult.ok ? 'sent' : 'failed',
                timestamp: new Date().toISOString(),
                errorNote: sendResult.error,
              });
              thread.pendingDraft = sendResult.ok ? null : triage.reply;
              thread.pendingAgentName = sendResult.ok ? null : store.config.messenger.assignedAgentName;
              if (sendResult.ok) thread.unreadCount = 0;
            } else {
              thread.pendingDraft = triage.reply;
              thread.pendingAgentName = store.config.messenger.assignedAgentName;
            }
          } catch (aiErr) {
            thread.pendingDraft = null;
            thread.messages.push({
              id: `fb_err_${Date.now()}`,
              direction: 'outbound',
              text: '(Auto-reply draft skipped due to AI quota/error)',
              senderName: store.config.messenger.assignedAgentName,
              status: 'failed',
              timestamp: new Date().toISOString(),
              errorNote: aiErr instanceof Error ? aiErr.message : 'AI generation failed',
            });
          }
        }
      }
      writeChannelsStore(store);
      res.status(200).send('EVENT_RECEIVED');
    } catch {
      res.status(200).send('EVENT_RECEIVED');
    }
  });

  // Authenticated Management Endpoints for Customer Inbox UI
  app.get('/api/channels/state', requireVerifiedFirebaseUser, (req: AuthedRequest, res) => {
    const uid = req.firebaseUser!.uid;
    const store = readChannelsStore();
    if (!store.ownerUid) {
      store.ownerUid = uid;
      writeChannelsStore(store);
    } else if (store.ownerUid !== uid) {
      res.status(403).json({ error: 'This Business Inbox belongs to a different owner account.' });
      return;
    }

    const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
    const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || '';
    const appOrigin = (process.env.APP_URL || (host ? `${proto}://${host}` : '')).replace(/\/$/, '');

    res.json({
      config: store.config,
      threads: [...store.threads].sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt)),
      status: {
        whatsappConfigured: Boolean(
          process.env.WHATSAPP_ACCESS_TOKEN &&
            (process.env.WHATSAPP_PHONE_NUMBER_ID || store.config.whatsapp.externalId)
        ),
        whatsappVerifyConfigured: Boolean(process.env.WHATSAPP_VERIFY_TOKEN),
        whatsappSignatureConfigured: Boolean(process.env.WHATSAPP_APP_SECRET),
        telegramConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN),
        telegramSecretConfigured: Boolean(process.env.TELEGRAM_WEBHOOK_SECRET),
        messengerConfigured: Boolean(process.env.MESSENGER_PAGE_ACCESS_TOKEN),
        messengerVerifyConfigured: Boolean(process.env.MESSENGER_VERIFY_TOKEN),
        messengerSignatureConfigured: Boolean(process.env.MESSENGER_APP_SECRET),
        appOrigin,
      },
    });
  });

  app.post('/api/channels/config', requireVerifiedFirebaseUser, (req: AuthedRequest, res) => {
    const uid = req.firebaseUser!.uid;
    const store = readChannelsStore();
    if (store.ownerUid && store.ownerUid !== uid) {
      res.status(403).json({ error: 'Only the inbox owner can update channel settings.' });
      return;
    }
    store.ownerUid = uid;

    const rawPlat = String(req.body?.platform || 'whatsapp');
    const platform: ChannelPlatformServer =
      rawPlat === 'telegram' ? 'telegram' : rawPlat === 'messenger' ? 'messenger' : 'whatsapp';
    const incoming = req.body?.settings || {};
    store.config[platform] = {
      autoReplyEnabled: Boolean(incoming.autoReplyEnabled),
      assignedAgentId: String(incoming.assignedAgentId || store.config[platform].assignedAgentId).slice(0, 100),
      assignedAgentName: String(incoming.assignedAgentName || store.config[platform].assignedAgentName).slice(0, 100),
      assignedAgentPrompt: String(incoming.assignedAgentPrompt || store.config[platform].assignedAgentPrompt).slice(0, 6000),
      businessContext: String(incoming.businessContext || '').slice(0, 4000),
      departmentDirectory: String(incoming.departmentDirectory || '').slice(0, 3000),
      signatureLine: String(incoming.signatureLine || '').slice(0, 160),
      displayLabel: String(incoming.displayLabel || store.config[platform].displayLabel).slice(0, 80),
      externalId: String(incoming.externalId || '').trim().slice(0, 120),
    };
    writeChannelsStore(store);
    res.json({ ok: true, config: store.config });
  });

  app.post('/api/channels/telegram/register-webhook', requireVerifiedFirebaseUser, async (req: AuthedRequest, res) => {
    const uid = req.firebaseUser!.uid;
    const store = readChannelsStore();
    if (store.ownerUid && store.ownerUid !== uid) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }

    const botToken = process.env.TELEGRAM_BOT_TOKEN || '';
    const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET || '';
    if (!botToken || !webhookSecret) {
      res.status(400).json({
        error: 'Add both TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET in Settings > Secrets first.',
      });
      return;
    }

    const proto = (req.headers['x-forwarded-proto'] as string) || 'https';
    const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || '';
    const origin = (process.env.APP_URL || (host ? `${proto}://${host}` : '')).replace(/\/$/, '');
    if (!origin.startsWith('https://')) {
      res.status(400).json({ error: 'An HTTPS APP_URL is required by Telegram webhooks.' });
      return;
    }

    const webhookUrl = `${origin}/api/channels/telegram/webhook`;
    try {
      const resp = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/setWebhook`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: webhookUrl,
          secret_token: webhookSecret,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; description?: string };
      if (!resp.ok || !data.ok) {
        res.status(400).json({ error: data.description || 'Telegram setWebhook failed.' });
        return;
      }
      res.json({ ok: true, webhookUrl, description: data.description });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to contact Telegram.' });
    }
  });

  app.post('/api/channels/reply', requireVerifiedFirebaseUser, async (req: AuthedRequest, res) => {
    const uid = req.firebaseUser!.uid;
    const store = readChannelsStore();
    if (store.ownerUid && store.ownerUid !== uid) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }

    const threadId = String(req.body?.threadId || '').trim();
    const text = String(req.body?.text || '').trim().slice(0, 4000);
    if (!threadId || !text) {
      res.status(400).json({ error: 'Thread ID and reply text are required.' });
      return;
    }

    const thread = store.threads.find((t) => t.id === threadId);
    if (!thread) {
      res.status(404).json({ error: 'Customer thread not found.' });
      return;
    }

    let deliveredExternally = false;
    let deliveryNote: string | undefined;

    if (thread.platform === 'whatsapp') {
      const hasPhoneId = Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID || store.config.whatsapp.externalId);
      if (process.env.WHATSAPP_ACCESS_TOKEN && hasPhoneId) {
        const result = await dispatchWhatsAppOutbound(
          thread.customerId,
          text,
          store.config.whatsapp.externalId
        );
        deliveredExternally = result.ok;
        deliveryNote = result.error;
        if (!result.ok) {
          res.status(502).json({ error: result.error || 'WhatsApp dispatch failed.' });
          return;
        }
      } else {
        deliveryNote =
          'Saved in Wayline Inbox (to send on real WhatsApp, add WHATSAPP_ACCESS_TOKEN in Secrets and your Phone Number ID).';
      }
    } else if (thread.platform === 'telegram') {
      if (process.env.TELEGRAM_BOT_TOKEN) {
        const result = await dispatchTelegramOutbound(thread.customerId, text);
        deliveredExternally = result.ok;
        deliveryNote = result.error;
        if (!result.ok) {
          res.status(502).json({ error: result.error || 'Telegram dispatch failed.' });
          return;
        }
      } else {
        deliveryNote = 'Saved in Wayline Inbox (add TELEGRAM_BOT_TOKEN in Secrets to dispatch live).';
      }
    } else {
      if (process.env.MESSENGER_PAGE_ACCESS_TOKEN) {
        const result = await dispatchMessengerOutbound(thread.customerId, text);
        deliveredExternally = result.ok;
        deliveryNote = result.error;
        if (!result.ok) {
          res.status(502).json({ error: result.error || 'Messenger dispatch failed.' });
          return;
        }
      } else {
        deliveryNote = 'Saved in Wayline Inbox (add MESSENGER_PAGE_ACCESS_TOKEN in Secrets to dispatch live).';
      }
    }

    const nowIso = new Date().toISOString();
    thread.messages.push({
      id: `out_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      direction: 'outbound',
      text,
      senderName: store.config[thread.platform].assignedAgentName,
      agentId: store.config[thread.platform].assignedAgentId,
      agentName: store.config[thread.platform].assignedAgentName,
      status: 'sent',
      timestamp: nowIso,
      errorNote: deliveryNote,
    });
    thread.lastMessageAt = nowIso;
    thread.unreadCount = 0;
    thread.pendingDraft = null;
    thread.pendingAgentName = null;

    writeChannelsStore(store);
    res.json({ ok: true, thread, deliveredExternally, deliveryNote });
  });

  app.post('/api/channels/test-inbound', requireVerifiedFirebaseUser, async (req: AuthedRequest, res) => {
    const uid = req.firebaseUser!.uid;
    const store = readChannelsStore();
    if (!store.ownerUid) {
      store.ownerUid = uid;
    } else if (store.ownerUid !== uid) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }

    const rawPlat = String(req.body?.platform || 'whatsapp');
    const platform: ChannelPlatformServer =
      rawPlat === 'telegram' ? 'telegram' : rawPlat === 'messenger' ? 'messenger' : 'whatsapp';
    const customerName = String(req.body?.customerName || 'Amina (Customer)').trim().slice(0, 80);
    const messageText = String(req.body?.messageText || '').trim().slice(0, 4000);
    if (!messageText) {
      res.status(400).json({ error: 'Please enter a sample customer message.' });
      return;
    }

    const customerId =
      platform === 'whatsapp' ? 'demo_60123456789' : platform === 'telegram' ? 'demo_tg_901234' : 'demo_fb_778899';
    const threadId = `${platform === 'whatsapp' ? 'wa' : platform === 'telegram' ? 'tg' : 'fb'}_${customerId}`;
    let thread = store.threads.find((t) => t.id === threadId);
    if (!thread) {
      thread = {
        id: threadId,
        platform,
        customerId,
        customerName,
        customerHandle:
          platform === 'whatsapp'
            ? '+60 12-345 6789 (Test)'
            : platform === 'telegram'
            ? '@amina_customer (Test)'
            : 'Facebook Page User (Test)',
        lastMessageAt: new Date().toISOString(),
        unreadCount: 0,
        pendingDraft: null,
        pendingAgentName: null,
        messages: [],
      };
      store.threads.unshift(thread);
    }

    const nowIso = new Date().toISOString();
    thread.customerName = customerName;
    thread.lastMessageAt = nowIso;
    thread.unreadCount += 1;
    thread.messages.push({
      id: `sim_in_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      direction: 'inbound',
      text: messageText,
      senderName: customerName,
      status: 'received',
      timestamp: nowIso,
    });

    try {
      const settings = store.config[platform];
      const triage = await generateChannelSpecialistReply({
        platform,
        settings,
        customerName,
        inboundText: messageText,
        history: thread.messages,
      });
      thread.senderRole = triage.senderRole;
      thread.department = triage.department;
      thread.urgency = triage.urgency;
      thread.ownerBrief = triage.ownerBrief;

      if (settings.autoReplyEnabled) {
        thread.messages.push({
          id: `sim_out_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          direction: 'outbound',
          text: triage.reply,
          senderName: `${settings.assignedAgentName} (${triage.department})`,
          agentId: settings.assignedAgentId,
          agentName: settings.assignedAgentName,
          status: 'sent',
          timestamp: new Date().toISOString(),
          errorNote: 'Simulated auto-reply (live webhooks dispatch to real customer IDs).',
        });
        thread.pendingDraft = null;
        thread.pendingAgentName = null;
        thread.unreadCount = 0;
      } else {
        thread.pendingDraft = triage.reply;
        thread.pendingAgentName = settings.assignedAgentName;
      }
      writeChannelsStore(store);
      res.json({ ok: true, thread });
    } catch (err) {
      const info = formatGeminiError(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  app.delete('/api/channels/threads/:threadId', requireVerifiedFirebaseUser, (req: AuthedRequest, res) => {
    const uid = req.firebaseUser!.uid;
    const store = readChannelsStore();
    if (store.ownerUid && store.ownerUid !== uid) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    const threadId = String(req.params.threadId || '');
    store.threads = store.threads.filter((t) => t.id !== threadId);
    writeChannelsStore(store);
    res.json({ ok: true });
  });

  // ============================================================================
  // 3B. Public Business Website + Live Status Lookup + MyKad/VIN Gemini OCR
  // ============================================================================
  app.get('/api/public/site', (req, res) => {
    const store = readPublicSiteStore();
    const q = String(req.query.q || '').trim().toUpperCase().slice(0, 40);
    let matches: StoredPublicTicketStatus[] = [];
    if (q.length >= 3) {
      const fromTickets = store.tickets.filter(
        (t) => t.ticketNo.toUpperCase().includes(q) || t.plateOrRef.toUpperCase().includes(q)
      );
      const fromBookings = store.bookings
        .filter((b) => b.bookingNo.toUpperCase().includes(q) || b.plateOrRef.toUpperCase().includes(q))
        .map((b) => ({
          ticketNo: b.bookingNo,
          plateOrRef: b.plateOrRef,
          serviceRequested: b.serviceRequested,
          stage:
            b.status === 'pending-owner-approval'
              ? 'Menunggu Kelulusan Pemilik'
              : b.status === 'approved'
              ? 'Disahkan / Dalam Jadual'
              : 'Ditolak / Sila Hubungi Kaunter',
          updatedAt: b.createdAt,
        }));
      matches = [...fromTickets, ...fromBookings].slice(0, 10);
    }
    res.json({
      config: store.config,
      matches,
    });
  });

  app.post('/api/public/booking', (req, res) => {
    const body = req.body as Partial<StoredPublicBooking>;
    const customerName = String(body.customerName || '').trim().slice(0, 100);
    const customerPhone = String(body.customerPhone || '').trim().slice(0, 30);
    const customerEmail = String(body.customerEmail || '').trim().slice(0, 120);
    const plateOrRef = String(body.plateOrRef || '').trim().toUpperCase().slice(0, 40);
    const serviceRequested = String(body.serviceRequested || '').trim().slice(0, 180);
    const preferredDateTime = String(body.preferredDateTime || '').trim().slice(0, 50);
    const notes = String(body.notes || '').trim().slice(0, 300);
    const unitSlug: StoredPublicBooking['unitSlug'] =
      body.unitSlug === 'workshop' || body.unitSlug === 'teega' ? body.unitSlug : 'carwash-roadtax';

    if (!customerName || !customerPhone || !serviceRequested) {
      res.status(400).json({ error: 'Sila isi nama, nombor telefon dan jenis servis.' });
      return;
    }

    const store = readPublicSiteStore();
    const compactDate = new Date().toISOString().slice(2, 10).replace(/-/g, '');
    const bookingNo = `WEB-${compactDate}-${String(store.bookings.length + 1).padStart(3, '0')}`;
    const created: StoredPublicBooking = {
      id: `pub_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      bookingNo,
      unitSlug,
      customerName,
      customerPhone,
      customerEmail: customerEmail || undefined,
      plateOrRef: plateOrRef || '-',
      serviceRequested,
      preferredDateTime: preferredDateTime || 'Secepat mungkin',
      notes,
      status: 'pending-owner-approval',
      createdAt: new Date().toISOString(),
    };
    store.bookings.unshift(created);
    writePublicSiteStore(store);

    const confirmationSubject = `Pengesahan Tempahan ${bookingNo} — ${store.config.siteName}`;
    const confirmationEmailText = [
      `Salam ${customerName},`,
      ``,
      `Terima kasih kerana menghantar tempahan/pertanyaan ke ${store.config.siteName}.`,
      ``,
      `No. Rujukan: ${bookingNo}`,
      `Unit / Servis: ${serviceRequested}`,
      `No. Rujukan / Plat: ${plateOrRef || '-'}`,
      `Tarikh & Masa Pilihan: ${created.preferredDateTime}`,
      `Status Semasa: Menunggu Pengesahan Penyelia / Pemilik`,
      ``,
      `Simpan nombor rujukan ${bookingNo} untuk menyemak status terkini secara terus di laman tempahan tanpa perlu log masuk.`,
      ``,
      `Lokasi: ${store.config.locationLabel}`,
      `Waktu Operasi: ${store.config.operatingHoursText}`,
    ].join('\n');

    res.json({
      ok: true,
      booking: created,
      confirmationSubject,
      confirmationEmailText,
    });
  });

  app.post('/api/public/site/sync-config', requireVerifiedFirebaseUser, (req: AuthedRequest, res) => {
    const uid = req.firebaseUser!.uid;
    const store = readPublicSiteStore();
    if (store.ownerUid && store.ownerUid !== uid) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    const body = req.body as {
      config?: Partial<StoredPublicSiteConfig>;
      tickets?: StoredPublicTicketStatus[];
    };
    if (!store.ownerUid) store.ownerUid = uid;
    if (body.config) {
      store.config = {
        ...store.config,
        enabled: body.config.enabled !== undefined ? Boolean(body.config.enabled) : store.config.enabled,
        siteName: String(body.config.siteName || store.config.siteName).slice(0, 120),
        tagline: String(body.config.tagline || store.config.tagline).slice(0, 260),
        locationLabel: String(body.config.locationLabel || store.config.locationLabel).slice(0, 140),
        whatsappPhone: String(body.config.whatsappPhone || store.config.whatsappPhone).replace(/[^0-9+]/g, '').slice(0, 24),
        telegramHandle: String(body.config.telegramHandle ?? store.config.telegramHandle).slice(0, 80),
        operatingHoursText: String(body.config.operatingHoursText || store.config.operatingHoursText).slice(0, 180),
        carwashSpotlight: String(body.config.carwashSpotlight || store.config.carwashSpotlight).slice(0, 300),
        workshopSpotlight: String(body.config.workshopSpotlight || store.config.workshopSpotlight).slice(0, 300),
        teegaSpotlight: String(body.config.teegaSpotlight || store.config.teegaSpotlight).slice(0, 300),
      };
    }
    if (Array.isArray(body.tickets)) {
      store.tickets = body.tickets.slice(0, 100).map((t) => ({
        ticketNo: String(t.ticketNo || '').slice(0, 60),
        plateOrRef: String(t.plateOrRef || '').slice(0, 60),
        serviceRequested: String(t.serviceRequested || '').slice(0, 180),
        stage: String(t.stage || '').slice(0, 60),
        updatedAt: String(t.updatedAt || new Date().toISOString()),
      }));
    }
    writePublicSiteStore(store);
    res.json({ ok: true, config: store.config });
  });

  app.get('/api/public/bookings', requireVerifiedFirebaseUser, (req: AuthedRequest, res) => {
    const uid = req.firebaseUser!.uid;
    const store = readPublicSiteStore();
    if (store.ownerUid && store.ownerUid !== uid) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    res.json({ bookings: store.bookings });
  });

  app.post('/api/public/bookings/:id/decision', requireVerifiedFirebaseUser, (req: AuthedRequest, res) => {
    const uid = req.firebaseUser!.uid;
    const store = readPublicSiteStore();
    if (store.ownerUid && store.ownerUid !== uid) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    const id = String(req.params.id || '');
    const decision = (req.body as { decision?: string })?.decision === 'rejected' ? 'rejected' : 'approved';
    const target = store.bookings.find((b) => b.id === id);
    if (!target) {
      res.status(404).json({ error: 'Tempahan tidak ditemui.' });
      return;
    }
    target.status = decision;
    writePublicSiteStore(store);
    res.json({ ok: true, booking: target });
  });

  app.post('/api/ops/scan-ic-vin', async (req, res) => {
    try {
      const body = req.body as {
        imageBase64?: string;
        mimeType?: string;
        scanMode?: 'mykad' | 'vin';
      };
      const rawBase64 = String(body.imageBase64 || '').replace(/^data:[^;]+;base64,/, '');
      const mimeType = String(body.mimeType || 'image/jpeg').slice(0, 40);
      const scanMode = body.scanMode === 'vin' ? 'vin' : 'mykad';
      if (!rawBase64 || rawBase64.length > 4_000_000) {
        res.status(400).json({ error: 'Sila muat naik gambar yang jelas (maksimum ~3MB).' });
        return;
      }

      const ai = getAiClient();
      const prompt =
        scanMode === 'mykad'
          ? 'Extract Malaysian MyKad / ID details from this image cleanly for counter registration. Return empty string for any field not clearly visible. Do not guess digits.'
          : 'Extract vehicle VIN / chassis number and license plate number from this vehicle sticker, geran, or windshield tag image cleanly. Return empty string if unclear.';

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: {
          parts: [
            { inlineData: { mimeType, data: rawBase64 } },
            { text: prompt },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              fullName: { type: Type.STRING },
              icNumber: { type: Type.STRING },
              address: { type: Type.STRING },
              plateNo: { type: Type.STRING },
              vinChassis: { type: Type.STRING },
              confidenceNote: { type: Type.STRING },
            },
            required: ['fullName', 'icNumber', 'address', 'plateNo', 'vinChassis', 'confidenceNote'],
          },
        },
      });

      const parsed = JSON.parse(response.text || '{}') as {
        fullName?: string;
        icNumber?: string;
        address?: string;
        plateNo?: string;
        vinChassis?: string;
        confidenceNote?: string;
      };
      res.json({
        fullName: String(parsed.fullName || ''),
        icNumber: String(parsed.icNumber || ''),
        address: String(parsed.address || ''),
        plateNo: String(parsed.plateNo || ''),
        vinChassis: String(parsed.vinChassis || ''),
        confidenceNote: String(parsed.confidenceNote || ''),
      });
    } catch (err) {
      const info = formatGeminiError(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  app.post('/api/ops/verify-proof-photo', async (req, res) => {
    try {
      const body = req.body as {
        imageBase64?: string;
        mimeType?: string;
        contextType?: 'attendance' | 'task';
        label?: string;
        gpsSummary?: string;
        language?: 'ms' | 'en';
      };
      const rawBase64 = String(body.imageBase64 || '').replace(/^data:[^;]+;base64,/, '');
      const mimeType = String(body.mimeType || 'image/jpeg').slice(0, 40);
      const contextType = body.contextType === 'task' ? 'task' : 'attendance';
      const label = String(body.label || '').slice(0, 140);
      const gpsSummary = String(body.gpsSummary || '').slice(0, 140);
      const lang = body.language === 'en' ? 'English' : 'Bahasa Melayu';

      if (!rawBase64 || rawBase64.length > 4_000_000) {
        res.status(400).json({ error: 'Sila sertakan gambar bukti yang sah.' });
        return;
      }

      const ai = getAiClient();
      const prompt =
        contextType === 'attendance'
          ? `Verify this staff check-in selfie/attendance photo for "${label}" (GPS: ${gpsSummary || 'none'}). Check if a real person is clearly visible at an actual workplace/counter and NOT a blank screen, ceiling, dark void, or photo of another phone/monitor screen. Reply concisely in ${lang}.`
          : `Verify this task completion proof photo for "${label}". Check if it clearly shows completed physical work or a real deliverable and NOT a blank, blurry, or unrelated image. Reply concisely in ${lang}.`;

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: {
          parts: [
            { inlineData: { mimeType, data: rawBase64 } },
            { text: prompt },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              status: { type: Type.STRING, enum: ['Verified', 'Flagged'] },
              reason: { type: Type.STRING },
            },
            required: ['status', 'reason'],
          },
        },
      });

      const parsed = JSON.parse(response.text || '{}') as {
        status?: 'Verified' | 'Flagged';
        reason?: string;
      };
      res.json({
        status: parsed.status === 'Flagged' ? 'Flagged' : 'Verified',
        reason: String(parsed.reason || ''),
      });
    } catch (err) {
      const info = formatGeminiError(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  app.post('/api/ops/scan-vehicle', async (req, res) => {
    try {
      const body = req.body as {
        imageBase64?: string;
        mimeType?: string;
      };
      const rawBase64 = String(body.imageBase64 || '').replace(/^data:[^;]+;base64,/, '');
      const mimeType = String(body.mimeType || 'image/jpeg').slice(0, 40);
      if (!rawBase64 || rawBase64.length > 4_000_000) {
        res.status(400).json({ error: 'Sila ambil atau muat naik gambar kereta/plat yang jelas.' });
        return;
      }

      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        store: false,
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: rawBase64,
          },
          {
            type: 'text',
            text: 'Identify this vehicle photo for a Malaysian workshop/carwash terminal. Extract license plate number cleanly (spaces/uppercase, empty string if hidden), best-estimate make and model (e.g. "Perodua Myvi G3", "Honda City", "Proton X50"), exterior color, and a short 1-sentence condition note if visible damage/dirt is noticed.',
          },
        ],
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              plateNo: { type: 'string' },
              makeModel: { type: 'string' },
              vehicleColor: { type: 'string' },
              conditionNote: { type: 'string' },
            },
            required: ['plateNo', 'makeModel', 'vehicleColor', 'conditionNote'],
          },
        },
      });

      const parsed = JSON.parse((interaction.output_text || '{}').trim()) as {
        plateNo?: string;
        makeModel?: string;
        vehicleColor?: string;
        conditionNote?: string;
      };
      res.json({
        plateNo: String(parsed.plateNo || '').toUpperCase().trim(),
        makeModel: String(parsed.makeModel || '').trim(),
        vehicleColor: String(parsed.vehicleColor || '').trim(),
        conditionNote: String(parsed.conditionNote || '').trim(),
      });
    } catch (err) {
      const info = formatGeminiError(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  app.post('/api/ops/scan-product', async (req, res) => {
    try {
      const body = req.body as {
        imageBase64?: string;
        mimeType?: string;
        industryHint?: string;
      };
      const rawBase64 = String(body.imageBase64 || '').replace(/^data:[^;]+;base64,/, '');
      const mimeType = String(body.mimeType || 'image/jpeg').slice(0, 40);
      const industryHint = String(body.industryHint || '').slice(0, 120).trim();
      if (!rawBase64 || rawBase64.length > 4_000_000) {
        res.status(400).json({ error: 'Sila ambil atau muat naik gambar produk/label yang jelas.' });
        return;
      }

      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        store: false,
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: rawBase64,
          },
          {
            type: 'text',
            text: `Extract structured inventory product details from this photo for a Malaysian multi-industry business stock intake system (retail, pharmacy/clinic, automotive spare parts, F&B, salon, hardware, etc.).${industryHint ? ` Industry context: ${industryHint}.` : ''} Read packaging, labels, part numbers, barcodes, price tags, batch/lot numbers, and expiry dates accurately. Convert expiry dates to YYYY-MM-DD when possible (empty string if not visible). Use empty string when text is not visible and 0 when price is not visible. Do NOT guess stock quantity — the human enters quantity manually.`,
          },
        ],
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              productName: { type: 'string' },
              brand: { type: 'string' },
              category: { type: 'string' },
              skuCode: { type: 'string' },
              barcode: { type: 'string' },
              unit: { type: 'string' },
              packSize: { type: 'string' },
              batchNo: { type: 'string' },
              expiryDate: { type: 'string' },
              compatibleModels: { type: 'string' },
              suggestedSupplier: { type: 'string' },
              suggestedMinLevel: { type: 'number' },
              detectedPrice: { type: 'number' },
              descriptionNote: { type: 'string' },
            },
            required: [
              'productName',
              'brand',
              'category',
              'skuCode',
              'barcode',
              'unit',
              'packSize',
              'batchNo',
              'expiryDate',
              'compatibleModels',
              'suggestedSupplier',
              'suggestedMinLevel',
              'detectedPrice',
              'descriptionNote',
            ],
          },
        },
      });

      const parsed = JSON.parse((interaction.output_text || '{}').trim()) as {
        productName?: string;
        brand?: string;
        category?: string;
        skuCode?: string;
        barcode?: string;
        unit?: string;
        packSize?: string;
        batchNo?: string;
        expiryDate?: string;
        compatibleModels?: string;
        suggestedSupplier?: string;
        suggestedMinLevel?: number;
        detectedPrice?: number;
        descriptionNote?: string;
      };
      res.json({
        productName: String(parsed.productName || '').trim(),
        brand: String(parsed.brand || '').trim(),
        category: String(parsed.category || '').trim(),
        skuCode: String(parsed.skuCode || '').toUpperCase().trim(),
        barcode: String(parsed.barcode || '').trim(),
        unit: String(parsed.unit || 'unit').trim(),
        packSize: String(parsed.packSize || '').trim(),
        batchNo: String(parsed.batchNo || '').trim(),
        expiryDate: String(parsed.expiryDate || '').trim(),
        compatibleModels: String(parsed.compatibleModels || '').trim(),
        suggestedSupplier: String(parsed.suggestedSupplier || '').trim(),
        suggestedMinLevel: Math.max(1, Number(parsed.suggestedMinLevel) || 3),
        detectedPrice: Math.max(0, Number(parsed.detectedPrice) || 0),
        descriptionNote: String(parsed.descriptionNote || '').trim(),
      });
    } catch (err) {
      const info = formatGeminiError(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  app.post('/api/ops/online-biz-remix', async (req, res) => {
    try {
      const body = req.body as {
        brandName?: string;
        brandTone?: string;
        mode?: string;
        fulfillmentMode?: string;
        hqWebsiteUrl?: string;
        agentCode?: string;
        affiliateUrl?: string;
        rawMaterialText?: string;
        productFocus?: string;
        bankName?: string;
        accountNo?: string;
        accountHolder?: string;
        duitNowNote?: string;
        postageSm?: number;
        postageSs?: number;
        imageBase64?: string;
        mimeType?: string;
        language?: string;
      };

      const brandName = String(body.brandName || 'Teega House of Snack').slice(0, 120);
      const rawText = String(body.rawMaterialText || '').slice(0, 4000).trim();
      const affiliateUrl = String(body.affiliateUrl || '').slice(0, 400).trim();
      const productFocus = String(body.productFocus || '').slice(0, 200).trim();
      const isEn = body.language === 'en';
      const rawImg = String(body.imageBase64 || '').replace(/^data:[^;]+;base64,/, '');
      const mimeType = String(body.mimeType || 'image/jpeg').slice(0, 40);

      if (!rawText && !affiliateUrl && !productFocus && !rawImg) {
        res.status(400).json({
          error: isEn
            ? 'Paste HQ/agent materials, an affiliate link, or upload a product photo first.'
            : 'Sila tampal bahan HQ/ejen, link affiliate, atau muat naik gambar produk dahulu.',
        });
        return;
      }

      const inputBlocks: Array<
        | { type: 'text'; text: string }
        | { type: 'image'; mime_type: string; data: string }
      > = [];

      if (rawImg && rawImg.length <= 4_000_000) {
        inputBlocks.push({
          type: 'image',
          mime_type: mimeType,
          data: rawImg,
        });
      }

      const paymentBlock =
        body.mode === 'affiliate'
          ? `Checkout mode: Direct Affiliate Link ONLY (${affiliateUrl || body.hqWebsiteUrl || ''}). Do NOT ask customers to bank transfer.`
          : `Bank: ${body.bankName || '-'} | No Akaun: ${body.accountNo || '-'} | Nama: ${body.accountHolder || '-'} | DuitNow: ${body.duitNowNote || '-'} | Postage SM: RM${Number(body.postageSm) || 0}, SS: RM${Number(body.postageSs) || 0}${affiliateUrl ? ` | Optional Affiliate Link: ${affiliateUrl}` : ''}`;

      inputBlocks.push({
        type: 'text',
        text: `You are an all-in-one Malaysian online business & affiliate marketing director, video scriptwriter, and WhatsApp sales closer.
Language output: ${isEn ? 'English' : 'Natural, persuasive Bahasa Melayu (gaya santai Malaysia, bukan terjemahan kaku)'}.
Brand: ${brandName}
Mode: ${body.mode || 'hybrid'} | Fulfillment: ${body.fulfillmentMode || 'direct-hq'} (direct-hq means NO stock held locally — customer pays owner first, then owner orders direct from HQ website ${body.hqWebsiteUrl || ''}).
Agent Code: ${body.agentCode || '-'}
Tone: ${body.brandTone || 'Mesra, meyakinkan, padat, senang close jualan'}
Product Focus: ${productFocus || '-'}
Affiliate / Source URL: ${affiliateUrl || body.hqWebsiteUrl || '-'}
Payment / Checkout Info: ${paymentBlock}

Raw Material from HQ / Agent / Product Info:
${rawText || '(Use product focus, URL, and/or attached photo to craft fresh angles.)'}

Generate a complete, ready-to-post pack so the owner does zero rewriting:
1. captionPost: Attention-grabbing social caption (TikTok/IG/FB/WhatsApp Status) with hook, benefits, hashtags, and clear CTA${affiliateUrl ? ' including the exact affiliate link' : ''}.
2. posterCopy: Clean headline, 3 punchy bullet points, promo badge line, and bottom CTA ready for a poster/flyer.
3. videoScript916: 15-30 second vertical 9:16 short video storyboard with [0-3s HOOK], visual shot cues, on-screen text overlays, and closing CTA.
4. voiceoverScript: Natural spoken voiceover script timed to ~20 seconds, easy to read straight into a phone mic or TTS.
5. replyPaymentScript: Ready-to-send PM / WhatsApp reply to close interested customers, clearly embedding the exact Payment / Bank / DuitNow details (or Affiliate Checkout link in affiliate mode) and asking for their Name, Phone, Address, and Payment Slip.
6. objectionFaq: 3 crisp ready-to-copy replies for common objections (price, SM vs SS postage/delivery time, authenticity/halal/quality).
7. paymentConfirmAndHqOrder: Two short templates separated clearly — (A) polite receipt confirmation to send to the customer after verifying payment, and (B) formatted HQ dropship order block to copy/paste directly into the HQ website/order form.
8. platformVariants: Ready-to-paste versions for each place the owner sells, each under its own plain heading — TikTok Shop (short hook + CTA), Instagram (caption + hashtags), Facebook Marketplace (clear title + description, use [HARGA] and [LOKASI] placeholders if unknown), Shopee (title under 120 characters + description), WhatsApp Status (2-3 lines). Never invent prices, discounts, stock numbers or claims that are not in the material above.
9. commentReplies: 6 short ready-to-copy replies for typical comments or DMs (e.g. "harga?", "ada stok?", "boleh COD?", "PM", "berapa lama sampai?", "halal ke?"). The owner is shy and replies in a friendly but brief tone; use placeholders like [HARGA] when a fact is unknown instead of guessing.`,
      });

      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        store: false,
        input: inputBlocks,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              captionPost: { type: 'string' },
              posterCopy: { type: 'string' },
              videoScript916: { type: 'string' },
              voiceoverScript: { type: 'string' },
              replyPaymentScript: { type: 'string' },
              objectionFaq: { type: 'string' },
              paymentConfirmAndHqOrder: { type: 'string' },
              platformVariants: { type: 'string' },
              commentReplies: { type: 'string' },
            },
            required: [
              'captionPost',
              'posterCopy',
              'videoScript916',
              'voiceoverScript',
              'replyPaymentScript',
              'objectionFaq',
              'paymentConfirmAndHqOrder',
              'platformVariants',
              'commentReplies',
            ],
          },
        },
      });

      const parsed = JSON.parse((interaction.output_text || '{}').trim()) as Record<string, unknown>;
      res.json({
        captionPost: String(parsed.captionPost || '').trim(),
        posterCopy: String(parsed.posterCopy || '').trim(),
        videoScript916: String(parsed.videoScript916 || '').trim(),
        voiceoverScript: String(parsed.voiceoverScript || '').trim(),
        replyPaymentScript: String(parsed.replyPaymentScript || '').trim(),
        objectionFaq: String(parsed.objectionFaq || '').trim(),
        paymentConfirmAndHqOrder: String(parsed.paymentConfirmAndHqOrder || '').trim(),
        platformVariants: String(parsed.platformVariants || '').trim(),
        commentReplies: String(parsed.commentReplies || '').trim(),
      });
    } catch (err) {
      const info = formatGeminiError(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  app.post('/api/ops/check-hq-url', async (req, res) => {
    try {
      const body = req.body as {
        url?: string;
        brandName?: string;
        language?: 'ms' | 'en';
      };
      const targetUrl = String(body.url || '').trim();
      const brandName = String(body.brandName || '').slice(0, 100).trim();
      const isEn = body.language === 'en';

      if (!targetUrl || !isSafePublicWebhookUrl(targetUrl)) {
        res.status(400).json({
          error: isEn
            ? 'Please enter a valid public HTTPS website or affiliate URL.'
            : 'Sila masukkan URL laman web HQ atau link affiliate HTTPS awam yang sah.',
        });
        return;
      }

      let fetchedStatus = 0;
      let pageSnippet = '';
      let fetchNote = '';

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      try {
        const upstream = await fetch(targetUrl, {
          method: 'GET',
          redirect: 'follow',
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; BusinessOSChecker/1.0)',
            Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
          },
          signal: controller.signal,
        });
        fetchedStatus = upstream.status;
        const html = (await upstream.text()).slice(0, 160_000);

        // Extract title, meta tags, and JSON-LD blocks (useful for Shopify/WooCommerce stock & prices)
        const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        const ogTitle = html.match(/property=["']og:title["'][^>]*content=["']([^"']+)["']/i);
        const ogDesc = html.match(/property=["']og:description["'][^>]*content=["']([^"']+)["']/i);
        const jsonLdMatches = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
          .slice(0, 4)
          .map((m) => m[1].trim().slice(0, 2000));

        const cleanText = html
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<style[\s\S]*?<\/style>/gi, ' ')
          .replace(/<[^>]+>/g, ' ')
          .replace(/&nbsp;/gi, ' ')
          .replace(/&amp;/gi, '&')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 6500);

        pageSnippet = [
          titleMatch ? `TITLE: ${titleMatch[1].replace(/\s+/g, ' ').trim()}` : '',
          ogTitle ? `OG_TITLE: ${ogTitle[1].trim()}` : '',
          ogDesc ? `OG_DESC: ${ogDesc[1].trim()}` : '',
          jsonLdMatches.length > 0 ? `STRUCTURED_DATA: ${jsonLdMatches.join(' | ')}` : '',
          `VISIBLE_TEXT: ${cleanText}`,
        ]
          .filter(Boolean)
          .join('\n')
          .slice(0, 10_000);
      } catch (err) {
        fetchNote = err instanceof Error ? err.message : 'Unable to fetch URL directly.';
      } finally {
        clearTimeout(timer);
      }

      if (!pageSnippet || pageSnippet.length < 40) {
        res.json({
          url: targetUrl,
          httpStatus: fetchedStatus,
          pageTitle: brandName || targetUrl,
          stockStatus: 'unknown',
          stockSummary: isEn
            ? `This website did not expose readable product/stock text directly (${fetchNote || `HTTP ${fetchedStatus}`}). Sites like Shopee/TikTok/login portals require opening the link manually or pasting product details into Studio AI.`
            : `Laman ini tidak membenarkan pembacaan stok/teks secara automatik (${fetchNote || `HTTP ${fetchedStatus}`}). Sesetengah laman seperti Shopee/TikTok atau portal ejen berlog masuk perlu disemak terus atau tampal info produk ke dalam Studio AI.`,
          detectedPriceText: '',
          extractedHighlights: '',
          suggestedPostAngle: isEn
            ? 'Paste the latest HQ promo copy or product photo into Studio AI to build your campaign.'
            : 'Tampal teks promo terkini daripada HQ atau muat naik gambar produk ke dalam Studio AI.',
          checkedAt: new Date().toISOString(),
        });
        return;
      }

      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        store: false,
        input: [
          {
            type: 'text',
            text: `You are analyzing a fetched public web page from an online brand/HQ or affiliate product URL for a Malaysian seller.
Language: ${isEn ? 'English' : 'Bahasa Melayu'}.
URL: ${targetUrl}
Brand hint: ${brandName || '-'}
HTTP Status: ${fetchedStatus}

Be strictly honest! Do NOT invent stock counts or prices if the page does not explicitly show them. If the page requires login, shows a captcha, or hides stock behind client-side JS, set stockStatus to "unknown" and explain clearly in stockSummary.

Fetched Page Content:
${pageSnippet}`,
          },
        ],
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              pageTitle: { type: 'string' },
              stockStatus: {
                type: 'string',
                enum: ['in-stock', 'low-stock', 'out-of-stock', 'unknown'],
              },
              stockSummary: { type: 'string' },
              detectedPriceText: { type: 'string' },
              extractedHighlights: { type: 'string' },
              suggestedPostAngle: { type: 'string' },
            },
            required: [
              'pageTitle',
              'stockStatus',
              'stockSummary',
              'detectedPriceText',
              'extractedHighlights',
              'suggestedPostAngle',
            ],
          },
        },
      });

      const parsed = JSON.parse((interaction.output_text || '{}').trim()) as {
        pageTitle?: string;
        stockStatus?: string;
        stockSummary?: string;
        detectedPriceText?: string;
        extractedHighlights?: string;
        suggestedPostAngle?: string;
      };

      const statusRaw = String(parsed.stockStatus || 'unknown');
      const stockStatus =
        statusRaw === 'in-stock' || statusRaw === 'low-stock' || statusRaw === 'out-of-stock'
          ? statusRaw
          : 'unknown';

      res.json({
        url: targetUrl,
        httpStatus: fetchedStatus,
        pageTitle: String(parsed.pageTitle || brandName || targetUrl).trim(),
        stockStatus,
        stockSummary: String(parsed.stockSummary || '').trim(),
        detectedPriceText: String(parsed.detectedPriceText || '').trim(),
        extractedHighlights: String(parsed.extractedHighlights || '').trim(),
        suggestedPostAngle: String(parsed.suggestedPostAngle || '').trim(),
        checkedAt: new Date().toISOString(),
      });
    } catch (err) {
      const info = formatGeminiError(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  // ============================================================================
  // Shared Team Inbox Webhooks (Inbound n8n / WhatsApp / CRM Sync & AI Assist)
  // ============================================================================
  interface QueuedTeamInboxEvent {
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

  function readTeamInboxEvents(): QueuedTeamInboxEvent[] {
    try {
      const parsed = getStored<unknown>('team_inbox_events');
      return Array.isArray(parsed) ? (parsed as QueuedTeamInboxEvent[]) : [];
    } catch {
      return [];
    }
  }

  function writeTeamInboxEvents(events: QueuedTeamInboxEvent[]): void {
    setStored('team_inbox_events', events.slice(0, 150));
  }

  function isSafePublicWebhookUrl(rawUrl: string): boolean {
    try {
      const parsed = new URL(rawUrl.trim());
      if (parsed.protocol !== 'https:') return false;
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '0.0.0.0' ||
        host === '::1' ||
        host.endsWith('.local') ||
        host.endsWith('.internal') ||
        /^10\./.test(host) ||
        /^192\.168\./.test(host) ||
        /^169\.254\./.test(host) ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
      ) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  app.get('/api/public/team-inbox-webhook', (req, res) => {
    const mode = String(req.query['hub.mode'] || '');
    const challenge = String(req.query['hub.challenge'] || '');
    const verifyToken = String(req.query['hub.verify_token'] || '');
    const expected = process.env.WHATSAPP_VERIFY_TOKEN || '';
    if (mode === 'subscribe' && challenge && (!expected || verifyToken === expected)) {
      res.status(200).send(challenge);
      return;
    }
    res.json({
      ok: true,
      endpoint: '/api/public/team-inbox-webhook',
      note: 'Send POST JSON with { unitId, customerName, customerPhone, text, channel } from n8n, Make, Zapier, or WhatsApp Cloud API.',
    });
  });

  app.post('/api/public/team-inbox-webhook', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const unitId = String(body.unitId || req.query.unitId || 'default').slice(0, 60);
    const customerName = String(body.customerName || body.name || body.fromName || 'Pelanggan WhatsApp').slice(0, 100);
    const customerPhone = String(body.customerPhone || body.phone || body.from || '').slice(0, 32);
    const companyName = String(body.companyName || body.company || '').slice(0, 120);
    const referenceCode = String(body.referenceCode || body.plateNo || '').slice(0, 40);
    const text = String(body.text || body.message || body.body || '').trim().slice(0, 1500);
    const rawChannel = String(body.channel || 'whatsapp');
    const channel: QueuedTeamInboxEvent['channel'] =
      rawChannel === 'whatsapp-call' || rawChannel === 'public-web' || rawChannel === 'walkin'
        ? rawChannel
        : 'whatsapp';
    const callDurationSec =
      typeof body.callDurationSec === 'number' ? Math.max(0, Math.min(7200, body.callDurationSec)) : undefined;

    if (!text && channel !== 'whatsapp-call') {
      res.status(400).json({ error: 'Medan "text" atau "message" diperlukan.' });
      return;
    }

    const evt: QueuedTeamInboxEvent = {
      id: `wh-in-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      unitId,
      customerName,
      customerPhone,
      companyName: companyName || undefined,
      referenceCode: referenceCode || undefined,
      channel,
      text: text || 'Panggilan WhatsApp masuk',
      callDurationSec,
      receivedAt: new Date().toISOString(),
    };
    const current = readTeamInboxEvents();
    writeTeamInboxEvents([evt, ...current]);
    res.json({ ok: true, queuedId: evt.id, unitId });
  });

  app.get('/api/ops/team-inbox-events', (req, res) => {
    const unitId = String(req.query.unitId || '').trim();
    const events = readTeamInboxEvents();
    const filtered = unitId ? events.filter((e) => e.unitId === unitId || e.unitId === 'all') : events;
    res.json({ events: filtered });
  });

  app.post('/api/ops/team-inbox-events/ack', (req, res) => {
    const ids = Array.isArray((req.body as { ids?: unknown })?.ids)
      ? ((req.body as { ids: unknown[] }).ids.map((x) => String(x)))
      : [];
    if (ids.length === 0) {
      res.json({ ok: true, remaining: readTeamInboxEvents().length });
      return;
    }
    const idSet = new Set(ids);
    const remaining = readTeamInboxEvents().filter((e) => !idSet.has(e.id));
    writeTeamInboxEvents(remaining);
    res.json({ ok: true, remaining: remaining.length });
  });

  app.post('/api/ops/webhook-dispatch', async (req, res) => {
    try {
      const body = req.body as {
        webhookUrl?: string;
        secret?: string;
        eventName?: string;
        payload?: Record<string, unknown>;
      };
      const webhookUrl = String(body.webhookUrl || '').trim();
      if (!webhookUrl || !isSafePublicWebhookUrl(webhookUrl)) {
        res.status(400).json({
          error: 'Sila masukkan URL Webhook HTTPS awam yang sah (contoh: https://your-n8n.app/webhook/...).',
        });
        return;
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const upstream = await fetch(webhookUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(body.secret ? { 'X-Wayline-Secret': String(body.secret).slice(0, 120) } : {}),
          },
          body: JSON.stringify({
            event: String(body.eventName || 'wayline.inbox.automation').slice(0, 80),
            sentAt: new Date().toISOString(),
            ...(body.payload || {}),
          }),
          signal: controller.signal,
        });
        const responsePreview = (await upstream.text()).slice(0, 300);
        res.json({
          ok: upstream.ok,
          statusCode: upstream.status,
          responsePreview,
        });
      } finally {
        clearTimeout(timer);
      }
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? `Gagal hubungi webhook: ${err.message}` : 'Gagal menghantar webhook.',
      });
    }
  });

  app.post('/api/ops/inbox-ai-assist', async (req, res) => {
    try {
      const body = req.body as {
        businessName?: string;
        customerName?: string;
        referenceCode?: string;
        conversationTranscript?: string;
        catalogSummary?: string;
        currency?: string;
        language?: 'ms' | 'en';
      };
      const transcript = String(body.conversationTranscript || '').trim().slice(0, 4000);
      if (!transcript) {
        res.status(400).json({ error: 'Tiada transkrip perbualan untuk dianalisis.' });
        return;
      }
      const langLabel = body.language === 'en' ? 'English' : 'Bahasa Melayu';
      const currency = String(body.currency || 'RM').slice(0, 10);
      const ai = getAiClient();

      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        store: false,
        system_instruction: `You are the operations assistant for "${String(body.businessName || 'Business').slice(0, 100)}". Read the customer WhatsApp/call timeline (ignoring internal staff notes for customer wording) and prepare: 1) a polite, ready-to-send customer reply in ${langLabel}, 2) a crisp 1-sentence CRM call/chat summary, 3) best CRM deal stage, and 4) an optional suggested quotation line item title and numeric amount in ${currency} based on the catalog when price/quote is discussed.`,
        input: `Customer: ${String(body.customerName || 'Pelanggan')}\nRef/Plate: ${String(body.referenceCode || '-')}\nCatalog:\n${String(body.catalogSummary || '-')}\n\nTimeline:\n${transcript}`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              replyDraft: { type: 'string' },
              callSummary: { type: 'string' },
              suggestedDealStage: {
                type: 'string',
                enum: ['New Lead', 'Slot Check', 'Quote Requested', 'Quote Sent', 'Confirmed', 'Won'],
              },
              suggestedQuoteTitle: { type: 'string' },
              suggestedQuoteAmount: { type: 'number' },
            },
            required: [
              'replyDraft',
              'callSummary',
              'suggestedDealStage',
              'suggestedQuoteTitle',
              'suggestedQuoteAmount',
            ],
          },
        },
      });

      const parsed = JSON.parse((interaction.output_text || '{}').trim()) as {
        replyDraft?: string;
        callSummary?: string;
        suggestedDealStage?: string;
        suggestedQuoteTitle?: string;
        suggestedQuoteAmount?: number;
      };
      res.json({
        replyDraft: String(parsed.replyDraft || ''),
        callSummary: String(parsed.callSummary || ''),
        suggestedDealStage: String(parsed.suggestedDealStage || 'Slot Check'),
        suggestedQuoteTitle: String(parsed.suggestedQuoteTitle || ''),
        suggestedQuoteAmount: Number(parsed.suggestedQuoteAmount) || 0,
      });
    } catch (err) {
      const info = formatGeminiError(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  // ============================================================================
  // 4. Dev / Prod Frontend Serving
  // ============================================================================
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });

    // When HMR is disabled in middleware mode, Vite still injects /@vite/client.
    // Serve a WebSocket-free client shim that supports CSS injection without dead WS errors.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if (typeof document !== 'undefined') {
  document.querySelectorAll('style[data-vite-dev-id]').forEach((el) => {
    sheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
}
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id) || typeof document === 'undefined') return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  if (typeof document === 'undefined') return;
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const parsed = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (parsed.search ? '&' + parsed.search.slice(1) : '') + (parsed.hash || '');
}
export class ErrorOverlay extends HTMLElement {
  close() {
    this.remove();
  }
}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(import.meta.dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
