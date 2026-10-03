import { useRouter } from 'expo-router';
import { Archive, MagnifyingGlass, XCircle } from 'phosphor-react-native';
import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { dayLabel, plural, timeLabel } from '@/db';
import { t } from '@/i18n';
import { ListCard, ListRow, Screen, Sparkline, Text, TitleRow, useTheme, font } from '@/ui';

import { useHistory, type HistoryItem } from './useHistory';

/** Historique (F-50, F-51). */
export function HistoryScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const [query, setQuery] = useState('');
  const { all, found, total, archived } = useHistory(query);

  const header = (
    <>
      <TitleRow title={t('history.title')} subtitle={t('history.totalReps', { count: total })} />
      <View style={[styles.search, { backgroundColor: palette.surface }]}>
        <MagnifyingGlass size={16} color={palette.neutral[500]} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('history.searchPlaceholder')}
          placeholderTextColor={palette.neutral[600]}
          accessibilityLabel={t('history.searchPlaceholder')}
          autoCorrect={false}
          style={[styles.input, { color: palette.text }]}
        />
        {query ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('history.clearSearch')}
            onPress={() => setQuery('')}
            style={styles.clear}
          >
            <XCircle size={16} weight="fill" color={palette.neutral[500]} />
          </Pressable>
        ) : null}
      </View>
    </>
  );

  return (
    <Screen header={header} withTabBar gap={16} testID="history">
      {all.length === 0 ? (
        <Text variant="body15" color="neutral500" style={{ paddingVertical: 20 }}>
          {t('history.empty')}
        </Text>
      ) : found.length === 0 ? (
        <View style={{ paddingVertical: 28, paddingHorizontal: 4, gap: 6 }}>
          <Text variant="body15" color="neutral300">
            {t('history.noResults')}
          </Text>
          <Text variant="caption13" color="neutral600">
            {t('history.noResultsHint')}
          </Text>
        </View>
      ) : (
        <ListCard>
          {found.map((e, i) => (
            <HistoryRow
              key={e.id}
              item={e}
              first={i === 0}
              onPress={() =>
                router.push({ pathname: '/exercise/[exerciseId]', params: { exerciseId: e.id } })
              }
            />
          ))}
        </ListCard>
      )}
      {all.length > 0 && !query ? (
        <ListCard>
          <ListRow
            first
            title={t('archives.open')}
            subtitle={t('archives.openSub', { count: archived })}
            left={<Archive size={18} color={palette.accentRamp[300]} />}
            onPress={() => router.push('/archives')}
            testID="history-archives"
          />
        </ListCard>
      ) : null}
    </Screen>
  );
}

function HistoryRow({
  item,
  first,
  onPress,
}: {
  item: HistoryItem;
  first: boolean;
  onPress: () => void;
}) {
  const { palette } = useTheme();
  const last = item.sessions[0];
  const kicker =
    item.status === 'archived' ? `${item.kicker} ${t('history.archivedSuffix')}` : item.kicker;
  const meta = last
    ? t('history.meta', {
        sessions: plural(item.stats.sessionCount, t('common.session')),
        day: dayLabel(last.startedAt).toLowerCase(),
        time: timeLabel(last.startedAt),
      })
    : t('history.metaNone');
  return (
    <ListRow
      first={first}
      minHeight={64}
      title={item.title}
      subtitle={`${kicker}\n${meta}`}
      subtitleColor={item.status === 'archived' ? palette.neutral[600] : undefined}
      onPress={onPress}
      right={<Sparkline values={item.stats.feelings.slice(-8)} height={22} gap={2} />}
      accessibilityLabel={`${item.title}, ${kicker}, ${meta}`}
    />
  );
}

const styles = StyleSheet.create({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 16,
  },
  input: { flex: 1, minWidth: 0, fontSize: 15, fontFamily: font.family.regular, padding: 0 },
  // Cible de 44 pt pour une croix de 16 pt ; la marge négative garde la croix à sa place.
  clear: {
    width: 44,
    height: 44,
    marginRight: -14,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
