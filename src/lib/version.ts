import Constants from 'expo-constants';

/** Version lisible de l'app, utilisée dans les en-têtes vers le proxy et dans Réglages. */
export function appVersion(): string {
  return Constants.expoConfig?.version ?? '0.0.0';
}
