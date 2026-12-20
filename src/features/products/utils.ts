import type { Product, StockStatus } from './types';

export function formatPkr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `PKR ${safe.toLocaleString('en-PK')}`;
}

export function getStockStatus(product: Product): StockStatus {
  if (product.stock <= 0) return 'out';
  if (product.reorderLevel !== null && product.stock <= product.reorderLevel) {
    return 'low';
  }
  if (product.lowStockWarning) return 'low';
  return 'in';
}

export function getStockLabel(product: Product): string {
  const status = getStockStatus(product);
  if (status === 'out') return 'Out of stock';
  if (status === 'low') return `Low stock (${product.stock} left)`;
  return 'In stock';
}

export function getProductInitials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => /[a-zA-Z0-9]/.test(w));
  if (words.length === 0) return 'SF';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function getProductImageUrl(sku: string): string {
  return `https://picsum.photos/seed/${encodeURIComponent(sku)}/600/400`;
}
