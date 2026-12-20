import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { SSEClientTransport } from '@modelcontextprotocol/sdk/client/sse.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { AppError, getValidatedUrl, isNetworkError } from './shared.ts';

export interface McpToolInfo {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface WithMcpOptions {
  timeoutMs?: number;
  retryOnNetworkError?: boolean;
  label?: string;
}

const DEFAULT_TIMEOUT_MS = 60_000;

function mapMcpError(err: unknown, label: string, timeoutMs: number): AppError {
  if (err instanceof AppError) return err;

  const rawMsg = err instanceof Error ? err.message : String(err);
  const lower = rawMsg.toLowerCase();

  if (lower.includes('404') || lower.includes('not found')) {
    return new AppError(
      404,
      'NOT_FOUND',
      `${label} returned 404. The MCP server workflow may not be published (active) or the URL may be incorrect.`,
    );
  }
  if (lower.includes('401') || lower.includes('403') || lower.includes('unauthorized')) {
    return new AppError(
      502,
      'UPSTREAM_AUTH',
      `${label} rejected the connection. Check authentication settings on your n8n MCP Server Trigger.`,
    );
  }
  if (lower.includes('abort') || lower.includes('timeout') || lower.includes('timed out')) {
    return new AppError(
      504,
      'TIMEOUT',
      `${label} timed out after ${Math.round(timeoutMs / 1000)}s. Please try again.`,
    );
  }
  if (lower.includes('json') || lower.includes('unexpected token') || lower.includes('parse')) {
    return new AppError(
      502,
      'INVALID_JSON',
      `${label} returned an invalid response. Verify the URL points to an n8n MCP Server Trigger endpoint.`,
    );
  }
  if (isNetworkError(err)) {
    return new AppError(
      502,
      'NETWORK_ERROR',
      `Could not reach ${label}. Check the URL and verify the n8n workflow is published.`,
    );
  }
  return new AppError(502, 'MCP_ERROR', `${label} error: ${rawMsg}`);
}

async function connectAndRun<T>(
  urlString: string,
  timeoutMs: number,
  fn: (client: Client) => Promise<T>,
  label: string,
): Promise<T> {
  const url = new URL(urlString);
  let lastError: unknown;

  const attemptTransport = async (mode: 'streamable' | 'sse'): Promise<T> => {
    const client = new Client(
      { name: 'shopflow-ai-console', version: '1.0.0' },
      { capabilities: {} },
    );
    const transport =
      mode === 'streamable'
        ? new StreamableHTTPClientTransport(url)
        : new SSEClientTransport(url);

    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const work = (async () => {
        await client.connect(transport);
        return await fn(client);
      })();

      const timeoutPromise = new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(
            new AppError(
              504,
              'TIMEOUT',
              `${label} timed out after ${Math.round(timeoutMs / 1000)}s.`,
            ),
          );
        }, timeoutMs);
      });

      return await Promise.race([work, timeoutPromise]);
    } finally {
      if (timer) clearTimeout(timer);
      try {
        await client.close();
      } catch {
        // Ignore close errors
      }
      try {
        await transport.close();
      } catch {
        // Ignore close errors
      }
    }
  };

  try {
    return await attemptTransport('streamable');
  } catch (err) {
    lastError = err;
    if (err instanceof AppError && err.code === 'TIMEOUT') {
      throw err;
    }
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    // Fall back to SSE transport if Streamable HTTP is not supported by the endpoint
    const isExplicitAuthFail = msg.includes('401') || msg.includes('403');
    if (isExplicitAuthFail) {
      throw mapMcpError(err, label, timeoutMs);
    }
    console.warn(`[${label}] StreamableHTTP failed, trying SSE fallback.`);
    try {
      return await attemptTransport('sse');
    } catch (sseErr) {
      // Prefer the more informative error (if both are 404 or network, keep it clear)
      const mappedSse = mapMcpError(sseErr, label, timeoutMs);
      const mappedStream = mapMcpError(lastError, label, timeoutMs);
      if (mappedStream.code === 'NOT_FOUND' || mappedSse.code === 'NOT_FOUND') {
        throw new AppError(
          404,
          'NOT_FOUND',
          `${label} returned 404. The n8n MCP server workflow may not be published (active) or the URL may be incorrect.`,
        );
      }
      throw mappedSse;
    }
  }
}

export async function withMcpClient<T>(
  fn: (client: Client) => Promise<T>,
  options: WithMcpOptions = {},
): Promise<T> {
  const urlString = getValidatedUrl('N8N_MCP_SERVER_URL');
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const label = options.label ?? 'MCP server';
  const maxAttempts = options.retryOnNetworkError ? 2 : 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await connectAndRun(urlString, timeoutMs, fn, label);
    } catch (err) {
      const mapped = mapMcpError(err, label, timeoutMs);
      if (attempt < maxAttempts && mapped.code === 'NETWORK_ERROR') {
        console.warn(`[${label}] Network error on attempt ${attempt}, retrying once.`);
        continue;
      }
      throw mapped;
    }
  }

  throw new AppError(502, 'MCP_ERROR', `Failed to communicate with ${label}.`);
}

export function normalizeTools(rawTools: Array<{ name: string; description?: string; inputSchema?: unknown }>): McpToolInfo[] {
  return rawTools.map((t) => ({
    name: t.name,
    description: typeof t.description === 'string' ? t.description : '',
    inputSchema:
      t.inputSchema && typeof t.inputSchema === 'object'
        ? (t.inputSchema as Record<string, unknown>)
        : { type: 'object', properties: {} },
  }));
}

export function findKnowledgeBaseTool(tools: McpToolInfo[]): McpToolInfo | null {
  const match = tools.find((t) => {
    const lower = t.name.toLowerCase();
    return lower.includes('vector') || lower.includes('knowledge') || lower.includes('store');
  });
  return match ?? null;
}

export function extractTextFromToolResult(result: unknown): string {
  if (!result || typeof result !== 'object') {
    return typeof result === 'string' ? result : '';
  }
  const obj = result as { content?: unknown; text?: unknown };
  if (Array.isArray(obj.content)) {
    const parts: string[] = [];
    for (const part of obj.content) {
      if (typeof part === 'string') {
        parts.push(part);
      } else if (part && typeof part === 'object') {
        const rec = part as { type?: string; text?: unknown; resource?: { text?: unknown } };
        if (typeof rec.text === 'string') {
          parts.push(rec.text);
        } else if (rec.resource && typeof rec.resource.text === 'string') {
          parts.push(rec.resource.text);
        } else {
          parts.push(JSON.stringify(part));
        }
      }
    }
    return parts.join('\n\n').trim();
  }
  if (typeof obj.text === 'string') {
    return obj.text;
  }
  return JSON.stringify(result, null, 2);
}

export function buildQueryArgsForTool(tool: McpToolInfo, query: string): Record<string, unknown> {
  const schema = tool.inputSchema as {
    properties?: Record<string, unknown>;
    required?: string[];
  };
  const props = schema?.properties && typeof schema.properties === 'object' ? Object.keys(schema.properties) : [];
  if (props.length === 0) {
    return { input: query };
  }
  const preferred = ['input', 'query', 'q', 'search', 'text', 'question', 'message'];
  for (const key of preferred) {
    if (props.includes(key)) {
      return { [key]: query };
    }
  }
  const requiredFirst = Array.isArray(schema?.required) ? schema.required[0] : undefined;
  if (requiredFirst && props.includes(requiredFirst)) {
    return { [requiredFirst]: query };
  }
  return { [props[0]]: query };
}
