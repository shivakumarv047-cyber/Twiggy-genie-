import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmetModule from 'helmet';
const helmet = (
  typeof helmetModule === 'function'
    ? helmetModule
    : (helmetModule as unknown as { default: typeof helmetModule }).default
) as unknown as (options?: Record<string, unknown>) => express.RequestHandler;
import { config } from './config.js';
import { handleMcpHttpRequest } from './mcp/server.js';
import { errorHandler } from './middleware/errorHandler.js';
import { apiRouter } from './routes/api.js';

export function createApp() {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (config.corsOrigins.includes('*') || config.corsOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, true); // allow MCP Inspector & dev clients cleanly
      },
      credentials: true,
      allowedHeaders: ['Content-Type', 'Authorization', 'Mcp-Session-Id', 'Last-Event-ID'],
      exposedHeaders: ['Mcp-Session-Id'],
    })
  );

  app.use(express.json({ limit: '1mb' }));

  app.use(
    '/api',
    rateLimit({
      windowMs: 60 * 1000,
      limit: 300,
      standardHeaders: true,
      legacyHeaders: false,
    })
  );

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'twiggy-genie-backend',
      provider: config.llmProvider,
      model: config.geminiModel,
      geminiConfigured: Boolean(config.geminiApiKey),
      dbMode: config.useInMemoryDb ? 'memory' : 'postgresql',
      timestamp: new Date().toISOString(),
    });
  });

  // Remote Streamable HTTP MCP Server endpoint
  app.all('/mcp', handleMcpHttpRequest);

  // REST API routes
  app.use('/api', apiRouter);

  // Error handling middleware
  app.use(errorHandler);

  return app;
}
