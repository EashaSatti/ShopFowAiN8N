import { AlertTriangle, CheckCircle2, MessageSquare, X, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Product } from './types';
import { formatPkr, getProductImageUrl, getProductInitials, getStockLabel, getStockStatus } from './utils';

export function ProductQuickView({
  product,
  onClose,
  onAskAssistant,
}: {
  product: Product;
  onClose: () => void;
  onAskAssistant: (product: Product) => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const stockStatus = getStockStatus(product);
  const stockLabel = getStockLabel(product);

  useEffect(() => {
    setImgFailed(false);
  }, [product.sku]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-view-title"
    >
      <div
        className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close quick view"
          className="absolute top-3 right-3 z-10 inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="aspect-[16/9] w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          {imgFailed ? (
            <div className="w-full h-full flex flex-col items-center justify-center bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              <span className="font-display text-5xl font-bold tracking-tight">
                {getProductInitials(product.name)}
              </span>
              <span className="mt-2 font-mono text-sm text-slate-500 dark:text-slate-400">
                {product.sku}
              </span>
            </div>
          ) : (
            <img
              src={getProductImageUrl(product.sku)}
              alt={product.name}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          )}
        </div>

        <div className="p-6">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>{product.category}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{product.sku}</span>
          </div>

          <h2
            id="quick-view-title"
            className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100"
          >
            {product.name}
          </h2>

          <div className="mt-3 flex flex-wrap items-center gap-4">
            <span className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {formatPkr(product.price)}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 text-sm font-medium ${
                stockStatus === 'in'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : stockStatus === 'low'
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-rose-700 dark:text-rose-400'
              }`}
            >
              {stockStatus === 'in' && <CheckCircle2 className="w-4 h-4" aria-hidden="true" />}
              {stockStatus === 'low' && <AlertTriangle className="w-4 h-4" aria-hidden="true" />}
              {stockStatus === 'out' && <XCircle className="w-4 h-4" aria-hidden="true" />}
              {stockLabel}
            </span>
          </div>

          {product.details && (
            <p className="mt-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {product.details}
            </p>
          )}

          {product.restockNote && (
            <div className="mt-4 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
              Restock info: {product.restockNote}
            </div>
          )}

          <dl className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4 pt-5 border-t border-slate-200 dark:border-slate-800 text-sm">
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Stock on hand</dt>
              <dd className="mt-0.5 font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                {product.stock} unit{product.stock === 1 ? '' : 's'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Reorder level</dt>
              <dd className="mt-0.5 font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                {product.reorderLevel !== null ? `${product.reorderLevel} units` : 'Not specified'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Warranty</dt>
              <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                {product.warranty || 'Not specified'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Supplier</dt>
              <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                {product.supplier || 'Not specified'}
              </dd>
            </div>
          </dl>

          <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => onAskAssistant(product)}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white px-5 py-2.5 text-sm font-medium transition-colors cursor-pointer"
            >
              <MessageSquare className="w-4 h-4" aria-hidden="true" />
              Ask the assistant about this product
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
