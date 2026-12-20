import { AlertCircle, AlertTriangle, CheckCircle2, RefreshCw, Settings } from 'lucide-react';
import { useState } from 'react';
import { useHealth } from '../../shared/HealthContext';
import { ErrorBanner } from '../../shared/components/FeedbackStates';
import type { FeatureHealth } from '../../shared/types';

function StatusRow({
  name,
  subtitle,
  health,
  onTest,
  testing,
}: {
  name: string;
  subtitle: string;
  health?: FeatureHealth;
  onTest?: () => void;
  testing?: boolean;
}) {
  return (
    <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="space-y-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{name}</h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">· {subtitle}</span>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400 break-words">
          {health ? health.message : 'Checking status...'}
        </p>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {health?.status === 'healthy' && (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            Reachable
          </span>
        )}
        {health?.status === 'warning' && (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap">
            <AlertTriangle className="w-4 h-4" aria-hidden="true" />
            Needs attention
          </span>
        )}
        {health?.status === 'error' && (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 dark:text-rose-400 whitespace-nowrap">
            <AlertCircle className="w-4 h-4" aria-hidden="true" />
            Unreachable
          </span>
        )}
        {health?.status === 'unconfigured' && (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
            <Settings className="w-4 h-4" aria-hidden="true" />
            Not configured
          </span>
        )}

        {onTest && (
          <button
            type="button"
            onClick={onTest}
            disabled={testing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} aria-hidden="true" />
            Test connection
          </button>
        )}
      </div>
    </div>
  );
}

export function SetupPage() {
  const { health, loading, error, refreshHealth } = useHealth();
  const [testingTarget, setTestingTarget] = useState<'all' | 'chat' | 'mcp' | null>(null);

  const handleTest = async (target: 'all' | 'chat' | 'mcp'): Promise<void> => {
    setTestingTarget(target);
    await refreshHealth({ force: true, target });
    setTestingTarget(null);
  };

  const envRows = [
    {
      name: 'N8N_CHAT_WEBHOOK_URL',
      purpose: 'Chat webhook URL of your n8n workflow "MCP client with RAG".',
      set: health?.env.N8N_CHAT_WEBHOOK_URL.set ?? false,
      detail: health?.env.N8N_CHAT_WEBHOOK_URL.set
        ? `Set (${health.env.N8N_CHAT_WEBHOOK_URL.masked ?? '••••••'})`
        : 'Not set',
    },
    {
      name: 'N8N_MCP_SERVER_URL',
      purpose: 'MCP server URL of your n8n workflow "MCP server with RAG" (used by Products and Knowledge & Tools).',
      set: health?.env.N8N_MCP_SERVER_URL.set ?? false,
      detail: health?.env.N8N_MCP_SERVER_URL.set
        ? `Set (${health.env.N8N_MCP_SERVER_URL.masked ?? '••••••'})`
        : 'Not set',
    },
    {
      name: 'ADMIN_PASSWORD',
      purpose: 'Password protecting the Knowledge & Tools page (/server).',
      set: health?.env.ADMIN_PASSWORD.set ?? false,
      detail: health?.env.ADMIN_PASSWORD.set ? 'Set' : 'Not set',
    },
  ];

  const missingCount = envRows.filter((r) => !r.set).length;

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Setup & Status
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Configure environment variables in the AI Studio Secrets panel and verify connectivity to each n8n workflow.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleTest('all')}
          disabled={loading || testingTarget !== null}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${testingTarget === 'all' ? 'animate-spin' : ''}`} aria-hidden="true" />
          Check all connections
        </button>
      </div>

      {error && (
        <ErrorBanner
          title="Could not read server health"
          message={error}
          onRetry={() => void handleTest('all')}
          retrying={testingTarget === 'all'}
        />
      )}

      {/* Environment variables section */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Environment variables
          </h2>
          {health && (
            <span
              className={`text-xs font-medium ${
                missingCount === 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {missingCount === 0
                ? 'All 3 variables configured'
                : `${missingCount} missing variable${missingCount === 1 ? '' : 's'}`}
            </span>
          )}
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {envRows.map((row) => (
            <div key={row.name} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {row.name}
                </p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{row.purpose}</p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 font-mono text-xs font-medium whitespace-nowrap shrink-0 ${
                  row.set
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                {row.set ? (
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <AlertCircle className="w-4 h-4" aria-hidden="true" />
                )}
                {row.detail}
              </span>
            </div>
          ))}
        </div>

        <p className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Values are read strictly on the backend and are never sent to the browser. To add or update a variable, open the AI Studio Secrets panel, save the variable, and restart the preview.
        </p>
      </section>

      {/* Connection checks */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
        <div className="pb-3 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Connection checks
          </h2>
          {health && (
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Last checked {new Date(health.checkedAt).toLocaleTimeString()}
            </p>
          )}
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          <StatusRow
            name="Chat Assistant"
            subtitle="POST /api/chat"
            health={health?.chat}
            testing={testingTarget === 'chat' || testingTarget === 'all'}
            onTest={() => void handleTest('chat')}
          />
          <StatusRow
            name="MCP Tools"
            subtitle="GET /api/mcp/tools"
            health={health?.mcpTools}
            testing={testingTarget === 'mcp' || testingTarget === 'all'}
            onTest={() => void handleTest('mcp')}
          />
          <StatusRow
            name="Products Catalogue"
            subtitle="GET /api/products"
            health={health?.products}
          />
        </div>
      </section>

      {/* Troubleshooting guide */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Troubleshooting
        </h2>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Symptom / Message</th>
                <th className="py-2.5 font-medium">What it means &amp; next step</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
              <tr>
                <td className="py-3 pr-4 font-mono whitespace-nowrap align-top">Missing variable</td>
                <td className="py-3 align-top">
                  Add the listed variable name in the AI Studio Secrets panel and restart the preview.
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-mono whitespace-nowrap align-top">404</td>
                <td className="py-3 align-top">
                  The n8n workflow is not published (active) or the webhook / MCP Server Trigger URL is wrong.
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-mono whitespace-nowrap align-top">Timeout</td>
                <td className="py-3 align-top">
                  The agent took longer than expected (chat allows up to 200 s; MCP tools allow 60 s). Retry the request.
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-mono whitespace-nowrap align-top">No tools found / no products</td>
                <td className="py-3 align-top">
                  The MCP server workflow is not published, or the in-memory knowledge base needs re-indexing via the manual trigger in your n8n &quot;MCP server with RAG&quot; workflow.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
