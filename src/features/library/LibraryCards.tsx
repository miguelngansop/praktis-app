import {
  Briefcase,
  CaretRight,
  ChatCircle,
  CheckCircle,
  Coffee,
  GraduationCap,
  Heart,
  House,
  Phone,
  Signpost,
} from 'phosphor-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import type { LibraryTheme } from '@/db';
import { t } from '@/i18n';
import { alpha, Tappable, Text, useTheme } from '@/ui';

import type { LibraryEntry } from './useLibrary';

const THEMES = {
  meet: { icon: ChatCircle, light: '#6950AD', dark: '#CDBAFF', tint: '#A98BE5' },
  work: { icon: Briefcase, light: '#416593', dark: '#AACCF7', tint: '#7CA6DD' },
  out: { icon: Coffee, light: '#99602C', dark: '#F0C393', tint: '#DBAA74' },
  phone: { icon: Phone, light: '#377565', dark: '#9FD5BF', tint: '#76BBA4' },
  travel: { icon: Signpost, light: '#426D97', dark: '#A5D2F2', tint: '#85BBE2' },
  health: { icon: Heart, light: '#A14F69', dark: '#F2ADC1', tint: '#E599B0' },
  home: { icon: House, light: '#8C663E', dark: '#E8C69D', tint: '#C7A477' },
  studies: { icon: GraduationCap, light: '#6264A5', dark: '#BDBFF3', tint: '#9C9EDF' },
};

export function ThemeIcon({ theme, size = 48 }: { theme: LibraryTheme; size?: number }) {
  const { name } = useTheme();
  const visual = THEMES[theme];
  const Icon = visual.icon;
  return (
    <View
      accessible={false}
      style={[
        styles.themeIcon,
        {
          width: size,
          height: size,
          borderRadius: size * 0.32,
          backgroundColor: alpha(visual.tint, name === 'dark' ? 0.18 : 0.2),
        },
      ]}
    >
      <Icon size={size * 0.48} weight="duotone" color={visual[name]} />
    </View>
  );
}

export function SituationCard({ item, onPress }: { item: LibraryEntry; onPress: () => void }) {
  const { palette } = useTheme();
  const meta = `${t('library.seconds', { seconds: item.seconds })} · ${item.level}`;
  return (
    <Tappable
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, ${meta}${item.exerciseId ? `, ${t('library.added')}` : ''}`}
      accessibilityHint={t('library.previewHint')}
      onPress={onPress}
      testID={`library-card-${item.id}`}
      pressScale={0.985}
      style={[styles.card, { backgroundColor: palette.glass, borderColor: palette.glassBorder }]}
    >
      <ThemeIcon theme={item.theme} size={42} />
      <View style={{ flex: 1, gap: 3 }}>
        <View style={styles.titleRow}>
          <Text variant="body15" weight="semibold" numberOfLines={2} style={{ flexShrink: 1 }}>
            {item.title}
          </Text>
          {item.exerciseId ? (
            <CheckCircle size={15} weight="fill" color={palette.accentRamp[300]} />
          ) : item.isNew ? (
            <View style={[styles.badge, { backgroundColor: alpha(palette.accent, 0.14) }]}>
              <Text variant="caption11" color="accent300" weight="medium">
                {t('library.newBadge')}
              </Text>
            </View>
          ) : null}
        </View>
        <Text variant="caption13" color="neutral400" numberOfLines={1}>
          {item.situation}
        </Text>
        <Text variant="caption12" color="neutral500">
          {t(`library.themes.${item.theme}`)} · {meta}
          {item.exerciseId ? ` · ${t('library.added')}` : ''}
        </Text>
      </View>
      <CaretRight size={16} color={palette.neutral[500]} />
    </Tappable>
  );
}

const styles = StyleSheet.create({
  themeIcon: { alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 20,
    borderWidth: 1,
    paddingVertical: 12,
    paddingLeft: 12,
    paddingRight: 14,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: { paddingVertical: 2, paddingHorizontal: 7, borderRadius: 7 },
});
