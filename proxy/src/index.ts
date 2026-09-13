import { serve } from '@hono/node-server';

import { createApp } from './app.js';
import { createClaude } from './claude.js';
import { createRateLimiter } from './rateLimit.js';
import { createTts } from './tts.js';

const port = Number(process.env.PORT ?? 8787);
const quota = Number(process.env.DAILY_QUOTA ?? 50);

for (const key of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY']) {
  if (!process.env[key]) {
    console.error(`${key} manquante`);
    process.exit(1);
  }
}

const app = createApp({
  claude: createClaude(),
  tts: createTts(),
  limiter: createRateLimiter(quota),
  log: (line) => console.log(line),
});

serve({ fetch: app.fetch, port }, () => console.log(`praktis-proxy sur :${port}`));
