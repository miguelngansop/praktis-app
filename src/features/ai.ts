import { getAiClient, type AiClient } from '@/ai';
import { appVersion } from '@/lib/version';

import { useSettings } from './settings/useSettings';

/** Client IA lié à l'appareil courant. */
export function useAi(): AiClient {
  const { settings } = useSettings();
  return getAiClient({ deviceId: settings.deviceId, appVersion: appVersion() });
}
