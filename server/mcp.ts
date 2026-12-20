import type { Request, Response } from 'express';
import { Router } from 'express';
import { z } from 'zod';
import { requireAdmin } from './auth.ts';
import {
  type McpToolInfo,
  extractTextFromToolResult,
  normalizeTools,
  withMcpClient,
} from './mcpClient.ts';
import { AppError, sendError, sendOk } from './shared.ts';

const TOOLS_CACHE_TTL_MS = 60_000;
let cachedTools: McpToolInfo[] | null = null;
let cachedToolsAt: string | null = null;
let cacheExpiresAt = 0;

const WRITE_KEYWORDS = [
  'append',
  'send',
  'create',
  'gmail',
  'sheets',
  'calendar',
  'insert',
  'delete',
  'update',
];

function isWriteToolName(name: string): boolean {
  const lower = name.toLowerCase();
  return WRITE_KEYWORDS.some((kw) => lower.includes(kw));
}

function isExcludedFromToolsPage(name: string): boolean {
  const normalized = name.toLowerCase().replace(/[_-]+/g, ' ');
  const isGoogleCalendar = normalized.includes('calendar');
  const isSimpleVectorStore =
    (normalized.includes('simple') && normalized.includes('vector')) ||
    (normalized.includes('vector') && normalized.includes('store'));
  return isGoogleCalendar || isSimpleVectorStore;
}

const callToolSchema = z.object({
  tool: z.string().trim().min(1, 'Tool name is required.').max(200),
  arguments: z.record(z.string(), z.unknown()).default({}),
  confirmWrite: z.boolean().optional(),
});

export const mcpRouter = Router();

// All MCP management routes require admin session token
mcpRouter.use(requireAdmin);

async function fetchLiveTools(): Promise<McpToolInfo[]> {
  const tools = await withMcpClient(
    async (client) => {
      const listResult = await client.listTools();
      return normalizeTools(listResult.tools ?? []);
    },
    { timeoutMs: 60_000, retryOnNetworkError: true, label: 'MCP server' },
  );
  const visibleTools = tools.filter((t) => !isExcludedFromToolsPage(t.name));
  cachedTools = visibleTools;
  cachedToolsAt = new Date().toISOString();
  cacheExpiresAt = Date.now() + TOOLS_CACHE_TTL_MS;
  return visibleTools;
}

mcpRouter.get('/tools', async (req: Request, res: Response) => {
  const forceRefresh = req.query.refresh === 'true';

  if (!forceRefresh && cachedTools && cachedToolsAt && Date.now() < cacheExpiresAt) {
    const visibleCached = cachedTools.filter((t) => !isExcludedFromToolsPage(t.name));
    sendOk(res, {
      tools: visibleCached,
      count: visibleCached.length,
      refreshedAt: cachedToolsAt,
      cached: true,
    });
    return;
  }

  try {
    const tools = await fetchLiveTools();
    console.log(`[mcp] listed ${tools.length} tools`);
    sendOk(res, {
      tools,
      count: tools.length,
      refreshedAt: cachedToolsAt ?? new Date().toISOString(),
      cached: false,
    });
  } catch (err) {
    if (err instanceof AppError) {
      sendError(res, err.status, err.code, err.message);
      return;
    }
    sendError(res, 502, 'MCP_ERROR', 'Unable to list tools from the MCP server.');
  }
});

mcpRouter.post('/call', async (req: Request, res: Response) => {
  const parsed = callToolSchema.safeParse(req.body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0]?.message ?? 'Invalid tool call request.';
    sendError(res, 400, 'INVALID_INPUT', issue);
    return;
  }

  const { tool, arguments: toolArgs, confirmWrite } = parsed.data;
  if (isExcludedFromToolsPage(tool)) {
    sendError(
      res,
      403,
      'TOOL_NOT_AVAILABLE',
      `Tool "${tool}" is not available on the Knowledge & Tools page.`,
    );
    return;
  }
  const writeTool = isWriteToolName(tool);

  if (writeTool && confirmWrite !== true) {
    sendError(
      res,
      403,
      'WRITE_CONFIRMATION_REQUIRED',
      `"${tool}" writes real data. Explicit confirmation is required before running this tool.`,
    );
    return;
  }

  const startedAt = Date.now();
  try {
    const result = await withMcpClient(
      async (client) => {
        const listResult = await client.listTools();
        const liveTools = normalizeTools(listResult.tools ?? []);
        const matched = liveTools.find((t) => t.name === tool);
        if (!matched) {
          throw new AppError(
            404,
            'TOOL_NOT_FOUND',
            `Tool "${tool}" is not available on the live MCP server. Refresh the tool list and try again.`,
          );
        }

        if (isExcludedFromToolsPage(matched.name)) {
          throw new AppError(
            403,
            'TOOL_NOT_AVAILABLE',
            `Tool "${matched.name}" is not available on the Knowledge & Tools page.`,
          );
        }

        // Re-check write status against the matched live tool name/description
        if (isWriteToolName(matched.name) && confirmWrite !== true) {
          throw new AppError(
            403,
            'WRITE_CONFIRMATION_REQUIRED',
            `"${matched.name}" writes real data. Explicit confirmation is required before running this tool.`,
          );
        }

        const callResult = await client.callTool({
          name: matched.name,
          arguments: toolArgs,
        });
        return callResult;
      },
      {
        timeoutMs: 60_000,
        // Never retry write tool calls automatically
        retryOnNetworkError: !writeTool,
        label: 'MCP server',
      },
    );

    const text = extractTextFromToolResult(result);
    const durationMs = Date.now() - startedAt;
    console.log(`[mcp] tool="${tool}" write=${writeTool} duration=${durationMs}ms`);

    sendOk(res, {
      tool,
      text,
      raw: result,
      durationMs,
      isWrite: writeTool,
    });
  } catch (err) {
    if (err instanceof AppError) {
      sendError(res, err.status, err.code, err.message);
      return;
    }
    sendError(res, 502, 'MCP_CALL_ERROR', `Failed to run tool "${tool}".`);
  }
});
