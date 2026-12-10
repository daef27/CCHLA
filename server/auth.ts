import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';

const TOKEN_SECRET = process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

interface AdminConfigRow {
  id: number;
  username: string;
  password_hash: string;
  salt: string;
}

export function getEnvPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

export function getEnvUsername(): string {
  return (process.env.ADMIN_USERNAME || '').trim().toLowerCase() || 'admin';
}

export function getSavedAdminConfig(): AdminConfigRow | undefined {
  return db.prepare('SELECT id, username, password_hash, salt FROM admin_config WHERE id = 1').get() as
    | AdminConfigRow
    | undefined;
}

export function isAdminConfigured(): { configured: boolean; envManaged: boolean } {
  const envPasscode = getEnvPasscode();
  if (envPasscode.length > 0) {
    return { configured: true, envManaged: true };
  }
  const saved = getSavedAdminConfig();
  return { configured: Boolean(saved), envManaged: false };
}

export function hashPassword(password: string, saltHex?: string): { hash: string; salt: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyAdminCredentials(username: string, password: string): boolean {
  const normalizedUsername = username.trim().toLowerCase();
  const envPasscode = getEnvPasscode();
  if (envPasscode.length > 0) {
    if (normalizedUsername !== getEnvUsername()) return false;
    const a = Buffer.from(password, 'utf8');
    const b = Buffer.from(envPasscode, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  const saved = getSavedAdminConfig();
  if (!saved || normalizedUsername !== saved.username) return false;

  const candidate = crypto.scryptSync(password, saved.salt, 64);
  const stored = Buffer.from(saved.password_hash, 'hex');
  if (candidate.length !== stored.length) return false;
  return crypto.timingSafeEqual(candidate, stored);
}

export function issueAdminToken(): string {
  const payload = Buffer.from(
    JSON.stringify({ role: 'admin', exp: Date.now() + TOKEN_TTL_MS, nonce: crypto.randomBytes(8).toString('hex') }),
    'utf8',
  ).toString('base64url');
  const signature = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

export function verifyAdminToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, signature] = parts;
  if (!payload || !signature) return false;

  const expectedSig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(signature, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return false;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    if (parsed.role !== 'admin' || typeof parsed.exp !== 'number') return false;
    return parsed.exp > Date.now();
  } catch {
    return false;
  }
}

export function extractBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice('Bearer '.length).trim();
}

export function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!verifyAdminToken(token)) {
    res.status(401).json({ error: 'Acesso administrativo não autorizado. Faça login para continuar.' });
    return;
  }
  next();
}
