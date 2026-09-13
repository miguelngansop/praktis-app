import { createTestDb } from '@/test/db';

const BASE = new Date(2026, 8, 12, 18, 0).getTime();

function exerciseInput(
  over: Partial<
    Parameters<ReturnType<typeof createTestDb>['repos']['exercises']['create']>[0]
  > = {},
) {
  return {
    title: 'Pitch investisseurs — 30 s',
    kicker: 'Pitch · EN',
    kind: 'pitch' as const,
    language: 'en',
    accent: 'en-US',
    voice: 'female',
    contextRaw: 'Un pitch de trente secondes',
    repsPerSession: 5,
    remindersPerDay: 2,
    keepRecordings: true,
    versions: [
      { text: 'Hello, I am Miguel.', origin: 'ai_initial' as const, estimatedSeconds: 28 },
    ],
    reminderTimes: ['08:00', '18:30'],
    ...over,
  };
}

describe('repos', () => {
  let t = BASE;
  const env = createTestDb({ now: () => t });
  const { repos, purged } = env;
  afterAll(() => env.close());

  it('settings.ensure crée la ligne unique avec un device_id', () => {
    const s = repos.settings.ensure();
    expect(s.id).toBe(1);
    expect(s.deviceId).toMatch(/^id-/);
    expect(repos.settings.ensure().deviceId).toBe(s.deviceId);
    expect(repos.settings.update({ theme: 'light', targetLanguage: 'fr' }).theme).toBe('light');
  });

  it('crée un entraînement avec version courante et rappels', () => {
    const ex = repos.exercises.create(exerciseInput());
    expect(ex.currentVersion?.text).toBe('Hello, I am Miguel.');
    expect(ex.currentVersion?.version).toBe(1);
    expect(repos.reminders.listByExercise(ex.id).map((r) => r.timeOfDay)).toEqual([
      '08:00',
      '18:30',
    ]);
    expect(repos.exercises.listActive()).toHaveLength(1);
  });

  it('ajoute des versions et change la courante', () => {
    const ex = repos.exercises.listActive()[0]!;
    const v2 = repos.modelVersions.add(ex.id, {
      text: 'Shorter.',
      origin: 'ai_modified',
      instruction: 'Plus court',
      estimatedSeconds: 20,
    });
    expect(v2.version).toBe(2);
    expect(repos.exercises.get(ex.id)?.currentVersionId).toBe(v2.id);
    const v1 = repos.modelVersions.listByExercise(ex.id)[0]!;
    repos.modelVersions.setCurrent(ex.id, v1.id);
    expect(repos.exercises.get(ex.id)?.currentVersion?.version).toBe(1);
  });

  it('déroule une session : prises, ressenti, stats', () => {
    const ex = repos.exercises.listActive()[0]!;
    const s = repos.sessions.start(ex.id, 'reminder');
    expect(s.plannedReps).toBe(5);
    // relancer sans noter réutilise la session ouverte
    expect(repos.sessions.start(ex.id).id).toBe(s.id);
    for (let i = 1; i <= 3; i++) {
      const tk = repos.sessions.addTake(s.id, {
        durationMs: 27_000,
        audioPath: `recordings/${s.id}/${i}.m4a`,
      });
      expect(tk.indexInSession).toBe(i);
    }
    expect(repos.sessions.get(s.id)?.completedReps).toBe(3);
    const done = repos.sessions.complete(s.id, 4);
    expect(done.feeling).toBe(4);
    expect(done.endedAt).toBe(t);

    t += 60_000;
    const s2 = repos.sessions.start(ex.id);
    expect(s2.id).not.toBe(s.id);
    repos.sessions.addTake(s2.id, { durationMs: 25_000, audioPath: null });
    repos.sessions.complete(s2.id, 5);

    const stats = repos.sessions.statsByExercise(ex.id);
    expect(stats.sessionCount).toBe(2);
    expect(stats.totalReps).toBe(4);
    expect(stats.feelings).toEqual([4, 5]);
    expect(repos.sessions.listByExercise(ex.id).map((x) => x.feeling)).toEqual([5, 4]);
    expect(repos.sessions.totalReps()).toBe(4);
  });

  it('refuse un ressenti hors 1–5', () => {
    const ex = repos.exercises.listActive()[0]!;
    const s = repos.sessions.start(ex.id);
    expect(() => repos.sessions.complete(s.id, 7 as never)).toThrow();
  });

  it('abandonne les sessions ouvertes de plus de 24 h et purge leurs audios', async () => {
    const ex = repos.exercises.listActive()[0]!;
    const s = repos.sessions.start(ex.id); // ouverte au temps t (test précédent)
    repos.sessions.addTake(s.id, { durationMs: 1000, audioPath: 'recordings/x/1.m4a' });
    t += 25 * 60 * 60 * 1000;
    expect(await repos.sessions.abandonStale()).toBe(1);
    expect(purged).toContain('recordings/x/1.m4a');
    expect(repos.sessions.get(s.id)).toBeNull();
  });

  it('archive, réactive et supprime en cascade', async () => {
    const ex = repos.exercises.listActive()[0]!;
    repos.exercises.archive(ex.id);
    expect(repos.exercises.listActive()).toHaveLength(0);
    expect(repos.exercises.listArchived()[0]?.archivedAt).toBe(t);
    expect(repos.reminders.listActive()).toHaveLength(0);
    repos.exercises.restore(ex.id);
    expect(repos.reminders.listActive()).toHaveLength(2);

    purged.length = 0;
    await repos.exercises.delete(ex.id);
    expect(repos.exercises.listAll()).toHaveLength(0);
    expect(repos.modelVersions.listByExercise(ex.id)).toHaveLength(0);
    expect(repos.reminders.listByExercise(ex.id)).toHaveLength(0);
    expect(purged).toHaveLength(3);
    expect(purged.every((p) => p.startsWith('recordings/'))).toBe(true);
  });

  it('replaceForExercise remplace les heures', () => {
    const ex = repos.exercises.create(exerciseInput({ reminderTimes: ['08:00'] }));
    const rs = repos.reminders.replaceForExercise(ex.id, ['12:30', '21:00']);
    expect(rs.map((r) => r.timeOfDay).sort()).toEqual(['12:30', '21:00']);
    repos.reminders.setNotificationId(rs[0]!.id, 'notif-1');
    expect(repos.reminders.listActive().find((r) => r.id === rs[0]!.id)?.notificationId).toBe(
      'notif-1',
    );
  });
});
