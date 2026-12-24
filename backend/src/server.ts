import { createApp } from './app.js';
import { assertProdConfig, config } from './config.js';
import { orderSimulator } from './simulator/orderSimulator.js';

assertProdConfig();

const app = createApp();
const server = app.listen(config.port, () => {
  console.log(`Twiggy Genie backend listening on http://localhost:${config.port}`);
  console.log(`  REST API:    http://localhost:${config.port}/api`);
  console.log(`  MCP Server:  http://localhost:${config.port}/mcp`);
  console.log(`  DB Mode:     ${config.useInMemoryDb ? 'in-memory (dev/test)' : 'PostgreSQL (Prisma)'}`);
  console.log(`  LLM:         ${config.llmProvider} / ${config.geminiModel} (${config.geminiApiKey ? 'configured' : 'MISSING GEMINI_API_KEY'})`);
});

function shutdown() {
  orderSimulator.stopAll();
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
