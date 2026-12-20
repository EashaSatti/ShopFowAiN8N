import type { Request, Response } from 'express';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  buildQueryArgsForTool,
  extractTextFromToolResult,
  findKnowledgeBaseTool,
  normalizeTools,
  withMcpClient,
} from './mcpClient.ts';
import { AppError, sendError, sendOk } from './shared.ts';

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

interface ProductsPayload {
  products: Product[];
  count: number;
  generatedAt: string;
  cached: boolean;
  toolUsed: string;
  warnings: string[];
}

const PRODUCT_QUERIES = [
  'Electronics Accessories products SKU price stock',
  'Wireless Earbuds Bluetooth Speaker Charger Cable Power Bank Smart Watch Phone Stand',
  'Fashion products SKU price stock',
  'Polo T-Shirt Lawn Suit Hoodie Wallet Tote Bag',
  'Home Kitchen products SKU price stock',
  'Water Bottle Fry Pan Kettle Candle Bedsheet',
  'Beauty Personal Care products SKU price stock',
  'Face Serum Hair Oil Face Wash',
  'Stationery products SKU price stock',
  'Notebook Gel Pen',
  'Fitness products SKU price stock',
  'Yoga Mat Resistance Bands Dumbbell',
];

const CACHE_TTL_MS = 5 * 60 * 1000;
let cachedPayload: Omit<ProductsPayload, 'cached'> | null = null;
let cacheExpiresAt = 0;

function deriveCategory(code: string): string {
  const upper = code.toUpperCase();
  if (upper === 'EL') return 'Electronics & Accessories';
  if (upper === 'FA') return 'Fashion';
  if (upper === 'HK') return 'Home & Kitchen';
  if (upper === 'BT' || upper === 'BC') return 'Beauty & Personal Care';
  if (upper === 'ST') return 'Stationery';
  if (upper === 'FT' || upper === 'FO') return 'Fitness';
  return 'Other';
}

function stripFormatting(input: string): string {
  return input
    // Remove common unicode emojis & variation selectors
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    // Remove markdown bold/italic markers
    .replace(/\*\*/g, '')
    .replace(/\*/g, '')
    .trim();
}

function flattenTextFromPossibleJson(rawText: string): string {
  const trimmed = rawText.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      const chunks: string[] = [];
      const collect = (val: unknown): void => {
        if (typeof val === 'string') {
          chunks.push(val);
        } else if (Array.isArray(val)) {
          val.forEach(collect);
        } else if (val && typeof val === 'object') {
          const rec = val as Record<string, unknown>;
          if (typeof rec.pageContent === 'string') chunks.push(rec.pageContent);
          else if (typeof rec.text === 'string') chunks.push(rec.text);
          else if (typeof rec.content === 'string') chunks.push(rec.content);
          else if (rec.response) collect(rec.response);
          else if (rec.results) collect(rec.results);
          else if (rec.document) collect(rec.document);
          else Object.values(rec).forEach(collect);
        }
      };
      collect(parsed);
      if (chunks.length > 0) {
        return chunks.join('\n\n');
      }
    } catch {
      // Not valid JSON, treat as raw text
    }
  }
  return rawText;
}

function parseProductsFromText(rawText: string): Product[] {
  const cleanedSource = flattenTextFromPossibleJson(rawText)
    .replace(/\\n/g, '\n')
    .replace(/\r\n/g, '\n');

  // Match lines containing SKU: SF-XX-000 | Product Name
  const headerRegex = /(?:^\s*\d+[.)]?\s*)?(?:[-•*]\s*)?SKU\s*:\s*(SF-([A-Z]{2,3})-\d{3})\s*(?:\||-|–|—)\s*([^\n]+)/gim;
  const matches: Array<{ index: number; end: number; sku: string; code: string; name: string }> = [];

  let m: RegExpExecArray | null;
  while ((m = headerRegex.exec(cleanedSource)) !== null) {
    matches.push({
      index: m.index,
      end: headerRegex.lastIndex,
      sku: m[1].toUpperCase(),
      code: m[2].toUpperCase(),
      name: stripFormatting(m[3]).replace(/\s+/g, ' '),
    });
  }

  const parsed: Product[] = [];

  for (let i = 0; i < matches.length; i++) {
    const current = matches[i];
    const nextStart = i + 1 < matches.length ? matches[i + 1].index : cleanedSource.length;
    const block = cleanedSource.slice(current.end, nextStart);
    const cleanedBlock = stripFormatting(block);

    const priceMatch = cleanedBlock.match(/Price\s*:\s*(?:PKR|Rs\.?)?\s*([\d,]+(?:\.\d{1,2})?)/i);
    const price = priceMatch ? Number(priceMatch[1].replace(/,/g, '')) : 0;

    const stockMatch = cleanedBlock.match(/Stock\s*:\s*(\d+)\s*(?:units?|pcs?|items?)?/i);
    const stock = stockMatch ? Number(stockMatch[1]) : 0;

    const reorderMatch = cleanedBlock.match(/Reorder\s*level\s*:\s*(\d+)/i);
    const reorderLevel = reorderMatch ? Number(reorderMatch[1]) : null;

    const lowStockWarning = /LOW\s*STOCK/i.test(cleanedBlock);

    const restockMatch = cleanedBlock.match(/(?:expected\s*)?restock(?:\s*date)?\s*[:\-]?\s*([^\n]+)/i);
    const restockNote = restockMatch ? stripFormatting(restockMatch[1]).trim() : null;

    const detailsMatch = cleanedBlock.match(/Details?\s*:\s*([^\n]+)/i);
    const details = detailsMatch ? stripFormatting(detailsMatch[1]).replace(/\s+/g, ' ') : '';

    const warrantyMatch = cleanedBlock.match(/Warranty\s*:\s*([^\n]+)/i);
    const warranty = warrantyMatch ? stripFormatting(warrantyMatch[1]).replace(/\s+/g, ' ') : '';

    const supplierMatch = cleanedBlock.match(/Supplier\s*:\s*([^\n]+)/i);
    const supplier = supplierMatch ? stripFormatting(supplierMatch[1]).replace(/\s+/g, ' ') : '';

    if (!current.name) continue;

    parsed.push({
      sku: current.sku,
      name: current.name,
      price: Number.isFinite(price) ? price : 0,
      stock: Number.isFinite(stock) ? stock : 0,
      reorderLevel: reorderLevel !== null && Number.isFinite(reorderLevel) ? reorderLevel : null,
      details,
      warranty,
      supplier,
      category: deriveCategory(current.code),
      categoryCode: current.code,
      lowStockWarning,
      restockNote: restockNote && restockNote.length > 0 ? restockNote : null,
    });
  }

  return parsed;
}

