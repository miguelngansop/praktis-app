import { createHttpAiClient } from './httpClient';
import { createMockAiClient } from './mockClient';
import { createHttpTtsClient, createMockTtsClient, type TtsClient } from './tts';
import type { AiClient } from './types';

let cached: AiClient | null = null;
let cachedTts: TtsClient | null = null;

/** Client IA de l'app : HTTP si `EXPO_PUBLIC_AI_PROXY_URL` est défini, sinon mock (démo). */
export function getAiClient(ctx: { deviceId: string; appVersion: string }): AiClient {
  if (cached) return cached;
  const url = process.env.EXPO_PUBLIC_AI_PROXY_URL?.trim();
  cached = url
    ? createHttpAiClient({ baseUrl: url, deviceId: ctx.deviceId, appVersion: ctx.appVersion })
    : createMockAiClient();
  return cached;
}

export function isAiMocked(): boolean {
  return !process.env.EXPO_PUBLIC_AI_PROXY_URL?.trim();
}

/** Client TTS : HTTP si le proxy est configuré, sinon mock silencieux. */
export function getTtsClient(ctx: { deviceId: string; appVersion: string }): TtsClient {
  if (cachedTts) return cachedTts;
  const url = process.env.EXPO_PUBLIC_AI_PROXY_URL?.trim();
  cachedTts = url
    ? createHttpTtsClient({ baseUrl: url, deviceId: ctx.deviceId, appVersion: ctx.appVersion })
    : createMockTtsClient();
  return cachedTts;
}

/** Pour les tests : remplace les clients. */
export function __setAiClient(c: AiClient | null) {
  cached = c;
}
export function __setTtsClient(c: TtsClient | null) {
  cachedTts = c;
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
export { applyCreditHeaders, refreshCredits, resetTimeLabel, useCredits } from './credits';
