import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

// ---------------------------------------------------------------------------
// Types (mirrored cleanly with src/types.ts; no enums for Node TS stripping)
// ---------------------------------------------------------------------------
type UserRole = 'OWNER' | 'TEAM_MEMBER';
type PaymentStatus = 'Received' | 'Pending' | 'Partially Received';
type PromotionStatus = 'Scheduled' | 'In Progress' | 'Completed' | 'Cancelled' | 'Rescheduled';
type VideoStatus = 'Not Uploaded' | 'Uploaded' | 'Pending Review' | 'Approved' | 'Rejected';

interface MemberPermissions {
  canCreatePromotions: boolean;
  canEditPromotions: boolean;
  canDeletePromotions: boolean;
  canManagePayments: boolean;
  canDeletePayments: boolean;
  canUploadVideos: boolean;
  canReviewVideos: boolean;
  canViewReports: boolean;
  canExportReports: boolean;
}

interface StoredUser {
  id: string;
  name: string;
  email: string;
  emailLower: string;
  passwordHash: string; // scrypt:<saltHex>:<derivedHex>
  role: UserRole;
  contactNumber?: string;
  active: boolean;
  permissions: MemberPermissions;
  avatarUrl?: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  lastLoginAt?: string;
}

interface Promotion {
  id: string;
  shopName: string;
  promotionDate: string;
  promotionTime: string;
  duration: string;
  promotionAmount: number;
  amountReceived: number;
  amountPending: number;
  paymentStatus: PaymentStatus;
  promotionStatus: PromotionStatus;
  videoStatus: VideoStatus;
  assignedMemberId: string;
  assignedMemberName: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  createdByName: string;
  updatedBy?: string;
  updatedByName?: string;
}

interface PaymentTransaction {
  id: string;
  promotionId: string;
  shopName: string;
  amount: number;
  paymentDate: string;
  paymentTime: string;
  method: string;
  note: string;
  recordedBy: string;
  recordedByName: string;
  createdAt: string;
  updatedAt: string;
}

