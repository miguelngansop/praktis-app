import { serve } from '@hono/node-server';
import { join } from 'node:path';

import { ADMIN_TOKEN_MIN_LENGTH } from './admin.js';
import { createApp } from './app.js';
import { createClerkAuth, createDeviceAuth } from './auth.js';
import { createDiskBlobStore } from './blobStore.js';
import { createCredits } from './credits.js';
import { createRevenueCatEntitlements, createStaticEntitlements } from './entitlements.js';
import { connect, type Connection } from './db/client.js';
import { createDbLibrary, seedLibrary, type LibraryAdmin } from './db/library.js';
import { createPgUsageStore } from './db/usage.js';
import {
  createStaticLibrary,
  loadLibraries,
  warmLibraryAudio,
  type LibrarySource,
} from './library.js';
import { createRealtime, REALTIME_MODEL_DEFAULT } from './realtime.js';
import { configFromEnv, createTextAi } from './textAi.js';
import { createTts } from './tts.js';
import { createFileUsageStore, readUsageFile, type UsageStore } from './usageStore.js';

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
const usageFile = join(dataDir, 'usage.json');
const libraryDir = env.LIBRARY_DIR || join(process.cwd(), 'content', 'library');

// Avec DATABASE_URL : bibliothèque éditable et compteurs en Postgres. Sans : fichiers.
let connection: Connection | undefined;
let libraries: LibrarySource;
let libraryAdmin: LibraryAdmin | undefined;
let usageStore: UsageStore;
if (env.DATABASE_URL) {
  connection = await connect(env.DATABASE_URL, { log: (l) => console.warn(l) });
  // Les fichiers ne sont plus qu'une semence : un fichier cassé est signalé et ignoré, il ne
  // doit pas empêcher le proxy de démarrer alors que la base sert déjà le catalogue.
  const seeds = loadLibraries(libraryDir, {
    onError: (name, e) => console.warn(`bibliothèque : ${name} ignoré (${e.message})`),
  });
  const seeded = await seedLibrary(connection.db, [...seeds.values()]);
  if (seeded.length) console.log(`bibliothèque : ${seeded.join(', ')} importé depuis les fichiers`);
  const dbLibrary = createDbLibrary(connection.db, { log: (l) => console.warn(l) });
  libraries = dbLibrary;
  libraryAdmin = dbLibrary;
  usageStore = await createPgUsageStore(connection.db, {
    seed: () => readUsageFile(usageFile),
    log: (l) => console.warn(l),
  });
} else {
  // Sans base, ces fichiers sont ce qui est servi : un fichier invalide doit tout arrêter.
  libraries = createStaticLibrary(loadLibraries(libraryDir));
  usageStore = createFileUsageStore(usageFile);
}

const adminToken = env.ADMIN_TOKEN ?? '';
const adminEnabled = !!libraryAdmin && adminToken.length >= ADMIN_TOKEN_MIN_LENGTH;
if (adminToken && !libraryAdmin)
  console.warn('ADMIN_TOKEN ignoré : l’édition de la bibliothèque demande DATABASE_URL');
else if (libraryAdmin && !adminEnabled)
  console.warn(
    `ADMIN_TOKEN absent ou trop court (< ${ADMIN_TOKEN_MIN_LENGTH} caractères) : édition de la bibliothèque désactivée`,
  );

const credits = createCredits({
  dailyPerDevice: num(env.DAILY_CREDITS, 60),
  dailyPro: num(env.PRO_DAILY_CREDITS, 300),
  dailyBudget: num(env.DAILY_BUDGET_CREDITS, 5000),
  monthlyBudget: num(env.MONTHLY_BUDGET_CREDITS, 100_000),
  store: usageStore,
});

const tts = createTts();
const ttsStore = createDiskBlobStore(
  join(dataDir, 'tts'),
  num(env.TTS_CACHE_MB, 200) * 1024 * 1024,
);

const app = createApp({
  textAi: createTextAi(undefined, configFromEnv(env)),
  tts,
  realtime:
    env.REALTIME_DISABLED === '1'
      ? undefined
      : createRealtime(undefined, env.REALTIME_MODEL || REALTIME_MODEL_DEFAULT),
  credits,
  auth,
  entitlements,
  ttsStore,
  libraries,
  admin: adminEnabled ? { library: libraryAdmin!, token: adminToken } : undefined,
  log: (line) => console.log(line),
});

// Voix de la bibliothèque : synthétisées une fois, épinglées, servies sans crédit (L-04).
if (env.LIBRARY_WARM !== '0')
  void libraries
    .all()
    .then((catalogs) =>
      warmLibraryAudio({ catalogs, tts, store: ttsStore, log: (l) => console.log(l) }),
    )
    .catch((e: unknown) =>
      console.warn(`bibliothèque : voix non préparées (${(e as Error).message})`),
    );

const server = serve({ fetch: app.fetch, port }, () => {
  const u = credits.usage();
  const store = connection ? 'postgres' : 'fichiers';
  console.log(
    `praktis-proxy sur :${port} (${store}${adminEnabled ? ', édition active' : ''}) — conso jour ${u.day} / mois ${u.month} crédits`,
  );
});

// Arrêt (redéploiement Railway : SIGTERM) : on écrit les compteurs en attente avant de sortir.
let stopping = false;
async function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  console.log(`${signal} : arrêt`);
  server.close();
  try {
    await usageStore.flush?.();
    await connection?.close();
  } finally {
    process.exit(0);
  }
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
