import { AlertTriangle, Check, Copy, Loader2, Play, ShieldAlert, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { apiRequest } from '../../shared/api';
import { ErrorBanner } from '../../shared/components/FeedbackStates';
import type { McpToolCallResponse, McpToolInfo } from './schemaUtils';
import { getSchemaProperties, isWriteTool, normalizeSchemaType } from './schemaUtils';

export function ToolRunnerDrawer({
  tool,
  token,
  onClose,
  onUnauthorized,
}: {
  tool: McpToolInfo;
  token: string;
  onClose: () => void;
  onUnauthorized: () => void;
}) {
  const writeMode = isWriteTool(tool.name);
  const { properties, required } = useMemo(() => getSchemaProperties(tool.inputSchema), [tool.inputSchema]);
  const propKeys = useMemo(() => Object.keys(properties), [properties]);

  const [values, setValues] = useState<Record<string, string | boolean>>(() => {
    const init: Record<string, string | boolean> = {};
    for (const key of propKeys) {
      const prop = properties[key];
      const t = normalizeSchemaType(prop);
      if (t === 'boolean') {
        init[key] = typeof prop.default === 'boolean' ? prop.default : false;
      } else if (prop.default !== undefined) {
        init[key] =
          typeof prop.default === 'object' ? JSON.stringify(prop.default, null, 2) : String(prop.default);
      } else if (Array.isArray(prop.enum) && prop.enum.length > 0 && required.includes(key)) {
        init[key] = String(prop.enum[0]);
      } else {
        init[key] = '';
      }
    }
    return init;
  });
  const [rawJsonInput, setRawJsonInput] = useState('{}');
  const [formError, setFormError] = useState<string | null>(null);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [pendingArgs, setPendingArgs] = useState<Record<string, unknown> | null>(null);

  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<McpToolCallResponse | null>(null);
  const [callError, setCallError] = useState<{ code: string; message: string } | null>(null);
  const [showRaw, setShowRaw] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        if (confirmOpen) setConfirmOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmOpen, onClose]);

  const buildArguments = (): Record<string, unknown> | null => {
    setFormError(null);
    if (propKeys.length === 0) {
      try {
        const parsed: unknown = JSON.parse(rawJsonInput.trim() || '{}');
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          setFormError('Arguments must be a JSON object.');
          return null;
        }
        return parsed as Record<string, unknown>;
      } catch {
        setFormError('Invalid JSON arguments.');
        return null;
      }
    }

    const args: Record<string, unknown> = {};
    for (const key of propKeys) {
      const prop = properties[key];
      const t = normalizeSchemaType(prop);
      const isReq = required.includes(key);
      const val = values[key];

      if (t === 'boolean') {
        args[key] = Boolean(val);
        continue;
      }

      const strVal = typeof val === 'string' ? val.trim() : '';
      if (!strVal) {
        if (isReq) {
          setFormError(`Field "${key}" is required.`);
          return null;
        }
        continue;
      }

      if (t === 'number' || t === 'integer') {
        const num = Number(strVal);
        if (!Number.isFinite(num) || (t === 'integer' && !Number.isInteger(num))) {
          setFormError(`Field "${key}" must be a valid ${t}.`);
          return null;
        }
        args[key] = num;
      } else if (t === 'object' || t === 'array') {
        try {
          args[key] = JSON.parse(strVal);
        } catch {
          setFormError(`Field "${key}" must contain valid JSON.`);
          return null;
        }
      } else {
        args[key] = strVal;
      }
    }

    return args;
  };

  const executeTool = async (args: Record<string, unknown>, confirmWrite: boolean): Promise<void> => {
    setRunning(true);
    setCallError(null);
    setResult(null);

    const res = await apiRequest<McpToolCallResponse>('/api/mcp/call', {
      method: 'POST',
      token,
      body: {
        tool: tool.name,
        arguments: args,
        confirmWrite: writeMode ? confirmWrite : undefined,
      },
    });

    setRunning(false);
    setConfirmOpen(false);
    setConfirmChecked(false);

    if (res.ok) {
      setResult(res.data);
    } else if (res.status === 401) {
      onUnauthorized();
    } else {
      setCallError({ code: res.code, message: res.message });
    }
  };

  const handleSubmit = (e: FormEvent): void => {
    e.preventDefault();
    const args = buildArguments();
    if (!args) return;

    if (writeMode) {
      setPendingArgs(args);
      setConfirmChecked(false);
      setConfirmOpen(true);
    } else {
      void executeTool(args, false);
    }
  };

  const handleCopyResult = async (): Promise<void> => {
    if (!result) return;
    try {
      const text = showRaw ? JSON.stringify(result.raw, null, 2) : result.text;
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tool-drawer-title"
    >
      <div
        className="w-full max-w-xl h-full overflow-y-auto bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="tool-drawer-title"
                className="font-mono text-base font-semibold text-slate-900 dark:text-slate-100 break-all"
              >
                {tool.name}
              </h2>
              {writeMode ? (
                <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-900">
                  <ShieldAlert className="w-3 h-3" aria-hidden="true" />
                  Writes real data
                </span>
              ) : (
                <span className="text-xs text-slate-500 dark:text-slate-400">Read-only</span>
              )}
            </div>
            {tool.description && (
              <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {tool.description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tool runner"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {propKeys.length === 0 ? (
            <div>
              <label htmlFor="tool-raw-args" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Arguments (JSON object)
              </label>
              <textarea
                id="tool-raw-args"
                rows={4}
                value={rawJsonInput}
                onChange={(e) => setRawJsonInput(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
            </div>
          ) : (
            propKeys.map((key) => {
              const prop = properties[key];
              const fieldType = normalizeSchemaType(prop);
              const isReq = required.includes(key);
              const fieldId = `tool-arg-${key}`;

              if (fieldType === 'boolean') {
                return (
                  <div key={key} className="flex items-start gap-2.5">
                    <input
                      id={fieldId}
                      type="checkbox"
                      checked={Boolean(values[key])}
                      onChange={(e) => setValues((prev) => ({ ...prev, [key]: e.target.checked }))}
                      className="mt-1 rounded border-slate-300 text-sky-700 focus:ring-sky-500"
                    />
                    <div>
                      <label htmlFor={fieldId} className="text-xs font-medium text-slate-800 dark:text-slate-200">
                        <span className="font-mono">{key}</span>
                        {isReq && <span className="text-rose-600 ml-1">*</span>}
                      </label>
                      {prop.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{prop.description}</p>
                      )}
                    </div>
                  </div>
                );
              }

              return (
                <div key={key}>
                  <label htmlFor={fieldId} className="block text-xs font-medium text-slate-800 dark:text-slate-200 mb-1">
                    <span className="font-mono">{key}</span>
                    <span className="ml-1.5 text-[11px] font-normal text-slate-400">({fieldType})</span>
                    {isReq && <span className="text-rose-600 ml-1">*</span>}
                  </label>
                  {Array.isArray(prop.enum) && prop.enum.length > 0 ? (
                    <select
                      id={fieldId}
                      value={String(values[key] ?? '')}
                      onChange={(e) => setValues((prev) => ({ ...prev, [key]: e.target.value }))}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                    >
                      {!isReq && <option value="">Select value...</option>}
                      {prop.enum.map((option) => (
                        <option key={String(option)} value={String(option)}>
                          {String(option)}
                        </option>
                      ))}
                    </select>
                  ) : fieldType === 'object' || fieldType === 'array' ? (
                    <textarea
                      id={fieldId}
                      rows={3}
                      value={String(values[key] ?? '')}
                      onChange={(e) => setValues((prev) => ({ ...prev, [key]: e.target.value }))}
                      placeholder={fieldType === 'array' ? '[]' : '{}'}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                    />
                  ) : (
                    <input
                      id={fieldId}
                      type={fieldType === 'number' || fieldType === 'integer' ? 'number' : 'text'}
                      step={fieldType === 'integer' ? '1' : 'any'}
                      value={String(values[key] ?? '')}
                      onChange={(e) => setValues((prev) => ({ ...prev, [key]: e.target.value }))}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                    />
                  )}
                  {prop.description && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{prop.description}</p>
                  )}
                </div>
              );
            })
          )}

          {formError && (
            <p className="text-xs text-rose-700 dark:text-rose-400">{formError}</p>
          )}

          <button
            type="submit"
            disabled={running}
            className={`inline-flex items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-medium text-white transition-colors disabled:opacity-60 cursor-pointer ${
              writeMode ? 'bg-rose-700 hover:bg-rose-800' : 'bg-sky-700 hover:bg-sky-800'
            }`}
          >
            {running ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                Running tool...
              </>
            ) : (
              <>
                <Play className="w-4 h-4" aria-hidden="true" />
                {writeMode ? 'Review & run write tool' : 'Run tool'}
              </>
            )}
          </button>
        </form>

        {/* Output section */}
        <div className="p-5 border-t border-slate-200 dark:border-slate-800 flex-1 space-y-3">
          {callError && (
            <ErrorBanner
              title="Tool call failed"
              message={callError.message}
              code={callError.code}
              onRetry={writeMode ? undefined : () => {
                const args = buildArguments();
                if (args) void executeTool(args, false);
              }}
            />
          )}

          {result && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  <span className="font-medium text-emerald-700 dark:text-emerald-400">Completed</span>
                  <span aria-hidden="true">·</span>
                  <span>{result.durationMs} ms</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowRaw((prev) => !prev)}
                    className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {showRaw ? 'Show text' : 'Raw JSON'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyResult()}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>

              <pre className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 font-mono text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words overflow-x-auto max-h-96">
                {showRaw ? JSON.stringify(result.raw, null, 2) : result.text || '(empty output)'}
              </pre>
            </div>
          )}
        </div>
      </div>

      {/* Write tool confirmation modal */}
      {confirmOpen && pendingArgs && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/75"
          onClick={(e) => {
            e.stopPropagation();
            setConfirmOpen(false);
          }}
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="write-confirm-title"
        >
          <div
            className="w-full max-w-md rounded-2xl border border-rose-300 dark:border-rose-900 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h3 id="write-confirm-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Confirm real action
                </h3>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  This performs a real action (sheet row / email). Continue?
                </p>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Tool: <span className="font-mono">{tool.name}</span>
              </p>
              <pre className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 font-mono text-xs text-slate-800 dark:text-slate-200 overflow-x-auto max-h-48">
                {JSON.stringify(pendingArgs, null, 2)}
              </pre>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-800 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmChecked}
                onChange={(e) => setConfirmChecked(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-rose-700 focus:ring-rose-500"
              />
              <span>I understand this is a real action</span>
            </label>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!confirmChecked || running}
                onClick={() => void executeTool(pendingArgs, true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-50 text-white px-4 py-2 text-xs font-medium cursor-pointer"
              >
                {running && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                Yes, run it
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
