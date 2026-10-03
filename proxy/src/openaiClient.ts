import OpenAI from 'openai';

/**
 * Délais des appels OpenAI. Par défaut le SDK attend 10 min et réessaie 2 fois : un appel
 * bloqué garderait la connexion et la réservation de crédits bien après que l'app a abandonné
 * (20 s pour le texte, 30 s pour la voix, 15 s pour la conversation). Un seul nouvel essai :
 * au-delà, mieux vaut rendre les crédits et laisser l'app réessayer (elle rejoint alors le
 * calcul en cours grâce au cache des réponses).
 *
 * La conversation est plus courte : signer une clé prend moins d'une seconde, et une clé signée
 * après l'abandon de l'app (15 s) coûterait 20 crédits pour rien. 2 × 6 s + attente entre essais
 * reste sous ces 15 s.
 */
export const OPENAI_LIMITS = {
  text: { timeout: 45_000, maxRetries: 1 },
  tts: { timeout: 45_000, maxRetries: 1 },
  /** Transcription Whisper d'un audio pour l'alignement mot à mot (quelques secondes). */
  align: { timeout: 45_000, maxRetries: 1 },
  realtime: { timeout: 6_000, maxRetries: 1 },
} as const;

export type OpenAiUse = keyof typeof OPENAI_LIMITS;

/** Client OpenAI (clé lue dans `OPENAI_API_KEY`) avec les délais de cet usage. */
export function openAiClient(use: OpenAiUse): OpenAI {
  return new OpenAI({ ...OPENAI_LIMITS[use] });
}
