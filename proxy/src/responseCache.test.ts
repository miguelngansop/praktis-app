import { describe, expect, it } from 'vitest';

import { createResponseCache } from './responseCache.js';

class Refused extends Error {}

/** Promesse résolue ou rejetée à la main, pour ordonner les requêtes concurrentes. */
function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('cache des réponses : requêtes identiques en vol', () => {
  it("un refus propre à l'appelant d'origine n'est pas transmis à celui qui l'a rejoint", async () => {
    const cache = createResponseCache<string>({ ttlMs: 60_000, max: 10 });
    const isPrivateError = (e: unknown) => e instanceof Refused;
    const gate = deferred<void>();

    // A lance le calcul… puis se voit refuser ses crédits.
    const a = cache.getOrCompute(
      'k',
      async () => {
        await gate.promise;
        throw new Refused('crédits de A épuisés');
      },
      { isPrivateError },
    );
    // B arrive pendant ce temps avec la même entrée : il rejoint A.
    let bComputed = 0;
    const b = cache.getOrCompute(
      'k',
      async () => {
        bComputed++;
        return 'réponse pour B';
      },
      { isPrivateError },
    );
    gate.resolve();

    await expect(a).rejects.toBeInstanceOf(Refused);
    // B retente pour son compte et obtient sa réponse (payée par lui).
    expect(await b).toEqual({ value: 'réponse pour B', source: 'miss' });
    expect(bComputed).toBe(1);
    expect(cache.get('k')).toBe('réponse pour B');
  });

  it('une panne amont reste partagée (pas de second appel facturé)', async () => {
    const cache = createResponseCache<string>({ ttlMs: 60_000, max: 10 });
    const gate = deferred<string>();
    let calls = 0;
    const compute = () => {
      calls++;
      return gate.promise;
    };
    const opts = { isPrivateError: (e: unknown) => e instanceof Refused };
    const a = cache.getOrCompute('k', compute, opts);
    const b = cache.getOrCompute('k', compute, opts);
    gate.reject(new Error('OpenAI 500'));
    await expect(a).rejects.toThrow('OpenAI 500');
    await expect(b).rejects.toThrow('OpenAI 500');
    expect(calls).toBe(1);
  });
});
