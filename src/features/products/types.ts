export interface Product {
  sku: string;
  name: string;
  price: number;
  stock: number;
  reorderLevel: number | null;
  details: string;
  warranty: string;
  supplier: string;
  category: string;
  categoryCode: string;
  lowStockWarning: boolean;
  restockNote: string | null;
}

export interface ProductsResponseData {
  products: Product[];
  count: number;
  generatedAt: string;
  cached: boolean;
  toolUsed: string;
  warnings: string[];
}

export type StockStatus = 'in' | 'low' | 'out';
export type StockFilter = 'all' | StockStatus;
export type SortOption = 'default' | 'price-asc' | 'price-desc' | 'name-asc' | 'stock-desc' | 'stock-asc';
