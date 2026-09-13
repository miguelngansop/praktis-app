import { Hono } from 'hono';
import { logger } from 'hono/logger';
import type { z } from 'zod';

import { UpstreamError, type ClaudeService } from './claude.js';
import type { RateLimiter } from './rateLimit.js';
import { generateModelInput, modifyModelInput, polishContextInput } from './schemas.js';

export interface Deps {
  claude: ClaudeService;
  limiter: RateLimiter;
  log?: (line: string) => void;
}

const DEVICE_ID_RE = /^[A-Za-z0-9-]{8,64}$/;

/** Application Hono : 3 routes IA + /health. Journalise latence/erreurs, jamais le contenu. */
export function createApp({ claude, limiter, log }: Deps) {
  const app = new Hono();
  if (log) app.use(logger(log));

  app.get('/health', (c) => c.json({ ok: true }));

  function route<I extends z.ZodTypeAny>(
    path: string,
    schema: I,
    handler: (input: z.infer<I>) => Promise<unknown>,
  ) {
    app.post(path, async (c) => {
      const deviceId = c.req.header('X-Device-Id') ?? '';
      if (!DEVICE_ID_RE.test(deviceId)) return c.json({ error: 'X-Device-Id manquant' }, 400);
      let body: unknown;
      try {
        body = await c.req.json();
      } catch {
        return c.json({ error: 'JSON invalide' }, 400);
      }
      const parsed = schema.safeParse(body);
      if (!parsed.success)
        return c.json(
          { error: 'Entrée invalide', issues: parsed.error.issues.map((i) => i.path.join('.')) },
          422,
        );
      // Le quota ne compte que les requêtes valides.
      if (!limiter.take(deviceId)) return c.json({ error: 'Quota quotidien atteint' }, 429);

      const started = Date.now();
      try {
        const out = await handler(parsed.data);
        log?.(`${path} ok ${Date.now() - started}ms`);
        return c.json(out);
      } catch (e) {
        const status = e instanceof UpstreamError ? e.status : 500;
        log?.(`${path} error ${status} ${Date.now() - started}ms`);
        return c.json(
          { error: e instanceof Error ? e.message : 'Erreur' },
          status as 429 | 500 | 502,
        );
      }
    });
  }

  route('/polish-context', polishContextInput, (i) => claude.polishContext(i));
  route('/generate-model', generateModelInput, (i) => claude.generateModel(i));
  route('/modify-model', modifyModelInput, (i) => claude.modifyModel(i));

  return app;
}
