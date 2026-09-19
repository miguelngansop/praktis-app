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
});