interface VideoSubmission {
  id: string;
  promotionId: string;
  shopName: string;
  promotionDate: string;
  fileName: string;
  storedFileName: string;
  mimeType: string;
  fileSize: number;
  streamUrl: string;
  description: string;
  submissionDate: string;
  assignedMemberId: string;
  assignedMemberName: string;
  uploadedBy: string;
  uploadedByName: string;
  status: VideoStatus;
  reviewFeedback?: string;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

interface AppNotification {
  id: string;
  type:
    | 'upcoming'
    | 'today'
    | 'payment_pending'
    | 'payment_overdue'
    | 'video_submitted'
    | 'video_approved'
    | 'video_rejected'
    | 'rescheduled'
    | 'team_activity';
  title: string;
  message: string;
  relatedId?: string;
  readBy: string[];
  createdAt: string;
  createdBy: string;
}

interface ActivityLog {
  id: string;
  action: string;
  entityType: 'auth' | 'promotion' | 'payment' | 'video' | 'team' | 'settings' | 'backup';
  entityId?: string;
  summary: string;
  actorId: string;
  actorName: string;
  createdAt: string;
}

interface BusinessSettings {
  id: 'business';
  businessName: string;
  ownerName: string;
  logoUrl: string;
  currencySymbol: string;
  defaultDuration: string;
  themePreference: 'dark' | 'light';
  duplicateWarningEnabled: boolean;
  overdueReminderDays: number;
  updatedAt: string;
  updatedBy: string;
}

interface DatabaseState {
  users: StoredUser[];
  promotions: Promotion[];
  payments: PaymentTransaction[];
  videos: VideoSubmission[];
  notifications: AppNotification[];
  activityLogs: ActivityLog[];
  settings: BusinessSettings;
}

interface SessionRecord {
  tokenHash: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
  remember: boolean;
}

interface AuthedRequest extends Request {
  currentUser?: StoredUser;
  authMethod?: 'bearer' | 'cookie';
  sessionTokenHash?: string;
}

// ---------------------------------------------------------------------------
// Constants & Paths
// ---------------------------------------------------------------------------
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';
const ROOT_DIR = process.cwd();
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const VIDEO_DIR = path.resolve(UPLOADS_DIR, 'videos');
const IMAGE_DIR = path.resolve(UPLOADS_DIR, 'images');
const DB_FILE = path.resolve(DATA_DIR, 'db.json');
const SESSIONS_FILE = path.resolve(DATA_DIR, 'sessions.json');

const SESSION_COOKIE_NAME = 'hv_session';
const DEFAULT_LOGO_URL = '/assets/aistudio/WhatsApp_Image__9dff829a.jpeg';
const MAX_TEAM_MEMBERS = 5;
const TICKET_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const OWNER_PERMISSIONS: MemberPermissions = {
  canCreatePromotions: true,
  canEditPromotions: true,
  canDeletePromotions: true,
  canManagePayments: true,
  canDeletePayments: true,
  canUploadVideos: true,
  canReviewVideos: true,
  canViewReports: true,
  canExportReports: true,
};

const DEFAULT_MEMBER_PERMISSIONS: MemberPermissions = {
  canCreatePromotions: true,
  canEditPromotions: true,
  canDeletePromotions: false,
  canManagePayments: true,
  canDeletePayments: false,
  canUploadVideos: true,
  canReviewVideos: false,
  canViewReports: true,
  canExportReports: false,
};

fs.mkdirSync(VIDEO_DIR, { recursive: true });
fs.mkdirSync(IMAGE_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// Helpers: Crypto, Dates, Storage
// ---------------------------------------------------------------------------
function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexDigest] = parts;
  if (!salt || !hexDigest) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hexDigest, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function createMediaTicket(userId: string, mediaPath: string): string {
  const exp = Date.now() + 1000 * 60 * 60; // 1 hour
  const payload = `${userId}.${mediaPath}.${exp}`;
  const sig = crypto.createHmac('sha256', TICKET_SECRET).update(payload).digest('hex');
  return Buffer.from(`${payload}.${sig}`).toString('base64url');
}

function verifyMediaTicket(ticket: string, expectedPath: string): string | null {
  try {
    const decoded = Buffer.from(ticket, 'base64url').toString('utf8');
    const parts = decoded.split('.');
    if (parts.length !== 4) return null;
    const [userId, mediaPath, expStr, sig] = parts;
    if (!userId || !mediaPath || !expStr || !sig) return null;
    if (mediaPath !== expectedPath) return null;
    const exp = Number(expStr);
    if (!Number.isFinite(exp) || Date.now() > exp) return null;
    const payload = `${userId}.${mediaPath}.${expStr}`;
    const expectedSig = crypto.createHmac('sha256', TICKET_SECRET).update(payload).digest('hex');
    const sigBuf = Buffer.from(sig, 'hex');
    const expBuf = Buffer.from(expectedSig, 'hex');
    if (sigBuf.length !== expBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
    return userId;
  } catch {
    return null;
  }
}

function todayDateStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function nowTimeStr(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function safeResolveInside(baseDir: string, fileName: string): string | null {
  const cleaned = path.basename(fileName);
  const resolved = path.resolve(baseDir, cleaned);
  if (!resolved.startsWith(baseDir + path.sep)) return null;
  return resolved;
}

function sanitizeUser(u: StoredUser) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    contactNumber: u.contactNumber || '',
    active: u.active,
    permissions: u.role === 'OWNER' ? OWNER_PERMISSIONS : u.permissions,
    avatarUrl: u.avatarUrl || '',
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
    createdBy: u.createdBy,
    lastLoginAt: u.lastLoginAt || '',
  };
}

function sanitizeVideo(v: VideoSubmission) {
  return {
    id: v.id,
    promotionId: v.promotionId,
    shopName: v.shopName,
    promotionDate: v.promotionDate,
    fileName: v.fileName,
    mimeType: v.mimeType,
    fileSize: v.fileSize,
    streamUrl: v.streamUrl,
    description: v.description,
    submissionDate: v.submissionDate,
    assignedMemberId: v.assignedMemberId,
    assignedMemberName: v.assignedMemberName,
    uploadedBy: v.uploadedBy,
    uploadedByName: v.uploadedByName,
    status: v.status,
    reviewFeedback: v.reviewFeedback || '',
    reviewedBy: v.reviewedBy || '',
    reviewedByName: v.reviewedByName || '',
    reviewedAt: v.reviewedAt || '',
    createdAt: v.createdAt,
    updatedAt: v.updatedAt,
  };
}

function defaultSettings(): BusinessSettings {
  return {
    id: 'business',
    businessName: 'HASSAN VIEW',
    ownerName: 'DHARANI H G',
    logoUrl: DEFAULT_LOGO_URL,
    currencySymbol: '₹',
    defaultDuration: '60 mins',
    themePreference: 'dark',
    duplicateWarningEnabled: true,
    overdueReminderDays: 1,
    updatedAt: new Date().toISOString(),
    updatedBy: 'system',
  };
}

function defaultDb(): DatabaseState {
  return {
    users: [],
    promotions: [],
    payments: [],
    videos: [],
    notifications: [],
    activityLogs: [],
    settings: defaultSettings(),
  };
}

function atomicWriteJson(filePath: string, data: unknown): void {
  const tmpPath = `${filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function loadDb(): DatabaseState {
  if (!fs.existsSync(DB_FILE)) {
    const fresh = defaultDb();
    atomicWriteJson(DB_FILE, fresh);
    return fresh;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseState>;
    return {
      users: Array.isArray(parsed.users)
        ? parsed.users.map((rawUser) => {
            const u = rawUser as Partial<StoredUser> & { username?: string };
            const fallbackEmail =
              u.email ||
              (u.role === 'OWNER'
                ? (process.env.OWNER_EMAIL || 'hassanview@gmail.com').trim()
                : `${(u.username || 'member').toLowerCase().replace(/[^a-z0-9._-]/g, '')}@hassanview.local`);
            return {
              ...u,
              email: fallbackEmail,
              emailLower: fallbackEmail.toLowerCase(),
            } as StoredUser;
          })
        : [],
      promotions: Array.isArray(parsed.promotions) ? parsed.promotions : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      videos: Array.isArray(parsed.videos) ? parsed.videos : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      activityLogs: Array.isArray(parsed.activityLogs) ? parsed.activityLogs : [],
      settings: parsed.settings && typeof parsed.settings === 'object'
        ? { ...defaultSettings(), ...parsed.settings, id: 'business' }
        : defaultSettings(),
    };
  } catch {
    return defaultDb();
  }
}

function loadSessions(): SessionRecord[] {
  if (!fs.existsSync(SESSIONS_FILE)) {
    atomicWriteJson(SESSIONS_FILE, []);
    return [];
  }
  try {
    const raw = fs.readFileSync(SESSIONS_FILE, 'utf8');
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    const now = Date.now();
    return list.filter((s: SessionRecord) => new Date(s.expiresAt).getTime() > now);
  } catch {
    return [];
  }
}

let db: DatabaseState = loadDb();
let sessions: SessionRecord[] = loadSessions();

const DEFAULT_OWNER_EMAIL = (process.env.OWNER_EMAIL || 'hassanview@gmail.com').trim().toLowerCase();

// Bootstrap owner account from env ONLY if explicitly configured in environment
function ensureOwnerFromEnv(): void {
  const envPass = (process.env.OWNER_INITIAL_PASSWORD || '').trim();
  const existingOwner = db.users.find((u) => u.role === 'OWNER');
  if (!existingOwner && envPass) {
    const now = new Date().toISOString();
    db.users.push({
      id: makeId('usr'),
      name: 'DHARANI H G',
      email: DEFAULT_OWNER_EMAIL,
      emailLower: DEFAULT_OWNER_EMAIL,
      passwordHash: hashPassword(envPass),
      role: 'OWNER',
      contactNumber: '',
      active: true,
      permissions: OWNER_PERMISSIONS,
      avatarUrl: '',
      createdAt: now,
      updatedAt: now,
      createdBy: 'system',
    });
    persistDb();
  }
}

function persistDb(): void {
  atomicWriteJson(DB_FILE, db);
}

function persistSessions(): void {
  const now = Date.now();
  sessions = sessions.filter((s) => new Date(s.expiresAt).getTime() > now);
  atomicWriteJson(SESSIONS_FILE, sessions);
}

ensureOwnerFromEnv();

// ---------------------------------------------------------------------------
// SSE Real-Time Broadcaster
// ---------------------------------------------------------------------------
interface SseClient {
  id: string;
  userId: string;
  res: Response;
}

const sseClients: SseClient[] = [];

function broadcastUpdate(reason: string): void {
  const payload = JSON.stringify({ reason, at: new Date().toISOString() });
  for (let i = sseClients.length - 1; i >= 0; i -= 1) {
    const client = sseClients[i];
    try {
      client.res.write(`event: sync\ndata: ${payload}\n\n`);
    } catch {
      sseClients.splice(i, 1);
    }
  }
}

// ---------------------------------------------------------------------------
// Business Logic Helpers
// ---------------------------------------------------------------------------
function computePaymentStatus(totalAmount: number, receivedAmount: number): PaymentStatus {
  if (totalAmount <= 0) return receivedAmount > 0 ? 'Received' : 'Pending';
  if (receivedAmount >= totalAmount) return 'Received';
  if (receivedAmount > 0) return 'Partially Received';
  return 'Pending';
}

function recalculatePromotionPayments(promotionId: string): Promotion | null {
  const promo = db.promotions.find((p) => p.id === promotionId);
  if (!promo) return null;
  const sum = db.payments
    .filter((tx) => tx.promotionId === promotionId)
    .reduce((acc, tx) => acc + Number(tx.amount || 0), 0);
  const roundedReceived = Math.max(0, Math.round(sum * 100) / 100);
  const pending = Math.max(0, Math.round((promo.promotionAmount - roundedReceived) * 100) / 100);
  promo.amountReceived = roundedReceived;
  promo.amountPending = pending;
  promo.paymentStatus = computePaymentStatus(promo.promotionAmount, roundedReceived);
  promo.updatedAt = new Date().toISOString();
  return promo;
}

function syncPromotionVideoStatus(promotionId: string): void {
  const promo = db.promotions.find((p) => p.id === promotionId);
  if (!promo) return;
  const related = db.videos
    .filter((v) => v.promotionId === promotionId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (related.length === 0) {
    if (promo.videoStatus !== 'Uploaded') {
      promo.videoStatus = 'Not Uploaded';
    }
  } else {
    promo.videoStatus = related[0].status;
  }
  promo.updatedAt = new Date().toISOString();
}

function logActivity(
  actor: { id: string; name: string },
  action: string,
  entityType: ActivityLog['entityType'],
  summary: string,
  entityId?: string,
): void {
  db.activityLogs.unshift({
    id: makeId('log'),
    action,
    entityType,
    entityId,
    summary,
    actorId: actor.id,
    actorName: actor.name,
    createdAt: new Date().toISOString(),
  });
  if (db.activityLogs.length > 500) {
    db.activityLogs = db.activityLogs.slice(0, 500);
  }
}

function pushNotification(
  type: AppNotification['type'],
  title: string,
  message: string,
  createdBy: string,
  relatedId?: string,
): void {
  db.notifications.unshift({
    id: makeId('ntf'),
    type,
    title,
    message,
    relatedId,
    readBy: [],
    createdAt: new Date().toISOString(),
    createdBy,
  });
  if (db.notifications.length > 200) {
    db.notifications = db.notifications.slice(0, 200);
  }
}

function buildBootstrapPayload() {
  return {
    promotions: [...db.promotions].sort((a, b) => {
      const dateCmp = b.promotionDate.localeCompare(a.promotionDate);
      if (dateCmp !== 0) return dateCmp;
      return a.promotionTime.localeCompare(b.promotionTime);
    }),
    payments: [...db.payments].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    videos: [...db.videos].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(sanitizeVideo),
    users: db.users.map(sanitizeUser),
    notifications: db.notifications.slice(0, 100),
    activityLogs: db.activityLogs.slice(0, 150),
    settings: db.settings,
  };
}

function hasPermission(user: StoredUser, perm: keyof MemberPermissions): boolean {
  if (user.role === 'OWNER') return true;
  return Boolean(user.permissions?.[perm]);
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) result[key] = decodeURIComponent(val);
  }
  return result;
}

function setSessionCookie(res: Response, token: string, remember: boolean): void {
  const maxAgeSec = remember ? 60 * 60 * 24 * 30 : 60 * 60 * 12;
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; Secure; SameSite=None; Partitioned`,
  );
}

