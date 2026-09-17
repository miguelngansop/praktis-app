import { NativeModules } from 'react-native';

type WebRtc = typeof import('react-native-webrtc');

/**
 * `react-native-webrtc` est un module natif : sans lui (Expo Go, build antérieure), l'importer
 * au niveau du module fait planter l'app au démarrage, car Expo Router charge toutes les routes
 * en développement. On ne le charge donc qu'au moment de se connecter, et seulement s'il est là.
 */
export function hasWebRtc(): boolean {
  return !!NativeModules.WebRTCModule;
}

export function loadWebRtc(): WebRtc | null {
  if (!hasWebRtc()) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('react-native-webrtc') as WebRtc;
}
