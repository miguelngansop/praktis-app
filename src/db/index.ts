import { randomUUID } from 'expo-crypto';

import { purgeAudioFiles } from '@/audio/storage';

import { db } from './client';
import { withLive } from './live';
import { createRepos } from './repos';

const raw = createRepos(db, {
  newId: randomUUID,
  now: Date.now,
  purgeAudio: purgeAudioFiles,
});

/** Repos de l'app, liés à la base expo-sqlite ; chaque écriture notifie `useLive`. */
export const repos = {
  settings: withLive(raw.settings),
  exercises: withLive(raw.exercises),
  modelVersions: withLive(raw.modelVersions),
  reminders: withLive(raw.reminders),
  sessions: withLive(raw.sessions),
  library: withLive(raw.library),
};

export { db } from './client';
export * from './schema';
export * from './selectors';
export { useLive, bumpDb } from './live';
export type * from './repos';