function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`,
  );
}

function createSession(userId: string, remember: boolean): string {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  const ttlMs = remember ? 1000 * 60 * 60 * 24 * 30 : 1000 * 60 * 60 * 12;
  const rec: SessionRecord = {
    tokenHash: hashToken(token),
    userId,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + ttlMs).toISOString(),
    remember,
  };
  sessions.push(rec);
  persistSessions();
  return token;
}

function revokeUserSessions(userId: string, exceptTokenHash?: string): void {
  sessions = sessions.filter((s) => s.userId !== userId || (exceptTokenHash && s.tokenHash === exceptTokenHash));
  persistSessions();
}

// ---------------------------------------------------------------------------
// Express App & Security Middleware
// ---------------------------------------------------------------------------
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '5mb' }));

// Verify Origin or custom header on state-changing cookie-auth requests
function verifyCsrf(req: AuthedRequest, res: Response): boolean {
  if (req.authMethod !== 'cookie') return true;
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return true;
  const requestedWith = req.get('x-requested-with');
  if (requestedWith === 'hassan-view') return true;
  const origin = req.get('origin');
  const host = req.get('x-forwarded-host') || req.get('host');
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
    } catch {
      return false;
    }
  }
  res.status(403).json({ error: 'Cross-site request blocked.' });
  return false;
}

function resolveUserFromRequest(req: AuthedRequest): StoredUser | null {
  const authHeader = req.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const rawToken = authHeader.slice(7).trim();
    if (rawToken) {
      const th = hashToken(rawToken);
      const sess = sessions.find((s) => s.tokenHash === th && new Date(s.expiresAt).getTime() > Date.now());
      if (sess) {
        const user = db.users.find((u) => u.id === sess.userId && u.active);
        if (user) {
          req.authMethod = 'bearer';
          req.sessionTokenHash = th;
          return user;
        }
      }
    }
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    const th = hashToken(cookieToken);
    const sess = sessions.find((s) => s.tokenHash === th && new Date(s.expiresAt).getTime() > Date.now());
    if (sess) {
      const user = db.users.find((u) => u.id === sess.userId && u.active);
      if (user) {
        req.authMethod = 'cookie';
        req.sessionTokenHash = th;
        return user;
      }
    }
  }
  return null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const user = resolveUserFromRequest(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please log in.' });
    return;
  }
  if (!verifyCsrf(req, res)) return;
  req.currentUser = user;
  next();
}

function requireOwner(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.currentUser || req.currentUser.role !== 'OWNER') {
    res.status(403).json({ error: 'Owner permissions required for this action.' });
    return;
  }
  next();
}

// ---------------------------------------------------------------------------
// Multer Upload Configuration (Allowlisted MIME & Extensions, UUID filenames)
// ---------------------------------------------------------------------------
const VIDEO_EXT_MAP: Record<string, string> = {
  'video/mp4': '.mp4',
  'video/quicktime': '.mov',
  'video/webm': '.webm',
  'video/x-m4v': '.m4v',
  'video/mpeg': '.mp4',
  'video/3gpp': '.3gp',
};

const IMAGE_EXT_MAP: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const videoUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, VIDEO_DIR),
    filename: (_req, file, cb) => {
      const extFromMime = VIDEO_EXT_MAP[file.mimetype];
      const origExt = path.extname(file.originalname || '').toLowerCase();
      const safeExt = extFromMime || (['.mp4', '.mov', '.webm', '.m4v', '.3gp'].includes(origExt) ? origExt : '.mp4');
      cb(null, `${crypto.randomUUID()}${safeExt}`);
    },
  }),
  limits: { fileSize: 150 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const origExt = path.extname(file.originalname || '').toLowerCase();
    const validMime = Boolean(VIDEO_EXT_MAP[file.mimetype]);
    const validExt = ['.mp4', '.mov', '.webm', '.m4v', '.3gp'].includes(origExt);
    if (validMime || (file.mimetype === 'application/octet-stream' && validExt)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported video format. Please upload MP4, MOV, M4V, WebM, or 3GP video.'));
    }
  },
});

const imageUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, IMAGE_DIR),
    filename: (_req, file, cb) => {
      const ext = IMAGE_EXT_MAP[file.mimetype] || '.jpg';
      cb(null, `${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (IMAGE_EXT_MAP[file.mimetype]) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported image format. Please upload JPG, PNG, or WebP.'));
    }
  },
});

// ---------------------------------------------------------------------------
// Zod Validation Schemas
// ---------------------------------------------------------------------------
const setupSchema = z.object({
  ownerName: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().email().max(120),
  password: z.string().min(6).max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(120),
  password: z.string().min(1).max(128),
  remember: z.boolean().optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(6).max(128),
});

const permissionsSchema = z.object({
  canCreatePromotions: z.boolean(),
  canEditPromotions: z.boolean(),
  canDeletePromotions: z.boolean(),
  canManagePayments: z.boolean(),
  canDeletePayments: z.boolean(),
  canUploadVideos: z.boolean(),
  canReviewVideos: z.boolean(),
  canViewReports: z.boolean(),
  canExportReports: z.boolean(),
});

