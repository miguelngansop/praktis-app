import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { ActiveReminder } from '@/db/repos';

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
      name: 'Rappels de répétition',
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: '#9184d9',
    });
  }
}

export function requestPermission(port: NotificationPort = expoNotificationPort): Promise<boolean> {
  return port.requestPermission();
}

/**
 * Réconcilie l'OS avec la BD : annule tout puis replanifie une notification quotidienne par créneau.
 * Renvoie le nombre de notifications planifiées (0 si désactivées / refusées).
 */
export async function syncAll(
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
