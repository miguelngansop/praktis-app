import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createCredits } from '../credits.js';
import type { Db } from './client.js';
import { usageCounters } from './schema.js';
import { createTestDb } from './testDb.js';
import { createPgUsageStore } from './usage.js';

let db: Db;
let close: () => Promise<void>;
beforeEach(async () => {
  ({ db, close } = await createTestDb());
});
afterEach(async () => {
  await close().catch(() => {});
});

const rows = async () =>
  Object.fromEntries((await db.select().from(usageCounters)).map((r) => [r.key, r.value]));

describe('compteurs de crédits en base', () => {
  it('écrit en différé, relit au redémarrage, supprime ce qui est élagué', async () => {
    const store = await createPgUsageStore(db, { flushDelayMs: 60_000 });
    store.add('d:a:2026-09-24', 6);
    store.add('d:a:2026-09-24', 2);
    store.add('m:2026-09', 8);
    expect(await rows()).toEqual({}); // rien avant l'écriture différée
    await store.flush();
    expect(await rows()).toEqual({ 'd:a:2026-09-24': 8, 'm:2026-09': 8 });

    const restarted = await createPgUsageStore(db);
    expect(restarted.get('d:a:2026-09-24')).toBe(8);

    restarted.prune((k) => k.startsWith('m:'));
    await restarted.flush();
    expect(await rows()).toEqual({ 'm:2026-09': 8 });
  });

  it('importe l’ancien usage.json si la table est vide, jamais sinon', async () => {
    const legacy = { 'g:2026-09-24': 12, 'm:2026-09': 152 };
    const first = await createPgUsageStore(db, { seed: () => legacy });
    expect(first.get('m:2026-09')).toBe(152);
    expect(await rows()).toEqual(legacy);

    const second = await createPgUsageStore(db, { seed: () => ({ 'm:2026-09': 999 }) });
    expect(second.get('m:2026-09')).toBe(152);
  });

  it('une panne de la base ne perd rien : les compteurs restent en mémoire', async () => {
    const lines: string[] = [];
    const store = await createPgUsageStore(db, { flushDelayMs: 60_000, log: (l) => lines.push(l) });
    const credits = createCredits({
      dailyPerDevice: 10,
      dailyBudget: 100,
      monthlyBudget: 100,
      store,
    });
    expect(credits.reserve('user-1', 6).ok).toBe(true);
    await close();
    await store.flush();
    expect(lines.some((l) => l.includes('impossible'))).toBe(true);
    // Le proxy continue de compter juste, même sans base.
    expect(credits.status('user-1').remaining).toBe(4);
    expect(credits.reserve('user-1', 6)).toEqual({ ok: false, reason: 'device' });
  });
});
