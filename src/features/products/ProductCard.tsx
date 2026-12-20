import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import { useState } from 'react';
import type { Product } from './types';
import { formatPkr, getProductImageUrl, getProductInitials, getStockLabel, getStockStatus } from './utils';

export function ProductCard({
  product,
  onQuickView,
}: {
  product: Product;
  onQuickView: (product: Product) => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const stockStatus = getStockStatus(product);
  const stockLabel = getStockLabel(product);

  return (
    <article className="flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden transition-colors hover:border-slate-300 dark:hover:border-slate-700">
      <button
        type="button"
        onClick={() => onQuickView(product)}
        aria-label={`Quick view ${product.name}`}
        className="relative aspect-[3/2] w-full bg-slate-100 dark:bg-slate-800 overflow-hidden text-left cursor-pointer"
      >
        {imgFailed ? (
          <div className="w-full h-full flex flex-col items-center justify-center bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 select-none">
            <span className="font-display text-3xl font-bold tracking-tight">
              {getProductInitials(product.name)}
            </span>
            <span className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400">
              {product.sku}
            </span>
          </div>
        ) : (
          <img
            src={getProductImageUrl(product.sku)}
            alt={product.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover transition-transform duration-300 hover:scale-[1.02]"
          />
        )}
      </button>

      <div className="p-4 flex-1 flex flex-col">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="truncate">{product.category}</span>
          <span className="font-mono shrink-0">{product.sku}</span>
        </div>

        <h3 className="mt-1.5 text-base font-semibold text-slate-900 dark:text-slate-100 line-clamp-2 leading-snug">
          {product.name}
        </h3>

        <div className="mt-3 flex items-baseline justify-between gap-2">
          <p className="font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {formatPkr(product.price)}
          </p>
          <span
            className={`inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap shrink-0 ${
              stockStatus === 'in'
                ? 'text-emerald-700 dark:text-emerald-400'
                : stockStatus === 'low'
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {stockStatus === 'in' && <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />}
            {stockStatus === 'low' && <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />}
            {stockStatus === 'out' && <XCircle className="w-3.5 h-3.5" aria-hidden="true" />}
            {stockLabel}
          </span>
        </div>

        <dl className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-start justify-between gap-2">
            <dt className="text-slate-500 dark:text-slate-500 shrink-0">Warranty</dt>
            <dd className="text-right truncate">{product.warranty || 'Not specified'}</dd>
          </div>
          <div className="flex items-start justify-between gap-2">
            <dt className="text-slate-500 dark:text-slate-500 shrink-0">Supplier</dt>
            <dd className="text-right truncate">{product.supplier || 'Not specified'}</dd>
          </div>
        </dl>

        <div className="mt-4 pt-1 mt-auto">
          <button
            type="button"
            onClick={() => onQuickView(product)}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 py-2 px-4 text-xs font-medium transition-colors cursor-pointer"
          >
            Quick view
          </button>
        </div>
      </div>
    </article>
  );
}