const promotionCreateSchema = z.object({
  shopName: z.string().trim().min(1).max(120),
  promotionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  promotionTime: z.string().regex(/^\d{2}:\d{2}$/),
  duration: z.string().trim().min(1).max(50).default('60 mins'),
  promotionAmount: z.number().finite().min(0).max(100000000),
  amountReceived: z.number().finite().min(0).max(100000000).default(0),
  paymentMethod: z.string().trim().max(40).optional(),
  promotionStatus: z.enum(['Scheduled', 'In Progress', 'Completed', 'Cancelled', 'Rescheduled']).default('Scheduled'),
  assignedMemberId: z.string().trim().min(1).max(128),
  notes: z.string().trim().max(1000).default(''),
  confirmDuplicate: z.boolean().optional(),
});

const promotionUpdateSchema = z.object({
  shopName: z.string().trim().min(1).max(120).optional(),
  promotionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  promotionTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  duration: z.string().trim().min(1).max(50).optional(),
  promotionAmount: z.number().finite().min(0).max(100000000).optional(),
  promotionStatus: z.enum(['Scheduled', 'In Progress', 'Completed', 'Cancelled', 'Rescheduled']).optional(),
  videoStatus: z.enum(['Not Uploaded', 'Uploaded', 'Pending Review', 'Approved', 'Rejected']).optional(),
  assignedMemberId: z.string().trim().min(1).max(128).optional(),
  notes: z.string().trim().max(1000).optional(),
});

const paymentCreateSchema = z.object({
  promotionId: z.string().trim().min(1).max(128),
  amount: z.number().finite().positive().max(100000000),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  paymentTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  method: z.string().trim().min(1).max(40).default('UPI / Cash'),
  note: z.string().trim().max(500).default(''),
});

const paymentUpdateSchema = z.object({
  amount: z.number().finite().positive().max(100000000).optional(),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  paymentTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  method: z.string().trim().min(1).max(40).optional(),
  note: z.string().trim().max(500).optional(),
});

// ---------------------------------------------------------------------------
// Auth Routes
// ---------------------------------------------------------------------------
app.get('/api/auth/status', (req: AuthedRequest, res: Response) => {
  const hasOwner = db.users.some((u) => u.role === 'OWNER');
  const user = resolveUserFromRequest(req);
  res.json({
    needsSetup: !hasOwner,
    ownerEmail: DEFAULT_OWNER_EMAIL,
    businessName: db.settings.businessName,
    ownerName: db.settings.ownerName,
    logoUrl: db.settings.logoUrl,
    themePreference: db.settings.themePreference,
    authenticated: Boolean(user),
    user: user ? sanitizeUser(user) : null,
  });
});

app.post('/api/auth/setup', (req: Request, res: Response) => {
  const hasOwner = db.users.some((u) => u.role === 'OWNER');
  if (hasOwner) {
    res.status(409).json({ error: 'Owner account is already initialized. Please sign in.' });
    return;
  }
  const parsed = setupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid email address and a password of at least 6 characters.' });
    return;
  }
  const { email, password, ownerName } = parsed.data;
  const cleanEmail = email.toLowerCase();
  const now = new Date().toISOString();
  const owner: StoredUser = {
    id: makeId('usr'),
    name: ownerName || 'DHARANI H G',
    email: cleanEmail,
    emailLower: cleanEmail,
    passwordHash: hashPassword(password),
    role: 'OWNER',
    contactNumber: '',
    active: true,
    permissions: OWNER_PERMISSIONS,
    avatarUrl: '',
    createdAt: now,
    updatedAt: now,
    createdBy: 'system',
    lastLoginAt: now,
  };
  db.users.push(owner);
  db.settings.ownerName = owner.name;
  db.settings.updatedAt = now;
  db.settings.updatedBy = owner.id;
  logActivity(owner, 'owner_setup', 'auth', `Owner account (${owner.email}) initialized`, owner.id);
  persistDb();

  const token = createSession(owner.id, true);
  setSessionCookie(res, token, true);
  res.status(201).json({ token, user: sanitizeUser(owner) });
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid email address and password.' });
    return;
  }
  const { email, password, remember = true } = parsed.data;
  const user = db.users.find((u) => u.emailLower === email.toLowerCase());
  if (!user || !verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (!user.active) {
    res.status(403).json({ error: 'This account has been deactivated. Contact the owner (DHARANI H G).' });
    return;
  }
  user.lastLoginAt = new Date().toISOString();
  user.updatedAt = user.lastLoginAt;
  logActivity(user, 'login', 'auth', `${user.name} signed in`, user.id);
  persistDb();

  const token = createSession(user.id, Boolean(remember));
  setSessionCookie(res, token, Boolean(remember));
  res.json({ token, user: sanitizeUser(user) });
});

app.post('/api/auth/logout', (req: AuthedRequest, res: Response) => {
  const user = resolveUserFromRequest(req);
  if (req.sessionTokenHash) {
    sessions = sessions.filter((s) => s.tokenHash !== req.sessionTokenHash);
    persistSessions();
  }
  if (user) {
    logActivity(user, 'logout', 'auth', `${user.name} signed out`, user.id);
    persistDb();
  }
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.post('/api/auth/change-password', requireAuth, (req: AuthedRequest, res: Response) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'New password must be at least 6 characters.' });
    return;
  }
  const user = req.currentUser!;
  if (!verifyPassword(parsed.data.currentPassword, user.passwordHash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }
  user.passwordHash = hashPassword(parsed.data.newPassword);
  user.updatedAt = new Date().toISOString();
  revokeUserSessions(user.id, req.sessionTokenHash);
  logActivity(user, 'change_password', 'auth', `${user.name} updated their password`, user.id);
  persistDb();
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Bootstrap & Live SSE Sync
// ---------------------------------------------------------------------------
app.get('/api/bootstrap', requireAuth, (_req: AuthedRequest, res: Response) => {
  res.json(buildBootstrapPayload());
});

app.get('/api/events', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

  const client: SseClient = { id: makeId('sse'), userId: user.id, res };
  sseClients.push(client);

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    const idx = sseClients.findIndex((c) => c.id === client.id);
    if (idx !== -1) sseClients.splice(idx, 1);
  });
});

// ---------------------------------------------------------------------------
// Promotions CRUD
// ---------------------------------------------------------------------------
app.get('/api/promotions', requireAuth, (_req: AuthedRequest, res: Response) => {
  res.json({ promotions: buildBootstrapPayload().promotions });
});

