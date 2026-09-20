import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { MONTHS_FR, plural, repos, useLive } from '@/db';
import { resyncNotifications } from '@/features/notifications';
import { feelingLabel, t } from '@/i18n';
import { BackRow, ListCard, ListRow, PillButton, Screen, Text, TitleRow, useToast } from '@/ui';

/** Archives (F-60). */
export function ArchivesScreen() {
  const router = useRouter();
  const { flash } = useToast();
  const items = useLive(() =>
    repos.exercises
      .listArchived()
      .map((e) => ({ ...e, stats: repos.sessions.statsByExercise(e.id) })),
  );

  const restore = async (id: string) => {
    repos.exercises.restore(id);
    await resyncNotifications();
    flash(t('detail.restoredToast'));
  };

  return (
    <Screen
      header={
        <>
          <BackRow label={t('tabs.history')} onPress={() => router.back()} />
          <TitleRow title={t('archives.title')} subtitle={t('archives.subtitle')} />
        </>
      }
      gap={20}
      testID="archives"
    >
      {items.length === 0 ? (
        <Text variant="body15" color="neutral500" style={{ paddingVertical: 20 }}>
          {t('archives.empty')}
        </Text>
      ) : (
        <ListCard>
          {items.map((e, i) => {
            const d = e.archivedAt ? new Date(e.archivedAt) : null;
            const date = d ? `${d.getDate()} ${MONTHS_FR[d.getMonth()]}` : '—';
            const meta = t('archives.meta', {
              date,
              reps: plural(e.stats.totalReps, t('common.rep')),
              feeling: feelingLabel(e.stats.lastSession?.feeling),
            });
            return (
              <ListRow
                key={e.id}
                first={i === 0}
                minHeight={64}
                title={e.title}
                subtitle={`${e.kicker}\n${meta}`}
                chevron={false}
                right={
                  <View style={styles.action}>
                    <PillButton
                      label={t('detail.restore')}
                      variant="ghost"
                      height={40}
                      block={false}
                      onPress={() => restore(e.id)}
                    />
                  </View>
                }
                accessibilityLabel={`${e.title}, ${meta}`}
              />
            );
          })}
        </ListCard>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ action: { marginRight: -8 } });
