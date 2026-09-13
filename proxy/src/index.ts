import { serve } from '@hono/node-server';

import { createApp } from './app.js';
import { createClaude } from './claude.js';
import { createRateLimiter } from './rateLimit.js';

const port = Number(process.env.PORT ?? 8787);
const quota = Number(process.env.DAILY_QUOTA ?? 50);

if (!process.env.ANTHROPIC_API_KEY) {
  console.error('ANTHROPIC_API_KEY manquante');
  process.exit(1);
}

const app = createApp({
  claude: createClaude(),
  limiter: createRateLimiter(quota),
  log: (line) => console.log(line),
});

serve({ fetch: app.fetch, port }, () => console.log(`praktis-proxy sur :${port}`));