app.post('/api/promotions', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  if (!hasPermission(user, 'canCreatePromotions')) {
    res.status(403).json({ error: 'You do not have permission to create promotions.' });
    return;
  }
  const parsed = promotionCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please check all required promotion fields and amounts.' });
    return;
  }
  const data = parsed.data;
  if (data.amountReceived > data.promotionAmount) {
    res.status(400).json({ error: 'Amount received cannot exceed total promotion amount.' });
    return;
  }

  // Duplicate check on same shop name + date
  if (db.settings.duplicateWarningEnabled && !data.confirmDuplicate) {
    const duplicate = db.promotions.find(
      (p) =>
        p.shopName.trim().toLowerCase() === data.shopName.trim().toLowerCase() &&
        p.promotionDate === data.promotionDate &&
        p.promotionStatus !== 'Cancelled',
    );
    if (duplicate) {
      res.status(409).json({
        duplicate: true,
        error: `A promotion for "${duplicate.shopName}" is already scheduled on ${duplicate.promotionDate} at ${duplicate.promotionTime}.`,
        existingId: duplicate.id,
      });
      return;
    }
  }

  const assigned = db.users.find((u) => u.id === data.assignedMemberId) || user;
  const now = new Date().toISOString();
  const promoId = makeId('prm');
  const promo: Promotion = {
    id: promoId,
    shopName: data.shopName,
    promotionDate: data.promotionDate,
    promotionTime: data.promotionTime,
    duration: data.duration || db.settings.defaultDuration,
    promotionAmount: Math.round(data.promotionAmount * 100) / 100,
    amountReceived: 0,
    amountPending: Math.round(data.promotionAmount * 100) / 100,
    paymentStatus: 'Pending',
    promotionStatus: data.promotionStatus,
    videoStatus: 'Not Uploaded',
    assignedMemberId: assigned.id,
    assignedMemberName: assigned.name,
    notes: data.notes,
    createdAt: now,
    updatedAt: now,
    createdBy: user.id,
    createdByName: user.name,
    updatedBy: user.id,
    updatedByName: user.name,
  };
  db.promotions.push(promo);

  if (data.amountReceived > 0) {
    const tx: PaymentTransaction = {
      id: makeId('pay'),
      promotionId: promoId,
      shopName: promo.shopName,
      amount: Math.round(data.amountReceived * 100) / 100,
      paymentDate: todayDateStr(),
      paymentTime: nowTimeStr(),
      method: data.paymentMethod || 'Initial Payment',
      note: 'Recorded while creating promotion',
      recordedBy: user.id,
      recordedByName: user.name,
      createdAt: now,
      updatedAt: now,
    };
    db.payments.push(tx);
  }
  recalculatePromotionPayments(promoId);

  const today = todayDateStr();
  pushNotification(
    promo.promotionDate === today ? 'today' : 'upcoming',
    promo.promotionDate === today ? 'Today Promotion Added' : 'Upcoming Promotion Scheduled',
    `${promo.shopName} scheduled for ${promo.promotionDate} at ${promo.promotionTime} (Assigned: ${assigned.name}).`,
    user.id,
    promo.id,
  );
  if (promo.amountPending > 0) {
    pushNotification(
      'payment_pending',
      'Pending Balance Recorded',
      `${promo.shopName} has ${db.settings.currencySymbol}${promo.amountPending.toLocaleString('en-IN')} pending.`,
      user.id,
      promo.id,
    );
  }
  logActivity(
    user,
    'create_promotion',
    'promotion',
    `Created promotion for ${promo.shopName} on ${promo.promotionDate} (${db.settings.currencySymbol}${promo.promotionAmount.toLocaleString('en-IN')})`,
    promo.id,
  );
  persistDb();
  broadcastUpdate('promotion_created');
  res.status(201).json({ promotion: promo });
});

app.patch('/api/promotions/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  if (!hasPermission(user, 'canEditPromotions')) {
    res.status(403).json({ error: 'You do not have permission to edit promotions.' });
    return;
  }
  const promo = db.promotions.find((p) => p.id === req.params.id);
  if (!promo) {
    res.status(404).json({ error: 'Promotion not found.' });
    return;
  }
  const parsed = promotionUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid promotion update fields.' });
    return;
  }
  const data = parsed.data;
  const dateOrTimeChanged =
    (data.promotionDate && data.promotionDate !== promo.promotionDate) ||
    (data.promotionTime && data.promotionTime !== promo.promotionTime);

  if (data.shopName !== undefined) {
    promo.shopName = data.shopName;
    for (const tx of db.payments) {
      if (tx.promotionId === promo.id) tx.shopName = data.shopName;
    }
    for (const v of db.videos) {
      if (v.promotionId === promo.id) v.shopName = data.shopName;
    }
  }
  if (data.promotionDate !== undefined) {
    promo.promotionDate = data.promotionDate;
    for (const v of db.videos) {
      if (v.promotionId === promo.id) v.promotionDate = data.promotionDate;
    }
  }
  if (data.promotionTime !== undefined) promo.promotionTime = data.promotionTime;
  if (data.duration !== undefined) promo.duration = data.duration;
  if (data.promotionAmount !== undefined) {
    if (data.promotionAmount < promo.amountReceived) {
      res.status(400).json({ error: `Total amount cannot be less than already received (${db.settings.currencySymbol}${promo.amountReceived}).` });
      return;
    }
    promo.promotionAmount = Math.round(data.promotionAmount * 100) / 100;
  }
  if (data.promotionStatus !== undefined) promo.promotionStatus = data.promotionStatus;
  if (data.videoStatus !== undefined && data.videoStatus !== promo.videoStatus) {
    promo.videoStatus = data.videoStatus;
    if (data.videoStatus === 'Uploaded' || data.videoStatus === 'Approved') {
      pushNotification(
        'team_activity',
        'Video Marked Uploaded',
        `${user.name} marked the video for ${promo.shopName} as uploaded.`,
        user.id,
        promo.id,
      );
    }
  }
  if (data.assignedMemberId !== undefined) {
    const member = db.users.find((u) => u.id === data.assignedMemberId);
    if (member) {
      promo.assignedMemberId = member.id;
      promo.assignedMemberName = member.name;
    }
  }
  if (data.notes !== undefined) promo.notes = data.notes;
  promo.updatedBy = user.id;
  promo.updatedByName = user.name;
  recalculatePromotionPayments(promo.id);

  if (dateOrTimeChanged) {
    if (!data.promotionStatus && promo.promotionStatus === 'Scheduled') {
      promo.promotionStatus = 'Rescheduled';
    }
    pushNotification(
      'rescheduled',
      'Promotion Rescheduled',
      `${promo.shopName} moved to ${promo.promotionDate} at ${promo.promotionTime} by ${user.name}.`,
      user.id,
      promo.id,
    );
  }
  logActivity(user, 'update_promotion', 'promotion', `Updated promotion for ${promo.shopName}`, promo.id);
  persistDb();
  broadcastUpdate('promotion_updated');
  res.json({ promotion: promo });
});

