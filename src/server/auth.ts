import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };
import type { UserRole } from '../types/tracenest';

if (!getApps().length && firebaseConfig.projectId && firebaseConfig.projectId !== 'remixed-project-id') {
  initializeApp({
    projectId: firebaseConfig.projectId,
  });
}

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
if (!process.env.SESSION_SECRET && process.env.NODE_ENV === 'production') {
  console.warn('SESSION_SECRET is not set; using ephemeral in-memory signing key (sessions reset on restart).');
}
const BOOTSTRAP_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'bansalshubham182@gmail.com').toLowerCase();

const MAX_REVOKED_TOKENS = 10_000;
const revokedTokens = new Map<string, number>();

function pruneRevokedTokens(nowSec = Math.floor(Date.now() / 1000)): void {
  for (const [jti, exp] of revokedTokens.entries()) {
    if (exp <= nowSec) {
      revokedTokens.delete(jti);
    }
  }
  while (revokedTokens.size > MAX_REVOKED_TOKENS) {
    const oldestKey = revokedTokens.keys().next().value;
    if (!oldestKey) break;
    revokedTokens.delete(oldestKey);
  }
}

export interface AuthenticatedActor {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  authMode: 'firebase' | 'api' | 'demo';
  emailVerified: boolean;
  tokenId?: string;
}

export interface AuthenticatedRequest extends Request {
  actor?: AuthenticatedActor;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, originalHex] = storedHash.split(':');
  if (!salt || !originalHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

interface SignedTokenPayload {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  authMode: 'api' | 'demo';
  jti: string;
  exp: number;
}

export function issueSessionToken(
  payload: Omit<SignedTokenPayload, 'jti' | 'exp'>,
  ttlSeconds = 60 * 60 * 8,
): string {
  const fullPayload: SignedTokenPayload = {
    ...payload,
    jti: crypto.randomUUID(),
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `tn.${encoded}.${signature}`;
}

export function verifySessionToken(token: string): SignedTokenPayload | null {
  if (!token.startsWith('tn.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, signature] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Partial<SignedTokenPayload>;
    if (
      !parsed ||
      typeof parsed.uid !== 'string' ||
      !parsed.uid ||
      typeof parsed.email !== 'string' ||
      typeof parsed.jti !== 'string' ||
      !parsed.jti ||
      typeof parsed.exp !== 'number' ||
      !Number.isFinite(parsed.exp)
    ) {
      return null;
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (parsed.exp < nowSec) return null;
    if (revokedTokens.size > 500) {
      pruneRevokedTokens(nowSec);
    }
    if (revokedTokens.has(parsed.jti)) return null;
    return parsed as SignedTokenPayload;
  } catch {
    return null;
  }
}

export function revokeSessionToken(token: string): void {
  const parsed = verifySessionToken(token);
  if (parsed?.jti) {
    pruneRevokedTokens();
    revokedTokens.set(parsed.jti, parsed.exp);
  }
}

export const SESSION_COOKIE_NAME = 'tracenest_session';

export function readCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const sameSite = isHttps ? 'None; Secure; Partitioned' : 'Lax';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=${60 * 60 * 8}; SameSite=${sameSite}`,
  );
}

export function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const sameSite = isHttps ? 'None; Secure; Partitioned' : 'Lax';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; HttpOnly; Path=/; Max-Age=0; SameSite=${sameSite}`,
  );
}

export function resolveBootstrapRole(email: string, storedRole?: UserRole): UserRole {
  if (email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL) return 'admin';
  return storedRole ?? 'consumer';
}

export async function parseActorFromToken(
  token: string,
  lookupRoleByUid: (uid: string) => UserRole | undefined,
): Promise<AuthenticatedActor | null> {
  if (!token) return null;

  if (token.startsWith('tn.')) {
    const parsed = verifySessionToken(token);
    if (!parsed) return null;
    const role =
      parsed.authMode === 'demo'
        ? parsed.role
        : (lookupRoleByUid(parsed.uid) ?? parsed.role);
    return {
      uid: parsed.uid,
      email: parsed.email,
      displayName: parsed.displayName,
      role,
      authMode: parsed.authMode,
      emailVerified: true,
      tokenId: parsed.jti,
    };
  }

  try {
    const adminAuth = getAuth();
    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email || '';
    const emailVerified = Boolean(decoded.email_verified);
    const storedRole = lookupRoleByUid(decoded.uid);
    const role = emailVerified ? resolveBootstrapRole(email, storedRole) : storedRole ?? 'consumer';
    return {
      uid: decoded.uid,
      email,
      displayName: decoded.name || email.split('@')[0] || 'User',
      role,
      authMode: 'firebase',
      emailVerified,
    };
  } catch {
    return null;
  }
}

export async function parseActorFromRequest(
  req: Request,
  lookupRoleByUid: (uid: string) => UserRole | undefined,
): Promise<AuthenticatedActor | null> {
  const authHeader = req.headers.authorization;
  let token = '';
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice('Bearer '.length).trim();
  } else {
    token = readCookieValue(req.headers.cookie, SESSION_COOKIE_NAME) || '';
  }
  return parseActorFromToken(token, lookupRoleByUid);
}

export function createRequireAuth(lookupRoleByUid: (uid: string) => UserRole | undefined) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const actor = await parseActorFromRequest(req, lookupRoleByUid);
    if (!actor) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }
    req.actor = actor;
    next();
  };
}

export function createOptionalAuth(lookupRoleByUid: (uid: string) => UserRole | undefined) {
  return async (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    const actor = await parseActorFromRequest(req, lookupRoleByUid);
    if (actor) {
      req.actor = actor;
    }
    next();
  };
}

export function requireRole(allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.actor) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.actor.role)) {
      return res.status(403).json({ error: 'Forbidden: Insufficient permissions for this action.' });
    }
    next();
  };
}
