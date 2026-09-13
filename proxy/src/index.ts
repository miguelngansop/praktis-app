import { serve } from '@hono/node-server';

import { createApp } from './app.js';
import { createClaude, UpstreamError, type ClaudeService } from './claude.js';
import { createRateLimiter } from './rateLimit.js';
import { createTts } from './tts.js';

const port = Number(process.env.PORT ?? 8787);
const quota = Number(process.env.DAILY_QUOTA ?? 50);

if (!process.env.OPENAI_API_KEY) {
  console.error('OPENAI_API_KEY manquante');
  process.exit(1);
}

// Sans clé Claude, les routes texte répondent 503 : la voix reste utilisable seule.
const unconfigured = (): never => {
  throw new UpstreamError(503, 'IA texte non configurée (ANTHROPIC_API_KEY manquante)');
};
const claude: ClaudeService = process.env.ANTHROPIC_API_KEY
  ? createClaude()
  : {
      polishContext: async () => unconfigured(),
      generateModel: async () => unconfigured(),
      modifyModel: async () => unconfigured(),
    };
if (!process.env.ANTHROPIC_API_KEY)
  console.warn(
    'ANTHROPIC_API_KEY absente : /polish-context, /generate-model et /modify-model répondront 503',
  );

const app = createApp({
  claude,
  tts: createTts(),
  limiter: createRateLimiter(quota),
  log: (line) => console.log(line),
});

serve({ fetch: app.fetch, port }, () => console.log(`praktis-proxy sur :${port}`));