app.delete('/api/promotions/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  if (!hasPermission(user, 'canDeletePromotions')) {
    res.status(403).json({ error: 'You do not have permission to delete promotions.' });
    return;
  }
  const idx = db.promotions.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Promotion not found.' });
    return;
  }
  const [removed] = db.promotions.splice(idx, 1);
  // Remove linked video files safely and records
  const linkedVideos = db.videos.filter((v) => v.promotionId === removed.id);
  for (const v of linkedVideos) {
    const fullPath = safeResolveInside(VIDEO_DIR, v.storedFileName);
    if (fullPath && fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  }
  db.videos = db.videos.filter((v) => v.promotionId !== removed.id);
  db.payments = db.payments.filter((tx) => tx.promotionId !== removed.id);

  logActivity(user, 'delete_promotion', 'promotion', `Deleted promotion for ${removed.shopName} and linked records`, removed.id);
  persistDb();
  broadcastUpdate('promotion_deleted');
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Payments CRUD (Never overwrites prior transactions)
// ---------------------------------------------------------------------------
app.get('/api/payments', requireAuth, (_req: AuthedRequest, res: Response) => {
  res.json({ payments: buildBootstrapPayload().payments });
});

app.post('/api/payments', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  if (!hasPermission(user, 'canManagePayments')) {
    res.status(403).json({ error: 'You do not have permission to record payments.' });
    return;
  }
  const parsed = paymentCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid promotion and positive payment amount.' });
    return;
  }
  const data = parsed.data;
  const promo = db.promotions.find((p) => p.id === data.promotionId);
  if (!promo) {
    res.status(404).json({ error: 'Linked promotion not found.' });
    return;
  }
  if (promo.amountReceived + data.amount > promo.promotionAmount + 0.001) {
    res.status(400).json({
      error: `Payment exceeds pending balance (${db.settings.currencySymbol}${promo.amountPending.toLocaleString('en-IN')}).`,
    });
    return;
  }

  const now = new Date().toISOString();
  const tx: PaymentTransaction = {
    id: makeId('pay'),
    promotionId: promo.id,
    shopName: promo.shopName,
    amount: Math.round(data.amount * 100) / 100,
    paymentDate: data.paymentDate || todayDateStr(),
    paymentTime: data.paymentTime || nowTimeStr(),
    method: data.method,
    note: data.note,
    recordedBy: user.id,
    recordedByName: user.name,
    createdAt: now,
    updatedAt: now,
  };
  db.payments.push(tx);
  const updatedPromo = recalculatePromotionPayments(promo.id)!;

  pushNotification(
    updatedPromo.paymentStatus === 'Received' ? 'team_activity' : 'payment_pending',
    updatedPromo.paymentStatus === 'Received' ? 'Payment Completed' : 'Partial Payment Received',
    `${db.settings.currencySymbol}${tx.amount.toLocaleString('en-IN')} recorded for ${promo.shopName} by ${user.name}. Pending: ${db.settings.currencySymbol}${updatedPromo.amountPending.toLocaleString('en-IN')}.`,
    user.id,
    promo.id,
  );
  logActivity(
    user,
    'add_payment',
    'payment',
    `Recorded ${db.settings.currencySymbol}${tx.amount.toLocaleString('en-IN')} payment for ${promo.shopName}`,
    tx.id,
  );
  persistDb();
  broadcastUpdate('payment_created');
  res.status(201).json({ payment: tx, promotion: updatedPromo });
});

app.patch('/api/payments/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  if (!hasPermission(user, 'canManagePayments')) {
    res.status(403).json({ error: 'You do not have permission to edit payments.' });
    return;
  }
  const tx = db.payments.find((p) => p.id === req.params.id);
  if (!tx) {
    res.status(404).json({ error: 'Payment transaction not found.' });
    return;
  }
  const promo = db.promotions.find((p) => p.id === tx.promotionId);
  if (!promo) {
    res.status(404).json({ error: 'Linked promotion not found.' });
    return;
  }
  const parsed = paymentUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid payment update data.' });
    return;
  }
  const data = parsed.data;
  if (data.amount !== undefined) {
    const othersSum = db.payments
      .filter((p) => p.promotionId === promo.id && p.id !== tx.id)
      .reduce((acc, p) => acc + p.amount, 0);
    if (othersSum + data.amount > promo.promotionAmount + 0.001) {
      res.status(400).json({ error: 'Updated payment total would exceed promotion amount.' });
      return;
    }
    tx.amount = Math.round(data.amount * 100) / 100;
  }
  if (data.paymentDate !== undefined) tx.paymentDate = data.paymentDate;
  if (data.paymentTime !== undefined) tx.paymentTime = data.paymentTime;
  if (data.method !== undefined) tx.method = data.method;
  if (data.note !== undefined) tx.note = data.note;
  tx.updatedAt = new Date().toISOString();

  const updatedPromo = recalculatePromotionPayments(promo.id)!;
  logActivity(user, 'edit_payment', 'payment', `Updated payment entry for ${promo.shopName} to ${db.settings.currencySymbol}${tx.amount.toLocaleString('en-IN')}`, tx.id);
  persistDb();
  broadcastUpdate('payment_updated');
  res.json({ payment: tx, promotion: updatedPromo });
});

app.delete('/api/payments/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  if (!hasPermission(user, 'canDeletePayments')) {
    res.status(403).json({ error: 'Only authorized users can delete payment entries.' });
    return;
  }
  const idx = db.payments.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Payment transaction not found.' });
    return;
  }
  const [removed] = db.payments.splice(idx, 1);
  const updatedPromo = recalculatePromotionPayments(removed.promotionId);
  logActivity(user, 'delete_payment', 'payment', `Deleted ${db.settings.currencySymbol}${removed.amount.toLocaleString('en-IN')} payment entry for ${removed.shopName}`, removed.id);
  persistDb();
  broadcastUpdate('payment_deleted');
  res.json({ ok: true, promotion: updatedPromo });
});

// ---------------------------------------------------------------------------
// Video Upload, Signed Stream Ticket & Review
// ---------------------------------------------------------------------------
app.post('/api/videos/upload', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  if (!hasPermission(user, 'canUploadVideos')) {
    res.status(403).json({ error: 'You do not have permission to upload videos.' });
    return;
  }
  videoUpload.single('video')(req, res, (err: unknown) => {
    if (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Video upload failed.' });
      return;
    }
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Please select a video file to upload.' });
      return;
    }
    const promotionId = String(req.body.promotionId || '').trim();
    const description = String(req.body.description || '').trim().slice(0, 1000);
    const assignedMemberId = String(req.body.assignedMemberId || user.id).trim();
    const promo = db.promotions.find((p) => p.id === promotionId);
    if (!promo) {
      fs.unlinkSync(file.path);
      res.status(404).json({ error: 'Selected promotion was not found.' });
      return;
    }
    const assigned = db.users.find((u) => u.id === assignedMemberId) || user;
    const now = new Date().toISOString();
    const id = makeId('vid');
    const video: VideoSubmission = {
      id,
      promotionId: promo.id,
      shopName: promo.shopName,
      promotionDate: promo.promotionDate,
      fileName: path.basename(file.originalname || 'promotion-video.mp4').slice(0, 200),
      storedFileName: file.filename,
      mimeType: file.mimetype || 'video/mp4',
      fileSize: file.size,
      streamUrl: `/api/videos/${id}/stream`,
      description,
      submissionDate: todayDateStr(),
      assignedMemberId: assigned.id,
      assignedMemberName: assigned.name,
      uploadedBy: user.id,
      uploadedByName: user.name,
      status: 'Pending Review',
      createdAt: now,
      updatedAt: now,
    };
    db.videos.push(video);
    syncPromotionVideoStatus(promo.id);
    pushNotification(
      'video_submitted',
      'New Video Submitted',
      `${user.name} uploaded a promotional video for ${promo.shopName}. Pending review.`,
      user.id,
      video.id,
    );
    logActivity(user, 'upload_video', 'video', `Uploaded video "${video.fileName}" for ${promo.shopName}`, video.id);
    persistDb();
    broadcastUpdate('video_uploaded');
    res.status(201).json({ video: sanitizeVideo(video) });
  });
});

app.post('/api/videos/:id/ticket', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const video = db.videos.find((v) => v.id === req.params.id);
  if (!video) {
    res.status(404).json({ error: 'Video not found.' });
    return;
  }
  const ticket = createMediaTicket(user.id, `/api/videos/${video.id}/stream`);
  res.json({ url: `/api/videos/${video.id}/stream?ticket=${encodeURIComponent(ticket)}` });
});

