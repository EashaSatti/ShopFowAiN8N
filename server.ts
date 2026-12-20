import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { authRouter } from './server/auth.ts';
import { chatRouter } from './server/chat.ts';
import { healthRouter } from './server/health.ts';
import { mcpRouter } from './server/mcp.ts';
import { productsRouter } from './server/products.ts';
import { AppError, sendError } from './server/shared.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const isProduction = process.env.NODE_ENV === 'production';

async function startServer(): Promise<void> {
  const app = express();

  // Trust reverse proxy headers for accurate client IPs in rate limiting
  app.set('trust proxy', 1);

  // Security headers — keep iframe embedding permissive for AI Studio preview
  app.use(
    helmet({
      frameguard: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:', 'https://picsum.photos', 'https://fastly.picsum.photos'],
          connectSrc: ["'self'"],
          frameAncestors: ['*'],
          baseUri: ["'self'"],
          objectSrc: ["'none'"],
        },
      },
    }),
  );

  // Strict body size limit
  app.use(express.json({ limit: '256kb' }));

  // Minimal request logging — never log secrets, headers, query values, or full external URLs
  app.use((req: Request, res: Response, next: NextFunction) => {
    const start = Date.now();
    res.on('finish', () => {
      if (req.path.startsWith('/api/')) {
        const ms = Date.now() - start;
        console.log(`[api] ${req.method} ${req.path} -> ${res.statusCode} (${ms}ms)`);
      }
    });
    next();
  });

  // Independent feature API routers
  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/products', productsRouter);
  app.use('/api/chat', chatRouter);
  app.use('/api/mcp', mcpRouter);

  // Unknown API routes return consistent JSON error envelope
  app.use('/api', (_req: Request, res: Response) => {
    sendError(res, 404, 'NOT_FOUND', 'API endpoint not found.');
  });

  // Serve frontend (Vite middleware in dev, static dist in production)
  const distPath = path.resolve(__dirname, 'dist');
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    app.get('/', (_req: Request, res: Response) => {
      res.status(503).send('Production build not found. Run npm run build first.');
    });
  }

  // Central error-handling middleware
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) return;
    if (err instanceof AppError) {
      sendError(res, err.status, err.code, err.message);
      return;
    }
    if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.parse.failed') {
      sendError(res, 400, 'INVALID_JSON', 'Request body contains invalid JSON.');
      return;
    }
    const msg = err instanceof Error ? err.message : 'Unexpected server error.';
    console.error('[server] unhandled error:', msg);
    sendError(res, 500, 'INTERNAL_ERROR', 'An unexpected error occurred. Please try again.');
  });

  app.listen(PORT, HOST, () => {
    console.log(`ShopFlow AI Console server listening on http://${HOST}:${PORT} (${isProduction ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err instanceof Error ? err.message : err);
  process.exit(1);
});
