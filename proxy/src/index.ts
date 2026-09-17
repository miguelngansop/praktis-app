import { serve } from '@hono/node-server';
import { join } from 'node:path';

import { createApp } from './app.js';
import { createDiskBlobStore } from './blobStore.js';
import { createCredits } from './credits.js';
import { createRealtime, REALTIME_MODEL_DEFAULT } from './realtime.js';
import { configFromEnv, createTextAi } from './textAi.js';
import { createTts } from './tts.js';
import { createFileUsageStore } from './usageStore.js';

const env = process.env;
const port = Number(env.PORT ?? 8787);
const num = (v: string | undefined, d: number) => (v && Number.isFinite(Number(v)) ? Number(v) : d);

if (!env.OPENAI_API_KEY) {
  console.error('OPENAI_API_KEY manquante');
  process.exit(1);
}

const dataDir = env.DATA_DIR || join(process.cwd(), 'data');
const credits = createCredits({
  dailyPerDevice: num(env.DAILY_CREDITS, 60),
  dailyBudget: num(env.DAILY_BUDGET_CREDITS, 5000),
  monthlyBudget: num(env.MONTHLY_BUDGET_CREDITS, 100_000),
  store: createFileUsageStore(join(dataDir, 'usage.json')),
});

const app = createApp({
  textAi: createTextAi(undefined, configFromEnv(env)),
  tts: createTts(),
  realtime:
    env.REALTIME_DISABLED === '1'
      ? undefined
      : createRealtime(undefined, env.REALTIME_MODEL || REALTIME_MODEL_DEFAULT),
  credits,
  ttsStore: createDiskBlobStore(join(dataDir, 'tts'), num(env.TTS_CACHE_MB, 200) * 1024 * 1024),
  log: (line) => console.log(line),
});

serve({ fetch: app.fetch, port }, () => {
  const u = credits.usage();
  console.log(`praktis-proxy sur :${port} — conso jour ${u.day} / mois ${u.month} crédits`);
});