app.get('/api/videos/:id/stream', (req: AuthedRequest, res: Response) => {
  const video = db.videos.find((v) => v.id === req.params.id);
  if (!video) {
    res.status(404).json({ error: 'Video not found.' });
    return;
  }
  const ticket = typeof req.query.ticket === 'string' ? req.query.ticket : '';
  const ticketUserId = ticket ? verifyMediaTicket(ticket, `/api/videos/${video.id}/stream`) : null;
  const user = ticketUserId ? db.users.find((u) => u.id === ticketUserId && u.active) : resolveUserFromRequest(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required to view video.' });
    return;
  }
  const fullPath = safeResolveInside(VIDEO_DIR, video.storedFileName);
  if (!fullPath || !fs.existsSync(fullPath)) {
    res.status(404).json({ error: 'Video file not found on server.' });
    return;
  }
  const stat = fs.statSync(fullPath);
  const fileSize = stat.size;
  const range = req.headers.range;
  const mimeType = video.mimeType || 'video/mp4';

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    if (Number.isNaN(start) || Number.isNaN(end) || start >= fileSize || end >= fileSize || start > end) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
      return;
    }
    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': mimeType,
    });
    fs.createReadStream(fullPath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': fileSize,
      'Content-Type': mimeType,
      'Accept-Ranges': 'bytes',
    });
    fs.createReadStream(fullPath).pipe(res);
  }
});

app.patch('/api/videos/:id/review', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  if (!hasPermission(user, 'canReviewVideos')) {
    res.status(403).json({ error: 'Only the owner or authorized reviewers can approve or reject videos.' });
    return;
  }
  const video = db.videos.find((v) => v.id === req.params.id);
  if (!video) {
    res.status(404).json({ error: 'Video submission not found.' });
    return;
  }
  const status = req.body.status;
  const feedback = String(req.body.reviewFeedback || '').trim().slice(0, 500);
  if (!['Approved', 'Rejected', 'Pending Review'].includes(status)) {
    res.status(400).json({ error: 'Invalid review status.' });
    return;
  }
  video.status = status;
  video.reviewFeedback = feedback;
  video.reviewedBy = user.id;
  video.reviewedByName = user.name;
  video.reviewedAt = new Date().toISOString();
  video.updatedAt = video.reviewedAt;

  syncPromotionVideoStatus(video.promotionId);

  if (status === 'Approved') {
    pushNotification('video_approved', 'Video Approved', `${user.name} approved the video for ${video.shopName}.`, user.id, video.id);
  } else if (status === 'Rejected') {
    pushNotification(
      'video_rejected',
      'Video Rejected — Re-upload Requested',
      `${user.name} rejected the video for ${video.shopName}.${feedback ? ` Feedback: ${feedback}` : ''}`,
      user.id,
      video.id,
    );
  }
  logActivity(user, 'review_video', 'video', `${status} video for ${video.shopName}${feedback ? ` (${feedback})` : ''}`, video.id);
  persistDb();
  broadcastUpdate('video_reviewed');
  res.json({ video: sanitizeVideo(video) });
});

app.delete('/api/videos/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const idx = db.videos.findIndex((v) => v.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Video not found.' });
    return;
  }
  const video = db.videos[idx];
  if (user.role !== 'OWNER' && video.uploadedBy !== user.id) {
    res.status(403).json({ error: 'You cannot delete another member’s video.' });
    return;
  }
  const fullPath = safeResolveInside(VIDEO_DIR, video.storedFileName);
  if (fullPath && fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
  db.videos.splice(idx, 1);
  syncPromotionVideoStatus(video.promotionId);
  logActivity(user, 'delete_video', 'video', `Deleted video "${video.fileName}" for ${video.shopName}`, video.id);
  persistDb();
  broadcastUpdate('video_deleted');
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Team Member Management (Owner Only)
// ---------------------------------------------------------------------------
app.get('/api/team', requireAuth, (_req: AuthedRequest, res: Response) => {
  res.json({ users: db.users.map(sanitizeUser) });
});

app.post('/api/team', requireAuth, requireOwner, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const currentMembers = db.users.filter((u) => u.role === 'TEAM_MEMBER');
  if (currentMembers.length >= MAX_TEAM_MEMBERS) {
    res.status(400).json({ error: `Team limit reached. Maximum ${MAX_TEAM_MEMBERS} team member accounts are allowed.` });
    return;
  }
  const schema = z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email().max(120),
    password: z.string().min(6).max(128),
    contactNumber: z.string().trim().max(30).optional(),
    active: z.boolean().default(true),
    permissions: permissionsSchema.optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter valid name, email address, and password (6+ chars).' });
    return;
  }
  const data = parsed.data;
  const cleanEmail = data.email.toLowerCase();
  if (db.users.some((u) => u.emailLower === cleanEmail)) {
    res.status(409).json({ error: 'An account with that email already exists.' });
    return;
  }
  const now = new Date().toISOString();
  const member: StoredUser = {
    id: makeId('usr'),
    name: data.name,
    email: cleanEmail,
    emailLower: cleanEmail,
    passwordHash: hashPassword(data.password),
    role: 'TEAM_MEMBER',
    contactNumber: data.contactNumber || '',
    active: data.active,
    permissions: data.permissions || DEFAULT_MEMBER_PERMISSIONS,
    avatarUrl: '',
    createdAt: now,
    updatedAt: now,
    createdBy: user.id,
  };
  db.users.push(member);
  pushNotification('team_activity', 'New Team Member Added', `${member.name} (${member.email}) joined the HASSAN VIEW team.`, user.id, member.id);
  logActivity(user, 'create_member', 'team', `Created team member ${member.name} (${member.email})`, member.id);
  persistDb();
  broadcastUpdate('team_updated');
  res.status(201).json({ user: sanitizeUser(member) });
});

