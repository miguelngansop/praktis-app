import { repos } from '@/db';
import { syncAll } from '@/notifications';

/** Replanifie toutes les notifications à partir de la BD (après toute mutation de planning). */
export async function resyncNotifications(): Promise<number> {
  const settings = repos.settings.get();
  return syncAll(repos.reminders.listActive(), { enabled: settings.notificationsOn });
}
