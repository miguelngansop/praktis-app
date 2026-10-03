import { getSessionToken } from '@/auth/token';

import { createHttpAiClient } from './httpClient';
import { createHttpLibraryClient, createMockLibraryClient, type LibraryClient } from './library';
import { createMockAiClient } from './mockClient';
import { createHttpTalkClient, createMockTalkClient, type TalkClient } from './realtime';
import { createHttpTimingsClient, createMockTimingsClient, type TimingsClient } from './timings';
import { createHttpTtsClient, createMockTtsClient, type TtsClient } from './tts';
import type { AiClient } from './types';

let cached: AiClient | null = null;
let cachedTts: TtsClient | null = null;
let cachedTalk: TalkClient | null = null;
let cachedLibrary: LibraryClient | null = null;
let cachedTimings: TimingsClient | null = null;

interface Ctx {
  deviceId: string;
  appVersion: string;
}

/** Contexte HTTP : appareil, version, et le jeton de session Clerk quand il y en a un. */
function httpCtx(ctx: Ctx) {
  return { ...ctx, getToken: getSessionToken };
}

/** Client IA de l'app : HTTP si `EXPO_PUBLIC_AI_PROXY_URL` est défini, sinon mock (démo). */
export function getAiClient(ctx: Ctx): AiClient {
  if (cached) return cached;
  const url = process.env.EXPO_PUBLIC_AI_PROXY_URL?.trim();
  cached = url ? createHttpAiClient({ baseUrl: url, ...httpCtx(ctx) }) : createMockAiClient();
  return cached;
}

export function isAiMocked(): boolean {
  return !process.env.EXPO_PUBLIC_AI_PROXY_URL?.trim();
}

/** Client TTS : HTTP si le proxy est configuré, sinon mock silencieux. */
export function getTtsClient(ctx: Ctx): TtsClient {
  if (cachedTts) return cachedTts;
  const url = process.env.EXPO_PUBLIC_AI_PROXY_URL?.trim();
  cachedTts = url ? createHttpTtsClient({ baseUrl: url, ...httpCtx(ctx) }) : createMockTtsClient();
  return cachedTts;
}

/** Client d'alignement mot à mot des audios : HTTP si le proxy est configuré, sinon aucun. */
export function getTimingsClient(ctx: Ctx): TimingsClient {
  if (cachedTimings) return cachedTimings;
  const url = process.env.EXPO_PUBLIC_AI_PROXY_URL?.trim();
  cachedTimings = url
    ? createHttpTimingsClient({ baseUrl: url, ...httpCtx(ctx) })
    : createMockTimingsClient();
  return cachedTimings;
}

/** Client conversation en direct : HTTP si le proxy est configuré, sinon mock (refuse). */
export function getTalkClient(ctx: Ctx): TalkClient {
  if (cachedTalk) return cachedTalk;
  const url = process.env.EXPO_PUBLIC_AI_PROXY_URL?.trim();
  cachedTalk = url
    ? createHttpTalkClient({ baseUrl: url, ...httpCtx(ctx) })
    : createMockTalkClient();
  return cachedTalk;
}

/** Client bibliothèque : HTTP si le proxy est configuré, sinon trois situations de démo. */
export function getLibraryClient(ctx: Ctx): LibraryClient {
  if (cachedLibrary) return cachedLibrary;
  const url = process.env.EXPO_PUBLIC_AI_PROXY_URL?.trim();
  cachedLibrary = url
    ? createHttpLibraryClient({ baseUrl: url, ...httpCtx(ctx) })
    : createMockLibraryClient();
  return cachedLibrary;
}

/** Pour les tests : remplace les clients. */
export function __setAiClient(c: AiClient | null) {
  cached = c;
}
export function __setTtsClient(c: TtsClient | null) {
  cachedTts = c;
}
export function __setTalkClient(c: TalkClient | null) {
  cachedTalk = c;
}
export function __setLibraryClient(c: LibraryClient | null) {
  cachedLibrary = c;
}
export function __setTimingsClient(c: TimingsClient | null) {
  cachedTimings = c;
}

export * from './types';
export { createMockAiClient, estimateSeconds, MOCK } from './mockClient';
export { createHttpAiClient } from './httpClient';
export {
  createHttpTtsClient,
  createMockTtsClient,
  normalizeSpeechText,
  type TtsClient,
  type TtsInput,
} from './tts';
export {
  applyCreditHeaders,
  refreshCredits,
  resetTimeLabel,
  useCredits,
  type CreditsState,
  type Plan,
} from './credits';
export { proxyHeaders, type ProxyContext } from './headers';
export {
  createHttpLibraryClient,
  createMockLibraryClient,
  MOCK_LIBRARY,
  type LibraryCatalog,
  type LibraryClient,
} from './library';
export {
  createHttpTimingsClient,
  createMockTimingsClient,
  parseWordTimings,
  timingsFitText,
  type TimingsClient,
  type WordTimings,
} from './timings';
export {
  createHttpTalkClient,
  createMockTalkClient,
  exchangeRealtimeSdp,
  type TalkClient,
  type TalkSession,
  type TalkSessionInput,
} from './realtime';