app.patch('/api/team/:id', requireAuth, requireOwner, (req: AuthedRequest, res: Response) => {
  const actor = req.currentUser!;
  const member = db.users.find((u) => u.id === req.params.id);
  if (!member) {
    res.status(404).json({ error: 'Team member not found.' });
    return;
  }
  if (member.role === 'OWNER') {
    res.status(400).json({ error: 'Use Profile settings to update the owner account.' });
    return;
  }
  const schema = z.object({
    name: z.string().trim().min(2).max(100).optional(),
    email: z.string().trim().email().max(120).optional(),
    contactNumber: z.string().trim().max(30).optional(),
    active: z.boolean().optional(),
    permissions: permissionsSchema.optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid team member details.' });
    return;
  }
  const data = parsed.data;
  if (data.email !== undefined) {
    const cleanEmail = data.email.toLowerCase();
    if (db.users.some((u) => u.id !== member.id && u.emailLower === cleanEmail)) {
      res.status(409).json({ error: 'Another account already uses that email.' });
      return;
    }
    member.email = cleanEmail;
    member.emailLower = cleanEmail;
  }
  if (data.name !== undefined) {
    member.name = data.name;
    for (const p of db.promotions) {
      if (p.assignedMemberId === member.id) p.assignedMemberName = data.name;
    }
    for (const v of db.videos) {
      if (v.assignedMemberId === member.id) v.assignedMemberName = data.name;
    }
  }
  if (data.contactNumber !== undefined) member.contactNumber = data.contactNumber;
  if (data.active !== undefined) {
    member.active = data.active;
    if (!data.active) revokeUserSessions(member.id);
  }
  if (data.permissions !== undefined) member.permissions = data.permissions;
  member.updatedAt = new Date().toISOString();

  logActivity(actor, 'update_member', 'team', `Updated team member ${member.name} (${member.active ? 'Active' : 'Inactive'})`, member.id);
  persistDb();
  broadcastUpdate('team_updated');
  res.json({ user: sanitizeUser(member) });
});

app.post('/api/team/:id/reset-password', requireAuth, requireOwner, (req: AuthedRequest, res: Response) => {
  const actor = req.currentUser!;
  const member = db.users.find((u) => u.id === req.params.id);
  if (!member) {
    res.status(404).json({ error: 'Team member not found.' });
    return;
  }
  const newPassword = String(req.body.newPassword || '');
  if (newPassword.length < 6 || newPassword.length > 128) {
    res.status(400).json({ error: 'New password must be at least 6 characters.' });
    return;
  }
  member.passwordHash = hashPassword(newPassword);
  member.updatedAt = new Date().toISOString();
  revokeUserSessions(member.id);
  logActivity(actor, 'reset_password', 'team', `Reset password for ${member.name} (${member.email})`, member.id);
  persistDb();
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Profile, Avatar & Business Logo / Settings
// ---------------------------------------------------------------------------
app.patch('/api/profile', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const schema = z.object({
    name: z.string().trim().min(2).max(100).optional(),
    contactNumber: z.string().trim().max(30).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid profile details.' });
    return;
  }
  if (parsed.data.name !== undefined) {
    user.name = parsed.data.name;
    if (user.role === 'OWNER') {
      db.settings.ownerName = parsed.data.name;
      db.settings.updatedAt = new Date().toISOString();
      db.settings.updatedBy = user.id;
    }
    for (const p of db.promotions) {
      if (p.assignedMemberId === user.id) p.assignedMemberName = parsed.data.name;
    }
  }
  if (parsed.data.contactNumber !== undefined) user.contactNumber = parsed.data.contactNumber;
  user.updatedAt = new Date().toISOString();
  logActivity(user, 'update_profile', 'auth', `${user.name} updated profile details`, user.id);
  persistDb();
  broadcastUpdate('profile_updated');
  res.json({ user: sanitizeUser(user), settings: db.settings });
});

app.post('/api/profile/avatar', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  imageUpload.single('image')(req, res, (err: unknown) => {
    if (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Image upload failed.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Please choose an image file.' });
      return;
    }
    user.avatarUrl = `/api/media/images/${req.file.filename}`;
    user.updatedAt = new Date().toISOString();
    logActivity(user, 'upload_avatar', 'auth', `${user.name} updated profile photo`, user.id);
    persistDb();
    broadcastUpdate('profile_updated');
    res.json({ user: sanitizeUser(user) });
  });
});

app.post('/api/settings/logo', requireAuth, requireOwner, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  imageUpload.single('image')(req, res, (err: unknown) => {
    if (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Logo upload failed.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Please choose a logo image file.' });
      return;
    }
    db.settings.logoUrl = `/api/media/images/${req.file.filename}`;
    db.settings.updatedAt = new Date().toISOString();
    db.settings.updatedBy = user.id;
    logActivity(user, 'update_logo', 'settings', 'Updated HASSAN VIEW business logo', 'business');
    persistDb();
    broadcastUpdate('settings_updated');
    res.json({ settings: db.settings });
  });
});

app.get('/api/media/images/:fileName', (req: Request, res: Response) => {
  const fullPath = safeResolveInside(IMAGE_DIR, req.params.fileName);
  if (!fullPath || !fs.existsSync(fullPath)) {
    res.status(404).end();
    return;
  }
  const ext = path.extname(fullPath).toLowerCase();
  const contentType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  fs.createReadStream(fullPath).pipe(res);
});

app.patch('/api/settings', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const schema = z.object({
    businessName: z.string().trim().min(2).max(100).optional(),
    ownerName: z.string().trim().min(2).max(100).optional(),
    currencySymbol: z.string().trim().min(1).max(6).optional(),
    defaultDuration: z.string().trim().min(1).max(40).optional(),
    themePreference: z.enum(['dark', 'light']).optional(),
    duplicateWarningEnabled: z.boolean().optional(),
    overdueReminderDays: z.number().int().min(0).max(90).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid settings values.' });
    return;
  }
  if (user.role !== 'OWNER') {
    if (parsed.data.themePreference) {
      res.json({ settings: { ...db.settings, themePreference: parsed.data.themePreference } });
      return;
    }
    res.status(403).json({ error: 'Owner permissions required to change business settings.' });
    return;
  }
  db.settings = {
    ...db.settings,
    ...parsed.data,
    id: 'business',
    updatedAt: new Date().toISOString(),
    updatedBy: user.id,
  };
  logActivity(user, 'update_settings', 'settings', 'Updated HASSAN VIEW business settings', 'business');
  persistDb();
  broadcastUpdate('settings_updated');
  res.json({ settings: db.settings });
});

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------
app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  for (const n of db.notifications) {
    if (!n.readBy.includes(user.id)) n.readBy.push(user.id);
  }
  persistDb();
  broadcastUpdate('notifications_read');
  res.json({ ok: true });
});

app.post('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const n = db.notifications.find((item) => item.id === req.params.id);
  if (n && !n.readBy.includes(user.id)) {
    n.readBy.push(user.id);
    persistDb();
    broadcastUpdate('notifications_read');
  }
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Data Backup & Recovery (Owner Only)
// ---------------------------------------------------------------------------
app.get('/api/backup/export', requireAuth, requireOwner, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const backup = {
    exportedAt: new Date().toISOString(),
    exportedBy: user.name,
    version: 1,
    data: {
      promotions: db.promotions,
      payments: db.payments,
      videos: db.videos.map(sanitizeVideo),
      notifications: db.notifications,
      activityLogs: db.activityLogs,
      settings: db.settings,
    },
  };
  logActivity(user, 'export_backup', 'backup', 'Downloaded workspace data backup', 'backup');
  persistDb();
  res.setHeader('Content-Disposition', `attachment; filename="hassan-view-backup-${todayDateStr()}.json"`);
  res.json(backup);
});

app.post('/api/backup/restore', requireAuth, requireOwner, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const payload = req.body?.data;
  if (!payload || typeof payload !== 'object') {
    res.status(400).json({ error: 'Invalid backup file structure.' });
    return;
  }
  if (Array.isArray(payload.promotions)) db.promotions = payload.promotions;
  if (Array.isArray(payload.payments)) db.payments = payload.payments;
  if (Array.isArray(payload.notifications)) db.notifications = payload.notifications;
  if (Array.isArray(payload.activityLogs)) db.activityLogs = payload.activityLogs;
  if (payload.settings && typeof payload.settings === 'object') {
    db.settings = { ...db.settings, ...payload.settings, id: 'business', updatedAt: new Date().toISOString(), updatedBy: user.id };
  }
  for (const p of db.promotions) {
    recalculatePromotionPayments(p.id);
    syncPromotionVideoStatus(p.id);
  }
  logActivity(user, 'restore_backup', 'backup', `Restored backup (${db.promotions.length} promotions, ${db.payments.length} payments)`, 'backup');
  persistDb();
  broadcastUpdate('backup_restored');
  res.json({ ok: true, data: buildBootstrapPayload() });
});

// ---------------------------------------------------------------------------
// Frontend Serving (Vite Dev Middleware or Static Production Build)
// ---------------------------------------------------------------------------
async function startServer(): Promise<void> {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API endpoint not found.' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HASSAN VIEW server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
