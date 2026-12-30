import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

import { createDiskBlobStore } from './blobStore.js';
import { createResponseCache } from './responseCache.js';
import { createFileUsageStore } from './usageStore.js';

const dir = mkdtempSync(join(tmpdir(), 'praktis-proxy-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('file usage store', () => {
  it('persiste les compteurs et les relit au redémarrage', async () => {
    const path = join(dir, 'usage.json');
    const a = createFileUsageStore(path, 5);
    a.add('d:x:2026-09-13', 4);
    a.add('g:2026-09-13', 4);
    await new Promise((r) => setTimeout(r, 30));
    expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual({
      'd:x:2026-09-13': 4,
      'g:2026-09-13': 4,
    });
    const b = createFileUsageStore(path, 5);
    expect(b.get('d:x:2026-09-13')).toBe(4);
    b.prune((k) => k.startsWith('g:'));
    await new Promise((r) => setTimeout(r, 30));
    expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual({ 'g:2026-09-13': 4 });
  });
});

describe('disk blob store', () => {
  it('écrit, relit, reconstruit son index et évince le plus ancien', () => {
    const d = join(dir, 'tts');
    const s = createDiskBlobStore(d, 10);
    s.put('a', new Uint8Array(6));
    s.put('b', new Uint8Array(6)); // dépasse 10 octets → « a » évincé
    expect(s.get('a')).toBeNull();
    expect(s.get('b')?.byteLength).toBe(6);
    const again = createDiskBlobStore(d, 100);
    expect(again.get('b')?.byteLength).toBe(6);
    expect(again.size()).toBe(6);
  });
});

describe('response cache', () => {
  it('fusionne les calculs en vol et expire après le TTL', async () => {
    let t = 0;
    const cache = createResponseCache<number>({ ttlMs: 100, max: 2, now: () => t });
    let calls = 0;
    const compute = async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 5));
      return calls;
    };
    const [a, b] = await Promise.all([
      cache.getOrCompute('k', compute),
      cache.getOrCompute('k', compute),
    ]);
    expect(calls).toBe(1);
    expect([a.source, b.source].sort()).toEqual(['join', 'miss']);
    expect((await cache.getOrCompute('k', compute)).source).toBe('hit');
    t = 200;
    expect((await cache.getOrCompute('k', compute)).source).toBe('miss');
    expect(calls).toBe(2);
  });
});
