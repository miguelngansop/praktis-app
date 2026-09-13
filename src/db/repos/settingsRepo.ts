import { eq } from 'drizzle-orm';

import { settings, type Settings } from '../schema';
import type { Db, RepoDeps } from '../types';

export type SettingsPatch = Partial<Omit<Settings, 'id' | 'deviceId' | 'createdAt' | 'updatedAt'>>;

export function makeSettingsRepo(db: Db, deps: RepoDeps) {
  return {
    /** Crée la ligne unique si absente et la renvoie. */
    ensure(): Settings {
      const row = db.select().from(settings).where(eq(settings.id, 1)).get();
      if (row) return row;
      const t = deps.now();
      db.insert(settings)
        .values({ id: 1, deviceId: deps.newId(), createdAt: t, updatedAt: t })
        .run();
      return db.select().from(settings).where(eq(settings.id, 1)).get()!;
    },
    get(): Settings {
      return this.ensure();
    },
    update(patch: SettingsPatch): Settings {
      this.ensure();
      db.update(settings)
        .set({ ...patch, updatedAt: deps.now() })
        .where(eq(settings.id, 1))
        .run();
      return this.get();
    },
  };
}

export type SettingsRepo = ReturnType<typeof makeSettingsRepo>;
