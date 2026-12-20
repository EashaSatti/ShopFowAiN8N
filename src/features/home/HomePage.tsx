import { ArrowRight, MessageSquare, Package, Settings, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useHealth } from '../../shared/HealthContext';
import { HealthStatusLabel } from '../../shared/components/FeedbackStates';

export function HomePage() {
  const { health, loading } = useHealth();

  const missingVars = health
    ? [
        !health.env.N8N_CHAT_WEBHOOK_URL.set ? 'N8N_CHAT_WEBHOOK_URL' : null,
        !health.env.N8N_MCP_SERVER_URL.set ? 'N8N_MCP_SERVER_URL' : null,
        !health.env.ADMIN_PASSWORD.set ? 'ADMIN_PASSWORD' : null,
      ].filter((v): v is string => v !== null)
    : [];

  return (
    <div className="space-y-10">
      {/* Hero section */}
      <section className="max-w-3xl space-y-4">
        <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-[1.1]">
          ShopFlow AI Console
        </h1>
        <p className="text-base sm:text-lg text-slate-600 dark:text-slate-400 leading-relaxed">
          One unified console for your ShopFlow store catalogue, n8n AI sales assistant, and MCP knowledge tools. Each feature runs on its own page and backend route so an issue in one never disrupts the others.
        </p>

        <div className="pt-2 flex flex-wrap items-center gap-4 text-xs">
          <HealthStatusLabel label="Chat" health={health?.chat} loading={loading} />
          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
          <HealthStatusLabel label="MCP Tools" health={health?.mcpTools} loading={loading} />
          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
          <HealthStatusLabel label="Products" health={health?.products} loading={loading} />
        </div>
      </section>

      {/* Missing config banner */}
      {missingVars.length > 0 && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-amber-950 dark:text-amber-200">
              Setup required before connecting
            </h2>
            <p className="text-xs text-amber-900 dark:text-amber-300">
              Missing environment variable{missingVars.length === 1 ? '' : 's'}:{' '}
              <span className="font-mono font-medium">{missingVars.join(', ')}</span>. Add them in the AI Studio Secrets panel and restart the preview.
            </p>
          </div>
          <Link
            to="/setup"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-800 hover:bg-amber-900 text-white px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <Settings className="w-3.5 h-3.5" aria-hidden="true" />
            Open Setup
          </Link>
        </div>
      )}

      {/* Three big feature cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Link
          to="/products"
          className="group flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 transition-colors hover:border-sky-400 dark:hover:border-sky-600"
        >
          <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200">
            <Package className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="mt-5 text-xl font-semibold text-slate-900 dark:text-slate-100">
            Products
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed flex-1">
            Browse the full ShopFlow catalogue read live from the knowledge base. Search, filter by category or stock level, sort by price, and open quick views.
          </p>
          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-sm font-medium text-sky-700 dark:text-sky-400">
            <span>Open catalogue</span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </div>
        </Link>

        <Link
          to="/chat"
          className="group flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 transition-colors hover:border-sky-400 dark:hover:border-sky-600"
        >
          <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200">
            <MessageSquare className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="mt-5 text-xl font-semibold text-slate-900 dark:text-slate-100">
            Chat Assistant
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed flex-1">
            Talk with ShopFlow AI for product questions, pricing, delivery charges, and guided order summaries with explicit confirmation before submitting.
          </p>
          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-sm font-medium text-sky-700 dark:text-sky-400">
            <span>Start chatting</span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </div>
        </Link>

        <Link
          to="/server"
          className="group flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 transition-colors hover:border-sky-400 dark:hover:border-sky-600"
        >
          <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="mt-5 text-xl font-semibold text-slate-900 dark:text-slate-100">
            Knowledge & Tools
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed flex-1">
            Password-protected MCP server console. Search the vector store directly, inspect available tools, and run write actions with explicit confirmation.
          </p>
          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-sm font-medium text-sky-700 dark:text-sky-400">
            <span>Manage tools</span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </div>
        </Link>
      </section>
    </div>
  );
}
