import { planNotifications } from './plan';
import { syncAll, type NotificationPort } from './scheduler';

const reminders = [
  {
    id: 'r1',
    exerciseId: 'a',
    timeOfDay: '18:30',
    notificationId: null,
    exerciseTitle: 'Pitch investisseurs — 30 s',
    repsPerSession: 5,
  },
  {
    id: 'r2',
    exerciseId: 'b',
    timeOfDay: '18:30',
    notificationId: null,
    exerciseTitle: 'Parlez-moi de vous',
    repsPerSession: 3,
  },
  {
    id: 'r3',
    exerciseId: 'a',
    timeOfDay: '08:00',
    notificationId: null,
    exerciseTitle: 'Pitch investisseurs — 30 s',
    repsPerSession: 5,
  },
];

describe('planNotifications', () => {
  it('regroupe par heure, trie, et deep-link seulement si un seul entraînement', () => {
    const plan = planNotifications(reminders);
    expect(plan.map((p) => p.timeOfDay)).toEqual(['08:00', '18:30']);
    expect(plan[0]).toMatchObject({
      hour: 8,
      minute: 0,
      body: 'Pitch investisseurs — 30 s — 5 répétitions',
      data: { exerciseId: 'a', route: '/practice/a' },
    });
    expect(plan[1]).toMatchObject({ body: '2 entraînements à répéter', data: { route: '/' } });
  });
});

describe('syncAll', () => {
  function fakePort() {
    const scheduled: { hour: number; minute: number; title: string }[] = [];
    let cancelled = 0;
    const port: NotificationPort = {
      requestPermission: async () => true,
      cancelAll: async () => {
        cancelled += 1;
        scheduled.length = 0;
      },
      scheduleDaily: async (n) => {
        scheduled.push(n);
        return `n${scheduled.length}`;
      },
    };
    return {
      port,
      scheduled,
      get cancelled() {
        return cancelled;
      },
    };
  }

  it('annule puis replanifie une notification par créneau', async () => {
    const f = fakePort();
    expect(await syncAll(reminders, { enabled: true, port: f.port })).toBe(2);
    expect(f.cancelled).toBe(1);
    expect(f.scheduled.map((s) => `${s.hour}:${s.minute}`)).toEqual(['8:0', '18:30']);
  });

  it('sérialise les appels concurrents : la dernière demande gagne, sans doublon', async () => {
    // Port lent : chaque appel natif rend la main, pour que des synchros naïves s'entrelacent.
    const scheduled: string[] = [];
    let inFlight = 0;
    let maxInFlight = 0;
    const tick = () => new Promise((r) => setTimeout(r, 1));
    const port: NotificationPort = {
      requestPermission: async () => true,
      cancelAll: async () => {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await tick();
        scheduled.length = 0;
        inFlight -= 1;
      },
      scheduleDaily: async (n) => {
        await tick();
        scheduled.push(`${n.hour}:${n.minute}`);
        return 'id';
      },
    };
    // Trois appels dans le même tour fusionnent avant même de démarrer.
    expect(
      await Promise.all([
        syncAll(reminders, { enabled: true, port }),
        syncAll([], { enabled: true, port }),
        syncAll(reminders, { enabled: true, port }),
      ]),
    ).toEqual([2, 2, 2]);
    expect(scheduled).toEqual(['8:0', '18:30']);

    const a = syncAll(reminders, { enabled: true, port });
    await tick(); // a est en cours (dans cancelAll)
    const b = syncAll(reminders, { enabled: true, port });
    // Désactivées juste après : aucun rappel ne doit survivre.
    const c = syncAll(reminders, { enabled: false, port });
    const [ra, rb, rc] = await Promise.all([a, b, c]);
    expect(ra).toBe(2);
    // b et c fusionnent en une seule synchro, qui applique la plus récente (désactivé).
    expect(rb).toBe(0);
    expect(rc).toBe(0);
    expect(scheduled).toEqual([]);
    expect(maxInFlight).toBe(1);

    await Promise.all([
      syncAll([], { enabled: true, port }),
      syncAll(reminders, { enabled: true, port }),
    ]);
    expect(scheduled).toEqual(['8:0', '18:30']);
  });

  it('un échec ne bloque pas les synchros suivantes', async () => {
    const f = fakePort();
    const broken: NotificationPort = {
      ...f.port,
      cancelAll: async () => {
        throw new Error('permission révoquée');
      },
    };
    await expect(syncAll(reminders, { enabled: true, port: broken })).rejects.toThrow(/révoquée/);
    expect(await syncAll(reminders, { enabled: true, port: f.port })).toBe(2);
  });

  it('ne planifie rien si désactivé ou vide, mais annule quand même', async () => {
    const f = fakePort();
    expect(await syncAll(reminders, { enabled: false, port: f.port })).toBe(0);
    expect(await syncAll([], { enabled: true, port: f.port })).toBe(0);
    expect(f.cancelled).toBe(2);
    expect(f.scheduled).toHaveLength(0);
  });
});