function completenessScore(p: Product): number {
  let score = 0;
  if (p.price > 0) score += 2;
  if (p.details) score += 2;
  if (p.warranty) score += 1;
  if (p.supplier) score += 1;
  if (p.reorderLevel !== null) score += 1;
  if (p.restockNote) score += 1;
  return score;
}

const productsLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    sendError(
      res,
      429,
      'RATE_LIMITED',
      'Too many catalogue requests. Please wait a minute and try again.',
    );
  },
});

export const productsRouter = Router();

productsRouter.get('/', productsLimiter, async (req: Request, res: Response) => {
  const forceRefresh = req.query.refresh === 'true';

  if (!forceRefresh && cachedPayload && Date.now() < cacheExpiresAt) {
    sendOk(res, { ...cachedPayload, cached: true } satisfies ProductsPayload);
    return;
  }

  try {
    const warnings: string[] = [];

    const result = await withMcpClient(
      async (client) => {
        const listResult = await client.listTools();
        const tools = normalizeTools(listResult.tools ?? []);
        const kbTool = findKnowledgeBaseTool(tools);

        if (!kbTool) {
          throw new AppError(
            404,
            'KB_TOOL_NOT_FOUND',
            'No knowledge-base search tool was found on the MCP server. Verify the n8n "MCP server with RAG" workflow is published and exposes a vector/knowledge/store tool.',
          );
        }

        const bySku = new Map<string, Product>();

        for (const query of PRODUCT_QUERIES) {
          const args = buildQueryArgsForTool(kbTool, query);
          try {
            const callRes = await client.callTool({
              name: kbTool.name,
              arguments: args,
            });
            const text = extractTextFromToolResult(callRes);
            const entries = parseProductsFromText(text);
            console.log(`[products] query="${query}" entries=${entries.length}`);

            for (const entry of entries) {
              const existing = bySku.get(entry.sku);
              if (!existing || completenessScore(entry) > completenessScore(existing)) {
                bySku.set(entry.sku, entry);
              }
            }
          } catch (queryErr) {
            const msg = queryErr instanceof Error ? queryErr.message : 'search failed';
            console.warn(`[products] query="${query}" failed: ${msg}`);
            warnings.push(`Search "${query}" failed: ${msg}`);
          }
        }

        const products = Array.from(bySku.values()).sort((a, b) => {
          const catCmp = a.category.localeCompare(b.category);
          if (catCmp !== 0) return catCmp;
          return a.sku.localeCompare(b.sku);
        });

        return { products, toolUsed: kbTool.name };
      },
      { timeoutMs: 60_000, retryOnNetworkError: true, label: 'MCP server (products)' },
    );

    if (result.products.length === 0) {
      warnings.push(
        'No product entries were parsed from the knowledge base. If searches return nothing, re-run the indexing trigger in your n8n "MCP server with RAG" workflow.',
      );
    } else if (result.products.length < 15) {
      warnings.push(
        `Parsed ${result.products.length} products (fewer than the full ~25 catalogue). Some categories may be missing from the vector store or require re-indexing.`,
      );
    }

    const payload: Omit<ProductsPayload, 'cached'> = {
      products: result.products,
      count: result.products.length,
      generatedAt: new Date().toISOString(),
      toolUsed: result.toolUsed,
      warnings,
    };

    if (result.products.length > 0) {
      cachedPayload = payload;
      cacheExpiresAt = Date.now() + CACHE_TTL_MS;
    }

    sendOk(res, { ...payload, cached: false } satisfies ProductsPayload);
  } catch (err) {
    if (err instanceof AppError) {
      sendError(res, err.status, err.code, err.message);
      return;
    }
    sendError(
      res,
      502,
      'PRODUCTS_ERROR',
      'Unable to load products from the ShopFlow knowledge base. Please retry.',
    );
  }
});
