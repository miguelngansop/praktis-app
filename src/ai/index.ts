import { createHttpAiClient } from './httpClient';
import { createMockAiClient } from './mockClient';
import type { AiClient } from './types';

let cached: AiClient | null = null;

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

/** Pour les tests : remplace le client. */
export function __setAiClient(c: AiClient | null) {
  cached = c;
}

export * from './types';
export { createMockAiClient, estimateSeconds, MOCK } from './mockClient';
export { createHttpAiClient } from './httpClient';
