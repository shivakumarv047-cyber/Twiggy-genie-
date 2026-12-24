import 'dotenv/config';

const nodeEnv = process.env.NODE_ENV ?? 'development';

const rawGeminiKey = (process.env.GEMINI_API_KEY ?? '').trim();
const isPlaceholder = (val: string) =>
  !val ||
  val.toUpperCase().includes('PASTE_YOUR_') ||
  val.toLowerCase().includes('replace-with-');

export const config = {
  port: Number(process.env.PORT ?? 4000),
  nodeEnv,
  databaseUrl: process.env.DATABASE_URL ?? '',
  jwtSecret:
    process.env.JWT_SECRET ??
    (nodeEnv === 'production' ? '' : 'dev-only-insecure-secret-change-in-env-32chars'),
  llmProvider: 'google' as const,
  geminiApiKey: isPlaceholder(rawGeminiKey) ? '' : rawGeminiKey,
  geminiModel: (process.env.GEMINI_MODEL ?? 'gemini-3.5-flash-lite').trim(),
  geminiInputPricePer1M: Number(process.env.GEMINI_INPUT_PRICE_PER_1M ?? 0.3),
  geminiOutputPricePer1M: Number(process.env.GEMINI_OUTPUT_PRICE_PER_1M ?? 2.5),
  corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:3000')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  backendPublicUrl: (process.env.BACKEND_PUBLIC_URL ?? `http://localhost:${process.env.PORT ?? 4000}`).replace(/\/+$/, ''),
  frontendPublicUrl: (process.env.FRONTEND_PUBLIC_URL ?? 'http://localhost:3000').replace(/\/+$/, ''),
  previewTtlSeconds: Number(process.env.PREVIEW_TTL_SECONDS ?? 600),
  orderSimStepMs: Number(process.env.ORDER_SIM_STEP_MS ?? 8000),
  useInMemoryDb: process.env.USE_IN_MEMORY_DB === 'true',
  highValueThreshold: 2000,
  deliveryFeeFlat: 35,
  freeDeliveryAbove: 499,
};

export function assertProdConfig(): void {
  if (config.nodeEnv === 'production' && !config.jwtSecret) {
    throw new Error('JWT_SECRET must be set in production.');
  }
  if (!config.useInMemoryDb && !config.databaseUrl) {
    console.warn(
      '[config] DATABASE_URL is not set. Set DATABASE_URL for Neon PostgreSQL (or USE_IN_MEMORY_DB=true for local/test mode).'
    );
  }
}
