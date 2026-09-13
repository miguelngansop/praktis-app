import OpenAI from 'openai';
import { zodTextFormat } from 'openai/helpers/zod';

import { estimateSeconds, generateSystem, modifySystem, polishSystem } from './prompts/index.js';
import {
  generateModelOutput,
  modifyModelOutput,
  polishContextOutput,
  type GenerateModelInput,
  type ModifyModelInput,
  type PolishContextInput,
} from './schemas.js';

/**
 * Modèles texte OpenAI : mini pour la reformulation (latence), le modèle complet pour la
 * génération et la modification du modèle oral. Même clé que la voix (`OPENAI_API_KEY`).
 */
export const MODELS = {
  polish: 'gpt-5.4-mini',
  generate: 'gpt-5.4',
  modify: 'gpt-5.4',
} as const;

export class UpstreamError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function createTextAi(client: OpenAI = new OpenAI()) {
  async function guard<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof UpstreamError) throw e;
      if (e instanceof OpenAI.RateLimitError)
        throw new UpstreamError(429, 'Service IA saturé, réessaie dans un instant');
      if (e instanceof OpenAI.APIError)
        throw new UpstreamError(502, `IA indisponible (${e.status})`);
      throw new UpstreamError(502, 'IA indisponible');
    }
  }

  return {
    async polishContext(input: PolishContextInput) {
      return guard(async () => {
        const res = await client.responses.parse({
          model: MODELS.polish,
          reasoning: { effort: 'low' },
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
          model: MODELS.generate,
          reasoning: { effort: 'medium' },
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
          model: MODELS.modify,
          // Édition ciblée d'un texte court : l'effort bas suffit et divise la latence par trois.
          reasoning: { effort: 'low' },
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
