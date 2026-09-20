import { useRouter } from 'expo-router';
import { ArrowUpRight, BookOpen } from 'phosphor-react-native';
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useSettings } from '@/features/settings/useSettings';
import { t } from '@/i18n';
import { layout, Tappable, Text, useTheme } from '@/ui';

import { groupOf, useLibraryBackgroundSync, useLibraryPicks } from './useLibrary';

/** Accueil (L-05) : trois situations du quotidien, du niveau de l'utilisateur, et « Tout voir ». */
export function DailyRow() {
  const router = useRouter();
  const { palette } = useTheme();
  const { settings } = useSettings();
  useLibraryBackgroundSync(settings.targetLanguage);
  const picks = useLibraryPicks(settings.targetLanguage, settings.libraryLevel);
  if (picks.length === 0) return null;

  return (
    <View style={styles.wrap} testID="home-daily">
      <View style={styles.head}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="title22" accessibilityRole="header">
            {t('home.dailyRow')}
          </Text>
          <Text variant="caption12" color="neutral500">
            {t('home.dailyRowSub')}
          </Text>
        </View>
        <Tappable
          accessibilityRole="button"
          accessibilityLabel={t('home.seeAll')}
          onPress={() => router.push('/library')}
          pressScale={0.95}
          style={styles.seeAll}
        >
          <Text variant="caption13" color="accent300" weight="semibold">
            {t('home.seeAll')}
          </Text>
          <ArrowUpRight size={14} color={palette.accentRamp[300]} />
        </Tappable>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        style={styles.scroll}
      >
        {picks.map((item) => (
          <Tappable
            key={item.id}
            accessibilityRole="button"
            accessibilityLabel={`${item.title}, ${t(`library.levels.${groupOf(item.level).key}`)}, ${t('library.seconds', { seconds: item.seconds })}`}
            onPress={() =>
              router.push({ pathname: '/library/[itemId]', params: { itemId: item.id } })
            }
            pressScale={0.97}
            style={[
              styles.card,
              { backgroundColor: palette.glass, borderColor: palette.glassBorder },
            ]}
          >
            <View style={[styles.icon, { backgroundColor: `${palette.accent}18` }]}>
              <BookOpen size={16} color={palette.accentRamp[300]} />
            </View>
            <Text variant="body14" weight="semibold" numberOfLines={2}>
              {item.title}
            </Text>
            <Text variant="caption11" color="neutral500">
              {t(`library.levels.${groupOf(item.level).key}`)} ·{' '}
              {t('library.seconds', { seconds: item.seconds })}
            </Text>
          </Tappable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  seeAll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 44,
    paddingHorizontal: 4,
  },
  scroll: { marginHorizontal: -layout.screenPadding },
  row: { paddingHorizontal: layout.screenPadding, gap: 10 },
  card: { width: 168, borderRadius: 20, borderWidth: 1, padding: 14, gap: 8, minHeight: 118 },
  icon: { width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
});
