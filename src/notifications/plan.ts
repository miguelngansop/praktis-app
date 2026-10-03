/** Logique pure de planification des rappels (testable sans expo-notifications). */
import { parseTime, plural } from '@/db/selectors';
import { t } from '@/i18n';

export interface ReminderSource {
  exerciseId: string;
  exerciseTitle: string;
  timeOfDay: string;
  repsPerSession: number;
}

export interface PlannedNotification {
  /** « HH:MM » */
  timeOfDay: string;
  hour: number;
  minute: number;
  title: string;
  body: string;
  /** Un seul entraînement → deep link direct ; plusieurs → accueil. */
  data: { exerciseId?: string; route: string };
}

/** Regroupe les rappels par heure : une notification par créneau (F-82). */
export function planNotifications(sources: ReminderSource[]): PlannedNotification[] {
  const byTime = new Map<string, ReminderSource[]>();
  for (const s of sources) {
    const list = byTime.get(s.timeOfDay) ?? [];
    list.push(s);
    byTime.set(s.timeOfDay, list);
  }
  return [...byTime.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([timeOfDay, list]) => {
      const { h, m } = parseTime(timeOfDay);
      const single = list.length === 1 ? list[0] : undefined;
      return {
        timeOfDay,
        hour: h,
        minute: m,
        title: t('notifications.title', { time: timeOfDay }),
        body: single
          ? t('notifications.single', {
              title: single.exerciseTitle,
              reps: plural(single.repsPerSession, t('common.rep'), t('common.reps')),
            })
          : t('notifications.many', { n: list.length }),
        data: single
          ? { exerciseId: single.exerciseId, route: `/practice/${single.exerciseId}` }
          : { route: '/' },
      };
    });
}
