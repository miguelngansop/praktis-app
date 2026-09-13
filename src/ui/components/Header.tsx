import { CaretLeft } from 'phosphor-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '../ThemeProvider';
import { Text } from './Text';

interface BackProps {
  label: string;
  onPress: () => void;
  right?: React.ReactNode;
}

/** Ligne « ‹ Contexte » des écrans imbriqués, avec un élément optionnel à droite. */
export function BackRow({ label, onPress, right }: BackProps) {
  const { palette } = useTheme();
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
        style={styles.back}
      >
        <CaretLeft size={22} color={palette.accentRamp[300]} />
        <Text variant="body17" color="accent300">
          {label}
        </Text>
      </Pressable>
      {right}
    </View>
  );
}

interface TitleProps {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}

/** Grand titre 34 px des onglets, avec sous-titre et actions à droite. */
export function TitleRow({ title, subtitle, right }: TitleProps) {
  return (
    <View style={styles.titleRow}>
      <View style={{ gap: 2, flex: 1 }}>
        <Text variant="title34" accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption13" color="neutral500">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

/** Titre 28 px des étapes + intro grise. */
export function StepTitle({
  title,
  intro,
  size = 28,
}: {
  title: string;
  intro?: string;
  size?: 28 | 26;
}) {
  return (
    <View style={{ gap: 6, marginTop: 12 }}>
      <Text variant={size === 28 ? 'title28' : 'title26'} accessibilityRole="header">
        {title}
      </Text>
      {intro ? (
        <Text variant="caption13" color="neutral500" style={{ maxWidth: 320 }}>
          {intro}
        </Text>
      ) : null}
    </View>
  );
}

/** Libellé de section en capitales (« EN COURS »). */
export function SectionLabel({ children }: { children: string }) {
  return (
    <Text variant="label13" color="neutral500" style={{ paddingLeft: 4 }}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { flexDirection: 'row', alignItems: 'center', gap: 2, marginLeft: -4, minHeight: 28 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  right: { flexDirection: 'row', gap: 8 },
});
