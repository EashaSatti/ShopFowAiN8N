import type { Response } from 'express';

export interface ApiErrorBody {
  code: string;
  message: string;
}

export type ApiResponse<T> =
  | { ok: true; data: T }
  | { ok: false; error: ApiErrorBody };

export function sendOk<T>(res: Response, data: T, status = 200): void {
  res.status(status).json({ ok: true, data } satisfies ApiResponse<T>);
}

export function sendError(
  res: Response,
  status: number,
  code: string,
  message: string,
): void {
  res.status(status).json({ ok: false, error: { code, message } } satisfies ApiResponse<never>);
}

export class AppError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.name = 'AppError';
  }
}

export function getEnvValue(name: 'N8N_CHAT_WEBHOOK_URL' | 'N8N_MCP_SERVER_URL' | 'ADMIN_PASSWORD'): string | null {
  const raw = process.env[name];
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function getValidatedUrl(name: 'N8N_CHAT_WEBHOOK_URL' | 'N8N_MCP_SERVER_URL'): string {
  const raw = getEnvValue(name);
  if (!raw) {
    throw new AppError(
      503,
      'CONFIG_MISSING',
      `Environment variable ${name} is not configured. Add it in the AI Studio Secrets panel and restart the preview.`,
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new AppError(
      500,
      'CONFIG_INVALID',
      `${name} is not a valid URL. Check the value in the AI Studio Secrets panel.`,
    );
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new AppError(
      500,
      'CONFIG_INVALID',
      `${name} must use http:// or https://.`,
    );
  }
  return parsed.toString();
}

export function maskUrlTail(raw: string | null): string | null {
  if (!raw) return null;
  if (raw.length <= 6) return '••••••';
  return `••••••${raw.slice(-6)}`;
}

export function isNetworkError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (err.name === 'AbortError' || err.name === 'TimeoutError') return false;
  const msg = err.message.toLowerCase();
  const cause = (err as { cause?: { code?: string; message?: string } }).cause;
  const code = typeof cause?.code === 'string' ? cause.code.toUpperCase() : '';
  const networkCodes = new Set([
    'ECONNRESET',
    'ECONNREFUSED',
    'ENOTFOUND',
    'EAI_AGAIN',
    'EPIPE',
    'ETIMEDOUT',
    'UND_ERR_CONNECT_TIMEOUT',
    'UND_ERR_SOCKET',
  ]);
  if (networkCodes.has(code)) return true;
  return (
    msg.includes('fetch failed') ||
    msg.includes('network') ||
    msg.includes('econnreset') ||
    msg.includes('econnrefused') ||
    msg.includes('enotfound') ||
    msg.includes('socket hang up')
  );
}

export interface FetchWithRetryOptions {
  method?: 'GET' | 'POST' | 'HEAD';
  headers?: Record<string, string>;
  body?: string;
  timeoutMs: number;
  retryOnNetworkError: boolean;
  externalSignal?: AbortSignal;
  label: string;
}

export async function fetchWithTimeout(
  url: string,
  options: FetchWithRetryOptions,
): Promise<globalThis.Response> {
  const maxAttempts = options.retryOnNetworkError ? 2 : 1;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, options.timeoutMs);

    const onExternalAbort = (): void => {
      controller.abort();
    };

    if (options.externalSignal) {
      if (options.externalSignal.aborted) {
        clearTimeout(timer);
        throw new AppError(499, 'CLIENT_ABORTED', 'Request was cancelled.');
      }
      options.externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }

    try {
      const response = await fetch(url, {
        method: options.method ?? 'GET',
        headers: options.headers,
        body: options.body,
        signal: controller.signal,
      });
      return response;
    } catch (err) {
      lastError = err;
      if (options.externalSignal?.aborted) {
        throw new AppError(499, 'CLIENT_ABORTED', 'Request was cancelled.');
      }
      if (timedOut) {
        const secs = Math.round(options.timeoutMs / 1000);
        throw new AppError(
          504,
          'TIMEOUT',
          `${options.label} timed out after ${secs}s. The workflow may still be running — please try again.`,
        );
      }
      if (attempt < maxAttempts && isNetworkError(err)) {
        console.warn(`[${options.label}] Network error on attempt ${attempt}, retrying once.`);
        continue;
      }
      throw new AppError(
        502,
        'NETWORK_ERROR',
        `Could not reach ${options.label}. Check the URL and verify the n8n workflow is published.`,
      );
    } finally {
      clearTimeout(timer);
      if (options.externalSignal) {
        options.externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }
  }

  throw new AppError(
    502,
    'NETWORK_ERROR',
    `Could not reach ${options.label}: ${lastError instanceof Error ? lastError.message : 'unknown error'}`,
  );
}

export function classifyHttpStatus(status: number, label: string): AppError {
  if (status === 404) {
    return new AppError(
      404,
      'NOT_FOUND',
      `${label} returned 404. The n8n workflow may not be published (active) or the URL may be incorrect.`,
    );
  }
  if (status === 401 || status === 403) {
    return new AppError(
      502,
      'UPSTREAM_AUTH',
      `${label} rejected the request (HTTP ${status}). Check workflow authentication settings in n8n.`,
    );
  }
  if (status === 408 || status === 504) {
    return new AppError(
      504,
      'TIMEOUT',
      `${label} timed out (HTTP ${status}). Please retry.`,
    );
  }
  return new AppError(
    502,
    'UPSTREAM_ERROR',
    `${label} returned an unexpected error (HTTP ${status}).`,
  );
}
