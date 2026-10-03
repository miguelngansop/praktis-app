import { createServer, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';

import { clerkConfigError, closeServer, isProduction } from './startup.js';

describe('configuration de production', () => {
  it('reconnaît Railway et NODE_ENV=production', () => {
    expect(isProduction({})).toBe(false);
    expect(isProduction({ NODE_ENV: 'development' })).toBe(false);
    expect(isProduction({ NODE_ENV: 'production' })).toBe(true);
    expect(isProduction({ RAILWAY_ENVIRONMENT: 'production' })).toBe(true);
    expect(isProduction({ RAILWAY_ENVIRONMENT_NAME: 'staging' })).toBe(true);
  });

  it('refuse de démarrer en production sans Clerk, pas en développement', () => {
    expect(clerkConfigError({})).toBeUndefined();
    expect(clerkConfigError({ RAILWAY_ENVIRONMENT: 'production' })).toMatch(/CLERK_SECRET_KEY/);
    expect(clerkConfigError({ NODE_ENV: 'production' })).toMatch(/démarrage refusé/);
    expect(
      clerkConfigError({ RAILWAY_ENVIRONMENT: 'production', CLERK_SECRET_KEY: 'sk_test_x' }),
    ).toBeUndefined();
    expect(clerkConfigError({ NODE_ENV: 'production', CLERK_JWT_KEY: 'pem' })).toBeUndefined();
  });
});

describe('arrêt en douceur', () => {
  let server: Server | undefined;
  afterEach(() => {
    server?.closeAllConnections();
    server?.close();
  });

  /** Serveur dont chaque requête répond après `delayMs` (ou jamais si `null`). */
  async function slowServer(delayMs: number | null) {
    const s = createServer((_req, res) => {
      if (delayMs !== null) setTimeout(() => res.end('fini'), delayMs);
    });
    await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
    server = s;
    return { s, port: (s.address() as AddressInfo).port };
  }

  function get(port: number): Promise<string> {
    return new Promise((resolve, reject) => {
      const req = request({ host: '127.0.0.1', port, path: '/' }, (res) => {
        let body = '';
        res.on('data', (d: Buffer) => (body += d.toString()));
        res.on('end', () => resolve(body));
      });
      req.on('error', reject);
      req.end();
    });
  }

  it('laisse finir la requête en cours avant de rendre la main', async () => {
    const { s, port } = await slowServer(100);
    const pending = get(port);
    await new Promise((r) => setTimeout(r, 20));
    const started = Date.now();
    expect(await closeServer(s, 5000)).toBe('closed');
    expect(Date.now() - started).toBeGreaterThanOrEqual(50);
    expect(await pending).toBe('fini');
  });

  it('coupe les connexions restantes au-delà du délai', async () => {
    const { s, port } = await slowServer(null);
    const pending = get(port).catch((e: Error) => e);
    await new Promise((r) => setTimeout(r, 20));
    expect(await closeServer(s, 100)).toBe('timeout');
    expect(await pending).toBeInstanceOf(Error);
  });
});
