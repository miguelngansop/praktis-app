import { serve } from '@hono/node-server';
import { join } from 'node:path';

import { createApp } from './app.js';
import { createClerkAuth, createDeviceAuth } from './auth.js';
import { createDiskBlobStore } from './blobStore.js';
import { createCredits } from './credits.js';
import { createRevenueCatEntitlements, createStaticEntitlements } from './entitlements.js';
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

// Sans CLERK_SECRET_KEY (ni CLERK_JWT_KEY), le proxy compte par appareil : mode développement.
const clerkConfigured = !!(env.CLERK_SECRET_KEY || env.CLERK_JWT_KEY);
const auth = clerkConfigured
  ? createClerkAuth({
      secretKey: env.CLERK_SECRET_KEY,
      jwtKey: env.CLERK_JWT_KEY,
      log: (line) => console.warn(line),
    })
  : createDeviceAuth();
const entitlements = env.REVENUECAT_SECRET_KEY
  ? createRevenueCatEntitlements({
      secretKey: env.REVENUECAT_SECRET_KEY,
      entitlement: env.REVENUECAT_ENTITLEMENT || 'praktis_pro',
      log: (line) => console.warn(line),
    })
  : createStaticEntitlements('free');
if (!clerkConfigured) console.warn('CLERK_SECRET_KEY absente : crédits comptés par appareil');
if (clerkConfigured && !env.REVENUECAT_SECRET_KEY)
  console.warn('REVENUECAT_SECRET_KEY absente : tout le monde au plan gratuit');

const dataDir = env.DATA_DIR || join(process.cwd(), 'data');
const credits = createCredits({
  dailyPerDevice: num(env.DAILY_CREDITS, 60),
  dailyPro: num(env.PRO_DAILY_CREDITS, 300),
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
  auth,
  entitlements,
  ttsStore: createDiskBlobStore(join(dataDir, 'tts'), num(env.TTS_CACHE_MB, 200) * 1024 * 1024),
  log: (line) => console.log(line),
});

serve({ fetch: app.fetch, port }, () => {
  const u = credits.usage();
  console.log(`praktis-proxy sur :${port} — conso jour ${u.day} / mois ${u.month} crédits`);
});
