import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { LibraryValidationError, parseLibrary } from '../library.js';
import type { Db } from './client.js';
import { bus, coffee, fileOf, hello } from './fixtures.js';
import { createDbLibrary, NotFoundError, seedLibrary } from './library.js';
import { createTestDb } from './testDb.js';

let db: Db;
let close: () => Promise<void>;
let lib: ReturnType<typeof createDbLibrary>;

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  lib = createDbLibrary(db);
  await seedLibrary(db, [parseLibrary(fileOf([hello, coffee]))]);
});
afterEach(async () => {
  await close().catch(() => {});
});

const ids = async () => (await lib.get('en'))?.items.map((i) => i.id);

describe('bibliothèque en base : semence et lecture', () => {
  it('importe le fichier une seule fois, avec le même ETag que le fichier', async () => {
    const file = parseLibrary(fileOf([hello, coffee]));
    const served = await lib.get('en');
    expect(served).toEqual(file);
    // Même contenu = même empreinte : une app déjà synchronisée reçoit un 304 après la migration.
    expect(served!.etag).toBe(file.etag);

    // Un fichier modifié ne réécrase jamais une langue déjà en base.
    expect(await seedLibrary(db, [parseLibrary(fileOf([bus], 7))])).toEqual([]);
    expect(await ids()).toEqual(['en-meet-hello', 'en-out-coffee']);
    expect(await lib.get('fr')).toBeUndefined();
  });

  it('sert le dernier catalogue connu si la base ne répond plus', async () => {
    const before = await lib.get('en');
    await close();
    expect(await lib.get('en')).toBe(before);
    // Sans rien en cache, l'erreur remonte (la route répond 503).
    await expect(lib.get('de')).rejects.toThrow();
  });
});

describe('bibliothèque en base : écriture', () => {
  it('ajoute un texte en fin de catalogue, change la version et l’ETag', async () => {
    const etag = (await lib.get('en'))!.etag;
    const r = await lib.upsert('en', bus);
    expect(r).toMatchObject({ action: 'create', version: 2, dryRun: false });
    expect(r.item).toMatchObject({ id: 'en-travel-bus', status: 'published', position: 2 });
    const after = await lib.get('en');
    expect(after!.version).toBe(2);
    expect(after!.etag).not.toBe(etag);
    expect(await ids()).toEqual(['en-meet-hello', 'en-out-coffee', 'en-travel-bus']);
  });

  it('refuse un texte invalide sans rien enregistrer', async () => {
    const bad = { ...bus, text: `${bus.text} My name is [name].`, keyPhrase: 'Bonjour' };
    const err = await lib.upsert('en', bad).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(LibraryValidationError);
    expect((err as LibraryValidationError).issues).toEqual([
      'text: trou à remplir',
      'keyPhrase: absente du texte',
    ]);
    await expect(lib.upsert('en', { ...bus, id: 'fr-travel-bus' })).rejects.toThrow(/en-/);
    await expect(lib.upsert('EN', bus)).rejects.toThrow(LibraryValidationError);
    expect((await lib.get('en'))!.version).toBe(1);
    expect((await lib.revisions('en')).length).toBe(2); // la semence seulement
  });

  it('dryRun valide tout sans rien écrire', async () => {
    const r = await lib.upsert('en', bus, { dryRun: true });
    expect(r).toMatchObject({ action: 'create', version: 2, dryRun: true });
    expect((await lib.get('en'))!.version).toBe(1);
    expect(await ids()).toEqual(['en-meet-hello', 'en-out-coffee']);
  });

  it('un brouillon n’est pas servi tant qu’il n’est pas publié', async () => {
    await lib.upsert('en', bus, { status: 'draft' });
    expect(await ids()).toEqual(['en-meet-hello', 'en-out-coffee']);
    expect((await lib.list('en')).items.map((i) => [i.id, i.status])).toEqual([
      ['en-meet-hello', 'published'],
      ['en-out-coffee', 'published'],
      ['en-travel-bus', 'draft'],
    ]);
    // Republier sans préciser le statut le garde en brouillon ; il faut le demander.
    await lib.upsert('en', { ...bus, title: 'Prendre le bus en ville' });
    expect(await ids()).not.toContain('en-travel-bus');
    await lib.upsert('en', bus, { status: 'published' });
    expect(await ids()).toContain('en-travel-bus');
  });

  it('une modification garde la place ; `position` déplace', async () => {
    await lib.upsert('en', bus);
    await lib.upsert('en', { ...hello, title: 'Saluer le matin' });
    expect(await ids()).toEqual(['en-meet-hello', 'en-out-coffee', 'en-travel-bus']);
    await lib.upsert('en', bus, { position: 0 });
    expect(await ids()).toEqual(['en-travel-bus', 'en-meet-hello', 'en-out-coffee']);
    await lib.reorder('en', ['en-out-coffee']);
    expect(await ids()).toEqual(['en-out-coffee', 'en-travel-bus', 'en-meet-hello']);
    await expect(lib.reorder('en', ['en-nope-nope'])).rejects.toThrow(/inconnus/);
  });

  it('suppression, puis annulation : le texte revient à sa place', async () => {
    const r = await lib.remove('en', 'en-meet-hello');
    expect(r).toMatchObject({ action: 'delete', item: null });
    expect(await ids()).toEqual(['en-out-coffee']);
    await expect(lib.remove('en', 'en-meet-hello')).rejects.toThrow(NotFoundError);

    const [last] = await lib.revisions('en');
    expect(last).toMatchObject({ action: 'delete', itemId: 'en-meet-hello', after: null });
    const back = await lib.revert(last!.id);
    expect(back).toMatchObject({ action: 'create' });
    expect(await ids()).toEqual(['en-meet-hello', 'en-out-coffee']);
    expect((await lib.get('en'))!.items[0]).toMatchObject(hello);
  });

  it('annuler une modification rétablit le texte ; annuler une création le retire', async () => {
    await lib.upsert('en', { ...coffee, title: 'Café noir' });
    const [edit] = await lib.revisions('en', { itemId: 'en-out-coffee' });
    await lib.revert(edit!.id);
    expect((await lib.get('en'))!.items[1]!.title).toBe('Commander un café');

    await lib.upsert('en', bus);
    const [created] = await lib.revisions('en', { itemId: 'en-travel-bus' });
    await lib.revert(created!.id);
    expect(await ids()).toEqual(['en-meet-hello', 'en-out-coffee']);
    // Chaque annulation est elle-même une révision.
    expect((await lib.revisions('en')).map((r) => r.actor).slice(0, 2)).toEqual([
      'revert',
      'admin',
    ]);
  });

  it('l’export est un fichier de bibliothèque valide, identique au catalogue servi', async () => {
    await lib.upsert('en', bus);
    await lib.upsert('en', coffee, { status: 'draft' });
    const file = await lib.export('en');
    expect(file!.items.map((i) => i.id)).toEqual(['en-meet-hello', 'en-travel-bus']);
    expect(parseLibrary(file).etag).toBe((await lib.get('en'))!.etag);
    expect(await lib.export('de')).toBeUndefined();
  });

  it('liste les langues avec leurs comptes', async () => {
    await lib.upsert('en', bus, { status: 'draft' });
    expect(await lib.languages()).toEqual([{ language: 'en', version: 2, items: 3, published: 2 }]);
  });

  it('vider une langue la retire du service', async () => {
    await lib.remove('en', 'en-meet-hello');
    await lib.remove('en', 'en-out-coffee');
    expect(await lib.get('en')).toBeUndefined();
    expect((await lib.list('en')).items).toEqual([]);
  });
});
