/* Mock Jest d'expo-sqlite : jamais utilisé dans les tests (la BD de test est better-sqlite3). */
export const openDatabaseSync = () => ({ execSync: () => {} });
