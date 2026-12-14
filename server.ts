import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';
import {
  clearSessionCookie,
  createOptionalAuth,
  createRequireAuth,
  issueSessionToken,
  readCookieValue,
  requireRole,
  revokeSessionToken,
  SESSION_COOKIE_NAME,
  setSessionCookie,
  verifyPassword,
  type AuthenticatedRequest,
} from './src/server/auth';
import {
  answerProductSafetyQuestion,
  assessRegulatoryApplicability,
  classifyAnalyticsIntentWithGemini,
  executeBoundedOrchestration,
  executeHorizonAgentRun,
  executeMultiAgentPipeline,
  extractEngineeringRequirementsDraft,
  extractInvoiceFromInput,
  extractNoticeDraftFromInput,
  extractProductInfoFromInput,
  generateNoticeExplanation,
  runNexusBrainSynthesis,
} from './src/server/gemini';
import {
  analyzeUploadedDocument,
  createGenieWorldSession,
  formatGeminiError,
  generateLyriaMusic,
  generateOmniVideo,
  generateOrEditImageAsset,
  listPrebuiltLiveVoices,
  pollDeepResearchTask,
  runDecisionEvaluation,
  runMultiTurnChat,
  runSemanticEmbeddingSearch,
  startDeepResearchTask,
  synthesizeSpeechAudio,
  transcribeAudioFile,
} from './src/server/geminiFeatures';
import { attachLiveWebSocketServer } from './src/server/liveWs';
import { registerEvidenceRoutes } from './src/server/evidenceRoutes';
import { TracenestStore } from './src/server/store';
import { parseSbomJson } from './src/lib/apex';
import { HORIZON_AGENTS, HORIZON_AGENT_LIST, detectPromptInjection } from './src/lib/horizon';
import { evaluateTrustScan } from './src/lib/lifecycle';
import {
  canAccessProduct,
  isAllowedWebhookUrl,
  isValidE164PhoneNumber,
  isValidHttpUrl,
  isValidImageUrl,
  validateNoticeForWorkflow,
} from './src/lib/security';
import { executeConstrainedAnalyticsQuery, planAnalyticsQuery } from './src/lib/v10Analytics';
import { evaluateOptionalNotificationIntegrations } from './src/lib/integrations';
import {
  PRODUCT_CATEGORIES,
  type CyberPassport,
  type HorizonAgentId,
  type MaterialDeclaration,
  type MaterialReviewStatus,
  type NexusProposalDomain,
  type Product,
  type ProductLifecycleEvent,
  type QualityCaseSeverity,
  type QualityCaseStatus,
  type QualityInspectionType,
} from './src/types/tracenest';

dotenv.config();

const registerSchema = z.object({
  email: z.string().email().max(254),
  displayName: z.string().trim().min(2).max(100),
  password: z.string().min(8).max(128),
});

const loginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(128),
});

const forgotPasswordSchema = z.object({
  email: z.string().email().max(254),
});

const resetPasswordSchema = z.object({
  email: z.string().email().max(254),
  token: z.string().min(10).max(128),
  newPassword: z.string().min(8).max(128),
});

const shareSettingsSchema = z.object({
  showModelNumber: z.boolean(),
  showBatchNumber: z.boolean(),
  showWarrantyStatus: z.boolean(),
  showSafetyStatus: z.boolean(),
  showCategoryAndRoom: z.boolean(),
});

const productBodySchema = z.object({
  name: z.string().trim().min(1).max(160),
  brand: z.string().trim().min(1).max(120),
  manufacturer: z.string().trim().max(120).optional().default(''),
  category: z.enum(PRODUCT_CATEGORIES),
  collectionName: z.string().trim().max(80).optional().default(''),
  roomLocation: z.string().trim().max(80).optional().default(''),
  barcode: z.string().trim().max(80).optional().default(''),
  modelNumber: z.string().trim().max(100).optional().default(''),
  serialNumber: z.string().trim().max(100).optional().default(''),
  batchNumber: z.string().trim().max(100).optional().default(''),
  lotNumber: z.string().trim().max(100).optional().default(''),
  purchaseDate: z.string().trim().max(32).optional().default(''),
  purchasePrice: z.string().trim().max(32).optional().default(''),
  estimatedReplacementValue: z.string().trim().max(32).optional().default(''),
  insuredValue: z.string().trim().max(32).optional().default(''),
  currency: z.string().trim().max(12).optional().default('INR'),
  seller: z.string().trim().max(120).optional().default(''),
  warrantyProvider: z.string().trim().max(120).optional().default(''),
  warrantyStartDate: z.string().trim().max(32).optional().default(''),
  warrantyExpiryDate: z.string().trim().max(32).optional().default(''),
  maintenanceIntervalDays: z.number().int().min(7).max(3650).optional(),
  nextMaintenanceDate: z.string().trim().max(32).optional().default(''),
  expiryDate: z.string().trim().max(32).optional().default(''),
  notes: z.string().trim().max(1000).optional().default(''),
  imageUrl: z
    .string()
    .trim()
    .max(500)
    .optional()
    .default('')
    .refine(isValidImageUrl, 'Image URL must be a valid public http(s) URL or local asset path.'),
  alertSubscription: z.boolean().optional().default(true),
  shareSettings: shareSettingsSchema.optional(),
});

const lifecycleEventBodySchema = z.object({
  stage: z.enum([
    'PURCHASE',
    'REGISTRATION',
    'WARRANTY',
    'MAINTENANCE',
    'REPAIR',
    'SAFETY_MONITORING',
    'RESOLUTION',
    'DISPOSAL',
  ]),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().min(2).max(1500),
  eventDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}/, 'Use YYYY-MM-DD date format.'),
  providerName: z.string().trim().max(120).optional().default(''),
  cost: z.string().trim().max(32).optional().default(''),
});

const recallActionBodySchema = z.object({
  productId: z.string().trim().min(2).max(120),
  noticeId: z.string().trim().min(2).max(120),
  stage: z.enum([
    'ALERT_RECEIVED',
    'NOTICE_REVIEWED',
    'PRODUCT_IDENTIFIED',
    'MANUFACTURER_CONTACTED',
    'ACTION_REQUESTED',
    'RESOLUTION_RECORDED',
  ]),
  outcome: z.enum([
    'pending',
    'repair_requested',
    'replacement_requested',
    'refund_requested',
    'manufacturer_contacted',
    'product_returned',
    'information_requested',
    'no_further_action',
  ]),
  notes: z.string().trim().max(1500).optional().default(''),
  referenceNumber: z.string().trim().max(80).optional().default(''),
});

const trustScanBodySchema = z.object({
  productName: z.string().trim().min(1).max(160),
  brand: z.string().trim().min(1).max(120),
  modelNumber: z.string().trim().max(100).optional().default(''),
  manufacturer: z.string().trim().max(120).optional().default(''),
  barcode: z.string().trim().max(80).optional().default(''),
  batchNumber: z.string().trim().max(100).optional().default(''),
});

const noticeBodySchema = z.object({
  noticeCode: z.string().trim().min(3).max(64),
  title: z.string().trim().min(4).max(200),
  productName: z.string().trim().min(2).max(160),
  brand: z.string().trim().min(1).max(120),
  manufacturer: z.string().trim().max(120).optional().default(''),
  category: z.string().trim().min(2).max(80),
  affectedModels: z.array(z.string().trim().min(1).max(100)).max(25).default([]),
  affectedBatches: z.array(z.string().trim().min(1).max(100)).max(25).default([]),
  affectedSerialRanges: z.array(z.string().trim().min(1).max(100)).max(25).default([]),
  issuingAuthority: z.string().trim().min(2).max(160),
  publicationDate: z.string().trim().min(4).max(32),
  sourceUrl: z.string().trim().min(8).max(500).refine(isValidHttpUrl, 'Must be a valid public http(s) URL.'),
  evidenceNotes: z.string().trim().max(2000).optional().default(''),
  officialDescription: z.string().trim().min(10).max(4000),
  recommendedAction: z.string().trim().min(5).max(2000),
  isSeedData: z.boolean().optional().default(false),
});

const cyberPassportBodySchema = z.object({
  productId: z.string().trim().min(2).max(128),
  firmwareVersion: z.string().trim().min(1).max(80),
  osOrRuntime: z.string().trim().max(120).optional().default(''),
  supportEndDate: z.string().trim().max(32).optional().default(''),
  sbomJson: z.string().max(524288).optional(),
});

const cyberComponentBodySchema = z.object({
  name: z.string().trim().min(1).max(120),
  version: z.string().trim().min(1).max(64),
  purl: z.string().trim().max(200).optional().default(''),
  license: z.string().trim().max(64).optional().default(''),
  supplier: z.string().trim().max(120).optional().default(''),
});

const cyberAdvisoryBodySchema = z.object({
  advisoryCode: z.string().trim().min(2).max(64),
  title: z.string().trim().min(3).max(200),
  severityNote: z.string().trim().min(2).max(400),
  affectedVersions: z.string().trim().min(1).max(120),
  publishedDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}/, 'Use YYYY-MM-DD date format.'),
  sourceUrl: z.string().trim().min(8).max(500).refine(isValidHttpUrl, 'Must be a valid public http(s) URL.'),
});

const firmwareUpdateBodySchema = z.object({
  version: z.string().trim().min(1).max(80),
  releaseDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}/, 'Use YYYY-MM-DD date format.'),
  notes: z.string().trim().min(2).max(1000),
  sourceUrl: z
    .string()
    .trim()
    .max(500)
    .optional()
    .refine((val) => !val || isValidHttpUrl(val), 'Must be a valid public http(s) URL.'),
});

const regulatoryDocBodySchema = z.object({
  regCode: z.string().trim().min(2).max(64),
  title: z.string().trim().min(4).max(200),
  sourceId: z.string().trim().min(2).max(128),
  applicableCategories: z.array(z.enum(PRODUCT_CATEGORIES)).min(1).max(8),
  versionNumber: z.string().trim().min(1).max(32),
  effectiveDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}/, 'Use YYYY-MM-DD date format.'),
  summary: z.string().trim().min(4).max(500),
  clauseText: z.string().trim().min(10).max(16000),
});

const regulatoryVersionBodySchema = z.object({
  versionNumber: z.string().trim().min(1).max(32),
  effectiveDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}/, 'Use YYYY-MM-DD date format.'),
  summary: z.string().trim().min(4).max(500),
  clauseText: z.string().trim().min(10).max(16000),
});

const obligationCreateSchema = z.object({
  documentId: z.string().trim().min(2).max(128),
  title: z.string().trim().min(3).max(200),
  category: z.enum(PRODUCT_CATEGORIES),
  dueDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}/, 'Use YYYY-MM-DD date format.'),
  evidenceNotes: z.string().trim().max(2000).optional().default(''),
  assigneeLabel: z.string().trim().max(120).optional().default(''),
});

const obligationUpdateSchema = z.object({
  status: z.enum(['not_started', 'in_progress', 'evidence_ready', 'approved']).optional(),
  evidenceNotes: z.string().trim().max(2000).optional(),
  dueDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}/, 'Use YYYY-MM-DD date format.').optional(),
  assigneeLabel: z.string().trim().max(120).optional(),
});

const requirementCreateSchema = z.object({
  productId: z.string().trim().min(2).max(128),
  reqCode: z.string().trim().min(2).max(64),
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().min(4).max(3000),
  reqType: z.enum(['safety', 'cyber', 'regulatory', 'functional', 'reliability']),
  priority: z.enum(['critical', 'high', 'standard']),
  linkedRegDocId: z.string().trim().max(128).optional().default(''),
  linkedBomIds: z.array(z.string().trim().max(128)).max(30).optional().default([]),
  testEvidenceRef: z.string().trim().max(200).optional().default(''),
  provenance: z
    .enum([
      'official_government_source',
      'verified_manufacturer_source',
      'verified_business_source',
      'user_submitted_information',
      'ai_extracted_pending_review',
      'ai_generated_explanation',
      'platform_generated_analysis',
    ])
    .optional(),
});

const requirementUpdateSchema = z.object({
  title: z.string().trim().min(3).max(200).optional(),
  description: z.string().trim().min(4).max(3000).optional(),
  reqType: z.enum(['safety', 'cyber', 'regulatory', 'functional', 'reliability']).optional(),
  priority: z.enum(['critical', 'high', 'standard']).optional(),
  status: z.enum(['draft', 'in_review', 'approved', 'superseded']).optional(),
  linkedRegDocId: z.string().trim().max(128).optional(),
  linkedBomIds: z.array(z.string().trim().max(128)).max(30).optional(),
  testEvidenceRef: z.string().trim().max(200).optional(),
});

const bomNodeCreateSchema = z.object({
  productId: z.string().trim().min(2).max(128),
  parentId: z.string().trim().max(128).optional().default(''),
  partNumber: z.string().trim().min(1).max(80),
  revision: z.string().trim().min(1).max(32),
  name: z.string().trim().min(2).max(200),
  nodeType: z.enum(['assembly', 'subassembly', 'component', 'firmware', 'packaging']),
  quantity: z.number().min(0.001).max(100000),
  unit: z.string().trim().min(1).max(32).optional().default('pcs'),
  supplierName: z.string().trim().max(160).optional().default(''),
  lifecycleState: z.enum(['active', 'nrnd', 'eol', 'single_source_risk']),
  cyberComponentId: z.string().trim().max(128).optional().default(''),
  specNotes: z.string().trim().max(1000).optional().default(''),
});

const ecoCreateSchema = z.object({
  productId: z.string().trim().min(2).max(128),
  ecoNumber: z.string().trim().min(2).max(64),
  title: z.string().trim().min(3).max(200),
  reason: z.string().trim().min(4).max(2000),
  severity: z.enum(['major', 'minor', 'safety_critical']),
  targetBomIds: z.array(z.string().trim().max(128)).max(30).default([]),
  targetRequirementIds: z.array(z.string().trim().max(128)).max(30).default([]),
});

function createRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.ip || 'local';
    const now = Date.now();
    if (hits.size > 2000) {
      for (const [entryKey, timestamps] of hits.entries()) {
        const fresh = timestamps.filter((ts) => now - ts < windowMs);
        if (fresh.length === 0) {
          hits.delete(entryKey);
        } else {
          hits.set(entryKey, fresh);
        }
      }
    }
    const recent = (hits.get(key) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      return res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    }
    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

const SAFE_HOST_HEADER_RE = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/;

function getAllowedOrigins(req: Request): Set<string> {
  const allowed = new Set<string>(['http://localhost:3000', 'http://127.0.0.1:3000']);
  let configuredHost = '';
  if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') {
    try {
      const appUrl = new URL(process.env.APP_URL);
      allowed.add(appUrl.origin);
      configuredHost = appUrl.host.toLowerCase();
    } catch {
      // Ignore malformed APP_URL
    }
  }
  const proto = req.secure || req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
  const rawHost = typeof req.headers.host === 'string' ? req.headers.host.trim() : '';
  if (rawHost && SAFE_HOST_HEADER_RE.test(rawHost)) {
    allowed.add(`${proto}://${rawHost}`);
  }
  const vercelUrl = typeof process.env.VERCEL_URL === 'string' ? process.env.VERCEL_URL.trim() : '';
  if (vercelUrl && SAFE_HOST_HEADER_RE.test(vercelUrl)) {
    allowed.add(`https://${vercelUrl}`);
  }
  const forwardedHost = typeof req.headers['x-forwarded-host'] === 'string'
    ? req.headers['x-forwarded-host'].split(',')[0].trim()
    : '';
  if (
    forwardedHost &&
    SAFE_HOST_HEADER_RE.test(forwardedHost) &&
    configuredHost &&
    forwardedHost.toLowerCase() === configuredHost
  ) {
    allowed.add(`${proto}://${forwardedHost}`);
  }
  return allowed;
}

