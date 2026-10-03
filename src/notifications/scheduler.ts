import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { ActiveReminder } from '@/db/repos';
import { t } from '@/i18n';

import { planNotifications, type ReminderSource } from './plan';

const CHANNEL_ID = 'reminders';

/** Ports minimaux d'expo-notifications, injectables pour les tests. */
export interface NotificationPort {
  requestPermission(): Promise<boolean>;
  cancelAll(): Promise<void>;
  scheduleDaily(n: {
    title: string;
    body: string;
    hour: number;
    minute: number;
    data: Record<string, unknown>;
  }): Promise<string>;
}

export const expoNotificationPort: NotificationPort = {
  async requestPermission() {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    const asked = await Notifications.requestPermissionsAsync();
    return asked.granted;
  },
  cancelAll: () => Notifications.cancelAllScheduledNotificationsAsync(),
  async scheduleDaily(n) {
    return Notifications.scheduleNotificationAsync({
      content: { title: n.title, body: n.body, data: n.data, sound: 'default' },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: n.hour,
        minute: n.minute,
        channelId: CHANNEL_ID,
      },
    });
  },
};

/** À appeler une fois au démarrage : canal Android + comportement en avant-plan. */
export async function configureNotifications(): Promise<void> {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: t('notifications.channelName'),
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: '#9184d9',
    });
  }
}

export function requestPermission(port: NotificationPort = expoNotificationPort): Promise<boolean> {
  return port.requestPermission();
}

interface SyncRequest {
  reminders: ActiveReminder[];
  opts: { enabled: boolean; port?: NotificationPort };
}

/**
 * File d'une seule place : la synchro en cours, et au plus une synchro en attente qui porte la
 * dernière demande. Montage, retour au premier plan, interrupteurs, création ou suppression
 * déclenchent tous une synchro ; sans file, deux synchros entrelacées (annule A, annule B,
 * planifie A, planifie B) laissaient des rappels en double, ou des rappels encore planifiés
 * juste après la désactivation des notifications.
 */
let tail: Promise<unknown> = Promise.resolve();
let latest: SyncRequest | null = null;
let queued: Promise<number> | null = null;

/**
 * Réconcilie l'OS avec la BD : annule tout puis replanifie une notification quotidienne par créneau.
 * Renvoie le nombre de notifications planifiées (0 si désactivées / refusées).
 *
 * Les appels sont sérialisés et fusionnés, « la dernière demande gagne » : un appel fait pendant
 * une synchro attend la fin de celle-ci, puis une seule synchro rejoue l'état le plus récent pour
 * tous les appels arrivés entre-temps.
 */
export function syncAll(
  reminders: ActiveReminder[],
  opts: { enabled: boolean; port?: NotificationPort },
): Promise<number> {
  latest = { reminders, opts };
  // Une synchro attend déjà son tour : elle lira cette demande, plus récente, en démarrant.
  if (queued) return queued;
  const run = tail.then(() => {
    const req = latest!;
    latest = null;
    queued = null;
    return syncNow(req.reminders, req.opts);
  });
  queued = run;
  // Un échec ne doit pas bloquer les synchros suivantes : il est rendu aux appelants de celle-ci.
  tail = run.catch(() => undefined);
  return run;
}

async function syncNow(
  reminders: ActiveReminder[],
  opts: { enabled: boolean; port?: NotificationPort },
): Promise<number> {
  const port = opts.port ?? expoNotificationPort;
  await port.cancelAll();
  if (!opts.enabled || reminders.length === 0) return 0;
  const sources: ReminderSource[] = reminders.map((r) => ({
    exerciseId: r.exerciseId,
    exerciseTitle: r.exerciseTitle,
    timeOfDay: r.timeOfDay,
    repsPerSession: r.repsPerSession,
  }));
  const plan = planNotifications(sources);
  for (const n of plan) {
    await port.scheduleDaily({
      title: n.title,
      body: n.body,
      hour: n.hour,
      minute: n.minute,
      data: n.data,
    });
  }
  return plan.length;
}

/** Route à ouvrir quand l'utilisateur touche une notification. */
export function routeFromResponse(
  response: Notifications.NotificationResponse | null | undefined,
): string | null {
  const data = response?.notification.request.content.data as { route?: string } | undefined;
  return typeof data?.route === 'string' ? data.route : null;
}
