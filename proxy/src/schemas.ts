import { z } from 'zod';

/** Entrées des routes (miroir de src/ai/types.ts côté app). */
export const polishContextInput = z.object({
  text: z.string().trim().min(1).max(4000),
  uiLanguage: z.string().min(2).max(10),
  targetLanguage: z.string().min(2).max(10),
});

export const generateModelInput = z.object({
  context: z.string().trim().min(1).max(4000),
  targetLanguage: z.string().min(2).max(10),
  accent: z.string().min(2).max(20),
  level: z.string().max(5).optional(),
  targetSeconds: z.number().int().min(5).max(90).optional(),
  voiceHint: z.string().max(200).optional(),
});

export const modifyModelInput = z.object({
  text: z.string().trim().min(1).max(6000),
  instruction: z.string().trim().min(1).max(500),
  targetLanguage: z.string().min(2).max(10),
  accent: z.string().min(2).max(20),
  targetSeconds: z.number().int().min(5).max(90).optional(),
});

export const ttsInput = z.object({
  text: z.string().trim().min(1).max(4096),
  /** Nom de la langue en clair (« anglais ») ou code ; sert aux instructions. */
  language: z.string().min(2).max(20),
  accent: z.string().min(2).max(20),
  voice: z.enum(['female', 'male', 'custom']),
  voiceHint: z.string().max(200).optional(),
  tone: z.string().max(200).optional(),
});

/**
 * Alignement mot à mot d'un audio déjà synthétisé : la même entrée que `/tts` (elle désigne
 * l'audio), plus l'empreinte SHA-256 du fichier lu par l'app pour s'assurer qu'il s'agit du même.
 */
export const alignInput = ttsInput.extend({
  audioSha256: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
});

/** Conversation en direct : de quoi écrire le rôle du partenaire et choisir la voix. */
export const realtimeSessionInput = z.object({
  title: z.string().trim().min(1).max(120),
  kind: z.enum(['pitch', 'interview', 'pronunciation', 'presentation', 'other', 'daily']),
  context: z.string().trim().min(1).max(4000),
  modelText: z.string().trim().max(6000).optional(),
  targetLanguage: z.string().min(2).max(10),
  accent: z.string().min(2).max(20),
  voice: z.enum(['female', 'male', 'custom']),
  voiceHint: z.string().max(200).optional(),
});

/** Sorties structurées demandées au modèle texte. */
export const polishContextOutput = z.object({
  context: z.string().describe('Le contexte reformulé, 1 à 2 phrases.'),
});

export const generateModelOutput = z.object({
  title: z.string().describe('Titre court, ex. « Pitch investisseurs — 30 s »'),
  kicker: z.string().describe('Catégorie · code langue, ex. « Pitch · EN »'),
  kind: z.enum(['pitch', 'interview', 'pronunciation', 'presentation', 'other', 'daily']),
  text: z.string().describe('Le modèle à dire à voix haute, dans la langue cible.'),
  estimatedSeconds: z.number().int().describe('Durée estimée à voix haute, en secondes.'),
});

export const modifyModelOutput = z.object({
  text: z.string(),
  estimatedSeconds: z.number().int(),
  changeSummary: z
    .string()
    .describe('Ce qui a changé, en une phrase, dans la langue de l’interface.'),
});

export type PolishContextInput = z.infer<typeof polishContextInput>;
export type GenerateModelInput = z.infer<typeof generateModelInput>;
export type ModifyModelInput = z.infer<typeof modifyModelInput>;
export type TtsInput = z.infer<typeof ttsInput>;
export type AlignInput = z.infer<typeof alignInput>;
export type RealtimeSessionInput = z.infer<typeof realtimeSessionInput>;
