import { useRouter } from 'expo-router';
import { ArrowUpRight, CheckCircle } from 'phosphor-react-native';
import React from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { useSettings } from '@/features/settings/useSettings';
import { t } from '@/i18n';
import { layout, Tappable, Text, useTheme } from '@/ui';

import { groupOf, useLibraryBackgroundSync, useLibraryPicks } from './useLibrary';
import { ThemeIcon } from './LibraryCards';

/** Accueil (L-05) : trois situations du quotidien, du niveau de l'utilisateur, et « Tout voir ». */
export function DailyRow() {
  const router = useRouter();
  const { palette } = useTheme();
  const { settings } = useSettings();
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(248, width - 84);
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
        snapToInterval={cardWidth + 12}
        decelerationRate="fast"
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
              { width: cardWidth },
              { backgroundColor: palette.glass, borderColor: palette.glassBorder },
            ]}
          >
            <View style={styles.cardHead}>
              <ThemeIcon theme={item.theme} size={42} />
              {item.exerciseId ? (
                <CheckCircle size={18} weight="fill" color={palette.accentRamp[300]} />
              ) : (
                <ArrowUpRight size={18} color={palette.neutral[500]} />
              )}
            </View>
            <Text variant="caption11" color="accent300" weight="medium">
              {t(`library.themes.${item.theme}`)}
            </Text>
            <Text variant="body15" weight="semibold" numberOfLines={2} style={{ minHeight: 42 }}>
              {item.title}
            </Text>
            <Text variant="caption12" color="neutral400">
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
  row: { paddingHorizontal: layout.screenPadding, gap: 12 },
  card: { borderRadius: 24, borderWidth: 1, padding: 18, gap: 10 },
  cardHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
});
