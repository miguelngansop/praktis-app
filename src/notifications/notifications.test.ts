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

  it('ne planifie rien si désactivé ou vide, mais annule quand même', async () => {
    const f = fakePort();
    expect(await syncAll(reminders, { enabled: false, port: f.port })).toBe(0);
    expect(await syncAll([], { enabled: true, port: f.port })).toBe(0);
    expect(f.cancelled).toBe(2);
    expect(f.scheduled).toHaveLength(0);
  });
});
