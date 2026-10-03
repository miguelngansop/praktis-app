import OpenAI from 'openai';

import { normalizeSpeechText, stableHash } from './hash.js';
import { openAiClient } from './openaiClient.js';
import type { TtsInput } from './schemas.js';
import { UpstreamError } from './textAi.js';

/** Modèle TTS : gpt-4o-mini-tts accepte des `instructions` (ton, accent, rythme). */
export const TTS_MODEL = 'gpt-4o-mini-tts';

/**
 * Voix OpenAI par genre demandé dans l'app : `marin` et `cedar`, la génération récente
 * (celle de la conversation en direct), bien plus naturelle que `nova`/`onyx`.
 */
export const VOICE_BY_GENDER: Record<'female' | 'male' | 'custom', string> = {
  female: 'marin',
  male: 'cedar',
  custom: 'marin',
};

const LOCALE_HINTS: Record<string, string> = {
  'en-US': 'accent américain',
  'en-GB': 'accent britannique',
  'en-CA': 'accent canadien',
  'fr-FR': 'accent de France',
  'fr-CA': 'accent québécois',
  'fr-BE': 'accent belge',
  'es-ES': "accent d'Espagne",
  'es-MX': 'accent mexicain',
  'es-AR': 'accent argentin',
  'pt-PT': 'accent portugais du Portugal',
  'pt-BR': 'accent brésilien',
  'de-DE': "accent d'Allemagne",
  'de-AT': 'accent autrichien',
  'de-CH': 'accent suisse',
};

/** Instructions de rendu : langue/accent, rythme pédagogique, description libre de la voix. */
export function buildInstructions(input: TtsInput): string {
  const parts = [
    `Parle en ${input.language} avec un ${LOCALE_HINTS[input.accent] ?? `accent ${input.accent}`}.`,
    "Parle comme dans une vraie conversation, pas comme une lecture : ton chaleureux et vivant, avec les intonations et les respirations de quelqu'un qui dit ces mots pour de vrai.",
    'Articule clairement, à un rythme naturel : le texte sert de modèle à répéter par une personne qui apprend la langue.',
  ];
  if (input.voiceHint?.trim()) parts.push(`Voix demandée : ${input.voiceHint.trim()}.`);
  if (input.tone?.trim()) parts.push(`Ton : ${input.tone.trim()}.`);
  return parts.join(' ');
}

/** Clé de cache d'un audio : tout ce qui influence la synthèse (modèle, voix, texte, consignes). */
export function ttsCacheKey(input: TtsInput): string {
  return stableHash([
    TTS_MODEL,
    VOICE_BY_GENDER[input.voice],
    normalizeSpeechText(input.text),
    buildInstructions(input),
  ]);
}

export function createTts(client: OpenAI = openAiClient('tts')) {
  return {
    /** Renvoie l'audio MP3 du texte. */
    async synthesize(input: TtsInput): Promise<ArrayBuffer> {
      try {
        const res = await client.audio.speech.create({
          model: TTS_MODEL,
          voice: VOICE_BY_GENDER[input.voice],
          input: normalizeSpeechText(input.text),
          instructions: buildInstructions(input),
          response_format: 'mp3',
        });
        return await res.arrayBuffer();
      } catch (e) {
        if (e instanceof OpenAI.RateLimitError)
          throw new UpstreamError(429, 'Service voix saturé, réessaie dans un instant');
        if (e instanceof OpenAI.APIConnectionTimeoutError)
          throw new UpstreamError(502, 'Voix trop lente, réessaie dans un instant');
        if (e instanceof OpenAI.APIError)
          throw new UpstreamError(502, `Voix indisponible (${e.status})`);
        throw new UpstreamError(502, 'Voix indisponible');
      }
    },
  };
}

export type TtsService = ReturnType<typeof createTts>;
