import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';

import { estimateSeconds, generateSystem, modifySystem, polishSystem } from './prompts/index.js';
import {
  generateModelOutput,
  modifyModelOutput,
  polishContextOutput,
  type GenerateModelInput,
  type ModifyModelInput,
  type PolishContextInput,
} from './schemas.js';

/** Modèles (PRD §6) : Haiku pour la reformulation, Sonnet pour la génération et la modification. */
export const MODELS = {
  polish: 'claude-haiku-4-5',
  generate: 'claude-sonnet-5',
  modify: 'claude-sonnet-5',
} as const;

export class UpstreamError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function createClaude(client: Anthropic = new Anthropic()) {
  async function guard<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof Anthropic.RateLimitError)
        throw new UpstreamError(429, 'Service IA saturé, réessaie dans un instant');
      if (e instanceof Anthropic.APIError)
        throw new UpstreamError(502, `IA indisponible (${e.status})`);
      throw new UpstreamError(502, 'IA indisponible');
    }
  }

  return {
    async polishContext(input: PolishContextInput) {
      return guard(async () => {
        const res = await client.messages.parse({
          model: MODELS.polish,
          max_tokens: 1024,
          system: polishSystem(input),
          messages: [{ role: 'user', content: input.text }],
          output_config: { format: zodOutputFormat(polishContextOutput) },
        });
        if (!res.parsed_output) throw new UpstreamError(502, 'Réponse IA illisible');
        return res.parsed_output;
      });
    },

    async generateModel(input: GenerateModelInput) {
      return guard(async () => {
        const res = await client.messages.parse({
          model: MODELS.generate,
          max_tokens: 2048,
          thinking: { type: 'adaptive' },
          output_config: { effort: 'medium', format: zodOutputFormat(generateModelOutput) },
          system: generateSystem(input),
          messages: [{ role: 'user', content: `Contexte : ${input.context}` }],
        });
        if (!res.parsed_output) throw new UpstreamError(502, 'Réponse IA illisible');
        const out = res.parsed_output;
        return { ...out, estimatedSeconds: estimateSeconds(out.text) };
      });
    },

    async modifyModel(input: ModifyModelInput) {
      return guard(async () => {
        const res = await client.messages.parse({
          model: MODELS.modify,
          max_tokens: 2048,
          thinking: { type: 'adaptive' },
          output_config: { effort: 'medium', format: zodOutputFormat(modifyModelOutput) },
          system: modifySystem(input),
          messages: [
            {
              role: 'user',
              content: `Modèle actuel :\n${input.text}\n\nInstruction : ${input.instruction}`,
            },
          ],
        });
        if (!res.parsed_output) throw new UpstreamError(502, 'Réponse IA illisible');
        const out = res.parsed_output;
        return { ...out, estimatedSeconds: estimateSeconds(out.text) };
      });
    },
  };
}

export type ClaudeService = ReturnType<typeof createClaude>;
