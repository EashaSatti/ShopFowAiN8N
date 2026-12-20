import { AlertTriangle, RefreshCw, Search } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../../shared/api';
import { EmptyState, ErrorBanner, InfoNote } from '../../shared/components/FeedbackStates';
import { ProductCard } from './ProductCard';
import { ProductQuickView } from './ProductQuickView';
import type { Product, ProductsResponseData, SortOption, StockFilter } from './types';
import { getStockStatus } from './utils';

const CATEGORIES = [
  'All',
  'Electronics & Accessories',
  'Fashion',
  'Home & Kitchen',
  'Beauty & Personal Care',
  'Stationery',
  'Fitness',
];

function ProductSkeletonGrid() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
      {Array.from({ length: 8 }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden animate-pulse"
        >
          <div className="aspect-[3/2] bg-slate-200 dark:bg-slate-800" />
          <div className="p-4 space-y-3">
            <div className="h-3 w-2/3 bg-slate-200 dark:bg-slate-800 rounded" />
            <div className="h-4 w-5/6 bg-slate-200 dark:bg-slate-800 rounded" />
            <div className="h-6 w-1/2 bg-slate-200 dark:bg-slate-800 rounded" />
            <div className="h-8 w-full bg-slate-200 dark:bg-slate-800 rounded-lg mt-4" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ProductsPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<ProductsResponseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('default');
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);

  const loadProducts = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    const res = await apiRequest<ProductsResponseData>(
      `/api/products${forceRefresh ? '?refresh=true' : ''}`,
    );

    if (res.ok) {
      setData(res.data);
    } else {
      setError({ code: res.code, message: res.message });
    }

    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    void loadProducts(false);
  }, [loadProducts]);

  const products = data?.products ?? [];

  const summary = useMemo(() => {
    let inStock = 0;
    let lowStock = 0;
    let outOfStock = 0;
    for (const p of products) {
      const s = getStockStatus(p);
      if (s === 'in') inStock++;
      else if (s === 'low') lowStock++;
      else outOfStock++;
    }
    return { total: products.length, inStock, lowStock, outOfStock };
  }, [products]);

  const availableCategories = useMemo(() => {
    const present = new Set(products.map((p) => p.category));
    const ordered = CATEGORIES.filter((c) => c === 'All' || present.has(c));
    for (const cat of present) {
      if (!ordered.includes(cat)) ordered.push(cat);
    }
    return ordered;
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (stockFilter !== 'all' && getStockStatus(p) !== stockFilter) return false;
      if (q) {
        const matchName = p.name.toLowerCase().includes(q);
        const matchSku = p.sku.toLowerCase().includes(q);
        const matchSupplier = p.supplier.toLowerCase().includes(q);
        if (!matchName && !matchSku && !matchSupplier) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'price-asc') sorted.sort((a, b) => a.price - b.price);
    else if (sortBy === 'price-desc') sorted.sort((a, b) => b.price - a.price);
    else if (sortBy === 'name-asc') sorted.sort((a, b) => a.name.localeCompare(b.name));
    else if (sortBy === 'stock-asc') sorted.sort((a, b) => a.stock - b.stock);
    else if (sortBy === 'stock-desc') sorted.sort((a, b) => b.stock - a.stock);
    return sorted;
  }, [products, search, selectedCategory, stockFilter, sortBy]);

  const handleResetFilters = (): void => {
    setSearch('');
    setSelectedCategory('All');
    setStockFilter('all');
    setSortBy('default');
  };

  const handleAskAssistant = (product: Product): void => {
    const prompt = `Tell me about ${product.name} (${product.sku})`;
    setActiveProduct(null);
    navigate(`/chat?prefill=${encodeURIComponent(prompt)}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Product Catalogue
          </h1>
          <div className="mt-2">
            <InfoNote>Products are read live from the ShopFlow knowledge base.</InfoNote>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadProducts(true)}
          disabled={loading || refreshing}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 text-slate-800 dark:text-slate-100 px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
          {refreshing ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {/* Summary bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total products</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {loading && !data ? '—' : summary.total}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">In stock</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {loading && !data ? '—' : summary.inStock}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-amber-700 dark:text-amber-400">Low stock</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {loading && !data ? '—' : summary.lowStock}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-rose-700 dark:text-rose-400">Out of stock</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {loading && !data ? '—' : summary.outOfStock}
          </p>
        </div>
      </div>

      {/* Warnings */}
      {data && data.warnings.length > 0 && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-xs text-amber-900 dark:text-amber-200 space-y-1">
            {data.warnings.map((w, i) => (
              <p key={i}>{w}</p>
            ))}
          </div>
        </div>
      )}

      {/* Error state */}
      {error && (
        <ErrorBanner
          title="Could not load products"
          message={error.message}
          code={error.code}
          onRetry={() => void loadProducts(true)}
          retrying={refreshing}
          showSetupLink
        />
      )}

      {/* Toolbar */}
      {!error && (
        <div className="space-y-3">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by product name, SKU, or supplier..."
                aria-label="Search products"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-4 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <select
                value={stockFilter}
                onChange={(e) => setStockFilter(e.target.value as StockFilter)}
                aria-label="Filter by stock status"
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              >
                <option value="all">All stock</option>
                <option value="in">In stock</option>
                <option value="low">Low stock</option>
                <option value="out">Out of stock</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                aria-label="Sort products"
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              >
                <option value="default">Category & SKU</option>
                <option value="price-asc">Price: low to high</option>
                <option value="price-desc">Price: high to low</option>
                <option value="name-asc">Name: A to Z</option>
                <option value="stock-desc">Stock: high to low</option>
                <option value="stock-asc">Stock: low to high</option>
              </select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {availableCategories.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-700 text-white'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {data && (
              <p className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
                Showing {filteredProducts.length} of {products.length} products
                {data.cached ? ' · cached' : ''}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Grid / Loading / Empty */}
      {loading && !data ? (
        <ProductSkeletonGrid />
      ) : !error && products.length === 0 ? (
        <EmptyState
          title="No products found in knowledge base"
          description="The knowledge-base search returned no product entries. If your vector store was recently cleared, re-run the indexing workflow in n8n and refresh."
          actionLabel="Refresh catalogue"
          onAction={() => void loadProducts(true)}
        />
      ) : !error && filteredProducts.length === 0 ? (
        <EmptyState
          title="No matching products"
          description="Try clearing your search query or adjusting the category and stock filters."
          actionLabel="Clear filters"
          onAction={handleResetFilters}
        />
      ) : !error ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {filteredProducts.map((product) => (
            <ProductCard
              key={product.sku}
              product={product}
              onQuickView={setActiveProduct}
            />
          ))}
        </div>
      ) : null}

      {data && (
        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          Last loaded {new Date(data.generatedAt).toLocaleString()}
        </p>
      )}

      {activeProduct && (
        <ProductQuickView
          product={activeProduct}
          onClose={() => setActiveProduct(null)}
          onAskAssistant={handleAskAssistant}
        />
      )}
    </div>
  );
}
