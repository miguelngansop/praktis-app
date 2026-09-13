import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { palettes } from '../tokens';
import { Text } from './Text';

/** Écran d'attente pendant les migrations (rendu hors ThemeProvider : palette sombre fixe). */
export function Splash({ error }: { error?: Error | null }) {
  const p = palettes.dark;
  return (
    <View style={[styles.root, { backgroundColor: p.bg }]}>
      {error ? (
        <Text color={p.neutral[300]} align="center">
          {`La base de données n'a pas pu s'ouvrir.\n${error.message}`}
        </Text>
      ) : (
        <ActivityIndicator color={p.accent} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
});
