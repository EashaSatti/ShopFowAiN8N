import {
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Plus,
  RotateCcw,
  Send,
  ShoppingBag,
  StopCircle,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import ReactMarkdown from 'react-markdown';
import { useSearchParams } from 'react-router-dom';
import remarkGfm from 'remark-gfm';
import { apiRequest } from '../../shared/api';
import { ErrorBanner, InfoNote } from '../../shared/components/FeedbackStates';
import { OrderModal } from './OrderModal';
import { getOrCreateSessionId, resetSessionId } from './session';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

interface ChatResponseData {
  reply: string;
  durationMs: number;
}

const MAX_LENGTH = 1000;

const QUICK_CHIPS = [
  'What is available?',
  'Items under PKR 3,000',
  'Low stock items?',
  'Delivery charges',
  'Payment methods',
];

function looksLikeOrderSummary(text: string): boolean {
  const lower = text.toLowerCase();
  const hasSummary = lower.includes('order summary') || (lower.includes('total') && lower.includes('pkr'));
  const asksConfirm = lower.includes('confirm');
  return hasSummary && asksConfirm;
}

function makeMessageId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function ChatPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [sessionId, setSessionId] = useState<string>(() => getOrCreateSessionId());
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [error, setError] = useState<{ code: string; message: string; lastPrompt: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [orderModalOpen, setOrderModalOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Support ?prefill=... coming from the Products page (never auto-sends)
  useEffect(() => {
    const prefill = searchParams.get('prefill');
    if (prefill) {
      setInput(prefill.slice(0, MAX_LENGTH));
      const next = new URLSearchParams(searchParams);
      next.delete('prefill');
      setSearchParams(next, { replace: true });
      textareaRef.current?.focus();
    }
  }, [searchParams, setSearchParams]);

  // Auto-scroll when messages or sending status update
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  // Elapsed timer while waiting for n8n agent
  useEffect(() => {
    if (!sending) {
      setElapsedSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [sending]);

  // Abort any in-flight request on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const sendMessage = async (rawText: string, appendUserBubble = true): Promise<void> => {
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;
    if (trimmed.length > MAX_LENGTH) {
      setError({
        code: 'TOO_LONG',
        message: `Messages must be ${MAX_LENGTH} characters or fewer.`,
        lastPrompt: trimmed.slice(0, MAX_LENGTH),
      });
      return;
    }

    setError(null);
    if (appendUserBubble) {
      const userMsg: ChatMessage = {
        id: makeMessageId(),
        role: 'user',
        content: trimmed,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setInput('');
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setSending(true);

    const res = await apiRequest<ChatResponseData>('/api/chat', {
      method: 'POST',
      body: { message: trimmed, sessionId },
      signal: controller.signal,
    });

    abortRef.current = null;
    setSending(false);

    if (res.ok) {
      const assistantMsg: ChatMessage = {
        id: makeMessageId(),
        role: 'assistant',
        content: res.data.reply,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } else if (res.aborted) {
      setError({
        code: 'ABORTED',
        message: 'Request cancelled. You can edit your message or retry.',
        lastPrompt: trimmed,
      });
    } else {
      setError({
        code: res.code,
        message: res.message,
        lastPrompt: trimmed,
      });
    }
  };

  const handleSubmit = (e: FormEvent): void => {
    e.preventDefault();
    void sendMessage(input, true);
  };

  const handleTextareaKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input, true);
    }
  };

  const handleCancel = (): void => {
    abortRef.current?.abort();
  };

  const handleNewChat = (): void => {
    abortRef.current?.abort();
    const nextId = resetSessionId();
    setSessionId(nextId);
    setMessages([]);
    setError(null);
    setSending(false);
    setInput('');
  };

  const handleCopy = async (msg: ChatMessage): Promise<void> => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      window.setTimeout(() => setCopiedId((curr) => (curr === msg.id ? null : curr)), 1800);
    } catch {
      // Clipboard may be restricted in some browsers
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-11.5rem)] min-h-[540px] max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Chat Assistant
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            ShopFlow AI sales & support · session <span className="font-mono">{sessionId.slice(0, 8)}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setOrderModalOpen(true)}
            disabled={sending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
            Place an order
          </button>
          <button
            type="button"
            onClick={handleNewChat}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white px-3.5 py-2 text-xs font-medium text-white dark:text-slate-900 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            New chat
          </button>
        </div>
      </div>

      {/* Message thread */}
      <div className="flex-1 overflow-y-auto py-5 space-y-4">
        {messages.length === 0 && !sending && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 text-center my-4">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Ask ShopFlow AI about products, stock, or policies
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              Replies typically take 20–180 seconds while the agent searches the catalogue and prepares an answer.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              {QUICK_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => void sendMessage(chip, true)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                >
                  {chip}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setOrderModalOpen(true)}
                className="rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 dark:hover:bg-sky-900/60 px-3 py-1.5 text-xs font-medium text-sky-800 dark:text-sky-300 transition-colors cursor-pointer"
              >
                Place an order
              </button>
            </div>
          </div>
        )}

        {messages.map((msg, idx) => {
          const isUser = msg.role === 'user';
          const isLastAssistant = !isUser && idx === messages.length - 1;
          const showConfirmOrder = isLastAssistant && !sending && looksLikeOrderSummary(msg.content);

          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[92%] sm:max-w-[82%] rounded-2xl px-4 py-3 ${
                  isUser
                    ? 'bg-sky-700 text-white'
                    : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100'
                }`}
              >
                {isUser ? (
                  <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{msg.content}</p>
                ) : (
                  <div className="chat-markdown break-words">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                  </div>
                )}
              </div>

              <div className="mt-1.5 px-1 flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                <span>
                  {isUser ? 'You' : 'ShopFlow AI'} ·{' '}
                  {new Date(msg.timestamp).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopy(msg)}
                  aria-label="Copy message"
                  className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-200 transition-colors cursor-pointer"
                >
                  {copiedId === msg.id ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>

              {showConfirmOrder && (
                <button
                  type="button"
                  onClick={() => void sendMessage('Yes, confirm', true)}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2 text-xs font-medium transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Confirm order
                </button>
              )}
            </div>
          );
        })}

        {sending && (
          <div className="flex flex-col items-start">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 flex flex-wrap items-center gap-3">
              <Loader2 className="w-4 h-4 text-sky-600 dark:text-sky-400 animate-spin" aria-hidden="true" />
              <span className="text-sm text-slate-700 dark:text-slate-200">
                {elapsedSeconds >= 15
                  ? `Still working... (${elapsedSeconds}s)`
                  : `ShopFlow AI is thinking... (${elapsedSeconds}s)`}
              </span>
              <button
                type="button"
                onClick={handleCancel}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <StopCircle className="w-3.5 h-3.5" aria-hidden="true" />
                Cancel
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="pt-1">
            <ErrorBanner
              title={error.code === 'ABORTED' ? 'Request cancelled' : 'Assistant reply failed'}
              message={error.message}
              code={error.code}
              onRetry={() => void sendMessage(error.lastPrompt, false)}
              retrying={sending}
              showSetupLink={error.code === 'CONFIG_MISSING' || error.code === 'NOT_FOUND'}
            />
            <button
              type="button"
              onClick={() => {
                setInput(error.lastPrompt);
                setError(null);
                textareaRef.current?.focus();
              }}
              className="mt-2 inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              Restore message to editor
            </button>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Quick chips bar when conversation is active */}
      {messages.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-2">
          {QUICK_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={sending}
              onClick={() => void sendMessage(chip, true)}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              {chip}
            </button>
          ))}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2"
      >
        <textarea
          ref={textareaRef}
          rows={2}
          maxLength={MAX_LENGTH}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleTextareaKeyDown}
          placeholder="Ask about products, prices, stock levels, delivery, or policies..."
          aria-label="Message to ShopFlow AI"
          disabled={sending}
          className="w-full resize-none bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none disabled:opacity-60"
        />
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {input.length}/{MAX_LENGTH} · Enter to send, Shift+Enter for newline
          </span>
          <button
            type="submit"
            disabled={sending || input.trim().length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            Send
          </button>
        </div>
      </form>

      <div className="mt-2.5">
        <InfoNote>Orders are saved to Google Sheets and a confirmation email is sent after you confirm.</InfoNote>
      </div>

      {orderModalOpen && (
        <OrderModal
          onClose={() => setOrderModalOpen(false)}
          onSubmitDraft={(composed) => void sendMessage(composed, true)}
        />
      )}
    </div>
  );
}
