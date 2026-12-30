import { describe, expect, it, vi } from 'vitest';

import {
  createEmailResolver,
  createTestAccountPolicy,
  isClerkTestEmail,
  parseEmailList,
} from './testAccounts.js';

const user = (userId: string, email?: string) => ({
  subject: `u:${userId}`,
  kind: 'user' as const,
  userId,
  ...(email ? { email } : {}),
});

describe('comptes de test Clerk', () => {
  it('reconnaît +clerk_test quelle que soit la casse', () => {
    expect(isClerkTestEmail('jane+clerk_test@example.com')).toBe(true);
    expect(isClerkTestEmail('Jane+CLERK_TEST@Example.com')).toBe(true);
    expect(isClerkTestEmail('jane@example.com')).toBe(false);
    expect(isClerkTestEmail('jane+clerk@example.com')).toBe(false);
  });

  it('lit REVIEW_EMAILS : virgules, espaces et casse ignorés', () => {
    expect([...parseEmailList(' Allowed+Clerk_Test@Example.com , ,b@x.io ')]).toEqual([
      'allowed+clerk_test@example.com',
      'b@x.io',
    ]);
    expect(parseEmailList(undefined).size).toBe(0);
  });

  it("refuse d'après la revendication du jeton, sans appeler Clerk", async () => {
    const lookup = vi.fn(async () => 'x@example.com');
    const policy = createTestAccountPolicy({ resolver: createEmailResolver({ lookup }) });
    expect(await policy.isBlocked(user('user_1', 'bot+clerk_test@x.io'))).toBe(true);
    expect(await policy.isBlocked(user('user_2', 'real@x.io'))).toBe(false);
    expect(lookup).not.toHaveBeenCalled();
  });

  it("sans revendication, demande l'adresse à Clerk ; les adresses de revue passent", async () => {
    const emails: Record<string, string> = {
      user_bot: 'bot+clerk_test@x.io',
      user_review: 'Allowed+clerk_test@Example.com',
      user_real: 'real@x.io',
    };
    const lookup = vi.fn(async (id: string) => emails[id]);
    const policy = createTestAccountPolicy({
      reviewEmails: parseEmailList('allowed+clerk_test@example.com'),
      resolver: createEmailResolver({ lookup }),
    });
    expect(await policy.isBlocked(user('user_bot'))).toBe(true);
    expect(await policy.isBlocked(user('user_review'))).toBe(false);
    expect(await policy.isBlocked(user('user_real'))).toBe(false);
    // Mode appareil : rien à vérifier.
    expect(await policy.isBlocked({ subject: 'device-1234', kind: 'device' })).toBe(false);
    expect(lookup).toHaveBeenCalledTimes(3);
  });

  it('REVIEW_EMPTY_EMAILS : adresses admises malgré +clerk_test, et reconnues comme à sec', async () => {
    const emails: Record<string, string> = {
      user_empty: 'Drained+clerk_test@Example.com',
      user_review: 'allowed+clerk_test@example.com',
      user_real: 'real@x.io',
    };
    const lookup = vi.fn(async (id: string) => emails[id]);
    const policy = createTestAccountPolicy({
      reviewEmails: parseEmailList('allowed+clerk_test@example.com'),
      emptyEmails: parseEmailList('drained+clerk_test@example.com'),
      resolver: createEmailResolver({ lookup }),
    });
    expect(await policy.isBlocked(user('user_empty'))).toBe(false);
    expect(await policy.isEmpty(user('user_empty'))).toBe(true);
    expect(await policy.isEmpty(user('user_review'))).toBe(false);
    expect(await policy.isEmpty(user('user_real'))).toBe(false);
    expect(await policy.isEmpty({ subject: 'device-1234', kind: 'device' })).toBe(false);
  });

  it('sans REVIEW_EMPTY_EMAILS, isEmpty ne lit aucune adresse', async () => {
    const lookup = vi.fn(async () => 'x@example.com');
    const policy = createTestAccountPolicy({ resolver: createEmailResolver({ lookup }) });
    expect(await policy.isEmpty(user('user_1'))).toBe(false);
    expect(lookup).not.toHaveBeenCalled();
  });

  it('laisse passer quand Clerk est en panne ou lent, et le journalise', async () => {
    const log = vi.fn();
    const failing = createTestAccountPolicy({
      resolver: createEmailResolver({
        lookup: async () => {
          throw new Error('Clerk 500');
        },
        log,
      }),
    });
    expect(await failing.isBlocked(user('user_1'))).toBe(false);
    expect(log.mock.calls[0]?.[0]).toMatch(/user_1.*Clerk 500/);

    const slow = createTestAccountPolicy({
      resolver: createEmailResolver({
        lookup: () => new Promise(() => {}),
        timeoutMs: 20,
        log,
      }),
    });
    expect(await slow.isBlocked(user('user_2'))).toBe(false);
    expect(log.mock.calls[1]?.[0]).toMatch(/user_2.*20 ms/);
  });
});

describe('résolveur d’adresses', () => {
  it('met en cache (durée de vie), fusionne les lectures simultanées, reste borné', async () => {
    let t = 0;
    const lookup = vi.fn(async (id: string) => `${id}@x.io`);
    const r = createEmailResolver({ lookup, max: 2, ttlMs: 1000, now: () => t });

    const [a, b] = await Promise.all([r.emailFor('u1'), r.emailFor('u1')]);
    expect([a, b]).toEqual(['u1@x.io', 'u1@x.io']);
    expect(lookup).toHaveBeenCalledTimes(1);

    await r.emailFor('u1');
    expect(lookup).toHaveBeenCalledTimes(1);
    t += 1001;
    await r.emailFor('u1');
    expect(lookup).toHaveBeenCalledTimes(2);

    // Borné à 2 : u1 vient d'être relu, u2 est le plus ancien et sort à l'arrivée de u3.
    await r.emailFor('u2');
    await r.emailFor('u1');
    await r.emailFor('u3');
    expect(r.size).toBe(2);
    await r.emailFor('u1');
    expect(lookup).toHaveBeenCalledTimes(4);
    await r.emailFor('u2');
    expect(lookup).toHaveBeenCalledTimes(5);
  });

  it("après un échec, n'insiste pas avant failureTtlMs", async () => {
    let t = 0;
    const lookup = vi.fn(async () => {
      throw new Error('down');
    });
    const r = createEmailResolver({ lookup, failureTtlMs: 500, now: () => t });
    expect(await r.emailFor('u1')).toBeUndefined();
    expect(await r.emailFor('u1')).toBeUndefined();
    expect(lookup).toHaveBeenCalledTimes(1);
    t += 501;
    await r.emailFor('u1');
    expect(lookup).toHaveBeenCalledTimes(2);
  });
});
