import OpenAI from 'openai';
import { zodTextFormat } from 'openai/helpers/zod';

import { openAiClient } from './openaiClient.js';
import { estimateSeconds, generateSystem, modifySystem, polishSystem } from './prompts/index.js';
import {
  generateModelOutput,
  modifyModelOutput,
  polishContextOutput,
  type GenerateModelInput,
  type ModifyModelInput,
  type PolishContextInput,
} from './schemas.js';

type Effort = 'minimal' | 'low' | 'medium' | 'high';

export interface TextAiConfig {
  models: { polish: string; generate: string; modify: string };
  effort: { polish: Effort; generate: Effort; modify: Effort };
}

/**
 * Choix par défaut, du moins cher au plus cher : la reformulation et la modification sont des
 * tâches courtes et cadrées → mini + effort bas ; seule la génération initiale (le cœur du
 * produit) utilise le modèle complet, avec un effort moyen. Surchargeable par variables d'env.
 */
export const DEFAULT_CONFIG: TextAiConfig = {
  models: { polish: 'gpt-5.4-mini', generate: 'gpt-5.4', modify: 'gpt-5.4-mini' },
  effort: { polish: 'low', generate: 'medium', modify: 'low' },
};

/** Plafonds de sortie : un modèle oral de 90 s ≈ 300 tokens ; on garde de la marge. */
const MAX_OUTPUT = { polish: 400, generate: 1500, modify: 1200 } as const;

export function configFromEnv(env: NodeJS.ProcessEnv = process.env): TextAiConfig {
  const effort = (v: string | undefined, d: Effort): Effort =>
    v === 'minimal' || v === 'low' || v === 'medium' || v === 'high' ? v : d;
  return {
    models: {
      polish: env.TEXT_MODEL_POLISH || DEFAULT_CONFIG.models.polish,
      generate: env.TEXT_MODEL_GENERATE || DEFAULT_CONFIG.models.generate,
      modify: env.TEXT_MODEL_MODIFY || DEFAULT_CONFIG.models.modify,
    },
    effort: {
      polish: effort(env.TEXT_EFFORT_POLISH, DEFAULT_CONFIG.effort.polish),
      generate: effort(env.TEXT_EFFORT_GENERATE, DEFAULT_CONFIG.effort.generate),
      modify: effort(env.TEXT_EFFORT_MODIFY, DEFAULT_CONFIG.effort.modify),
    },
  };
}

export class UpstreamError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function createTextAi(
  client: OpenAI = openAiClient('text'),
  config: TextAiConfig = DEFAULT_CONFIG,
) {
  async function guard<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof UpstreamError) throw e;
      if (e instanceof OpenAI.RateLimitError)
        throw new UpstreamError(429, 'Service IA saturé, réessaie dans un instant');
      if (e instanceof OpenAI.APIConnectionTimeoutError)
        throw new UpstreamError(502, 'IA trop lente, réessaie dans un instant');
      if (e instanceof OpenAI.APIError)
        throw new UpstreamError(502, `IA indisponible (${e.status})`);
      throw new UpstreamError(502, 'IA indisponible');
    }
  }

  return {
    async polishContext(input: PolishContextInput) {
      return guard(async () => {
        const res = await client.responses.parse({
          model: config.models.polish,
          reasoning: { effort: config.effort.polish },
          max_output_tokens: MAX_OUTPUT.polish,
          instructions: polishSystem(input),
          input: input.text,
          text: { format: zodTextFormat(polishContextOutput, 'polish_context') },
        });
        if (!res.output_parsed) throw new UpstreamError(502, 'Réponse IA illisible');
        return res.output_parsed;
      });
    },

    async generateModel(input: GenerateModelInput) {
      return guard(async () => {
        const res = await client.responses.parse({
          model: config.models.generate,
          reasoning: { effort: config.effort.generate },
          max_output_tokens: MAX_OUTPUT.generate,
          instructions: generateSystem(input),
          input: `Contexte : ${input.context}`,
          text: { format: zodTextFormat(generateModelOutput, 'generate_model') },
        });
        if (!res.output_parsed) throw new UpstreamError(502, 'Réponse IA illisible');
        const out = res.output_parsed;
        return { ...out, estimatedSeconds: estimateSeconds(out.text) };
      });
    },

    async modifyModel(input: ModifyModelInput) {
      return guard(async () => {
        const res = await client.responses.parse({
          model: config.models.modify,
          reasoning: { effort: config.effort.modify },
          max_output_tokens: MAX_OUTPUT.modify,
          instructions: modifySystem(input),
          input: `Modèle actuel :\n${input.text}\n\nInstruction : ${input.instruction}`,
          text: { format: zodTextFormat(modifyModelOutput, 'modify_model') },
        });
        if (!res.output_parsed) throw new UpstreamError(502, 'Réponse IA illisible');
        const out = res.output_parsed;
        return { ...out, estimatedSeconds: estimateSeconds(out.text) };
      });
    },
  };
}

export type TextAiService = ReturnType<typeof createTextAi>;
