import { randomUUID } from 'expo-crypto';

import { purgeAudioFiles } from '@/audio/storage';

import { db } from './client';
import { createRepos } from './repos';

/** Repos de l'app, liés à la base expo-sqlite. */
export const repos = createRepos(db, {
  newId: randomUUID,
  now: Date.now,
  purgeAudio: purgeAudioFiles,
});

export { db } from './client';
export * from './schema';
export * from './selectors';
export type * from './repos';
