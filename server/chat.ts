import type { Request, Response } from 'express';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import {
  AppError,
  classifyHttpStatus,
  fetchWithTimeout,
  getValidatedUrl,
  sendError,
  sendOk,
} from './shared.ts';

const CHAT_TIMEOUT_MS = 200_000;

const chatSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty.')
    .max(1000, 'Message must be 1,000 characters or fewer.'),
  sessionId: z
    .string()
    .trim()
    .min(1, 'Session ID is required.')
    .max(128, 'Session ID is too long.')
    .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid session ID format.'),
});

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    sendError(
      res,
      429,
      'RATE_LIMITED',
      'Too many chat messages sent. Please wait a minute before sending another.',
    );
  },
});

function extractReply(payload: unknown): string | null {
  if (typeof payload === 'string' && payload.trim().length > 0) {
    return payload;
  }
  if (Array.isArray(payload) && payload.length > 0) {
    return extractReply(payload[0]);
  }
  if (payload && typeof payload === 'object') {
    const rec = payload as Record<string, unknown>;
    if (typeof rec.output === 'string' && rec.output.trim().length > 0) {
      return rec.output;
    }
    if (typeof rec.text === 'string' && rec.text.trim().length > 0) {
      return rec.text;
    }
    if (typeof rec.message === 'string' && rec.message.trim().length > 0) {
      return rec.message;
    }
  }
  return null;
}

export const chatRouter = Router();

chatRouter.post('/', chatLimiter, async (req: Request, res: Response) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0]?.message ?? 'Invalid chat request.';
    sendError(res, 400, 'INVALID_INPUT', issue);
    return;
  }

  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  });

  try {
    const webhookUrl = getValidatedUrl('N8N_CHAT_WEBHOOK_URL');
    const startedAt = Date.now();

    const response = await fetchWithTimeout(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'sendMessage',
        sessionId: parsed.data.sessionId,
        chatInput: parsed.data.message,
      }),
      timeoutMs: CHAT_TIMEOUT_MS,
      retryOnNetworkError: true,
      externalSignal: abortController.signal,
      label: 'Chat webhook',
    });

    if (!response.ok) {
      throw classifyHttpStatus(response.status, 'Chat webhook');
    }

    const rawBody = await response.text();
    let jsonPayload: unknown;
    try {
      jsonPayload = JSON.parse(rawBody);
    } catch {
      throw new AppError(
        502,
        'INVALID_JSON',
        'Chat webhook returned invalid JSON. Verify the n8n workflow responds with JSON containing an "output" field.',
      );
    }

    const reply = extractReply(jsonPayload);
    if (!reply) {
      throw new AppError(
        502,
        'INVALID_RESPONSE',
        'Chat webhook responded without an "output", "text", or "message" field.',
      );
    }

    const durationMs = Date.now() - startedAt;
    console.log(`[chat] reply received in ${durationMs}ms (length=${reply.length})`);
    sendOk(res, { reply, durationMs });
  } catch (err) {
    if (res.writableEnded) return;
    if (err instanceof AppError) {
      sendError(res, err.status, err.code, err.message);
      return;
    }
    sendError(
      res,
      502,
      'CHAT_ERROR',
      'Unable to reach the ShopFlow AI assistant right now. Please retry.',
    );
  }
});
