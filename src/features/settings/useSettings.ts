import { repos, useLive, type Settings } from '@/db';
import type { SettingsPatch } from '@/db/repos/settingsRepo';

/** Ligne `settings` réactive + mise à jour. */
export function useSettings(): { settings: Settings; update: (patch: SettingsPatch) => void } {
  const settings = useLive(() => repos.settings.get());
  return { settings, update: (patch) => repos.settings.update(patch) };
}
