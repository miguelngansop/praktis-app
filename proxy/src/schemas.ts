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

/** Sorties structurées demandées à Claude. */
export const polishContextOutput = z.object({
  context: z.string().describe('Le contexte reformulé, 1 à 2 phrases.'),
});

export const generateModelOutput = z.object({
  title: z.string().describe('Titre court, ex. « Pitch investisseurs — 30 s »'),
  kicker: z.string().describe('Catégorie · code langue, ex. « Pitch · EN »'),
  kind: z.enum(['pitch', 'interview', 'pronunciation', 'presentation', 'other']),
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
