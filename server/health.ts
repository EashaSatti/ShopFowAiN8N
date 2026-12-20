import type { Request, Response } from 'express';
import { Router } from 'express';
import { findKnowledgeBaseTool, normalizeTools, withMcpClient } from './mcpClient.ts';
import {
  fetchWithTimeout,
  getEnvValue,
  getValidatedUrl,
  maskUrlTail,
  sendOk,
} from './shared.ts';

interface FeatureHealth {
  configured: boolean;
  reachable: boolean;
  status: 'healthy' | 'warning' | 'error' | 'unconfigured';
  message: string;
  checkedAt: string;
}

interface HealthResponse {
  chat: FeatureHealth;
  mcpTools: FeatureHealth;
  products: FeatureHealth;
  env: {
    N8N_CHAT_WEBHOOK_URL: { set: boolean; masked: string | null };
    N8N_MCP_SERVER_URL: { set: boolean; masked: string | null };
    ADMIN_PASSWORD: { set: boolean };
  };
  checkedAt: string;
}

const HEALTH_CACHE_TTL_MS = 30_000;
let cachedHealth: HealthResponse | null = null;
let cacheExpiresAt = 0;

async function checkChatHealth(): Promise<FeatureHealth> {
  const checkedAt = new Date().toISOString();
  const raw = getEnvValue('N8N_CHAT_WEBHOOK_URL');
  if (!raw) {
    return {
      configured: false,
      reachable: false,
      status: 'unconfigured',
      message: 'N8N_CHAT_WEBHOOK_URL is not set.',
      checkedAt,
    };
  }
  try {
    const url = getValidatedUrl('N8N_CHAT_WEBHOOK_URL');
    const res = await fetchWithTimeout(url, {
      method: 'HEAD',
      timeoutMs: 6_000,
      retryOnNetworkError: false,
      label: 'Chat webhook',
    });
    if (res.status === 404) {
      return {
        configured: true,
        reachable: false,
        status: 'error',
        message: 'Returned HTTP 404 — workflow may not be published or URL is wrong.',
        checkedAt,
      };
    }
    if (res.status >= 500) {
      return {
        configured: true,
        reachable: false,
        status: 'error',
        message: `Returned HTTP ${res.status} from upstream server.`,
        checkedAt,
      };
    }
    return {
      configured: true,
      reachable: true,
      status: 'healthy',
      message:
        res.status === 405
          ? 'Endpoint reachable (HTTP 405 on HEAD — POST ready).'
          : `Endpoint reachable (HTTP ${res.status}).`,
      checkedAt,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to reach chat webhook.';
    return {
      configured: true,
      reachable: false,
      status: 'error',
      message: msg,
      checkedAt,
    };
  }
}

async function checkMcpAndProductsHealth(): Promise<{
  mcpTools: FeatureHealth;
  products: FeatureHealth;
}> {
  const checkedAt = new Date().toISOString();
  const raw = getEnvValue('N8N_MCP_SERVER_URL');
  if (!raw) {
    const unconfigured: FeatureHealth = {
      configured: false,
      reachable: false,
      status: 'unconfigured',
      message: 'N8N_MCP_SERVER_URL is not set.',
      checkedAt,
    };
    return { mcpTools: unconfigured, products: unconfigured };
  }

  try {
    const info = await withMcpClient(
      async (client) => {
        const listResult = await client.listTools();
        const tools = normalizeTools(listResult.tools ?? []);
        const kbTool = findKnowledgeBaseTool(tools);
        return { count: tools.length, kbToolName: kbTool?.name ?? null };
      },
      { timeoutMs: 8_000, retryOnNetworkError: false, label: 'MCP server' },
    );

    const mcpTools: FeatureHealth =
      info.count > 0
        ? {
            configured: true,
            reachable: true,
            status: 'healthy',
            message: `Connected (${info.count} tool${info.count === 1 ? '' : 's'} discovered).`,
            checkedAt,
          }
        : {
            configured: true,
            reachable: true,
            status: 'warning',
            message: 'Connected, but no tools were returned by the MCP server.',
            checkedAt,
          };

    const products: FeatureHealth = info.kbToolName
      ? {
          configured: true,
          reachable: true,
          status: 'healthy',
          message: `Ready via "${info.kbToolName}".`,
          checkedAt,
        }
      : {
          configured: true,
          reachable: true,
          status: 'warning',
          message: 'MCP reachable, but no knowledge-base search tool was found.',
          checkedAt,
        };

    return { mcpTools, products };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to reach MCP server.';
    const failed: FeatureHealth = {
      configured: true,
      reachable: false,
      status: 'error',
      message: msg,
      checkedAt,
    };
    return { mcpTools: failed, products: failed };
  }
}

export const healthRouter = Router();

healthRouter.get('/', async (req: Request, res: Response) => {
  const force = req.query.force === 'true';
  const target = typeof req.query.target === 'string' ? req.query.target : 'all';

  if (!force && target === 'all' && cachedHealth && Date.now() < cacheExpiresAt) {
    sendOk(res, cachedHealth);
    return;
  }

  const chatUrl = getEnvValue('N8N_CHAT_WEBHOOK_URL');
  const mcpUrl = getEnvValue('N8N_MCP_SERVER_URL');
  const adminPwd = getEnvValue('ADMIN_PASSWORD');

  const [chat, mcpPair] = await Promise.all([
    target === 'mcp' && cachedHealth ? Promise.resolve(cachedHealth.chat) : checkChatHealth(),
    target === 'chat' && cachedHealth
      ? Promise.resolve({ mcpTools: cachedHealth.mcpTools, products: cachedHealth.products })
      : checkMcpAndProductsHealth(),
  ]);

  const payload: HealthResponse = {
    chat,
    mcpTools: mcpPair.mcpTools,
    products: mcpPair.products,
    env: {
      N8N_CHAT_WEBHOOK_URL: { set: Boolean(chatUrl), masked: maskUrlTail(chatUrl) },
      N8N_MCP_SERVER_URL: { set: Boolean(mcpUrl), masked: maskUrlTail(mcpUrl) },
      ADMIN_PASSWORD: { set: Boolean(adminPwd) },
    },
    checkedAt: new Date().toISOString(),
  };

  cachedHealth = payload;
  cacheExpiresAt = Date.now() + HEALTH_CACHE_TTL_MS;

  sendOk(res, payload);
});