const ALLOWED_AI_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const OPENXML_ARCHIVE_MIMES = new Set([
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);
const ALLOWED_DOCUMENT_MIMES = new Set([
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/csv',
  'application/json',
  'application/msword',
  'application/vnd.ms-excel',
  'application/vnd.ms-powerpoint',
  ...ALLOWED_AI_IMAGE_MIMES,
  ...OPENXML_ARCHIVE_MIMES,
]);
const BLOCKED_DOCUMENT_EXTENSIONS = /\.(svg|svgz|html|htm|xhtml|js|mjs|cjs|ts|sh|bat|cmd|ps1|exe|dll|php)$/i;
const BLOCKED_DOCUMENT_MIMES = new Set([
  'image/svg+xml',
  'text/html',
  'application/xhtml+xml',
  'text/javascript',
  'application/javascript',
  'application/x-javascript',
]);

function validateUploadedMedia(
  imageBase64: string | undefined,
  mimeType: string | undefined,
  maxBytes = 4_500_000,
): { ok: true } | { ok: false; error: string } {
  if (!imageBase64) return { ok: true };
  if (!mimeType) {
    return { ok: false, error: 'File MIME type is required when uploading media.' };
  }
  const normalized = imageBase64.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(normalized) || normalized.length % 4 !== 0) {
    return { ok: false, error: 'Uploaded file payload is not valid base64 data.' };
  }
  const buf = Buffer.from(normalized, 'base64');
  if (buf.length === 0 || buf.length > maxBytes) {
    return {
      ok: false,
      error: `Uploaded file must be non-empty and under ${(maxBytes / 1_000_000).toFixed(1)} MB.`,
    };
  }
  if (mimeType === 'image/jpeg') {
    if (buf.length < 3 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) {
      return { ok: false, error: 'Uploaded JPEG file signature does not match image/jpeg.' };
    }
  } else if (mimeType === 'image/png') {
    if (
      buf.length < 8 ||
      buf[0] !== 0x89 ||
      buf[1] !== 0x50 ||
      buf[2] !== 0x4e ||
      buf[3] !== 0x47
    ) {
      return { ok: false, error: 'Uploaded PNG file signature does not match image/png.' };
    }
  } else if (mimeType === 'image/webp') {
    if (
      buf.length < 12 ||
      buf.subarray(0, 4).toString('ascii') !== 'RIFF' ||
      buf.subarray(8, 12).toString('ascii') !== 'WEBP'
    ) {
      return { ok: false, error: 'Uploaded WebP file signature does not match image/webp.' };
    }
  } else if (mimeType === 'application/pdf') {
    if (buf.length < 5 || buf.subarray(0, 5).toString('ascii') !== '%PDF-') {
      return { ok: false, error: 'Uploaded PDF file signature does not match application/pdf.' };
    }
  } else if (OPENXML_ARCHIVE_MIMES.has(mimeType)) {
    const isZipHeader =
      buf.length >= 4 &&
      buf[0] === 0x50 &&
      buf[1] === 0x4b &&
      ((buf[2] === 0x03 && buf[3] === 0x04) || (buf[2] === 0x05 && buf[3] === 0x06));
    if (!isZipHeader) {
      return { ok: false, error: 'Uploaded Office archive signature does not match a valid ZIP/OpenXML file.' };
    }
  }
  return { ok: true };
}

function getSafeAiErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.startsWith('GEMINI_API_KEY is not configured')) {
    return err.message;
  }
  return fallback;
}

const aiProductContextSchema = z.object({
  ownerId: z.string().max(128).optional(),
  name: z.string().max(160).default(''),
  brand: z.string().max(120).default(''),
  category: z.enum(PRODUCT_CATEGORIES).default('Other categories'),
  modelNumber: z.string().max(100).optional(),
  batchNumber: z.string().max(100).optional(),
  lotNumber: z.string().max(100).optional(),
  serialNumber: z.string().max(100).optional(),
  warrantyExpiryDate: z.string().max(32).optional(),
  highestMatchStatus: z.enum(['confirmed_match', 'potential_match', 'no_match']).default('no_match'),
});

