import { serve } from '@hono/node-server';

import { createApp } from './app.js';
import { createRateLimiter } from './rateLimit.js';
import { createTextAi } from './textAi.js';
import { createTts } from './tts.js';

const port = Number(process.env.PORT ?? 8787);
const quota = Number(process.env.DAILY_QUOTA ?? 50);

if (!process.env.OPENAI_API_KEY) {
  console.error('OPENAI_API_KEY manquante');
  process.exit(1);
}

const app = createApp({
  textAi: createTextAi(),
  tts: createTts(),
  limiter: createRateLimiter(quota),
  log: (line) => console.log(line),
});

serve({ fetch: app.fetch, port }, () => console.log(`praktis-proxy sur :${port}`));
