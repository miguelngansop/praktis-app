import OpenAI from 'openai';

import { openAiClient } from './openaiClient.js';
import { languageName } from './prompts/index.js';
import type { RealtimeSessionInput } from './schemas.js';
import { UpstreamError } from './textAi.js';

/**
 * Conversation en direct : l'app parle à `gpt-realtime` en WebRTC, directement avec OpenAI.
 * Le proxy ne fait que signer une clé éphémère (`ek_…`, valable 2 min pour se connecter) qui
 * embarque la configuration de session : rôle du partenaire, langue, voix, détection de tour
 * de parole côté serveur, transcription de l'utilisateur. La clé principale ne quitte jamais
 * le serveur.
 */
export const REALTIME_MODEL_DEFAULT = 'gpt-realtime-2.1';

/** Durée maximale d'une conversation, appliquée par l'app (l'API n'a pas de plafond par session). */
export const TALK_MAX_SECONDS = 240;

/** Voix Realtime par genre demandé : marin et cedar sont les plus naturelles. */
export const REALTIME_VOICE_BY_GENDER: Record<'female' | 'male' | 'custom', string> = {
  female: 'marin',
  male: 'cedar',
  custom: 'marin',
};

const KIND_ROLES: Record<RealtimeSessionInput['kind'], string> = {
  pitch:
    "Tu es un investisseur ou un client potentiel, curieux et exigeant. Tu écoutes le pitch, tu poses les questions qu'un vrai investisseur poserait, tu relances sur ce qui manque.",
  interview:
    "Tu es le recruteur ou la recruteuse qui mène l'entretien. Tu poses des questions d'entretien réalistes, une à la fois, et tu rebondis sur les réponses.",
  presentation:
    "Tu es dans le public d'une présentation. Tu écoutes, puis tu poses des questions pertinentes, parfois un peu difficiles, comme un membre du public attentif.",
  pronunciation:
    "Tu es un partenaire de conversation bienveillant. Tu fais parler ton interlocuteur le plus possible autour du sujet, avec des questions simples et ouvertes.",
  other:
    "Tu es l'interlocuteur naturel de cette situation. Tu joues ton rôle de façon crédible et tu fais parler ton interlocuteur.",
  daily:
    "Tu es la personne d'en face dans cette scène de la vie quotidienne (voisin, serveur, collègue, standardiste…). Tu joues la scène simplement, comme dans la vraie vie, et tu la fais avancer.",
};

/** Instructions de session : rôle crédible, langue cible, tours courts, feedback à la fin seulement. */
export function buildTalkInstructions(input: RealtimeSessionInput): string {
  const lang = languageName(input.targetLanguage);
  const parts = [
    `Tu participes à un entraînement oral. L'utilisateur s'exerce à parler ${lang} (accent ${input.accent}) dans cette situation : « ${input.title} ».`,
    `Contexte donné par l'utilisateur : ${input.context}`,
    input.modelText
      ? `Texte qu'il a préparé et répété (ne le récite pas, sers-t'en pour rester dans le sujet) : « ${input.modelText} »`
      : '',
    KIND_ROLES[input.kind],
    `Règles : parle uniquement en ${lang}, avec l'accent demandé. Reste dans ton rôle. Tours de parole courts (une à trois phrases), naturels, avec les hésitations et relances d'une vraie conversation. Laisse toujours la place à l'utilisateur : tu poses une question à la fois. Adapte ton niveau de langue au sien. Ne corrige pas ses erreurs pendant la conversation, sauf s'il le demande.`,
    "Commence dès le début de la session : salue brièvement, plante la situation en une phrase, et pose ta première question. Si l'utilisateur te demande un retour (« feedback »), sors de ton rôle et donne-lui, en français, trois points concrets sur sa prestation orale : ce qui est fluide, ce qui accroche (prononciation, mots, structure), une chose à travailler ; puis termine chaleureusement.",
    input.voiceHint?.trim() ? `Voix souhaitée : ${input.voiceHint.trim()}.` : '',
  ];
  return parts.filter(Boolean).join('\n');
}

export interface RealtimeSessionResult {
  clientSecret: string;
  /** Expiration de la clé (secondes epoch) : le temps de se connecter, pas la durée d'appel. */
  expiresAt: number;
  model: string;
  maxSeconds: number;
}

export function createRealtime(
  client: OpenAI = openAiClient('realtime'),
  model = REALTIME_MODEL_DEFAULT,
) {
  return {
    model,
    /** Signe une clé éphémère portant la configuration de la conversation. */
    async mint(input: RealtimeSessionInput): Promise<RealtimeSessionResult> {
      try {
        const res = await client.realtime.clientSecrets.create({
          expires_after: { anchor: 'created_at', seconds: 120 },
          session: {
            type: 'realtime',
            model,
            instructions: buildTalkInstructions(input),
            output_modalities: ['audio'],
            max_output_tokens: 700,
            audio: {
              input: {
                transcription: {
                  model: 'gpt-4o-mini-transcribe',
                  language: input.targetLanguage.slice(0, 2),
                },
                noise_reduction: { type: 'near_field' },
                turn_detection: {
                  type: 'semantic_vad',
                  eagerness: 'medium',
                  create_response: true,
                  interrupt_response: true,
                },
              },
              output: { voice: REALTIME_VOICE_BY_GENDER[input.voice], speed: 1 },
            },
          },
        });
        return {
          clientSecret: res.value,
          expiresAt: res.expires_at,
          model,
          maxSeconds: TALK_MAX_SECONDS,
        };
      } catch (e) {
        if (e instanceof OpenAI.RateLimitError)
          throw new UpstreamError(429, 'Service conversation saturé, réessaie dans un instant');
        if (e instanceof OpenAI.APIConnectionTimeoutError)
          throw new UpstreamError(502, 'Conversation trop lente à ouvrir, réessaie');
        if (e instanceof OpenAI.APIError)
          throw new UpstreamError(502, `Conversation indisponible (${e.status})`);
        throw new UpstreamError(502, 'Conversation indisponible');
      }
    },
  };
}

export type RealtimeService = ReturnType<typeof createRealtime>;