export function createApp(options: { persistPath?: string | null } = {}) {
  const app = express();
  const store = new TracenestStore(options.persistPath);
  app.locals.lookupRoleByUid = store.getRoleByUid;
  const requireAuth = createRequireAuth(store.getRoleByUid);
  const optionalAuth = createOptionalAuth(store.getRoleByUid);
  const authRateLimiter = createRateLimiter(40, 60_000);
  const aiRateLimiter = createRateLimiter(25, 60_000);
  const apiMutationRateLimiter = createRateLimiter(180, 60_000);

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '25mb' }));

  // Security headers, strict origin allowlist, and CSRF origin guard for cookie mutations
  app.use((req, res, next) => {
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self)');
    if (isHttps && process.env.NODE_ENV === 'production') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    const origin = req.headers.origin;
    const allowedOrigins = getAllowedOrigins(req);
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }

    if (req.path.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store');
      const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
      const hasBearer = Boolean(req.headers.authorization?.startsWith('Bearer '));
      const hasSessionCookie = Boolean(readCookieValue(req.headers.cookie, SESSION_COOKIE_NAME));
      if (isMutation && !hasBearer && hasSessionCookie) {
        if (origin && !allowedOrigins.has(origin)) {
          return res.status(403).json({ error: 'Forbidden: Cross-origin cookie request rejected.' });
        }
        const fetchSite = req.headers['sec-fetch-site'];
        if (fetchSite === 'cross-site' && (!origin || !allowedOrigins.has(origin))) {
          return res.status(403).json({ error: 'Forbidden: Cross-site request blocked.' });
        }
      }
      if (isMutation) {
        return apiMutationRateLimiter(req, res, next);
      }
    }

    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'tracenest-api',
      timestamp: new Date().toISOString(),
      uptimeSec: Math.round(process.uptime()),
      storageMode: fs.existsSync(path.resolve(process.cwd(), 'firebase-applet-config.json'))
        ? 'firestore-paired'
        : 'local-json',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      integrations: evaluateOptionalNotificationIntegrations(process.env),
    });
  });

  app.get('/api/integrations/status', (_req, res) => {
    return res.json(evaluateOptionalNotificationIntegrations(process.env));
  });

  // --- AUTH ---
  app.post('/api/auth/register', authRateLimiter, (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid registration fields.', details: parsed.error.flatten() });
    }
    try {
      const user = store.registerUser(parsed.data);
      const token = issueSessionToken({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        authMode: 'api',
      });
      setSessionCookie(req, res, token);
      return res.status(201).json({
        token,
        user: {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
          role: user.role,
          authMode: 'api',
          emailVerified: user.emailVerified,
          emailAlertsEnabled: user.emailAlertsEnabled,
          inAppAlertsEnabled: user.inAppAlertsEnabled,
          warrantyReminderDays: user.warrantyReminderDays,
        },
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'EMAIL_EXISTS') {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }
      return res.status(500).json({ error: 'Failed to create account.' });
    }
  });

  app.post('/api/auth/login', authRateLimiter, (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid login credentials format.' });
    }
    const user = store.getUserByEmail(parsed.data.email);
    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const token = issueSessionToken({
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      authMode: 'api',
    });
    setSessionCookie(req, res, token);
    return res.json({
      token,
      user: {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        authMode: 'api',
        emailVerified: user.emailVerified,
        emailAlertsEnabled: user.emailAlertsEnabled,
        inAppAlertsEnabled: user.inAppAlertsEnabled,
        warrantyReminderDays: user.warrantyReminderDays,
      },
    });
  });

  app.post('/api/auth/demo-session', authRateLimiter, (req, res) => {
    if (process.env.ALLOW_DEMO_MODE === 'false') {
      return res.status(403).json({ error: 'Demo workspace mode is disabled in this environment.' });
    }
    const parsed = z.object({ role: z.enum(['consumer', 'admin']).default('consumer') }).safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid demo role requested.' });
    }
    const requestedRole = parsed.data.role;
    const uid = requestedRole === 'admin' ? 'demo_admin_01' : 'demo_consumer_01';
    const user = store.getUserByUid(uid);
    if (!user) {
      return res.status(500).json({ error: 'Demo workspace unavailable.' });
    }
    const token = issueSessionToken({
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      authMode: 'demo',
    });
    setSessionCookie(req, res, token);
    return res.json({
      token,
      user: {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        authMode: 'demo',
        emailVerified: true,
        emailAlertsEnabled: user.emailAlertsEnabled,
        inAppAlertsEnabled: user.inAppAlertsEnabled,
        warrantyReminderDays: user.warrantyReminderDays,
      },
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      revokeSessionToken(authHeader.slice('Bearer '.length).trim());
    }
    const cookieToken = readCookieValue(req.headers.cookie, SESSION_COOKIE_NAME);
    if (cookieToken) {
      revokeSessionToken(cookieToken);
    }
    clearSessionCookie(req, res);
    return res.json({ success: true });
  });

  app.get('/api/auth/session', optionalAuth, (req: AuthenticatedRequest, res) => {
    if (!req.actor) {
      return res.json({ user: null });
    }
    const actor = req.actor;
    const stored = store.getUserByUid(actor.uid);
    return res.json({
      user: {
        uid: actor.uid,
        email: actor.email,
        displayName: stored?.displayName ?? actor.displayName,
        role: actor.role,
        authMode: actor.authMode,
        emailVerified: actor.emailVerified,
        emailAlertsEnabled: stored?.emailAlertsEnabled ?? true,
        inAppAlertsEnabled: stored?.inAppAlertsEnabled ?? true,
        warrantyReminderDays: stored?.warrantyReminderDays ?? 30,
        phoneNumber: stored?.phoneNumber ?? '',
        smsAlertsEnabled: stored?.smsAlertsEnabled ?? false,
        emailDigestEnabled: stored?.emailDigestEnabled ?? true,
        slackWebhookUrl: stored?.slackWebhookUrl ?? '',
        discordWebhookUrl: stored?.discordWebhookUrl ?? '',
      },
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const actor = req.actor!;
    const stored = store.getUserByUid(actor.uid);
    return res.json({
      user: {
        uid: actor.uid,
        email: actor.email,
        displayName: stored?.displayName ?? actor.displayName,
        role: actor.role,
        authMode: actor.authMode,
        emailVerified: actor.emailVerified,
        emailAlertsEnabled: stored?.emailAlertsEnabled ?? true,
        inAppAlertsEnabled: stored?.inAppAlertsEnabled ?? true,
        warrantyReminderDays: stored?.warrantyReminderDays ?? 30,
        phoneNumber: stored?.phoneNumber ?? '',
        smsAlertsEnabled: stored?.smsAlertsEnabled ?? false,
        emailDigestEnabled: stored?.emailDigestEnabled ?? true,
        slackWebhookUrl: stored?.slackWebhookUrl ?? '',
        discordWebhookUrl: stored?.discordWebhookUrl ?? '',
      },
    });
  });

  app.patch('/api/auth/preferences', requireAuth, (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      displayName: z.string().trim().min(2).max(100).optional(),
      emailAlertsEnabled: z.boolean().optional(),
      inAppAlertsEnabled: z.boolean().optional(),
      warrantyReminderDays: z.number().int().min(1).max(365).optional(),
      phoneNumber: z
        .string()
        .trim()
        .max(24)
        .optional()
        .refine((v) => v === undefined || isValidE164PhoneNumber(v), 'Phone number must be E.164 format (e.g. +14155552671).'),
      smsAlertsEnabled: z.boolean().optional(),
      emailDigestEnabled: z.boolean().optional(),
      slackWebhookUrl: z
        .string()
        .trim()
        .max(500)
        .optional()
        .refine((v) => v === undefined || isAllowedWebhookUrl(v, 'slack'), 'Slack webhook must use https://hooks.slack.com/services/...'),
      discordWebhookUrl: z
        .string()
        .trim()
        .max(500)
        .optional()
        .refine((v) => v === undefined || isAllowedWebhookUrl(v, 'discord'), 'Discord webhook must use https://discord.com/api/webhooks/...'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid settings values.' });
    }
    const updated = store.updateUserPreferences(req.actor!.uid, parsed.data);
    if (!updated) {
      return res.status(404).json({ error: 'User profile not found.' });
    }
    return res.json({
      user: {
        uid: updated.uid,
        email: updated.email,
        displayName: updated.displayName,
        role: updated.role,
        authMode: req.actor!.authMode,
        emailVerified: updated.emailVerified,
        emailAlertsEnabled: updated.emailAlertsEnabled,
        inAppAlertsEnabled: updated.inAppAlertsEnabled,
        warrantyReminderDays: updated.warrantyReminderDays,
        phoneNumber: updated.phoneNumber ?? '',
        smsAlertsEnabled: updated.smsAlertsEnabled ?? false,
        emailDigestEnabled: updated.emailDigestEnabled ?? true,
        slackWebhookUrl: updated.slackWebhookUrl ?? '',
        discordWebhookUrl: updated.discordWebhookUrl ?? '',
      },
    });
  });

  app.post('/api/auth/forgot-password', authRateLimiter, (req, res) => {
    const parsed = forgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid email is required.' });
    }
    const resetToken = store.createPasswordResetToken(parsed.data.email);
    // Avoid user enumeration in production while returning token only in explicit test mode if needed
    return res.json({
      message: 'If an account matches this email, password reset instructions have been prepared.',
      previewResetToken: process.env.NODE_ENV === 'test' ? resetToken : undefined,
    });
  });

  app.post('/api/auth/reset-password', authRateLimiter, (req, res) => {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid password reset payload.' });
    }
    const ok = store.resetPasswordWithToken(parsed.data.email, parsed.data.token, parsed.data.newPassword);
    if (!ok) {
      return res.status(400).json({ error: 'Reset token is invalid or expired.' });
    }
    return res.json({ message: 'Password updated successfully.' });
  });

  // --- PRODUCTS ---
  app.get('/api/products', requireAuth, (req: AuthenticatedRequest, res) => {
    const products = store.listProductsForOwner(req.actor!.uid);
    return res.json({ products });
  });

  app.post('/api/products', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = productBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid product data.', details: parsed.error.flatten() });
    }
    const product = store.createProduct(req.actor!.uid, parsed.data);
    const matches = store.getMatchesForProduct(product.id);
    return res.status(201).json({ product, matches });
  });

  app.post('/api/products/batch', requireAuth, (req: AuthenticatedRequest, res) => {
    const batchSchema = z.object({
      sourceLabel: z.string().trim().min(1).max(80).optional().default('batch_barcode_scanner'),
      items: z.array(productBodySchema).min(1).max(25),
    });
    const parsed = batchSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid batch product payload.', details: parsed.error.flatten() });
    }
    const result = store.createProductsBatch(
      req.actor!.uid,
      parsed.data.items,
      parsed.data.sourceLabel,
    );
    return res.status(201).json(result);
  });

  app.get('/api/products/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const product = store.getProductById(String(req.params.id));
    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }
    if (!canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
      return res.status(403).json({ error: 'Forbidden: You do not own this product.' });
    }
    const matches = store.getMatchesForProduct(product.id);
    return res.json({ product, matches });
  });

  app.patch('/api/products/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const existing = store.getProductById(String(req.params.id));
    if (!existing) {
      return res.status(404).json({ error: 'Product not found.' });
    }
    if (!canAccessProduct(req.actor!.uid, req.actor!.role, existing)) {
      return res.status(403).json({ error: 'Forbidden: You do not own this product.' });
    }
    const parsed = productBodySchema.partial().safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid product update payload.' });
    }
    const updated = store.updateProduct(existing.id, parsed.data);
    return res.json({ product: updated, matches: store.getMatchesForProduct(existing.id) });
  });

  app.delete('/api/products/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const existing = store.getProductById(String(req.params.id));
    if (!existing) {
      return res.status(404).json({ error: 'Product not found.' });
    }
    if (!canAccessProduct(req.actor!.uid, req.actor!.role, existing)) {
      return res.status(403).json({ error: 'Forbidden: You do not own this product.' });
    }
    store.deleteProduct(existing.id);
    return res.json({ deleted: true });
  });

  // --- MATCHES ---
  app.get('/api/products/:id/matches', requireAuth, (req: AuthenticatedRequest, res) => {
    const product = store.getProductById(String(req.params.id));
    if (!product) return res.status(404).json({ error: 'Product not found.' });
    if (!canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
      return res.status(403).json({ error: 'Forbidden: You do not own this product.' });
    }
    return res.json({ matches: store.getMatchesForProduct(product.id) });
  });

  app.post('/api/products/:id/recheck', requireAuth, (req: AuthenticatedRequest, res) => {
    const product = store.getProductById(String(req.params.id));
    if (!product) return res.status(404).json({ error: 'Product not found.' });
    if (!canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
      return res.status(403).json({ error: 'Forbidden: You do not own this product.' });
    }
    const result = store.recheckProduct(product.id);
    return res.json({
      product: store.getProductById(product.id),
      matches: result.matches,
      newNotifications: result.newNotifications,
    });
  });

  // --- NOTICES & SOURCES ---
  app.get('/api/sources', (_req, res) => {
    return res.json({ sources: store.listSources() });
  });

  app.get('/api/notices', optionalAuth, (req: AuthenticatedRequest, res) => {
    const includeUnpublished =
      req.actor?.role === 'reviewer' || req.actor?.role === 'admin';
    return res.json({ notices: store.listNotices(includeUnpublished) });
  });

  app.get('/api/notices/search', optionalAuth, (req: AuthenticatedRequest, res) => {
    const includeUnpublished =
      req.actor?.role === 'reviewer' || req.actor?.role === 'admin';
    const q = (typeof req.query.q === 'string' ? req.query.q : '').trim().slice(0, 120).toLowerCase();
    const category = (typeof req.query.category === 'string' ? req.query.category : '').trim().slice(0, 80).toLowerCase();
    const authority = (typeof req.query.authority === 'string' ? req.query.authority : '').trim().slice(0, 120).toLowerCase();

    const filtered = store.listNotices(includeUnpublished).filter((n) => {
      if (category && n.category.toLowerCase() !== category) return false;
      if (authority && !n.issuingAuthority.toLowerCase().includes(authority)) return false;
      if (!q) return true;
      const haystack = [
        n.noticeCode,
        n.title,
        n.productName,
        n.brand,
        n.manufacturer || '',
        n.issuingAuthority,
        ...n.affectedModels,
        ...n.affectedBatches,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
    return res.json({ notices: filtered });
  });

  app.get('/api/notices/:id', optionalAuth, (req: AuthenticatedRequest, res) => {
    const notice = store.getNoticeById(String(req.params.id));
    if (!notice) return res.status(404).json({ error: 'Recall notice not found.' });
    const canSeeUnpublished = req.actor?.role === 'reviewer' || req.actor?.role === 'admin';
    if (notice.status !== 'published' && !canSeeUnpublished) {
      return res.status(404).json({ error: 'Recall notice not found.' });
    }
    return res.json({ notice });
  });

  // --- NOTIFICATIONS ---
  app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
    return res.json({ notifications: store.listNotificationsForOwner(req.actor!.uid) });
  });

  app.patch('/api/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
    const updated = store.markNotificationRead(String(req.params.id), req.actor!.uid);
    if (!updated) return res.status(404).json({ error: 'Notification not found.' });
    return res.json({ notification: updated });
  });

  // --- LIFECYCLE EVENTS, RECALL ACTIONS, QR PASSPORTS & TRUSTSCAN ---
  app.get('/api/lifecycle-events', requireAuth, (req: AuthenticatedRequest, res) => {
    return res.json({ events: store.listLifecycleEventsForOwner(req.actor!.uid) });
  });

  app.get('/api/products/:id/events', requireAuth, (req: AuthenticatedRequest, res) => {
    const product = store.getProductById(String(req.params.id));
    if (!product) return res.status(404).json({ error: 'Product not found.' });
    if (!canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
      return res.status(403).json({ error: 'Forbidden: You do not own this product.' });
    }
    return res.json({ events: store.listLifecycleEventsForProduct(product.id) });
  });

  app.post('/api/products/:id/events', requireAuth, (req: AuthenticatedRequest, res) => {
    const product = store.getProductById(String(req.params.id));
    if (!product) return res.status(404).json({ error: 'Product not found.' });
    if (!canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
      return res.status(403).json({ error: 'Forbidden: You do not own this product.' });
    }
    const parsed = lifecycleEventBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid lifecycle event payload.', details: parsed.error.flatten() });
    }
    const event = store.addLifecycleEvent({
      ownerId: product.ownerId,
      productId: product.id,
      stage: parsed.data.stage,
      title: parsed.data.title,
      description: parsed.data.description,
      eventDate: parsed.data.eventDate,
      provenance: 'user_submitted_information',
      providerName: parsed.data.providerName || undefined,
      cost: parsed.data.cost || undefined,
    });
    return res.status(201).json({ event });
  });

  app.get('/api/products/:id/collaborations', requireAuth, (req: AuthenticatedRequest, res) => {
    const product = store.getProductById(String(req.params.id));
    if (!product) return res.status(404).json({ error: 'Product not found.' });
    if (!canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
      return res.status(403).json({ error: 'Forbidden: You do not own this product.' });
    }
    return res.json({ notes: store.listCollaborationNotesForProduct(product.id) });
  });

  app.post('/api/products/:id/collaborations', requireAuth, (req: AuthenticatedRequest, res) => {
    const product = store.getProductById(String(req.params.id));
    if (!product) return res.status(404).json({ error: 'Product not found.' });
    if (!canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
      return res.status(403).json({ error: 'Forbidden: You do not own this product.' });
    }
    const schema = z.object({
      note: z.string().trim().min(2).max(1200),
      assignee: z.string().trim().max(120).optional(),
      workspaceName: z.string().trim().max(100).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid collaboration note payload.' });
    }
    const actorUser = store.getUserByUid(req.actor!.uid);
    const created = store.addCollaborationNote({
      productId: product.id,
      ownerId: product.ownerId,
      authorUid: req.actor!.uid,
      authorName: actorUser?.displayName || req.actor!.email || req.actor!.uid,
      note: parsed.data.note,
      assignee: parsed.data.assignee,
      workspaceName: parsed.data.workspaceName,
    });
    return res.status(201).json({ note: created });
  });

  app.patch('/api/products/:id/collaborations/:noteId', requireAuth, (req: AuthenticatedRequest, res) => {
    const product = store.getProductById(String(req.params.id));
    if (!product) return res.status(404).json({ error: 'Product not found.' });
    if (!canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
      return res.status(403).json({ error: 'Forbidden: You do not own this product.' });
    }
    const schema = z.object({
      status: z.enum(['open', 'in_progress', 'resolved']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid collaboration status update.' });
    }
    const updated = store.updateCollaborationNoteStatus(product.id, String(req.params.noteId), parsed.data.status);
    if (!updated) return res.status(404).json({ error: 'Collaboration note not found.' });
    return res.json({ note: updated });
  });

  app.get('/api/recall-actions', requireAuth, (req: AuthenticatedRequest, res) => {
    const productId = req.query.productId ? String(req.query.productId) : undefined;
    return res.json({ actions: store.listRecallActionsForOwner(req.actor!.uid, productId) });
  });

  app.post('/api/recall-actions', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = recallActionBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid recall action payload.', details: parsed.error.flatten() });
    }
    const product = store.getProductById(parsed.data.productId);
    if (!product) return res.status(404).json({ error: 'Product not found.' });
    if (!canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
      return res.status(403).json({ error: 'Forbidden: You do not own this product.' });
    }
    const notice = store.getNoticeById(parsed.data.noticeId);
    if (!notice || notice.status !== 'published') {
      return res.status(404).json({ error: 'Published recall notice not found.' });
    }
    const action = store.upsertRecallAction({
      ownerId: product.ownerId,
      productId: product.id,
      noticeId: notice.id,
      stage: parsed.data.stage,
      outcome: parsed.data.outcome,
      notes: parsed.data.notes,
      referenceNumber: parsed.data.referenceNumber || undefined,
    });
    return res.json({ action });
  });

  app.post('/api/products/:id/passport-share', requireAuth, (req: AuthenticatedRequest, res) => {
    const product = store.getProductById(String(req.params.id));
    if (!product) return res.status(404).json({ error: 'Product not found.' });
    if (!canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
      return res.status(403).json({ error: 'Forbidden: You do not own this product.' });
    }
    const bodySchema = z.object({ shareSettings: shareSettingsSchema.optional() });
    const parsed = bodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid passport sharing settings.' });
    }
    const result = store.sharePublicPassport(product.id, parsed.data.shareSettings);
    if (!result) return res.status(404).json({ error: 'Product not found.' });
    return res.json(result);
  });

  app.delete('/api/products/:id/passport-share', requireAuth, (req: AuthenticatedRequest, res) => {
    const product = store.getProductById(String(req.params.id));
    if (!product) return res.status(404).json({ error: 'Product not found.' });
    if (!canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
      return res.status(403).json({ error: 'Forbidden: You do not own this product.' });
    }
    const updated = store.revokePublicPassport(product.id);
    return res.json({ product: updated, revoked: true });
  });

  app.get('/api/passports/:shareId', (req, res) => {
    const passport = store.getPublicPassportByShareId(String(req.params.shareId));
    if (!passport) {
      return res.status(404).json({ error: 'Shared product passport not found or has been revoked.' });
    }
    return res.json({ passport });
  });

  app.post('/api/trustscan/check', optionalAuth, (req, res) => {
    const parsed = trustScanBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Provide both product name and brand for TrustScan.', details: parsed.error.flatten() });
    }
    const report = evaluateTrustScan(
      parsed.data,
      store.listNotices(false),
      store.listSources(),
    );
    return res.json({ report });
  });

  // --- ADMIN & REVIEWER COMMAND ---
  app.post('/api/admin/notices', requireAuth, requireRole(['reviewer', 'admin']), (req: AuthenticatedRequest, res) => {
    const parsed = noticeBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid notice payload.', details: parsed.error.flatten() });
    }
    const validation = validateNoticeForWorkflow(parsed.data, 'save_draft');
    if (!validation.valid) {
      return res.status(400).json({ error: validation.errors.join(' ') });
    }
    try {
      const notice = store.createNotice(req.actor!.uid, parsed.data);
      return res.status(201).json({ notice });
    } catch (err) {
      if (err instanceof Error && err.message === 'DUPLICATE_NOTICE_CODE') {
        return res.status(409).json({ error: 'A notice with this Notice Code already exists.' });
      }
      return res.status(500).json({ error: 'Failed to create notice.' });
    }
  });

  app.patch('/api/admin/notices/:id', requireAuth, requireRole(['reviewer', 'admin']), (req: AuthenticatedRequest, res) => {
    const parsed = noticeBodySchema.partial().safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid notice update payload.' });
    }
    const updated = store.updateNotice(String(req.params.id), req.actor!.uid, parsed.data);
    if (!updated) return res.status(404).json({ error: 'Notice not found.' });
    return res.json({ notice: updated });
  });

  app.post('/api/admin/notices/:id/verify', requireAuth, requireRole(['reviewer', 'admin']), (req: AuthenticatedRequest, res) => {
    const existing = store.getNoticeById(String(req.params.id));
    if (!existing) return res.status(404).json({ error: 'Notice not found.' });
    const verifySchema = z.object({
      decision: z.enum(['verified', 'rejected']).default('verified'),
      evidenceNotes: z.string().trim().max(2000).optional(),
    });
    const parsed = verifySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid notice verification payload.' });
    }
    const { decision, evidenceNotes } = parsed.data;
    if (decision === 'verified') {
      const validation = validateNoticeForWorkflow(existing, 'verify');
      if (!validation.valid) {
        return res.status(400).json({ error: validation.errors.join(' ') });
      }
    }
    const updated = store.verifyNotice(existing.id, req.actor!.uid, decision, evidenceNotes);
    return res.json({ notice: updated });
  });

  app.post('/api/admin/notices/:id/publish', requireAuth, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
    const existing = store.getNoticeById(String(req.params.id));
    if (!existing) return res.status(404).json({ error: 'Notice not found.' });
    const validation = validateNoticeForWorkflow(existing, 'publish');
    if (!validation.valid) {
      return res.status(400).json({ error: validation.errors.join(' ') });
    }
    const result = store.publishNotice(existing.id, req.actor!.uid);
    return res.json(result);
  });

  app.post('/api/admin/notices/:id/withdraw', requireAuth, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
    const withdrawSchema = z.object({ reason: z.string().trim().max(1000).optional() });
    const parsed = withdrawSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid withdrawal reason payload.' });
    }
    const updated = store.withdrawNotice(String(req.params.id), req.actor!.uid, parsed.data.reason);
    if (!updated) return res.status(404).json({ error: 'Notice not found.' });
    return res.json({ notice: updated });
  });

  app.post('/api/admin/notices/:id/preview-matches', requireAuth, requireRole(['reviewer', 'admin']), (req, res) => {
    const matches = store.previewMatchesForNotice(String(req.params.id));
    return res.json({ matches });
  });

  app.get('/api/admin/audit-logs', requireAuth, requireRole(['reviewer', 'admin']), (_req, res) => {
    return res.json({ logs: store.listAuditLogs() });
  });

  app.get('/api/admin/users', requireAuth, requireRole(['admin']), (_req, res) => {
    return res.json({ users: store.listUsersSanitized() });
  });

  app.patch('/api/admin/users/:uid/role', requireAuth, requireRole(['admin']), (req: AuthenticatedRequest, res) => {
    const roleSchema = z.object({ role: z.enum(['consumer', 'reviewer', 'admin']) });
    const parsed = roleSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid role value.' });
    }
    const updated = store.updateUserRole(String(req.params.uid), parsed.data.role, req.actor!.uid);
    if (!updated) return res.status(404).json({ error: 'User not found.' });
    return res.json({
      user: {
        uid: updated.uid,
        email: updated.email,
        displayName: updated.displayName,
        role: updated.role,
      },
    });
  });

  // --- GEMINI AI ROUTES ---
  const inlineNoticeSchema = z.object({
    id: z.string().min(1).max(120).default('inline_notice'),
    noticeCode: z.string().min(1).max(120),
    title: z.string().min(1).max(400),
    productName: z.string().min(1).max(200),
    brand: z.string().min(1).max(160),
    manufacturer: z.string().max(200).optional(),
    category: z.string().max(120).default('Other categories'),
    affectedModels: z.array(z.string().max(120)).max(200).default([]),
    affectedBatches: z.array(z.string().max(120)).max(200).default([]),
    affectedSerialRanges: z.array(z.string().max(160)).max(200).default([]),
    issuingAuthority: z.string().min(1).max(200),
    publicationDate: z.string().max(40).default(''),
    sourceUrl: z
      .string()
      .max(500)
      .default('')
      .refine((v) => !v || isValidHttpUrl(v), 'Source URL must be a valid public http(s) URL.'),
    evidenceNotes: z.string().max(2000).optional(),
    officialDescription: z.string().min(1).max(6000),
    recommendedAction: z.string().min(1).max(4000),
    status: z.enum(['draft', 'pending_verification', 'verified', 'published', 'withdrawn', 'rejected']).default('published'),
    verificationStatus: z.enum(['pending', 'verified', 'rejected']).default('verified'),
    isSeedData: z.boolean().default(false),
    createdByUid: z.string().max(120).default('system'),
    verifiedByUid: z.string().max(120).optional(),
    lastReviewedAt: z.string().max(60).optional(),
    createdAt: z.string().max(60).default(''),
    updatedAt: z.string().max(60).default(''),
  });

  app.post('/api/ai/explain-notice', aiRateLimiter, optionalAuth, async (req: AuthenticatedRequest, res) => {
    const noticeId = typeof req.body?.noticeId === 'string' && req.body.noticeId.trim()
      ? req.body.noticeId.trim()
      : undefined;
    const rawInlineNotice = req.body?.notice;

    let notice = noticeId ? store.getNoticeById(noticeId) : undefined;
    if (!notice && rawInlineNotice !== undefined) {
      const parsedInline = inlineNoticeSchema.safeParse(rawInlineNotice);
      if (!parsedInline.success) {
        return res.status(400).json({ error: 'Invalid notice payload.', details: parsedInline.error.flatten() });
      }
      notice = parsedInline.data;
    }

    if (!notice) {
      return res.status(404).json({ error: 'Notice not found for explanation.' });
    }
    const canSeeUnpublished = req.actor?.role === 'reviewer' || req.actor?.role === 'admin';
    if (notice.status !== 'published' && !canSeeUnpublished) {
      return res.status(403).json({ error: 'Only published notices can be explained to consumers.' });
    }

    try {
      const explanation = await generateNoticeExplanation(notice);
      return res.json({ explanation });
    } catch (err) {
      console.error('AI notice explanation error:', err);
      return res.status(502).json({
        error: getSafeAiErrorMessage(err, 'Unable to generate AI notice explanation right now.'),
      });
    }
  });

  app.post('/api/ai/extract-product', aiRateLimiter, requireAuth, async (req, res) => {
    const schema = z.object({
      text: z.string().max(8000).optional(),
      imageBase64: z.string().max(6_000_000).optional(),
      mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success || (!parsed.data.text && !parsed.data.imageBase64)) {
      return res.status(400).json({ error: 'Provide product label text or a supported image (JPEG, PNG, WebP).' });
    }
    const mediaCheck = validateUploadedMedia(parsed.data.imageBase64, parsed.data.mimeType);
    if (!mediaCheck.ok) {
      return res.status(400).json({ error: mediaCheck.error });
    }

    try {
      const extracted = await extractProductInfoFromInput(parsed.data);
      return res.json({ extracted });
    } catch (err) {
      console.error('AI product extraction error:', err);
      return res.status(502).json({
        error: getSafeAiErrorMessage(err, 'Unable to extract product fields.'),
      });
    }
  });

  app.post('/api/ai/extract-invoice', aiRateLimiter, requireAuth, async (req, res) => {
    const schema = z.object({
      text: z.string().max(12000).optional(),
      imageBase64: z.string().max(6_000_000).optional(),
      mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success || (!parsed.data.text && !parsed.data.imageBase64)) {
      return res.status(400).json({ error: 'Provide invoice text or an uploaded invoice file (JPEG, PNG, WebP, PDF).' });
    }
    const mediaCheck = validateUploadedMedia(parsed.data.imageBase64, parsed.data.mimeType);
    if (!mediaCheck.ok) {
      return res.status(400).json({ error: mediaCheck.error });
    }

    try {
      const extracted = await extractInvoiceFromInput(parsed.data);
      return res.json({ extracted });
    } catch (err) {
      console.error('AI invoice extraction error:', err);
      return res.status(502).json({
        error: getSafeAiErrorMessage(err, 'Unable to extract invoice details.'),
      });
    }
  });

  app.post(
    '/api/ai/extract-notice',
    aiRateLimiter,
    requireAuth,
    requireRole(['reviewer', 'admin']),
    async (req, res) => {
      const schema = z.object({
        documentText: z.string().max(16000).optional(),
        imageBase64: z.string().max(6_000_000).optional(),
        mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success || (!parsed.data.documentText && !parsed.data.imageBase64)) {
        return res.status(400).json({ error: 'Provide notice document text or a supported file.' });
      }
      const mediaCheck = validateUploadedMedia(parsed.data.imageBase64, parsed.data.mimeType);
      if (!mediaCheck.ok) {
        return res.status(400).json({ error: mediaCheck.error });
      }
      try {
        const draft = await extractNoticeDraftFromInput(parsed.data);
        return res.json({ draft });
      } catch (err) {
        console.error('AI notice extraction error:', err);
        return res.status(502).json({
          error: getSafeAiErrorMessage(err, 'Unable to extract recall notice draft.'),
        });
      }
    },
  );

  app.post('/api/ai/assistant', aiRateLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      question: z.string().trim().min(2).max(1500),
      products: z.array(aiProductContextSchema).max(50).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please enter a clear question.' });
    }
    const authorizedProducts =
      req.actor!.authMode === 'firebase' && Array.isArray(parsed.data.products)
        ? (parsed.data.products.filter((p) => p.ownerId === req.actor!.uid) as any)
        : store.listProductsForOwner(req.actor!.uid);
    const publishedNotices = store.listNotices(false);

    try {
      const reply = await answerProductSafetyQuestion({
        question: parsed.data.question,
        products: authorizedProducts,
        notices: publishedNotices,
      });
      return res.json({ reply });
    } catch (err) {
      console.error('AI assistant error:', err);
      return res.status(502).json({
        error: getSafeAiErrorMessage(err, 'AI Product Assistant is temporarily unavailable.'),
      });
    }
  });

  // --- RELEASE 3 (APEX PHASE 1): CYBER PASSPORTS ---
  app.get('/api/cyber/passports', requireAuth, (req: AuthenticatedRequest, res) => {
    const isReviewer = req.actor!.role === 'reviewer' || req.actor!.role === 'admin';
    if (req.query.scope === 'review_queue' && isReviewer) {
      return res.json({ passports: store.listAllCyberPassports() });
    }
    return res.json({ passports: store.listCyberPassportsForOwner(req.actor!.uid) });
  });

  app.post('/api/cyber/sbom/parse', requireAuth, (req, res) => {
    const schema = z.object({ sbomJson: z.string().min(2).max(524288) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Provide valid CycloneDX or SPDX JSON content.' });
    }
    try {
      const result = parseSbomJson(parsed.data.sbomJson);
      return res.json({ parsed: result });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to parse SBOM JSON.',
      });
    }
  });

  app.post('/api/cyber/passports', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = cyberPassportBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid Cyber Passport fields.', details: parsed.error.flatten() });
    }
    const product = store.getProductById(parsed.data.productId);
    if (!product) return res.status(404).json({ error: 'Linked Vault product not found.' });
    if (!canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
      return res.status(403).json({ error: 'Forbidden: You do not own this linked product.' });
    }
    try {
      const passport = store.createOrUpdateCyberPassport(product.ownerId, parsed.data);
      return res.status(201).json({ passport });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to save Cyber Passport.',
      });
    }
  });

  app.post('/api/cyber/passports/:id/components', requireAuth, (req: AuthenticatedRequest, res) => {
    const passport = store.getCyberPassportById(String(req.params.id));
    if (!passport) return res.status(404).json({ error: 'Cyber Passport not found.' });
    if (passport.ownerId !== req.actor!.uid && req.actor!.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden: You do not own this Cyber Passport.' });
    }
    const parsed = cyberComponentBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid software component fields.' });
    }
    const updated = store.addCyberComponent(passport.id, {
      name: parsed.data.name,
      version: parsed.data.version,
      purl: parsed.data.purl || undefined,
      license: parsed.data.license || undefined,
      supplier: parsed.data.supplier || undefined,
      sourceType: 'manual',
    });
    return res.json({ passport: updated });
  });

  app.post('/api/cyber/passports/:id/sbom', requireAuth, (req: AuthenticatedRequest, res) => {
    const passport = store.getCyberPassportById(String(req.params.id));
    if (!passport) return res.status(404).json({ error: 'Cyber Passport not found.' });
    if (passport.ownerId !== req.actor!.uid && req.actor!.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden: You do not own this Cyber Passport.' });
    }
    const schema = z.object({ sbomJson: z.string().min(2).max(524288) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid SBOM JSON payload.' });
    }
    try {
      const updated = store.importCyberSbom(passport.id, parsed.data.sbomJson);
      return res.json({ passport: updated });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to parse SBOM JSON.',
      });
    }
  });

  app.post('/api/cyber/passports/:id/advisories', requireAuth, (req: AuthenticatedRequest, res) => {
    const passport = store.getCyberPassportById(String(req.params.id));
    if (!passport) return res.status(404).json({ error: 'Cyber Passport not found.' });
    if (passport.ownerId !== req.actor!.uid && req.actor!.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden: You do not own this Cyber Passport.' });
    }
    const parsed = cyberAdvisoryBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid manufacturer advisory payload.', details: parsed.error.flatten() });
    }
    const updated = store.addCyberAdvisory(passport.id, {
      ...parsed.data,
      provenance: 'user_submitted_information',
    });
    return res.json({ passport: updated });
  });

  app.post('/api/cyber/passports/:id/updates', requireAuth, (req: AuthenticatedRequest, res) => {
    const passport = store.getCyberPassportById(String(req.params.id));
    if (!passport) return res.status(404).json({ error: 'Cyber Passport not found.' });
    if (passport.ownerId !== req.actor!.uid && req.actor!.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden: You do not own this Cyber Passport.' });
    }
    const parsed = firmwareUpdateBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid firmware update payload.' });
    }
    const updated = store.addFirmwareUpdate(passport.id, {
      version: parsed.data.version,
      releaseDate: parsed.data.releaseDate,
      notes: parsed.data.notes,
      sourceUrl: parsed.data.sourceUrl || undefined,
    });
    return res.json({ passport: updated });
  });

  app.post(
    '/api/admin/cyber/:id/review',
    requireAuth,
    requireRole(['reviewer', 'admin']),
    (req: AuthenticatedRequest, res) => {
      const schema = z.object({
        decision: z.enum(['verified', 'rejected']),
        reviewerNotes: z.string().trim().max(1000).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid review decision payload.' });
      }
      const updated = store.reviewCyberPassport(
        String(req.params.id),
        req.actor!.uid,
        parsed.data.decision,
        parsed.data.reviewerNotes,
      );
      if (!updated) return res.status(404).json({ error: 'Cyber Passport not found.' });
      return res.json({ passport: updated });
    },
  );

  // --- RELEASE 3 (APEX PHASE 1): REGULATORY INTELLIGENCE ---
  app.get('/api/regulatory/sources', (_req, res) => {
    return res.json({ sources: store.listRegulatorySources() });
  });

  app.get('/api/regulatory/documents', optionalAuth, (req: AuthenticatedRequest, res) => {
    const includeUnapproved =
      req.actor?.role === 'reviewer' || req.actor?.role === 'admin';
    return res.json({ documents: store.listRegulatoryDocuments(includeUnapproved) });
  });

  app.post(
    '/api/regulatory/documents',
    requireAuth,
    requireRole(['reviewer', 'admin']),
    (req: AuthenticatedRequest, res) => {
      const parsed = regulatoryDocBodySchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid regulatory document payload.', details: parsed.error.flatten() });
      }
      try {
        const doc = store.createRegulatoryDocument(req.actor!.uid, parsed.data);
        return res.status(201).json({ document: doc });
      } catch (err) {
        if (err instanceof Error && err.message === 'DUPLICATE_REG_CODE') {
          return res.status(409).json({ error: 'A regulatory record with this code already exists.' });
        }
        if (err instanceof Error && err.message === 'SOURCE_NOT_FOUND') {
          return res.status(400).json({ error: 'Selected regulatory source was not found.' });
        }
        return res.status(500).json({ error: 'Failed to create regulatory document.' });
      }
    },
  );

  app.post(
    '/api/regulatory/documents/:id/versions',
    requireAuth,
    requireRole(['reviewer', 'admin']),
    (req: AuthenticatedRequest, res) => {
      const parsed = regulatoryVersionBodySchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid regulatory version payload.' });
      }
      const updated = store.addRegulatoryVersion(String(req.params.id), req.actor!.uid, parsed.data);
      if (!updated) return res.status(404).json({ error: 'Regulatory document not found.' });
      return res.json({ document: updated });
    },
  );

  app.post(
    '/api/regulatory/documents/:id/review',
    requireAuth,
    requireRole(['reviewer', 'admin']),
    (req: AuthenticatedRequest, res) => {
      const schema = z.object({ status: z.enum(['approved', 'superseded', 'under_review']) });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid regulatory approval status.' });
      }
      const updated = store.reviewRegulatoryDocument(
        String(req.params.id),
        req.actor!.uid,
        parsed.data.status,
      );
      if (!updated) return res.status(404).json({ error: 'Regulatory document not found.' });
      return res.json({ document: updated });
    },
  );

  app.get('/api/regulatory/obligations', requireAuth, (req: AuthenticatedRequest, res) => {
    return res.json({ obligations: store.listObligationsForOwner(req.actor!.uid) });
  });

  app.post('/api/regulatory/obligations', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = obligationCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid obligation fields.', details: parsed.error.flatten() });
    }
    try {
      const obligation = store.createObligation(req.actor!.uid, parsed.data);
      return res.status(201).json({ obligation });
    } catch {
      return res.status(404).json({ error: 'Referenced regulatory document not found.' });
    }
  });

  app.patch('/api/regulatory/obligations/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = obligationUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid obligation update fields.' });
    }
    const updated = store.updateObligation(String(req.params.id), req.actor!.uid, parsed.data);
    if (!updated) return res.status(404).json({ error: 'Compliance obligation not found.' });
    return res.json({ obligation: updated });
  });

  app.post('/api/ai/regulatory-assess', aiRateLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      documentId: z.string().trim().min(2).max(128),
      products: z.array(aiProductContextSchema).max(50).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Provide a valid regulatory document ID.' });
    }
    const regDoc = store.getRegulatoryDocumentById(parsed.data.documentId);
    if (!regDoc) {
      return res.status(404).json({ error: 'Regulatory document not found.' });
    }
    const isReviewer = req.actor!.role === 'reviewer' || req.actor!.role === 'admin';
    if (regDoc.status !== 'approved' && !isReviewer) {
      return res.status(403).json({ error: 'Only approved regulatory documents can be assessed by consumers.' });
    }
    const authorizedProducts =
      req.actor!.authMode === 'firebase' && Array.isArray(parsed.data.products)
        ? (parsed.data.products.filter((p) => p.ownerId === req.actor!.uid) as any)
        : store.listProductsForOwner(req.actor!.uid);

    try {
      const assessment = await assessRegulatoryApplicability({
        document: regDoc,
        products: authorizedProducts,
      });
      return res.json({ assessment });
    } catch (err) {
      console.error('AI regulatory assessment error:', err);
      return res.status(502).json({
        error: getSafeAiErrorMessage(err, 'Unable to prepare draft regulatory assessment right now.'),
      });
    }
  });

  // --- RELEASE 4 (TITAN PHASE 1): REQUIREMENTS, MULTI-LEVEL BOM & ECO DIGITAL THREAD ---
  app.get('/api/engineering/requirements', requireAuth, (req: AuthenticatedRequest, res) => {
    const productId = req.query.productId ? String(req.query.productId) : undefined;
    const isReviewer = req.actor!.role === 'reviewer' || req.actor!.role === 'admin';
    if (req.query.scope === 'review_queue' && isReviewer) {
      return res.json({ requirements: store.listAllRequirements() });
    }
    return res.json({ requirements: store.listRequirementsForOwner(req.actor!.uid, productId) });
  });

  app.post('/api/engineering/requirements', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = requirementCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid requirement payload.', details: parsed.error.flatten() });
    }
    const product = store.getProductById(parsed.data.productId);
    if (!product) return res.status(404).json({ error: 'Linked Vault product not found.' });
    if (!canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
      return res.status(403).json({ error: 'Forbidden: You do not own this linked product.' });
    }
    const requirement = store.createRequirement(product.ownerId, parsed.data);
    return res.status(201).json({ requirement });
  });

  app.patch('/api/engineering/requirements/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const existing = store.getRequirementById(String(req.params.id));
    if (!existing) return res.status(404).json({ error: 'Requirement not found.' });
    if (existing.ownerId !== req.actor!.uid && req.actor!.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden: You do not own this requirement.' });
    }
    const parsed = requirementUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid requirement update payload.' });
    }
    // Only reviewers/admins can mark a requirement approved directly via status
    if (
      parsed.data.status === 'approved' &&
      req.actor!.role !== 'reviewer' &&
      req.actor!.role !== 'admin'
    ) {
      return res.status(403).json({ error: 'Reviewer or Admin approval is required to approve requirements.' });
    }
    const updated = store.updateRequirement(existing.id, parsed.data);
    return res.json({ requirement: updated });
  });

  app.delete('/api/engineering/requirements/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const existing = store.getRequirementById(String(req.params.id));
    if (!existing) return res.status(404).json({ error: 'Requirement not found.' });
    if (existing.ownerId !== req.actor!.uid && req.actor!.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden: You do not own this requirement.' });
    }
    store.deleteRequirement(existing.id);
    return res.json({ deleted: true });
  });

  app.post(
    '/api/admin/engineering/requirements/:id/review',
    requireAuth,
    requireRole(['reviewer', 'admin']),
    (req: AuthenticatedRequest, res) => {
      const schema = z.object({
        decision: z.enum(['approved', 'superseded', 'in_review']),
        reviewerNotes: z.string().trim().max(1000).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid requirement review payload.' });
      }
      const updated = store.reviewRequirement(
        String(req.params.id),
        req.actor!.uid,
        parsed.data.decision,
        parsed.data.reviewerNotes,
      );
      if (!updated) return res.status(404).json({ error: 'Requirement not found.' });
      return res.json({ requirement: updated });
    },
  );

  app.get('/api/engineering/bom', requireAuth, (req: AuthenticatedRequest, res) => {
    const productId = req.query.productId ? String(req.query.productId) : undefined;
    return res.json({ bomNodes: store.listBomNodesForOwner(req.actor!.uid, productId) });
  });

  app.post('/api/engineering/bom', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = bomNodeCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid BOM node payload.', details: parsed.error.flatten() });
    }
    const product = store.getProductById(parsed.data.productId);
    if (!product) return res.status(404).json({ error: 'Linked Vault product not found.' });
    if (!canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
      return res.status(403).json({ error: 'Forbidden: You do not own this linked product.' });
    }
    const bomNode = store.createBomNode(product.ownerId, parsed.data);
    return res.status(201).json({ bomNode });
  });

  app.delete('/api/engineering/bom/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const existing = store.getBomNodeById(String(req.params.id));
    if (!existing) return res.status(404).json({ error: 'BOM node not found.' });
    if (existing.ownerId !== req.actor!.uid && req.actor!.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden: You do not own this BOM node.' });
    }
    store.deleteBomNode(existing.id);
    return res.json({ deleted: true });
  });

  app.get('/api/engineering/ecos', requireAuth, (req: AuthenticatedRequest, res) => {
    const productId = req.query.productId ? String(req.query.productId) : undefined;
    const isReviewer = req.actor!.role === 'reviewer' || req.actor!.role === 'admin';
    if (req.query.scope === 'review_queue' && isReviewer) {
      return res.json({ ecos: store.listAllEcos() });
    }
    return res.json({ ecos: store.listEcosForOwner(req.actor!.uid, productId) });
  });

  app.post('/api/engineering/ecos', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = ecoCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid ECO payload.', details: parsed.error.flatten() });
    }
    const product = store.getProductById(parsed.data.productId);
    if (!product) return res.status(404).json({ error: 'Linked Vault product not found.' });
    if (!canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
      return res.status(403).json({ error: 'Forbidden: You do not own this linked product.' });
    }
    const result = store.createEco(req.actor!.uid, parsed.data);
    return res.status(201).json(result);
  });

  app.post(
    '/api/admin/engineering/ecos/:id/review',
    requireAuth,
    requireRole(['reviewer', 'admin']),
    (req: AuthenticatedRequest, res) => {
      const schema = z.object({
        decision: z.enum(['approved', 'rejected', 'implemented']),
        reviewerNotes: z.string().trim().max(1000).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid ECO review payload.' });
      }
      const updated = store.reviewEco(
        String(req.params.id),
        req.actor!.uid,
        parsed.data.decision,
        parsed.data.reviewerNotes,
      );
      if (!updated) return res.status(404).json({ error: 'Engineering Change Order not found.' });
      return res.json({ eco: updated });
    },
  );

  app.post('/api/engineering/impact-analyze', requireAuth, (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      targetBomIds: z.array(z.string().trim().max(128)).max(30).default([]),
      targetRequirementIds: z.array(z.string().trim().max(128)).max(30).default([]),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid impact analysis input.' });
    }
    const impact = store.analyzeEngineeringImpact(
      req.actor!.uid,
      parsed.data.targetBomIds,
      parsed.data.targetRequirementIds,
    );
    return res.json({ impact });
  });

  app.post('/api/ai/engineering-extract', aiRateLimiter, requireAuth, async (req, res) => {
    const schema = z.object({
      text: z.string().trim().min(10).max(16000),
      productName: z.string().trim().max(160).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Provide at least 10 characters of engineering specification text.' });
    }
    try {
      const draft = await extractEngineeringRequirementsDraft(parsed.data);
      return res.json({ draft });
    } catch (err) {
      console.error('AI engineering extraction error:', err);
      return res.status(502).json({
        error: getSafeAiErrorMessage(err, 'Unable to extract engineering draft right now.'),
      });
    }
  });

  // --- Horizon Omega V30 Routes: 15-Agent Council, Forensics, MBSE & Autonomous Workflows ---

  app.get('/api/horizon/agents/logs', requireAuth, (req: AuthenticatedRequest, res) => {
    const isReviewer = req.actor!.role === 'reviewer' || req.actor!.role === 'admin';
    return res.json({
      agents: HORIZON_AGENT_LIST,
      logs: store.listAgentLogsForOwner(req.actor!.uid, isReviewer),
    });
  });

  app.post('/api/horizon/agents/run', aiRateLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    const agentIds = Object.keys(HORIZON_AGENTS) as [HorizonAgentId, ...HorizonAgentId[]];
    const schema = z.object({
      agentId: z.enum(agentIds),
      prompt: z.string().trim().min(3).max(2000),
      productId: z.string().trim().max(128).optional(),
      clientContextText: z.string().trim().max(8000).optional(),
      clientEvidenceRefs: z.array(z.string().trim().max(120)).max(30).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid Horizon agent run request.' });
    }

    if (parsed.data.productId) {
      const product = store.getProductById(parsed.data.productId);
      if (product && !canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
        return res.status(403).json({ error: 'Forbidden: You do not own the targeted product.' });
      }
    }

    if (parsed.data.clientContextText) {
      const ctxInjection = detectPromptInjection(parsed.data.clientContextText);
      if (ctxInjection.blocked) {
        return res.status(400).json({
          error: `Grounded context snippet blocked by prompt-injection guardrail: ${ctxInjection.reasons.join('; ')}`,
        });
      }
    }

    const isPrivileged = req.actor!.role === 'admin' || req.actor!.role === 'reviewer';
    const rag = store.getGraphRagForOwner(
      req.actor!.uid,
      parsed.data.prompt,
      parsed.data.productId,
    );
    const baseContextText = [
      rag.recordCount > 0 ? rag.contextText : '',
      parsed.data.clientContextText ? `Operator Grounded Spec Snippet:\n${parsed.data.clientContextText}` : '',
    ]
      .filter(Boolean)
      .join('\n\n') || rag.contextText;
    const contextText =
      parsed.data.agentId === 'CYBERSECURITY'
        ? `${baseContextText}\n\n${store.getSecurityPostureForOwner(req.actor!.uid, isPrivileged).summaryText}`
        : baseContextText;
    const evidenceRefs = Array.from(
      new Set([
        ...(rag.recordCount > 0 ? rag.evidenceRefs : []),
        ...(parsed.data.clientEvidenceRefs || []),
      ]),
    );
    const contextRecordCount =
      rag.recordCount > 0
        ? rag.recordCount + (parsed.data.clientContextText ? 1 : 0)
        : (parsed.data.clientEvidenceRefs?.length ?? (parsed.data.clientContextText ? 1 : 0));

    try {
      const log = await executeHorizonAgentRun({
        agentId: parsed.data.agentId,
        ownerId: req.actor!.uid,
        productId: parsed.data.productId,
        prompt: parsed.data.prompt,
        contextText,
        evidenceRefs,
        contextRecordCount,
      });
      store.recordAgentExecutionLog(log);
      return res.status(log.injectionBlocked ? 400 : 200).json({
        ...(log.injectionBlocked ? { error: log.summary } : {}),
        log,
        agent: HORIZON_AGENTS[parsed.data.agentId],
      });
    } catch (err) {
      console.error('Horizon agent execution error:', err);
      return res.status(502).json({
        error: getSafeAiErrorMessage(err, 'Horizon agent failed to generate a grounded response.'),
      });
    }
  });

  app.post('/api/horizon/agents/pipeline', aiRateLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    const agentIds = Object.keys(HORIZON_AGENTS) as [HorizonAgentId, ...HorizonAgentId[]];
    const schema = z.object({
      specialistAgentId: z.enum(agentIds),
      verifierAgentId: z.enum(['ORACLE', 'GUARDIAN']).default('ORACLE'),
      prompt: z.string().trim().min(3).max(2000),
      productId: z.string().trim().max(128).optional(),
      clientContextText: z.string().trim().max(8000).optional(),
      clientEvidenceRefs: z.array(z.string().trim().max(120)).max(30).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid multi-agent pipeline request.' });
    }

    if (parsed.data.productId) {
      const product = store.getProductById(parsed.data.productId);
      if (product && !canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
        return res.status(403).json({ error: 'Forbidden: You do not own the targeted product.' });
      }
    }

    if (parsed.data.clientContextText) {
      const ctxInjection = detectPromptInjection(parsed.data.clientContextText);
      if (ctxInjection.blocked) {
        return res.status(400).json({
          error: `Grounded context snippet blocked by prompt-injection guardrail: ${ctxInjection.reasons.join('; ')}`,
        });
      }
    }

    const isPrivileged = req.actor!.role === 'admin' || req.actor!.role === 'reviewer';
    const rag = store.getGraphRagForOwner(
      req.actor!.uid,
      parsed.data.prompt,
      parsed.data.productId,
    );
    const baseContextText = [
      rag.recordCount > 0 ? rag.contextText : '',
      parsed.data.clientContextText ? `Operator Grounded Spec Snippet:\n${parsed.data.clientContextText}` : '',
    ]
      .filter(Boolean)
      .join('\n\n') || rag.contextText;
    const contextText =
      parsed.data.specialistAgentId === 'CYBERSECURITY'
        ? `${baseContextText}\n\n${store.getSecurityPostureForOwner(req.actor!.uid, isPrivileged).summaryText}`
        : baseContextText;
    const evidenceRefs = Array.from(
      new Set([
        ...(rag.recordCount > 0 ? rag.evidenceRefs : []),
        ...(parsed.data.clientEvidenceRefs || []),
      ]),
    );
    const contextRecordCount =
      rag.recordCount > 0
        ? rag.recordCount + (parsed.data.clientContextText ? 1 : 0)
        : (parsed.data.clientEvidenceRefs?.length ?? (parsed.data.clientContextText ? 1 : 0));

    try {
      const result = await executeMultiAgentPipeline({
        specialistAgentId: parsed.data.specialistAgentId,
        verifierAgentId: parsed.data.verifierAgentId,
        ownerId: req.actor!.uid,
        productId: parsed.data.productId,
        prompt: parsed.data.prompt,
        contextText,
        evidenceRefs,
        contextRecordCount,
      });
      store.recordAgentExecutionLog(result.specialistLog);
      store.recordAgentExecutionLog(result.verifierLog);
      const blocked = result.specialistLog.injectionBlocked;
      return res.status(blocked ? 400 : 200).json({
        ...(blocked ? { error: result.specialistLog.summary } : {}),
        result,
      });
    } catch (err) {
      console.error('Horizon multi-agent pipeline execution error:', err);
      return res.status(502).json({
        error: getSafeAiErrorMessage(err, 'Multi-agent pipeline failed to generate a grounded response.'),
      });
    }
  });

  app.post('/api/horizon/orchestrate', aiRateLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      query: z.string().trim().min(3).max(2000),
      productId: z.string().trim().max(128).optional(),
      clientContextText: z.string().trim().max(8000).optional(),
      clientEvidenceRefs: z.array(z.string().trim().max(120)).max(30).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid bounded orchestrator query.' });
    }

    if (parsed.data.productId) {
      const product = store.getProductById(parsed.data.productId);
      if (product && !canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
        return res.status(403).json({ error: 'Forbidden: You do not own the targeted product.' });
      }
    }

    if (parsed.data.clientContextText) {
      const ctxInjection = detectPromptInjection(parsed.data.clientContextText);
      if (ctxInjection.blocked) {
        return res.status(400).json({
          error: `Grounded context snippet blocked by prompt-injection guardrail: ${ctxInjection.reasons.join('; ')}`,
        });
      }
    }

    const isPrivileged = req.actor!.role === 'admin' || req.actor!.role === 'reviewer';
    const rag = store.getGraphRagForOwner(
      req.actor!.uid,
      parsed.data.query,
      parsed.data.productId,
    );
    const contextText = [
      rag.recordCount > 0 ? rag.contextText : '',
      parsed.data.clientContextText ? `Operator Grounded Spec Snippet:\n${parsed.data.clientContextText}` : '',
    ]
      .filter(Boolean)
      .join('\n\n') || rag.contextText;
    const evidenceRefs = Array.from(
      new Set([
        ...(rag.recordCount > 0 ? rag.evidenceRefs : []),
        ...(parsed.data.clientEvidenceRefs || []),
      ]),
    );

    const scope = store.getAnalyticsScopeForOwner(req.actor!.uid);
    const detectedConflicts: string[] = [];
    for (const prod of scope.products) {
      if (parsed.data.productId && prod.id !== parsed.data.productId) continue;
      if (prod.highestMatchStatus === 'confirmed_match') {
        detectedConflicts.push(
          `Safety Hold Conflict (${prod.name}): Confirmed safety recall match active; release/operation requires engineering clearance.`,
        );
      }
      const cyber = scope.cyberPassports.find((c) => c.productId === prod.id);
      if (cyber && cyber.reviewStatus !== 'verified') {
        detectedConflicts.push(
          `Cyber Verification Conflict (${prod.name}): Cyber Passport status is "${cyber.reviewStatus}" rather than verified.`,
        );
      }
    }

    const securitySummary = store.getSecurityPostureForOwner(req.actor!.uid, isPrivileged).summaryText;
    const result = await executeBoundedOrchestration({
      query: parsed.data.query,
      ownerId: req.actor!.uid,
      productId: parsed.data.productId,
      contextText,
      evidenceRefs,
      securitySummary,
      detectedConflicts,
    });

    store.recordAgentExecutionLog({
      id: result.orchestrationId,
      ownerId: req.actor!.uid,
      agentId: 'ORCHESTRATOR',
      productId: parsed.data.productId,
      promptSummary: parsed.data.query.slice(0, 160),
      injectionBlocked: result.injectionBlocked,
      injectionReasons: result.injectionReasons,
      toolsInvoked: result.stepsExecuted.map((s) => `${s.agentId}:${s.executionState}`),
      contextRecordCount: evidenceRefs.length,
      summary: result.synthesizedSummary,
      findings: result.conflictsDetected.length > 0 ? result.conflictsDetected : result.stepsExecuted.map((s) => `${s.agentId}: ${s.summary}`),
      evidenceRefs,
      recommendedActions: [result.humanReviewNote],
      confidenceDisclosure: result.humanReviewNote,
      verificationStatus: result.injectionBlocked ? 'blocked_injection' : 'needs_human_review',
      latencyMs: result.stepsExecuted.reduce((acc, s) => acc + s.latencyMs, 0),
      inputTokens: Math.ceil((parsed.data.query.length + contextText.length) / 4),
      outputTokens: Math.ceil(result.synthesizedSummary.length / 4),
      estimatedCostUsd: 0,
      modelUsed: result.stepsExecuted.some((s) => s.executionState === 'completed')
        ? 'gemini-4-hydrogen'
        : 'deterministic-orchestrator',
      createdAt: result.executedAt,
    });

    return res.status(result.injectionBlocked ? 400 : 200).json({
      ...(result.injectionBlocked ? { error: result.synthesizedSummary } : {}),
      result,
    });
  });

  app.post('/api/analytics/query', aiRateLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    const analyticsProductSchema = z.object({
      id: z.string().max(128),
      ownerId: z.string().max(128),
      name: z.string().max(200).optional().default(''),
      brand: z.string().max(120).optional().default(''),
      category: z.string().max(80).optional().default('Other categories'),
      modelNumber: z.string().max(120).optional(),
      batchNumber: z.string().max(120).optional(),
      lotNumber: z.string().max(120).optional(),
      serialNumber: z.string().max(120).optional(),
      barcode: z.string().max(120).optional(),
      warrantyExpiryDate: z.string().max(40).optional(),
      alertSubscription: z.boolean().optional().default(true),
      highestMatchStatus: z.enum(['confirmed_match', 'potential_match', 'no_match']).optional().default('no_match'),
      createdAt: z.string().max(64).optional().default(''),
      updatedAt: z.string().max(64).optional().default(''),
    }).passthrough();
    const analyticsEventSchema = z.object({
      id: z.string().max(128),
      ownerId: z.string().max(128),
      productId: z.string().max(128).optional().default(''),
      stage: z.string().max(64).optional().default(''),
      title: z.string().max(200).optional().default(''),
      eventDate: z.string().max(64).optional().default(''),
    }).passthrough();
    const analyticsCyberSchema = z.object({
      id: z.string().max(128),
      ownerId: z.string().max(128),
      productId: z.string().max(128).optional().default(''),
      reviewStatus: z.string().max(64).optional().default('pending_review'),
    }).passthrough();

    const schema = z.object({
      query: z.string().trim().min(3).max(500),
      optionalProducts: z.array(analyticsProductSchema).max(250).optional(),
      optionalEvents: z.array(analyticsEventSchema).max(500).optional(),
      optionalCyberPassports: z.array(analyticsCyberSchema).max(250).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Provide a valid natural-language analytics question (3-500 chars).' });
    }

    const injection = detectPromptInjection(parsed.data.query);
    if (injection.blocked) {
      return res.status(400).json({
        error: `Analytics query blocked by prompt-injection guardrail: ${injection.reasons.join('; ')}`,
      });
    }

    const scope = store.getAnalyticsScopeForOwner(req.actor!.uid);
    const scopedClientProducts =
      scope.products.length === 0 && Array.isArray(parsed.data.optionalProducts)
        ? (parsed.data.optionalProducts as Product[]).filter(
            (p) => p && typeof p.id === 'string' && p.ownerId === req.actor!.uid,
          )
        : scope.products;
    const scopedClientEvents =
      scope.products.length === 0 && Array.isArray(parsed.data.optionalEvents)
        ? (parsed.data.optionalEvents as unknown as ProductLifecycleEvent[]).filter(
            (ev) => ev && typeof ev.id === 'string' && ev.ownerId === req.actor!.uid,
          )
        : scope.lifecycleEvents;
    const scopedClientCyber =
      scope.products.length === 0 && Array.isArray(parsed.data.optionalCyberPassports)
        ? (parsed.data.optionalCyberPassports as unknown as CyberPassport[]).filter(
            (cp) => cp && typeof cp.id === 'string' && cp.ownerId === req.actor!.uid,
          )
        : scope.cyberPassports;

    const llmIntent = await classifyAnalyticsIntentWithGemini(parsed.data.query);
    const plan = planAnalyticsQuery(parsed.data.query, llmIntent);
    const result = executeConstrainedAnalyticsQuery({
      query: parsed.data.query,
      plan,
      products: scopedClientProducts,
      lifecycleEvents: scopedClientEvents,
      cyberPassports: scopedClientCyber,
      bomNodes: scope.bomNodes,
      qualityCases: scope.qualityCases,
      reminderWindowDays: scope.reminderWindowDays,
    });

    return res.json({ result });
  });

  app.post('/api/horizon/agents/logs/:id/review', requireAuth, (req: AuthenticatedRequest, res) => {
    const logId = String(req.params.id);
    const isReviewer = req.actor!.role === 'reviewer' || req.actor!.role === 'admin';
    const existing = store.listAgentLogsForOwner(req.actor!.uid, isReviewer).find((l) => l.id === logId);
    if (!existing) {
      return res.status(404).json({ error: 'Agent execution log not found in your scope.' });
    }
    const updated = store.reviewAgentLog(logId, req.actor!.uid);
    return res.json({ log: updated });
  });

  app.post('/api/horizon/forensics/scan', requireAuth, (req: AuthenticatedRequest, res) => {
    const report = store.runForensicsForOwner(req.actor!.uid);
    return res.json({ report });
  });

  app.get('/api/horizon/mbse', requireAuth, (req: AuthenticatedRequest, res) => {
    const productId = req.query.productId ? String(req.query.productId) : undefined;
    if (productId) {
      const product = store.getProductById(productId);
      if (product && !canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
        return res.status(403).json({ error: 'Forbidden: You do not own this product.' });
      }
    }
    return res.json({
      interfaces: store.listMbseInterfacesForOwner(req.actor!.uid, productId),
      baselines: store.listBaselinesForOwner(req.actor!.uid, productId),
      adrs: store.listAdrsForOwner(req.actor!.uid, productId),
      releaseGate: productId ? store.evaluateReleaseGate(productId) : null,
    });
  });

  app.post('/api/horizon/mbse/interfaces', requireAuth, (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      productId: z.string().trim().min(1).max(128),
      interfaceCode: z.string().trim().min(2).max(60),
      title: z.string().trim().min(3).max(180),
      interfaceType: z.enum(['electrical', 'mechanical', 'thermal', 'data_bus', 'rf_wireless', 'fluid']),
      sourceBomId: z.string().trim().min(1).max(128),
      targetBomId: z.string().trim().min(1).max(128),
      protocolOrSpec: z.string().trim().min(2).max(180),
      safetyCritical: z.boolean().default(false),
      verifiedByRequirementId: z.string().trim().max(128).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid MBSE interface payload.' });
    }
    const product = store.getProductById(parsed.data.productId);
    if (!product) return res.status(404).json({ error: 'Linked product not found.' });
    if (!canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
      return res.status(403).json({ error: 'Forbidden: You do not own this product.' });
    }
    const created = store.createMbseInterface(product.ownerId, parsed.data);
    return res.status(201).json({ mbseInterface: created });
  });

  app.post('/api/horizon/mbse/baselines', requireAuth, (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      productId: z.string().trim().min(1).max(128),
      baselineTag: z.string().trim().min(2).max(60),
      title: z.string().trim().min(3).max(180),
      snapshotVersion: z.string().trim().min(1).max(40),
      notes: z.string().trim().max(600).default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid configuration baseline payload.' });
    }
    const product = store.getProductById(parsed.data.productId);
    if (!product) return res.status(404).json({ error: 'Linked product not found.' });
    if (!canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
      return res.status(403).json({ error: 'Forbidden: You do not own this product.' });
    }
    const baseline = store.createBaselineSnapshot(req.actor!.uid, parsed.data);
    return res.status(201).json({ baseline });
  });

  app.post('/api/horizon/mbse/adrs', requireAuth, (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      productId: z.string().trim().min(1).max(128),
      adrNumber: z.string().trim().min(2).max(40),
      title: z.string().trim().min(3).max(200),
      context: z.string().trim().min(3).max(1000),
      decision: z.string().trim().min(3).max(1000),
      consequences: z.string().trim().min(3).max(1000),
      status: z.enum(['proposed', 'accepted', 'deprecated', 'superseded']).default('accepted'),
      linkedRequirementIds: z.array(z.string().trim().max(128)).max(20).default([]),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid ADR payload.' });
    }
    const product = store.getProductById(parsed.data.productId);
    if (!product) return res.status(404).json({ error: 'Linked product not found.' });
    if (!canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
      return res.status(403).json({ error: 'Forbidden: You do not own this product.' });
    }
    const adr = store.createAdr(req.actor!.uid, parsed.data);
    return res.status(201).json({ adr });
  });

  app.get('/api/horizon/workflows', requireAuth, (req: AuthenticatedRequest, res) => {
    return res.json({
      workflows: store.listWorkflowsForOwner(req.actor!.uid),
      traces: store.listWorkflowTracesForOwner(req.actor!.uid),
    });
  });

  app.post('/api/horizon/workflows', requireAuth, (req: AuthenticatedRequest, res) => {
    const stepSchema = z.object({
      id: z.string().trim().min(1).max(64),
      order: z.number().int().min(1).max(20),
      nodeType: z.enum(['trigger', 'rule_check', 'ai_task', 'human_approval', 'notification', 'api_call', 'completion']),
      label: z.string().trim().min(2).max(120),
      configSummary: z.string().trim().max(300),
      consequential: z.boolean(),
      requiresApproval: z.boolean(),
    });
    const schema = z.object({
      name: z.string().trim().min(3).max(160),
      version: z.string().trim().min(1).max(32).default('1.0.0'),
      description: z.string().trim().max(600).default(''),
      triggerType: z.enum(['recall_match', 'eol_component', 'eco_safety_critical', 'manual_schedule']),
      steps: z.array(stepSchema).min(1).max(12),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid autonomous workflow definition.' });
    }
    const workflow = store.createWorkflow(req.actor!.uid, parsed.data);
    return res.status(201).json({ workflow });
  });

  app.post('/api/horizon/workflows/:id/activate', requireAuth, (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      humanApprovalConfirmed: z.boolean(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Confirmation flag required.' });
    }
    const target = store.listWorkflowsForOwner(req.actor!.uid).find((w) => w.id === String(req.params.id));
    if (!target) {
      return res.status(404).json({ error: 'Workflow not found.' });
    }
    try {
      const updated = store.activateWorkflow(
        target.id,
        req.actor!.uid,
        parsed.data.humanApprovalConfirmed,
      );
      return res.json({ workflow: updated });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Human approval gate blocked activation.',
      });
    }
  });

  app.post('/api/horizon/workflows/:id/run', requireAuth, (req: AuthenticatedRequest, res) => {
    const target = store.listWorkflowsForOwner(req.actor!.uid).find((w) => w.id === String(req.params.id));
    if (!target) {
      return res.status(404).json({ error: 'Workflow not found.' });
    }
    const trace = store.runWorkflowReplay(target.id, req.actor!.uid);
    return res.json({ trace });
  });

  // --- Release 7 (GOD MODE V3.0 OMNIVERSE): Quality CAPA Cases, Claim Reconciliations, AI Eval & Connectors ---
  app.get('/api/omniverse/cases', requireAuth, (req: AuthenticatedRequest, res) => {
    const productId = req.query.productId ? String(req.query.productId) : undefined;
    if (productId) {
      const product = store.getProductById(productId);
      if (product && !canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
        return res.status(403).json({ error: 'Forbidden: You do not own this product.' });
      }
    }
    return res.json({
      cases: store.listQualityCasesForOwner(req.actor!.uid, productId),
    });
  });

  app.post('/api/omniverse/cases', requireAuth, (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      productId: z.string().trim().min(1).max(128),
      caseNumber: z.string().trim().min(2).max(48),
      title: z.string().trim().min(3).max(180),
      inspectionType: z.enum([
        'incoming_lot',
        'field_return',
        'regulatory_audit',
        'thermal_safety',
        'cyber_vulnerability',
      ]) as z.ZodType<QualityInspectionType>,
      severity: z.enum(['critical', 'major', 'minor', 'observation']) as z.ZodType<QualityCaseSeverity>,
      defectSummary: z.string().trim().min(5).max(2000),
      containmentAction: z.string().trim().min(3).max(1500),
      rootCause: z.string().trim().max(1500).default(''),
      capaPlan: z.string().trim().max(1500).default(''),
      linkedBomIds: z.array(z.string().trim().max(128)).max(25).default([]),
      linkedEcoId: z.string().trim().max(128).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid quality inspection / CAPA payload.', details: parsed.error.flatten() });
    }
    const product = store.getProductById(parsed.data.productId);
    if (!product) {
      return res.status(404).json({ error: 'Linked Vault product not found.' });
    }
    if (!canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
      return res.status(403).json({ error: 'Forbidden: You do not own this linked product.' });
    }
    const qualityCase = store.createQualityCase(req.actor!.uid, parsed.data);
    return res.status(201).json({ qualityCase });
  });

  app.patch('/api/omniverse/cases/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const existing = store.getQualityCaseById(String(req.params.id));
    if (!existing) {
      return res.status(404).json({ error: 'Quality CAPA case not found.' });
    }
    if (existing.ownerId !== req.actor!.uid && req.actor!.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden: You do not own this CAPA case.' });
    }
    const schema = z.object({
      status: z.enum(['open', 'containment', 'root_cause', 'capa_verified', 'closed']).optional() as z.ZodType<QualityCaseStatus | undefined>,
      containmentAction: z.string().trim().min(2).max(1500).optional(),
      rootCause: z.string().trim().max(1500).optional(),
      capaPlan: z.string().trim().max(1500).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid CAPA case update payload.' });
    }
    const updated = store.updateQualityCase(existing.id, req.actor!.uid, parsed.data);
    return res.json({ qualityCase: updated });
  });

  app.get('/api/omniverse/conflicts', requireAuth, (req: AuthenticatedRequest, res) => {
    return res.json({
      conflicts: store.listClaimConflictsForOwner(req.actor!.uid),
      reconciliations: store.listClaimReconciliationsForOwner(req.actor!.uid),
    });
  });

  app.post('/api/omniverse/reconcile', requireAuth, (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      conflictKey: z.string().trim().min(3).max(160),
      productId: z.string().trim().min(1).max(128),
      fieldLabel: z.string().trim().min(2).max(180),
      preservedClaims: z
        .array(
          z.object({
            sourceLabel: z.string().trim().min(1).max(120),
            value: z.string().trim().min(1).max(400),
          }),
        )
        .min(2)
        .max(6),
      chosenResolution: z.string().trim().min(2).max(400),
      adjudicationNotes: z.string().trim().min(3).max(1200),
      status: z.enum(['resolved_human_verified', 'escalated_pending_evidence']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid claim reconciliation payload.', details: parsed.error.flatten() });
    }
    const product = store.getProductById(parsed.data.productId);
    if (!product) {
      return res.status(404).json({ error: 'Linked Vault product not found.' });
    }
    if (!canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
      return res.status(403).json({ error: 'Forbidden: You do not own this linked product.' });
    }
    const reconciliation = store.reconcileClaimConflict(req.actor!.uid, parsed.data);
    return res.status(201).json({ reconciliation });
  });

  app.post('/api/omniverse/ai-eval', requireAuth, (req: AuthenticatedRequest, res) => {
    const isReviewer = req.actor!.role === 'reviewer' || req.actor!.role === 'admin';
    const report = store.runAiEvalForOwner(req.actor!.uid, isReviewer);
    return res.json({ report });
  });

  app.get('/api/omniverse/connectors', requireAuth, (req: AuthenticatedRequest, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    const geminiConfigured = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
    const firebaseClientConfigured = fs.existsSync(path.resolve(process.cwd(), 'firebase-applet-config.json'));
    const googleChatClientConfigured = req.query.gchatConnected === '1';
    return res.json({
      connectors: store.getIntegrationConnectorsStatus({
        geminiConfigured,
        googleChatClientConfigured,
        firebaseClientConfigured,
      }),
    });
  });

  // --- Release 8 (TITAN SINGULARITY V4.0): Systems 81-120 & NEXUS AI Brain ---
  app.get('/api/titan/workspace', requireAuth, (req: AuthenticatedRequest, res) => {
    const productId = req.query.productId ? String(req.query.productId) : undefined;
    if (productId) {
      const product = store.getProductById(productId);
      if (product && !canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
        return res.status(403).json({ error: 'Forbidden: You do not own this product.' });
      }
    }
    return res.json(store.getTitanWorkspaceForOwner(req.actor!.uid, productId));
  });

  app.post('/api/titan/materials', requireAuth, (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      productId: z.string().trim().min(1).max(128),
      bomNodeId: z.string().trim().max(128).optional(),
      materialCode: z.string().trim().min(2).max(64),
      materialName: z.string().trim().min(2).max(180),
      materialClass: z.enum([
        'polymer',
        'alloy',
        'battery_chemistry',
        'filter_media',
        'pcb_substrate',
        'packaging',
      ]) as z.ZodType<MaterialDeclaration['materialClass']>,
      massGrams: z.number().positive().max(1_000_000),
      recycledPct: z.number().min(0).max(100),
      recyclablePct: z.number().min(0).max(100),
      originCountry: z.string().trim().min(2).max(8),
      supplierName: z.string().trim().min(2).max(140),
      supplierLotCode: z.string().trim().min(2).max(80),
      validFrom: z.string().trim().max(32).optional(),
      restrictedSubstances: z
        .array(
          z.object({
            substanceName: z.string().trim().min(1).max(140),
            casNumber: z.string().trim().min(2).max(32),
            regulation: z.enum(['RoHS', 'REACH', 'Conflict_Minerals', 'TSCA']),
            concentrationPct: z.number().min(0).max(100),
            status: z.enum(['below_threshold', 'threshold_monitor', 'restricted_flag', 'unverified']),
          }),
        )
        .max(25)
        .optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid material declaration payload.', details: parsed.error.flatten() });
    }
    const product = store.getProductById(parsed.data.productId);
    if (!product) {
      return res.status(404).json({ error: 'Linked Vault product not found.' });
    }
    if (!canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
      return res.status(403).json({ error: 'Forbidden: You do not own this product.' });
    }
    const material = store.createMaterialDeclaration(req.actor!.uid, parsed.data);
    return res.status(201).json({ material });
  });

  app.patch(
    '/api/titan/materials/:id/review',
    requireAuth,
    requireRole(['reviewer', 'admin']),
    (req: AuthenticatedRequest, res) => {
      const schema = z.object({
        reviewStatus: z.enum(['pending_review', 'human_reviewed', 'flagged']) as z.ZodType<MaterialReviewStatus>,
        reviewerNotes: z.string().trim().max(1000).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid material review payload.' });
      }
      const updated = store.reviewMaterialDeclaration(
        String(req.params.id),
        req.actor!.uid,
        parsed.data.reviewStatus,
        parsed.data.reviewerNotes,
      );
      if (!updated) {
        return res.status(404).json({ error: 'Material declaration not found.' });
      }
      return res.json({ material: updated });
    },
  );

  app.post('/api/titan/lab-reports', requireAuth, (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      productId: z.string().trim().min(1).max(128),
      reportCode: z.string().trim().min(2).max(64),
      procedureName: z.string().trim().min(3).max(180),
      labName: z.string().trim().min(2).max(140),
      equipmentId: z.string().trim().min(2).max(64),
      calibrationExpiresAt: z.string().trim().min(8).max(32),
      sampleBatch: z.string().trim().min(1).max(80),
      measuredOutcome: z.string().trim().min(3).max(600),
      passed: z.boolean(),
      linkedRequirementId: z.string().trim().max(128).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid Test Lab Report payload.', details: parsed.error.flatten() });
    }
    const product = store.getProductById(parsed.data.productId);
    if (!product) {
      return res.status(404).json({ error: 'Linked Vault product not found.' });
    }
    if (!canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
      return res.status(403).json({ error: 'Forbidden: You do not own this product.' });
    }
    const labReport = store.createTestLabReport(req.actor!.uid, parsed.data);
    return res.status(201).json({ labReport });
  });

  app.post('/api/titan/work-instructions/:id/complete', requireAuth, (req: AuthenticatedRequest, res) => {
    const existing = store.getWorkInstructionById(String(req.params.id));
    if (!existing) {
      return res.status(404).json({ error: 'Work instruction not found.' });
    }
    if (existing.ownerId !== req.actor!.uid && req.actor!.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden: You do not own this work instruction.' });
    }
    const schema = z.object({
      notes: z.string().trim().min(2).max(600),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Completion notes are required.' });
    }
    const workInstruction = store.completeWorkInstructionStep(existing.id, req.actor!.uid, parsed.data.notes);
    return res.json({ workInstruction });
  });

  app.post('/api/nexus/orchestrate', aiRateLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      query: z.string().trim().min(3).max(1200),
      productId: z.string().trim().max(128).optional(),
      draftProposalDomain: z
        .enum(['bom_lifecycle', 'quality_capa', 'material_review', 'requirement_gap', 'service_spare'])
        .optional() as z.ZodType<NexusProposalDomain | undefined>,
      useAiSynthesis: z.boolean().optional().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid NEXUS query is required.' });
    }
    if (parsed.data.productId) {
      const product = store.getProductById(parsed.data.productId);
      if (!product) {
        return res.status(404).json({ error: 'Linked Vault product not found.' });
      }
      if (!canAccessProduct(req.actor!.uid, req.actor!.role, product)) {
        return res.status(403).json({ error: 'Forbidden: You do not own this product.' });
      }
    }

    const retrieval = store.retrieveNexusGraph(req.actor!.uid, parsed.data.query, parsed.data.productId);
    const injection = detectPromptInjection(parsed.data.query);
    if (injection.blocked) {
      return res.json({
        retrieval,
        aiSynthesisStatus: 'blocked_injection',
        aiNarrative: `Blocked by NEXUS prompt-injection guardrail before LLM invocation: ${injection.reasons.join('; ')}`,
        aiDisclaimer: 'Deterministic safety guardrail halted execution; no model call was performed.',
        injectionBlocked: true,
        injectionReasons: injection.reasons,
      });
    }

    try {
      const ai = parsed.data.useAiSynthesis
        ? await runNexusBrainSynthesis({
            query: parsed.data.query,
            retrieval,
          })
        : {
            aiSynthesisStatus: 'deterministic_only' as const,
            aiNarrative: retrieval.deterministicBrief,
            aiDisclaimer:
              'Deterministic Graph-RAG traversal executed without invoking external Gemini model.',
            injectionBlocked: false,
            injectionReasons: [] as string[],
          };

      let draftedProposal = undefined;
      if (!ai.injectionBlocked && parsed.data.draftProposalDomain && parsed.data.productId) {
        draftedProposal = store.createNexusProposalFromOrchestration(
          req.actor!.uid,
          parsed.data.productId,
          parsed.data.draftProposalDomain,
          parsed.data.query,
        );
      }
      return res.json({
        retrieval,
        ...ai,
        draftedProposal,
      });
    } catch (err: any) {
      console.error('NEXUS orchestrate error:', err);
      return res.status(502).json({
        error: err?.message || 'NEXUS AI synthesis failed.',
        retrieval,
      });
    }
  });

  app.post('/api/nexus/proposals/:id/decide', requireAuth, (req: AuthenticatedRequest, res) => {
    const existing = store.getNexusProposalById(String(req.params.id));
    if (!existing) {
      return res.status(404).json({ error: 'NEXUS proposal not found.' });
    }
    if (existing.ownerId !== req.actor!.uid && req.actor!.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden: You do not own this NEXUS proposal.' });
    }
    if (
      existing.permissionRequired === 'reviewer_or_admin' &&
      req.actor!.role !== 'reviewer' &&
      req.actor!.role !== 'admin'
    ) {
      return res.status(403).json({
        error: 'Forbidden: This proposal requires reviewer or admin authorization.',
      });
    }
    const schema = z.object({
      decision: z.enum(['approved', 'rejected']),
      notes: z.string().trim().max(800).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Decision must be approved or rejected.' });
    }
    try {
      const proposal = store.decideNexusProposal(
        existing.id,
        req.actor!.uid,
        parsed.data.decision,
        parsed.data.notes,
      );
      return res.json({ proposal });
    } catch (err) {
      if (err instanceof Error && err.message === 'PROPOSAL_ALREADY_DECIDED') {
        return res.status(409).json({ error: 'This NEXUS proposal has already been decided and cannot be re-applied.' });
      }
      throw err;
    }
  });

  // --- EXTENDED GEMINI AI SUITE (Decisions, Multi-Turn Chat & Grounding, Docs, Deep Research, Embeddings, Image/Music/Video, Audio, Genie 4) ---
  app.post('/api/ai/decisions', aiRateLimiter, requireAuth, async (req, res) => {
    const schema = z.object({
      textInput: z.string().max(15_000).optional(),
      imageBase64: z.string().max(10_000_000).optional(),
      imageMimeType: z.string().max(80).optional(),
      questions: z
        .array(
          z.object({
            id: z.string().min(1).max(64),
            type: z.enum(['noul', 'choice', 'score']),
            instructions: z.string().min(3).max(1000),
            trueDescription: z.string().max(400).optional(),
            falseDescription: z.string().max(400).optional(),
            choiceCriteria: z.record(z.string(), z.string().max(400)).optional(),
            scoreRubric: z.array(z.string().max(300)).max(10).optional(),
          }),
        )
        .min(1)
        .max(8),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid decision evaluation request.' });
    }
    if (parsed.data.imageBase64) {
      if (!parsed.data.imageMimeType || !ALLOWED_AI_IMAGE_MIMES.has(parsed.data.imageMimeType)) {
        return res.status(400).json({ error: 'Unsupported decision image MIME type. Use JPEG, PNG, or WebP.' });
      }
      const mediaCheck = validateUploadedMedia(parsed.data.imageBase64, parsed.data.imageMimeType);
      if (!mediaCheck.ok) {
        return res.status(400).json({ error: mediaCheck.error });
      }
    }
    try {
      const result = await runDecisionEvaluation(parsed.data);
      return res.json(result);
    } catch (err) {
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message, isBillingOrQuota: formatted.isBillingOrQuota });
    }
  });

  app.post('/api/ai/chat', aiRateLimiter, requireAuth, async (req, res) => {
    const schema = z.object({
      history: z
        .array(
          z.object({
            role: z.enum(['user', 'model']),
            text: z.string().max(16_000),
          }),
        )
        .max(40)
        .default([]),
      message: z.string().trim().min(1).max(8000),
      model: z
        .enum(['gemini-4-hydrogen', 'gemini-3.1-flash-lite', 'gemini-4-neon', 'gemini-4-carbon'])
        .optional()
        .default('gemini-4-hydrogen'),
      rolePreset: z
        .enum(['safety_analyst', 'compliance_officer', 'supply_chain', 'hardware_engineer'])
        .optional()
        .default('safety_analyst'),
      grounding: z.enum(['none', 'search', 'maps']).optional().default('none'),
      latLng: z
        .object({
          latitude: z.number().min(-90).max(90),
          longitude: z.number().min(-180).max(180),
        })
        .optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid chat message payload.' });
    }
    try {
      const result = await runMultiTurnChat(parsed.data);
      return res.json(result);
    } catch (err) {
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message, isBillingOrQuota: formatted.isBillingOrQuota });
    }
  });

  app.post('/api/ai/analyze-document', aiRateLimiter, requireAuth, async (req, res) => {
    const schema = z.object({
      filename: z.string().min(1).max(200),
      mimeType: z.string().max(160).default('application/octet-stream'),
      fileBase64: z.string().min(4).max(24_000_000),
      question: z.string().max(2000).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid document payload.' });
    }
    const docMime = parsed.data.mimeType.trim().toLowerCase();
    if (
      BLOCKED_DOCUMENT_MIMES.has(docMime) ||
      BLOCKED_DOCUMENT_EXTENSIONS.test(parsed.data.filename.trim()) ||
      !ALLOWED_DOCUMENT_MIMES.has(docMime)
    ) {
      return res.status(400).json({
        error: 'Unsupported or executable document MIME/extension. Upload PDF, Word/Excel/PowerPoint, CSV, plain text, JSON, JPEG, PNG, or WebP.',
      });
    }
    const docMediaCheck = validateUploadedMedia(parsed.data.fileBase64, docMime, 16_000_000);
    if (!docMediaCheck.ok) {
      return res.status(400).json({ error: docMediaCheck.error });
    }
    try {
      const result = await analyzeUploadedDocument(parsed.data);
      return res.json(result);
    } catch (err) {
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message, isBillingOrQuota: formatted.isBillingOrQuota });
    }
  });

  app.post('/api/ai/deep-research', aiRateLimiter, requireAuth, async (req, res) => {
    const schema = z.object({
      topic: z.string().trim().min(5).max(3000),
      includeVisualization: z.boolean().optional().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Research topic must be between 5 and 3000 characters.' });
    }
    try {
      const result = await startDeepResearchTask(parsed.data);
      return res.json(result);
    } catch (err) {
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message, isBillingOrQuota: formatted.isBillingOrQuota });
    }
  });

  app.get('/api/ai/deep-research/:id', requireAuth, async (req, res) => {
    const interactionId = String(req.params.id || '').trim();
    if (!interactionId || interactionId.length > 200) {
      return res.status(400).json({ error: 'Invalid interaction ID.' });
    }
    try {
      const result = await pollDeepResearchTask(interactionId);
      return res.json(result);
    } catch (err) {
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message, isBillingOrQuota: formatted.isBillingOrQuota });
    }
  });

  app.post('/api/ai/semantic-search', aiRateLimiter, requireAuth, async (req, res) => {
    const schema = z.object({
      queryText: z.string().max(2000).optional(),
      queryMediaBase64: z.string().max(10_000_000).optional(),
      queryMediaMimeType: z.string().max(100).optional(),
      candidates: z
        .array(
          z.object({
            id: z.string().min(1).max(160),
            title: z.string().max(240),
            subtitle: z.string().max(400),
            category: z.string().max(100),
            textToEmbed: z.string().min(1).max(2000),
          }),
        )
        .min(1)
        .max(32),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid semantic search request.' });
    }
    if (parsed.data.queryMediaBase64) {
      const qMime = (parsed.data.queryMediaMimeType || '').trim().toLowerCase();
      if (!ALLOWED_AI_IMAGE_MIMES.has(qMime) && !qMime.startsWith('audio/')) {
        return res.status(400).json({ error: 'Unsupported semantic query media type.' });
      }
      const mediaCheck = validateUploadedMedia(parsed.data.queryMediaBase64, qMime, 7_500_000);
      if (!mediaCheck.ok) {
        return res.status(400).json({ error: mediaCheck.error });
      }
    }
    try {
      const result = await runSemanticEmbeddingSearch(parsed.data);
      return res.json(result);
    } catch (err) {
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message, isBillingOrQuota: formatted.isBillingOrQuota });
    }
  });

  app.post('/api/ai/images', aiRateLimiter, requireAuth, async (req, res) => {
    const schema = z.object({
      prompt: z.string().trim().min(3).max(2000),
      aspectRatio: z.string().max(16).optional().default('1:1'),
      imageSize: z.enum(['1K', '2K', '4K']).optional().default('1K'),
      highQuality: z.boolean().optional().default(false),
      useSearchGrounding: z.boolean().optional().default(false),
      sourceImageBase64: z.string().max(12_000_000).optional(),
      sourceImageMimeType: z.string().max(80).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid image generation request.' });
    }
    if (parsed.data.sourceImageBase64) {
      if (!parsed.data.sourceImageMimeType || !ALLOWED_AI_IMAGE_MIMES.has(parsed.data.sourceImageMimeType)) {
        return res.status(400).json({ error: 'Source image must be JPEG, PNG, or WebP.' });
      }
      const mediaCheck = validateUploadedMedia(parsed.data.sourceImageBase64, parsed.data.sourceImageMimeType, 8_500_000);
      if (!mediaCheck.ok) {
        return res.status(400).json({ error: mediaCheck.error });
      }
    }
    try {
      const result = await generateOrEditImageAsset(parsed.data);
      return res.json(result);
    } catch (err) {
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message, isBillingOrQuota: formatted.isBillingOrQuota });
    }
  });

  app.post('/api/ai/music', aiRateLimiter, requireAuth, async (req, res) => {
    const schema = z.object({
      prompt: z.string().trim().min(3).max(2000),
      proMode: z.boolean().optional().default(false),
      referenceImageBase64: z.string().max(10_000_000).optional(),
      referenceImageMimeType: z.string().max(80).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid music generation request.' });
    }
    if (parsed.data.referenceImageBase64) {
      if (!parsed.data.referenceImageMimeType || !ALLOWED_AI_IMAGE_MIMES.has(parsed.data.referenceImageMimeType)) {
        return res.status(400).json({ error: 'Reference image must be JPEG, PNG, or WebP.' });
      }
      const mediaCheck = validateUploadedMedia(parsed.data.referenceImageBase64, parsed.data.referenceImageMimeType, 7_500_000);
      if (!mediaCheck.ok) {
        return res.status(400).json({ error: mediaCheck.error });
      }
    }
    try {
      const result = await generateLyriaMusic(parsed.data);
      return res.json(result);
    } catch (err) {
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message, isBillingOrQuota: formatted.isBillingOrQuota });
    }
  });

  app.post('/api/ai/video', aiRateLimiter, requireAuth, async (req, res) => {
    const schema = z.object({
      prompt: z.string().trim().min(3).max(2000),
      aspectRatio: z.enum(['16:9', '9:16']).optional().default('16:9'),
      duration: z.string().max(16).optional().default('6s'),
      resolution: z.enum(['360p', '720p', '1080p', '4k']).optional().default('720p'),
      sourceImageBase64: z.string().max(12_000_000).optional(),
      sourceImageMimeType: z.string().max(80).optional(),
      previousInteractionId: z.string().max(200).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid video generation request.' });
    }
    if (parsed.data.sourceImageBase64) {
      if (!parsed.data.sourceImageMimeType || !ALLOWED_AI_IMAGE_MIMES.has(parsed.data.sourceImageMimeType)) {
        return res.status(400).json({ error: 'Source image must be JPEG, PNG, or WebP.' });
      }
      const mediaCheck = validateUploadedMedia(parsed.data.sourceImageBase64, parsed.data.sourceImageMimeType, 8_500_000);
      if (!mediaCheck.ok) {
        return res.status(400).json({ error: mediaCheck.error });
      }
    }
    try {
      const result = await generateOmniVideo(parsed.data);
      return res.json(result);
    } catch (err) {
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message, isBillingOrQuota: formatted.isBillingOrQuota });
    }
  });

  app.post('/api/ai/transcribe', aiRateLimiter, requireAuth, async (req, res) => {
    const schema = z.object({
      audioBase64: z.string().min(4).max(20_000_000),
      mimeType: z.string().max(100).default('audio/mp3'),
      prompt: z.string().max(1000).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid audio transcription payload.' });
    }
    const audioMime = parsed.data.mimeType.trim().toLowerCase();
    if (!/^audio\/[a-z0-9.+-]+$/i.test(audioMime)) {
      return res.status(400).json({ error: 'Unsupported audio MIME type.' });
    }
    const audioCheck = validateUploadedMedia(parsed.data.audioBase64, audioMime, 15_000_000);
    if (!audioCheck.ok) {
      return res.status(400).json({ error: audioCheck.error });
    }
    try {
      const result = await transcribeAudioFile(parsed.data);
      return res.json(result);
    } catch (err) {
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message, isBillingOrQuota: formatted.isBillingOrQuota });
    }
  });

  app.post('/api/ai/tts', aiRateLimiter, requireAuth, async (req, res) => {
    const schema = z.object({
      text: z.string().trim().min(1).max(4000),
      voiceName: z.string().max(64).optional().default('Kore'),
      style: z.string().max(120).optional(),
      flagship: z.boolean().optional().default(false),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid TTS payload.' });
    }
    try {
      const result = await synthesizeSpeechAudio(parsed.data);
      return res.json(result);
    } catch (err) {
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message, isBillingOrQuota: formatted.isBillingOrQuota });
    }
  });

  app.post('/api/ai/worlds/session', aiRateLimiter, requireAuth, async (_req, res) => {
    try {
      const result = await createGenieWorldSession();
      return res.json(result);
    } catch (err) {
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message, isBillingOrQuota: formatted.isBillingOrQuota });
    }
  });

  app.get('/api/ai/voices', requireAuth, async (_req, res) => {
    try {
      const voices = await listPrebuiltLiveVoices();
      return res.json({ voices });
    } catch (err) {
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ error: formatted.message, isBillingOrQuota: formatted.isBillingOrQuota });
    }
  });

  // --- COMPLIANCE AUDIT LOGS & NOTIFICATION INTEGRATIONS ---
  app.get('/api/compliance-audit', requireAuth, (req: AuthenticatedRequest, res) => {
    const entries = store.listComplianceAuditLogsForOwner(req.actor!.uid);
    return res.json({ entries });
  });

  app.post('/api/compliance-audit', requireAuth, (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      eventType: z.enum([
        'batch_import',
        'product_created',
        'product_modified',
        'product_deleted',
        'recall_check',
        'alert_dispatched',
      ]),
      productId: z.string().max(128).optional(),
      productName: z.string().max(160).optional(),
      batchOrLot: z.string().max(100).optional(),
      itemCount: z.number().int().min(0).max(500).optional(),
      summary: z.string().trim().min(2).max(500),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid compliance audit entry.' });
    }
    const entry = store.appendComplianceAuditLog({
      ownerId: req.actor!.uid,
      actorUid: req.actor!.uid,
      ...parsed.data,
    });
    return res.status(201).json({ entry });
  });

  app.post('/api/integrations/webhooks/test', requireAuth, async (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      provider: z.enum(['slack', 'discord']),
      webhookUrl: z.string().trim().min(10).max(500),
      message: z.string().trim().min(2).max(1200).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success || !isAllowedWebhookUrl(parsed.data.webhookUrl, parsed.data.provider)) {
      return res.status(400).json({
        error: 'Webhook URL must use HTTPS on the official Slack (hooks.slack.com/services/...) or Discord (discord.com/api/webhooks/...) host.',
      });
    }

    const { provider, webhookUrl } = parsed.data;
    const products = store.listProductsForOwner(req.actor!.uid);
    const flagged = products.filter((p) => p.highestMatchStatus === 'confirmed_match').length;
    const text =
      parsed.data.message ||
      `[TRACENEST Safety Radar] Channel verification active for ${req.actor!.displayName}. Vault assets monitored: ${products.length} (${flagged} confirmed recall match).`;

    try {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(provider === 'slack' ? { text } : { content: text }),
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
      });
      store.appendComplianceAuditLog({
        ownerId: req.actor!.uid,
        actorUid: req.actor!.uid,
        eventType: 'alert_dispatched',
        summary: `Webhook broadcast to ${provider.toUpperCase()} (${response.ok ? `HTTP ${response.status}` : `HTTP ${response.status} error`}).`,
      });
      if (!response.ok || (response.status >= 300 && response.status < 400)) {
        return res.status(502).json({
          delivered: false,
          status: response.status,
          error: `${provider.toUpperCase()} returned HTTP ${response.status}. Verify the webhook URL is active.`,
        });
      }
      return res.json({ delivered: true, provider, status: response.status });
    } catch (err) {
      return res.status(502).json({
        delivered: false,
        error: err instanceof Error ? err.message : 'Unable to reach remote webhook endpoint.',
      });
    }
  });

  app.post('/api/integrations/webhooks/broadcast', requireAuth, async (req: AuthenticatedRequest, res) => {
    const stored = store.getUserByUid(req.actor!.uid);
    const slackUrl = stored?.slackWebhookUrl?.trim() || '';
    const discordUrl = stored?.discordWebhookUrl?.trim() || '';
    if (!slackUrl && !discordUrl) {
      return res.status(400).json({ error: 'Configure a Slack or Discord webhook URL in Settings first.' });
    }

    const products = store.listProductsForOwner(req.actor!.uid);
    const highRisk = products.filter(
      (p) => p.highestMatchStatus === 'confirmed_match' || p.highestMatchStatus === 'potential_match',
    );
    const summaryLine =
      highRisk.length > 0
        ? `High-Risk Alert: ${highRisk.length} product(s) require immediate safety verification (${highRisk.map((p) => `${p.brand} ${p.name}`).slice(0, 3).join(', ')}).`
        : `Safety Sweep Clear: All ${products.length} monitored vault product(s) checked against verified bulletins.`;

    const results: Array<{ provider: string; delivered: boolean; error?: string }> = [];
    for (const target of [
      { provider: 'slack' as const, url: slackUrl },
      { provider: 'discord' as const, url: discordUrl },
    ]) {
      if (!target.url) continue;
      if (!isAllowedWebhookUrl(target.url, target.provider)) {
        results.push({ provider: target.provider, delivered: false, error: 'Invalid webhook host' });
        continue;
      }
      try {
        const resp = await fetch(target.url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(target.provider === 'slack' ? { text: summaryLine } : { content: summaryLine }),
          redirect: 'manual',
          signal: AbortSignal.timeout(8000),
        });
        const ok = resp.ok && !(resp.status >= 300 && resp.status < 400);
        results.push({
          provider: target.provider,
          delivered: ok,
          error: ok ? undefined : `HTTP ${resp.status}`,
        });
      } catch (err) {
        results.push({
          provider: target.provider,
          delivered: false,
          error: err instanceof Error ? err.message : 'Request failed',
        });
      }
    }

    store.appendComplianceAuditLog({
      ownerId: req.actor!.uid,
      actorUid: req.actor!.uid,
      eventType: 'alert_dispatched',
      summary: `Broadcasted recall alert digest to ${results.map((r) => `${r.provider}:${r.delivered ? 'ok' : 'err'}`).join(', ')}.`,
    });

    return res.json({ results, summaryLine });
  });

  app.post('/api/integrations/email-digest/dispatch', requireAuth, async (req: AuthenticatedRequest, res) => {
    const actor = req.actor!;
    const stored = store.getUserByUid(actor.uid);
    const products = store.listProductsForOwner(actor.uid);
    const highRisk = products.filter(
      (p) => p.highestMatchStatus === 'confirmed_match' || p.highestMatchStatus === 'potential_match',
    );
    const recipient = stored?.email || actor.email;
    const subject =
      highRisk.length > 0
        ? `[TRACENEST URGENT] ${highRisk.length} High-Risk Product Recall Match(es)`
        : `[TRACENEST Digest] ${products.length} Monitored Products — All Clear`;
    const bodyText =
      highRisk.length > 0
        ? `High-risk safety notices detected for:\n${highRisk
            .map((p) => `- ${p.brand} ${p.name} (Model: ${p.modelNumber || 'N/A'}, Batch: ${p.batchNumber || p.lotNumber || 'N/A'}) [${p.highestMatchStatus}]`)
            .join('\n')}`
        : `All ${products.length} product(s) in your TRACENEST Vault were checked with zero confirmed recall matches.`;

    const integrationStatus = evaluateOptionalNotificationIntegrations(process.env);
    const resendKey = integrationStatus.resend.configured ? process.env.RESEND_API_KEY?.trim() : undefined;
    const fromEmail = process.env.ALERT_FROM_EMAIL?.trim() || 'alerts@tracenest.local';

    let delivered = false;
    let transport: 'resend' | 'smtp' | 'not_configured' = 'not_configured';
    let detail =
      'Resend and SMTP email delivery are Not Configured on the server; email digest dispatch is disabled.';

    if (resendKey) {
      transport = 'resend';
      try {
        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [recipient],
            subject,
            text: bodyText,
          }),
          signal: AbortSignal.timeout(8000),
        });
        delivered = resp.ok;
        detail = resp.ok
          ? `Dispatched email digest to ${recipient} via Resend.`
          : `Email provider returned HTTP ${resp.status}.`;
      } catch (err) {
        detail = err instanceof Error ? err.message : 'Email provider request failed.';
      }
    } else if (integrationStatus.smtp.configured) {
      transport = 'smtp';
      detail =
        'SMTP server credentials are configured, but direct outbound SMTP client relay is unavailable without RESEND_API_KEY; digest preview logged cleanly.';
    }

    store.appendComplianceAuditLog({
      ownerId: actor.uid,
      actorUid: actor.uid,
      eventType: 'alert_dispatched',
      itemCount: highRisk.length,
      summary: delivered
        ? `Email digest dispatched for ${recipient} (${highRisk.length} high-risk match(es)).`
        : `Email digest disabled/skipped for ${recipient} (${integrationStatus.emailDeliveryReady ? 'SMTP queued preview' : 'Not Configured'}).`,
    });

    return res.json({
      delivered,
      configured: integrationStatus.emailDeliveryReady,
      status: integrationStatus.emailDeliveryReady ? 'Configured' : 'Not Configured',
      transport,
      recipient,
      subject,
      previewText: bodyText,
      highRiskCount: highRisk.length,
      detail,
    });
  });

  app.post('/api/integrations/sms/dispatch', requireAuth, async (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      toPhoneNumber: z.string().trim().max(24).optional(),
      message: z.string().trim().min(2).max(480).optional(),
    });
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid SMS dispatch payload.' });
    }

    const stored = store.getUserByUid(req.actor!.uid);
    const toNumber = parsed.data.toPhoneNumber || stored?.phoneNumber || '';
    const integrationStatus = evaluateOptionalNotificationIntegrations(process.env);
    const products = store.listProductsForOwner(req.actor!.uid);
    const confirmed = products.filter((p) => p.highestMatchStatus === 'confirmed_match');
    const body =
      parsed.data.message ||
      (confirmed.length > 0
        ? `TRACENEST URGENT RECALL: ${confirmed.length} product(s) matched (${confirmed[0].brand} ${confirmed[0].name}). Open Vault immediately to review remedy.`
        : `TRACENEST Safety Alert: SMS notifications active for ${products.length} vault product(s).`);

    if (!integrationStatus.twilio.configured) {
      store.appendComplianceAuditLog({
        ownerId: req.actor!.uid,
        actorUid: req.actor!.uid,
        eventType: 'alert_dispatched',
        summary: `Twilio SMS dispatch skipped (Not Configured on server).`,
      });
      return res.json({
        configured: false,
        delivered: false,
        status: 'Not Configured',
        toPhoneNumber: toNumber,
        previewMessage: body,
        detail: 'Twilio SMS is Not Configured on the server. Urgent SMS delivery is disabled.',
      });
    }

    if (!toNumber || !isValidE164PhoneNumber(toNumber)) {
      return res.status(400).json({ error: 'Valid E.164 mobile number (e.g. +14155552671) is required.' });
    }

    const sid = process.env.TWILIO_ACCOUNT_SID!.trim();
    const authToken = process.env.TWILIO_AUTH_TOKEN!.trim();
    const fromNumber = process.env.TWILIO_FROM_NUMBER!.trim();

    try {
      const form = new URLSearchParams({
        To: toNumber,
        From: fromNumber,
        Body: body,
      });
      const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${sid}:${authToken}`).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
        signal: AbortSignal.timeout(8000),
      });
      const respJson = (await resp.json().catch(() => ({}))) as { sid?: string; message?: string };
      store.appendComplianceAuditLog({
        ownerId: req.actor!.uid,
        actorUid: req.actor!.uid,
        eventType: 'alert_dispatched',
        summary: `Twilio SMS dispatch to ${toNumber}: ${resp.ok ? `Sent (${respJson.sid || 'ok'})` : `Failed (HTTP ${resp.status})`}.`,
      });
      if (!resp.ok) {
        return res.status(502).json({
          configured: true,
          delivered: false,
          status: 'Configured',
          toPhoneNumber: toNumber,
          error: respJson.message || `Twilio API returned HTTP ${resp.status}.`,
        });
      }
      return res.json({
        configured: true,
        delivered: true,
        status: 'Configured',
        toPhoneNumber: toNumber,
        messageSid: respJson.sid,
        previewMessage: body,
        detail: `Urgent recall SMS dispatched to ${toNumber} via Twilio.`,
      });
    } catch (err) {
      return res.status(502).json({
        configured: true,
        delivered: false,
        status: 'Configured',
        toPhoneNumber: toNumber,
        error: err instanceof Error ? err.message : 'Twilio request failed.',
      });
    }
  });

  registerEvidenceRoutes(app, store, requireAuth);

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
      return res.status(400).json({ error: 'Malformed JSON request body.' });
    }
    if (err?.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request payload exceeds maximum allowed size.' });
    }
    console.error('Unhandled server error:', err);
    return res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd && fs.existsSync(path.resolve(process.cwd(), 'dist'))) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT || 3000);
  const httpServer = app.listen(port, '0.0.0.0', () => {
    console.log(`TRACENEST server listening on http://0.0.0.0:${port}`);
  });
  attachLiveWebSocketServer(httpServer, app.locals.lookupRoleByUid);
}

const isEntrypoint =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntrypoint) {
  startServer().catch((err) => {
    console.error('Failed to start TRACENEST server:', err);
    process.exit(1);
  });
}
