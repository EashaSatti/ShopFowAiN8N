import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { getEnvValue, sendError, sendOk } from './shared.ts';

const TOKEN_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

interface SessionEntry {
  createdAt: number;
  expiresAt: number;
}

const sessions = new Map<string, SessionEntry>();

function pruneExpiredSessions(): void {
  const now = Date.now();
  for (const [token, entry] of sessions.entries()) {
    if (entry.expiresAt <= now) {
      sessions.delete(token);
    }
  }
}

function timingSafePasswordEqual(input: string, expected: string): boolean {
  const inputHash = crypto.createHash('sha256').update(input, 'utf8').digest();
  const expectedHash = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(inputHash, expectedHash);
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (typeof header !== 'string') return null;
  const parts = header.split(' ');
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') return null;
  const token = parts[1].trim();
  return token.length > 0 ? token : null;
}

export function isValidSessionToken(token: string | null): boolean {
  if (!token) return false;
  pruneExpiredSessions();
  const entry = sessions.get(token);
  if (!entry) return false;
  if (entry.expiresAt <= Date.now()) {
    sessions.delete(token);
    return false;
  }
  return true;
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const configuredPassword = getEnvValue('ADMIN_PASSWORD');
  if (!configuredPassword) {
    sendError(
      res,
      503,
      'CONFIG_MISSING',
      'ADMIN_PASSWORD is not configured. Add it in the AI Studio Secrets panel and restart the preview.',
    );
    return;
  }
  const token = extractBearerToken(req);
  if (!isValidSessionToken(token)) {
    sendError(res, 401, 'UNAUTHORIZED', 'Admin sign-in is required to access Knowledge & Tools.');
    return;
  }
  next();
}

const loginSchema = z.object({
  password: z.string().min(1, 'Password is required').max(256),
});

const loginLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    sendError(
      res,
      429,
      'RATE_LIMITED',
      'Too many login attempts. Please wait a minute and try again.',
    );
  },
});

export const authRouter = Router();

authRouter.post('/login', loginLimiter, (req: Request, res: Response) => {
  const expected = getEnvValue('ADMIN_PASSWORD');
  if (!expected) {
    sendError(
      res,
      503,
      'CONFIG_MISSING',
      'ADMIN_PASSWORD is not configured. Add it in the AI Studio Secrets panel and restart the preview.',
    );
    return;
  }

  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'INVALID_INPUT', 'Please enter the admin password.');
    return;
  }

  if (!timingSafePasswordEqual(parsed.data.password, expected)) {
    sendError(res, 401, 'INVALID_CREDENTIALS', 'Incorrect password. Please try again.');
    return;
  }

  pruneExpiredSessions();
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  const expiresAt = now + TOKEN_TTL_MS;
  sessions.set(token, { createdAt: now, expiresAt });

  sendOk(res, {
    token,
    expiresAt: new Date(expiresAt).toISOString(),
    ttlSeconds: Math.round(TOKEN_TTL_MS / 1000),
  });
});

authRouter.post('/logout', (req: Request, res: Response) => {
  const token = extractBearerToken(req);
  if (token) {
    sessions.delete(token);
  }
  sendOk(res, { loggedOut: true });
});

authRouter.get('/session', (req: Request, res: Response) => {
  const configured = Boolean(getEnvValue('ADMIN_PASSWORD'));
  const token = extractBearerToken(req);
  const authenticated = configured && isValidSessionToken(token);
  sendOk(res, { configured, authenticated });
});
