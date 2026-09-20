import { useRouter } from 'expo-router';
import { CheckCircle } from 'phosphor-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { LIBRARY_THEMES, type LibraryLevel, type LibraryTheme } from '@/db';
import { AiErrorCard } from '@/features/model/AiErrorCard';
import { useSettings } from '@/features/settings/useSettings';
import { t } from '@/i18n';
import { ListCard, PillButton, Screen, Skeleton, Tappable, Text, TitleRow, useTheme } from '@/ui';

import {
  groupOf,
  LEVEL_GROUPS,
  useLibraryItems,
  useLibrarySync,
  type LibraryEntry,
  type LevelGroupKey,
} from './useLibrary';

/** Bibliothèque (PRD-BIBLIOTHEQUE L-05, L-06) : niveau, puis les situations par thème. */
export function LibraryScreen() {
  const router = useRouter();
  const { settings, update } = useSettings();
  const language = settings.targetLanguage;
  const group = groupOf(settings.libraryLevel).key;
  const { loading, error, retry } = useLibrarySync(language);
  const items = useLibraryItems(language, group);

  const pick = (key: LevelGroupKey) =>
    update({ libraryLevel: LEVEL_GROUPS.find((g) => g.key === key)!.setting as LibraryLevel });

  const byTheme = LIBRARY_THEMES.map((theme) => ({
    theme,
    items: items.filter((i) => i.theme === theme),
  })).filter((s) => s.items.length > 0);

  return (
    <Screen
      header={<TitleRow title={t('library.title')} subtitle={t('library.subtitle')} />}
      withTabBar
      gap={22}
      testID="library"
    >
      <View style={styles.levels} accessibilityRole="radiogroup">
        {LEVEL_GROUPS.map((g) => (
          <PillButton
            key={g.key}
            label={t(`library.levels.${g.key}`)}
            variant="secondary"
            height={40}
            selected={group === g.key}
            onPress={() => pick(g.key)}
            accessibilityLabel={`${t(`library.levels.${g.key}`)} · ${t(`library.levelCodes.${g.key}`)}`}
            style={{ flex: 1 }}
          />
        ))}
      </View>

      {loading ? (
        <Skeleton label={t('library.loading')} testID="library-loading" />
      ) : error ? (
        <AiErrorCard error={error} onRetry={retry} />
      ) : byTheme.length === 0 ? (
        <Text variant="body15" color="neutral500" style={{ paddingVertical: 20 }}>
          {t('library.emptyLevel')}
        </Text>
      ) : (
        byTheme.map((section) => (
          <View key={section.theme} style={{ gap: 10 }}>
            <Text variant="label13" color="neutral500" style={{ paddingLeft: 4 }}>
              {t(`library.themes.${section.theme as LibraryTheme}`)}
            </Text>
            <View style={{ gap: 10 }}>
              {section.items.map((item) => (
                <SituationCard
                  key={item.id}
                  item={item}
                  onPress={() =>
                    router.push({ pathname: '/library/[itemId]', params: { itemId: item.id } })
                  }
                />
              ))}
            </View>
          </View>
        ))
      )}
    </Screen>
  );
}

function SituationCard({ item, onPress }: { item: LibraryEntry; onPress: () => void }) {
  const { palette } = useTheme();
  const meta = [t('library.seconds', { seconds: item.seconds }), item.level].join(' · ');
  return (
    <ListCard>
      <Tappable
        accessibilityRole="button"
        accessibilityLabel={`${item.title}, ${meta}${item.exerciseId ? `, ${t('library.added')}` : ''}`}
        onPress={onPress}
        pressScale={0.985}
        style={styles.card}
      >
        <View style={{ flex: 1, gap: 4 }}>
          <View style={styles.titleRow}>
            <Text variant="body15" weight="semibold" numberOfLines={2} style={{ flexShrink: 1 }}>
              {item.title}
            </Text>
            {item.isNew && !item.exerciseId ? (
              <View style={[styles.badge, { backgroundColor: `${palette.accent}26` }]}>
                <Text variant="caption11" weight="semibold" color="accent200">
                  {t('library.newBadge')}
                </Text>
              </View>
            ) : null}
          </View>
          <Text variant="caption12" color="neutral500" numberOfLines={2}>
            {item.situation}
          </Text>
          <Text variant="caption11" color="neutral600">
            {meta}
          </Text>
        </View>
        {item.exerciseId ? (
          <View style={styles.added}>
            <CheckCircle size={16} weight="fill" color={palette.accentRamp[300]} />
            <Text variant="caption11" color="accent300" weight="medium">
              {t('library.added')}
            </Text>
          </View>
        ) : null}
      </Tappable>
    </ListCard>
  );
}

const styles = StyleSheet.create({
  levels: { flexDirection: 'row', gap: 8 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  added: { alignItems: 'center', gap: 2, minWidth: 44 },
});
