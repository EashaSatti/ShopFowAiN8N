import {
  CheckCircle2,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../../shared/api';
import { EmptyState, ErrorBanner, InfoNote } from '../../shared/components/FeedbackStates';
import { ToolRunnerDrawer } from './ToolRunnerDrawer';
import type { McpToolCallResponse, McpToolInfo, McpToolsListResponse } from './schemaUtils';
import {
  buildKbQueryArguments,
  getKnowledgeBaseCandidates,
  isExcludedTool,
  isWriteTool,
} from './schemaUtils';

const EXAMPLE_SEARCHES = [
  'Wireless Earbuds Pro X',
  'return policy',
  'low stock',
  'delivery charges',
];

function splitResultCards(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const blocks = trimmed
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter((b) => b.length > 0);
  return blocks.length > 0 ? blocks : [trimmed];
}

export function McpToolsPage() {
  // Token kept ONLY in React state (memory). Never stored in cookies or web storage.
  const [token, setToken] = useState<string | null>(null);
  const [adminConfigured, setAdminConfigured] = useState<boolean | null>(null);

  const [password, setPassword] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState<{ code: string; message: string } | null>(null);

  const [toolsData, setToolsData] = useState<McpToolsListResponse | null>(null);
  const [loadingTools, setLoadingTools] = useState(false);
  const [toolsError, setToolsError] = useState<{ code: string; message: string } | null>(null);
  const [selectedTool, setSelectedTool] = useState<McpToolInfo | null>(null);

  // Knowledge base search state
  const [kbQuery, setKbQuery] = useState('');
  const [selectedKbToolName, setSelectedKbToolName] = useState('');
  const [kbSearching, setKbSearching] = useState(false);
  const [kbResult, setKbResult] = useState<McpToolCallResponse | null>(null);
  const [kbError, setKbError] = useState<{ code: string; message: string } | null>(null);
  const [kbShowRaw, setKbShowRaw] = useState(false);

  // Check whether ADMIN_PASSWORD is configured (does not authenticate)
  useEffect(() => {
    void (async () => {
      const res = await apiRequest<{ configured: boolean; authenticated: boolean }>('/api/auth/session');
      if (res.ok) {
        setAdminConfigured(res.data.configured);
      }
    })();
  }, []);

  const handleUnauthorized = useCallback(() => {
    setToken(null);
    setToolsData(null);
    setSelectedTool(null);
    setLoginError({
      code: 'UNAUTHORIZED',
      message: 'Your session expired or was revoked. Please sign in again.',
    });
  }, []);

  const loadTools = useCallback(
    async (activeToken: string, forceRefresh = false) => {
      setLoadingTools(true);
      setToolsError(null);
      const res = await apiRequest<McpToolsListResponse>(
        `/api/mcp/tools${forceRefresh ? '?refresh=true' : ''}`,
        { token: activeToken },
      );
      setLoadingTools(false);

      if (res.ok) {
        setToolsData(res.data);
      } else if (res.status === 401) {
        handleUnauthorized();
      } else {
        setToolsError({ code: res.code, message: res.message });
      }
    },
    [handleUnauthorized],
  );

  const handleLogin = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!password.trim()) {
      setLoginError({ code: 'INVALID_INPUT', message: 'Please enter the admin password.' });
      return;
    }
    setLoggingIn(true);
    setLoginError(null);
    const res = await apiRequest<{ token: string; expiresAt: string }>('/api/auth/login', {
      method: 'POST',
      body: { password },
    });
    setLoggingIn(false);

    if (res.ok) {
      setToken(res.data.token);
      setPassword('');
      void loadTools(res.data.token, false);
    } else {
      setLoginError({ code: res.code, message: res.message });
    }
  };

  const handleLogout = async (): Promise<void> => {
    const current = token;
    setToken(null);
    setToolsData(null);
    setSelectedTool(null);
    setKbResult(null);
    if (current) {
      await apiRequest('/api/auth/logout', { method: 'POST', token: current });
    }
  };

  const tools = useMemo(
    () => (toolsData?.tools ?? []).filter((t) => !isExcludedTool(t.name)),
    [toolsData],
  );
  const kbCandidates = useMemo(() => getKnowledgeBaseCandidates(tools), [tools]);
  const readOnlyTools = useMemo(() => tools.filter((t) => !isWriteTool(t.name)), [tools]);
  const writeTools = useMemo(() => tools.filter((t) => isWriteTool(t.name)), [tools]);

  useEffect(() => {
    if (kbCandidates.length > 0 && !kbCandidates.some((c) => c.name === selectedKbToolName)) {
      setSelectedKbToolName(kbCandidates[0].name);
    }
  }, [kbCandidates, selectedKbToolName]);

  const runKbSearch = async (queryText: string): Promise<void> => {
    if (!token) return;
    const trimmed = queryText.trim();
    if (!trimmed) return;
    const kbTool = kbCandidates.find((c) => c.name === selectedKbToolName) ?? kbCandidates[0];
    if (!kbTool) {
      setKbError({
        code: 'KB_TOOL_NOT_FOUND',
        message: 'No knowledge-base search tool was discovered on this MCP server.',
      });
      return;
    }

    setKbSearching(true);
    setKbError(null);
    setKbResult(null);

    const res = await apiRequest<McpToolCallResponse>('/api/mcp/call', {
      method: 'POST',
      token,
      body: {
        tool: kbTool.name,
        arguments: buildKbQueryArguments(kbTool, trimmed),
      },
    });
    setKbSearching(false);

    if (res.ok) {
      setKbResult(res.data);
    } else if (res.status === 401) {
      handleUnauthorized();
    } else {
      setKbError({ code: res.code, message: res.message });
    }
  };

  const handleKbSubmit = (e: FormEvent): void => {
    e.preventDefault();
    void runKbSearch(kbQuery);
  };

  // Password login gate
  if (!token) {
    return (
      <div className="max-w-md mx-auto py-8 sm:py-12">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200">
              <Lock className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                Knowledge & Tools
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Admin sign-in required
              </p>
            </div>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Enter your <span className="font-mono text-xs">ADMIN_PASSWORD</span> to inspect and run tools exposed by your n8n MCP server. Your session stays in memory only and clears on refresh.
          </p>

          {adminConfigured === false && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-4 text-xs text-amber-900 dark:text-amber-200 space-y-2">
              <p>
                <strong>ADMIN_PASSWORD</strong> is not set yet. Add it in the AI Studio Secrets panel and restart the preview.
              </p>
              <Link to="/setup" className="inline-block underline font-medium">
                Open Setup instructions
              </Link>
            </div>
          )}

          {loginError && (
            <ErrorBanner
              title="Sign-in failed"
              message={loginError.message}
              code={loginError.code}
              showSetupLink={loginError.code === 'CONFIG_MISSING'}
            />
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="admin-password" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Admin password
              </label>
              <input
                id="admin-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter ADMIN_PASSWORD"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
            </div>

            <button
              type="submit"
              disabled={loggingIn || adminConfigured === false}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer"
            >
              {loggingIn ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  Signing in...
                </>
              ) : (
                'Unlock Knowledge & Tools'
              )}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const kbCards = kbResult ? splitResultCards(kbResult.text) : [];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Knowledge & Tools
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Inspect the n8n MCP server and run available tools safely.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadTools(token, true)}
            disabled={loadingTools}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingTools ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh tools
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Logout
          </button>
        </div>
      </div>

      {/* Connection card */}
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="p-4 sm:p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Connection</p>
          <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
            {loadingTools && !toolsData ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-slate-400" aria-hidden="true" />
                Connecting...
              </>
            ) : toolsError ? (
              <span className="text-rose-700 dark:text-rose-400">Disconnected</span>
            ) : toolsData ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                Connected
              </>
            ) : (
              'Not checked'
            )}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Tools discovered</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {toolsData ? tools.length : '—'}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Last refreshed</p>
          <p className="mt-1 font-mono text-sm font-medium text-slate-900 dark:text-slate-100 tabular-nums">
            {toolsData ? new Date(toolsData.refreshedAt).toLocaleTimeString() : '—'}
            {toolsData?.cached ? ' (cached)' : ''}
          </p>
        </div>
      </div>

      {toolsError && (
        <ErrorBanner
          title="Could not load MCP tools"
          message={toolsError.message}
          code={toolsError.code}
          onRetry={() => void loadTools(token, true)}
          retrying={loadingTools}
          showSetupLink
        />
      )}

      {/* Knowledge Base Search section (shown only when a remaining KB tool is available) */}
      {kbCandidates.length > 0 && (
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Knowledge Base Search
            </h2>
            <div className="mt-1">
              <InfoNote>
                The knowledge base lives in memory on n8n. If searches ever return nothing, re-run the indexing in my n8n &apos;MCP server with RAG&apos; workflow (manual trigger).
              </InfoNote>
            </div>
          </div>

          {kbCandidates.length > 1 && (
            <select
              value={selectedKbToolName}
              onChange={(e) => setSelectedKbToolName(e.target.value)}
              aria-label="Select knowledge-base search tool"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-800 dark:text-slate-200"
            >
              {kbCandidates.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <form onSubmit={handleKbSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input
              type="search"
              value={kbQuery}
              onChange={(e) => setKbQuery(e.target.value)}
              placeholder="Search products, policies, stock levels, or delivery charges..."
              aria-label="Search knowledge base"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            />
          </div>
          <button
            type="submit"
            disabled={kbSearching || kbCandidates.length === 0 || !kbQuery.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white px-5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {kbSearching ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                Searching...
              </>
            ) : (
              'Search'
            )}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500 dark:text-slate-400">Examples:</span>
          {EXAMPLE_SEARCHES.map((example) => (
            <button
              key={example}
              type="button"
              disabled={kbSearching || kbCandidates.length === 0}
              onClick={() => {
                setKbQuery(example);
                void runKbSearch(example);
              }}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
            >
              {example}
            </button>
          ))}
        </div>

        {kbError && (
          <ErrorBanner
            title="Knowledge base search failed"
            message={kbError.message}
            code={kbError.code}
            onRetry={() => void runKbSearch(kbQuery)}
          />
        )}

        {kbResult && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Tool: <span className="font-mono">{kbResult.tool}</span> · {kbResult.durationMs} ms
              </p>
              <button
                type="button"
                onClick={() => setKbShowRaw((prev) => !prev)}
                className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {kbShowRaw ? 'Show cards' : 'Raw JSON'}
              </button>
            </div>

            {kbShowRaw ? (
              <pre className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 font-mono text-xs text-slate-800 dark:text-slate-200 overflow-x-auto max-h-96">
                {JSON.stringify(kbResult.raw, null, 2)}
              </pre>
            ) : kbCards.length === 0 ? (
              <EmptyState
                title="No matching entries"
                description="The search completed but returned no text. Try another query or re-run indexing in n8n."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {kbCards.map((block, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg bg-slate-50 dark:bg-slate-950 p-3.5 text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words leading-relaxed"
                  >
                    {block}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
      )}

      {/* Tool grids */}
      {loadingTools && !toolsData ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-36 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 animate-pulse space-y-3"
            >
              <div className="h-4 w-2/3 bg-slate-200 dark:bg-slate-800 rounded" />
              <div className="h-3 w-full bg-slate-200 dark:bg-slate-800 rounded" />
              <div className="h-8 w-24 bg-slate-200 dark:bg-slate-800 rounded mt-4" />
            </div>
          ))}
        </div>
      ) : !toolsError && tools.length === 0 ? (
        <EmptyState
          title="No tools found"
          description="The MCP server connected, but returned zero tools. Verify your n8n 'MCP server with RAG' workflow is published and has tools attached."
          actionLabel="Refresh tools"
          onAction={() => void loadTools(token, true)}
        />
      ) : (
        <div className="space-y-8">
          {/* Read-only tools */}
          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Read-only tools ({readOnlyTools.length})
            </h2>
            {readOnlyTools.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">No read-only tools returned.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {readOnlyTools.map((tool) => (
                  <article
                    key={tool.name}
                    className="flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 break-all">
                        {tool.name}
                      </h3>
                      <Wrench className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
                    </div>
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed flex-1">
                      {tool.description || 'No description provided by the MCP server.'}
                    </p>
                    <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setSelectedTool(tool)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 px-3.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors cursor-pointer"
                      >
                        Try it
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Write tools */}
          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Write tools ({writeTools.length})
            </h2>
            {writeTools.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">No write tools returned.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {writeTools.map((tool) => (
                  <article
                    key={tool.name}
                    className="flex flex-col rounded-xl border border-rose-200 dark:border-rose-900/70 bg-white dark:bg-slate-900 p-5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 break-all">
                        {tool.name}
                      </h3>
                      <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-900 whitespace-nowrap shrink-0">
                        <ShieldAlert className="w-3 h-3" aria-hidden="true" />
                        Writes real data
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed flex-1">
                      {tool.description || 'No description provided by the MCP server.'}
                    </p>
                    <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setSelectedTool(tool)}
                        className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/70 px-3.5 py-1.5 text-xs font-medium text-rose-800 dark:text-rose-200 transition-colors cursor-pointer"
                      >
                        Try it
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {selectedTool && (
        <ToolRunnerDrawer
          tool={selectedTool}
          token={token}
          onClose={() => setSelectedTool(null)}
          onUnauthorized={handleUnauthorized}
        />
      )}
    </div>
  );
}
