import type { ApiResponse } from './types';

export interface ApiCallResult<T> {
  ok: true;
  data: T;
}

export interface ApiCallFailure {
  ok: false;
  status: number;
  code: string;
  message: string;
  aborted?: boolean;
}

export type ApiResult<T> = ApiCallResult<T> | ApiCallFailure;

export interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  token?: string | null;
  signal?: AbortSignal;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<ApiResult<T>> {
  const safePath = path.startsWith('/api/') ? path : `/api/${path.replace(/^\/+/, '')}`;
  const headers: Record<string, string> = {};

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  try {
    const response = await fetch(safePath, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });

    const text = await response.text();
    let parsed: ApiResponse<T> | null = null;
    try {
      parsed = JSON.parse(text) as ApiResponse<T>;
    } catch {
      return {
        ok: false,
        status: response.status,
        code: 'INVALID_JSON',
        message: 'The server returned an unexpected response format. Please try again.',
      };
    }

    if (parsed && parsed.ok === true) {
      return { ok: true, data: parsed.data };
    }

    if (parsed && parsed.ok === false && parsed.error) {
      return {
        ok: false,
        status: response.status,
        code: parsed.error.code || 'REQUEST_FAILED',
        message: parsed.error.message || 'The request failed. Please try again.',
      };
    }

    return {
      ok: false,
      status: response.status,
      code: 'REQUEST_FAILED',
      message: 'The request could not be completed. Please try again.',
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return {
        ok: false,
        status: 0,
        code: 'ABORTED',
        message: 'Request cancelled.',
        aborted: true,
      };
    }
    return {
      ok: false,
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Network error while contacting the backend server. Please check your connection and retry.',
    };
  }
}
