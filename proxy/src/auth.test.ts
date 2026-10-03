import { describe, expect, it, vi } from 'vitest';

import { createClerkAuth, createDeviceAuth } from './auth.js';
import { createRevenueCatEntitlements } from './entitlements.js';

describe('auth', () => {
  it("mode appareil : l'identité est le device id", async () => {
    const auth = createDeviceAuth();
    expect(await auth.identify({ deviceId: 'device-1234' })).toEqual({
      subject: 'device-1234',
      kind: 'device',
    });
    expect(await auth.identify({ deviceId: 'x' })).toEqual({ error: 'device' });
  });

  it('mode Clerk : exige un jeton valide et compte par utilisateur', async () => {
    const verify = vi.fn(async (token: string) => {
      if (token !== 'good') throw new Error('invalid');
      return { sub: 'user_42' };
    });
    const auth = createClerkAuth({ verify });
    expect(await auth.identify({ deviceId: 'device-1234' })).toEqual({
      error: 'unauthenticated',
    });
    expect(await auth.identify({ deviceId: 'device-1234', authorization: 'Bearer bad' })).toEqual({
      error: 'unauthenticated',
    });
    expect(await auth.identify({ deviceId: 'device-1234', authorization: 'Bearer good' })).toEqual({
      subject: 'u:user_42',
      kind: 'user',
      userId: 'user_42',
    });
    // L'appareil reste exigé même avec un jeton.
    expect(await auth.identify({ deviceId: '', authorization: 'Bearer good' })).toEqual({
      error: 'device',
    });
  });

  it('porte l’adresse quand le jeton a la revendication email', async () => {
    const auth = createClerkAuth({
      verify: async () => ({ sub: 'user_7', email: 'bot+clerk_test@x.io' }),
    });
    const id = await auth.identify({ deviceId: 'device-1234', authorization: 'Bearer t' });
    expect(id).toMatchObject({ userId: 'user_7', email: 'bot+clerk_test@x.io' });
    const bare = createClerkAuth({ verify: async () => ({ sub: 'user_8' }) });
    const id2 = await bare.identify({ deviceId: 'device-1234', authorization: 'Bearer t' });
    expect('email' in id2).toBe(false);
  });
});

describe('entitlements RevenueCat', () => {
  const subscriber = (expires: string | null | undefined) =>
    new Response(
      JSON.stringify({
        subscriber: {
          entitlements: expires === undefined ? {} : { praktis_pro: { expires_date: expires } },
        },
      }),
      { status: 200 },
    );

  it('lit le droit pro, avec cache et rafraîchissement forcé', async () => {
    let t = Date.parse('2026-09-18T12:00:00Z');
    const fetchFn = vi.fn(async () => subscriber('2026-12-01T00:00:00Z'));
    const ent = createRevenueCatEntitlements({
      secretKey: 'sk_test',
      fetchFn: fetchFn as unknown as typeof fetch,
      now: () => t,
      ttlMs: 60_000,
    });
    expect(await ent.planFor('user_1')).toBe('pro');
    expect(await ent.planFor('user_1')).toBe('pro');
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.revenuecat.com/v1/subscribers/user_1');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk_test');

    await ent.planFor('user_1', { fresh: true });
    expect(fetchFn).toHaveBeenCalledTimes(2);
    t += 61_000;
    await ent.planFor('user_1');
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it('expiré, absent ou en erreur → gratuit ; à vie → pro', async () => {
    const now = () => Date.parse('2026-09-18T12:00:00Z');
    const mk = (r: () => Promise<Response>) =>
      createRevenueCatEntitlements({ secretKey: 'sk', fetchFn: r as unknown as typeof fetch, now });
    expect(await mk(async () => subscriber('2026-01-01T00:00:00Z')).planFor('u')).toBe('free');
    expect(await mk(async () => subscriber(undefined)).planFor('u')).toBe('free');
    expect(await mk(async () => subscriber(null)).planFor('u')).toBe('pro');
    expect(await mk(async () => new Response('nope', { status: 500 })).planFor('u')).toBe('free');
  });

  it('abandonne RevenueCat après le délai : plan connu sinon gratuit, journalisé', async () => {
    let t = Date.parse('2026-09-18T12:00:00Z');
    let hang = false;
    const log = vi.fn();
    const fetchFn = vi.fn((_url: string, init?: RequestInit) => {
      if (!hang) return Promise.resolve(subscriber(null));
      return new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
      });
    });
    const ent = createRevenueCatEntitlements({
      secretKey: 'sk',
      fetchFn: fetchFn as unknown as typeof fetch,
      now: () => t,
      ttlMs: 1000,
      timeoutMs: 20,
      retryMs: 500,
      log,
    });
    hang = true;
    expect(await ent.planFor('new')).toBe('free');
    expect(log.mock.calls[0]?.[0]).toMatch(/pas de réponse en 20 ms/);

    hang = false;
    expect(await ent.planFor('known')).toBe('pro');
    t += 1001;
    hang = true;
    // Cache expiré et RevenueCat muet : on garde « pro » plutôt que de rétrograder.
    expect(await ent.planFor('known')).toBe('pro');
    // Pas de nouvel essai avant retryMs : la requête suivante n'attend pas 3 s de plus.
    const calls = fetchFn.mock.calls.length;
    expect(await ent.planFor('known')).toBe('pro');
    expect(fetchFn.mock.calls.length).toBe(calls);
  });

  it('cache borné : le moins récemment vu sort en premier', async () => {
    const fetchFn = vi.fn(async () => subscriber(undefined));
    const ent = createRevenueCatEntitlements({
      secretKey: 'sk',
      fetchFn: fetchFn as unknown as typeof fetch,
      max: 2,
    });
    await ent.planFor('a');
    await ent.planFor('b');
    await ent.planFor('a');
    await ent.planFor('c');
    expect(fetchFn).toHaveBeenCalledTimes(3);
    await ent.planFor('a');
    expect(fetchFn).toHaveBeenCalledTimes(3);
    await ent.planFor('b');
    expect(fetchFn).toHaveBeenCalledTimes(4);
  });

  it('rafraîchissement forcé : un par minute et par utilisateur au plus', async () => {
    let t = Date.parse('2026-09-18T12:00:00Z');
    const fetchFn = vi.fn(async () => subscriber(undefined));
    const ent = createRevenueCatEntitlements({
      secretKey: 'sk',
      fetchFn: fetchFn as unknown as typeof fetch,
      now: () => t,
    });
    await ent.planFor('u', { fresh: true });
    await ent.planFor('u', { fresh: true });
    await ent.planFor('u', { fresh: true });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    // Un autre utilisateur n'est pas freiné par le premier.
    await ent.planFor('v', { fresh: true });
    expect(fetchFn).toHaveBeenCalledTimes(2);
    t += 60_000;
    await ent.planFor('u', { fresh: true });
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });
});
