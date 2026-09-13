import React from 'react';
import { View } from 'react-native';

import { plural, repos, useLive } from '@/db';
import { resyncNotifications } from '@/features/notifications';
import { useSettings } from '@/features/settings/useSettings';
import { t } from '@/i18n';
import { BottomSheet, ListCard, ListRow, Text, Toggle } from '@/ui';

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Heure du prochain rappel (« 08:00 »), pour le mettre en avant. */
  nextTime: string | null;
  nextExerciseId: string | null;
  onOpenExercise: (id: string) => void;
}

/** Feuille « Rappels » (cloche de l'accueil) : la journée heure par heure + interrupteur. */
export function RemindersSheet({
  visible,
  onClose,
  nextTime,
  nextExerciseId,
  onOpenExercise,
}: Props) {
  const { settings, update } = useSettings();
  const items = useLive(() =>
    [...repos.reminders.listActive()].sort((a, b) => a.timeOfDay.localeCompare(b.timeOfDay)),
  );

  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('home.reminders')} maxHeight={0.8}>
      {items.length ? (
        <ListCard tone="bg">
          {items.map((r, i) => {
            const isNext = r.timeOfDay === nextTime && r.exerciseId === nextExerciseId;
            return (
              <ListRow
                key={r.id}
                first={i === 0}
                minHeight={56}
                title={r.exerciseTitle}
                titleLines={1}
                subtitle={
                  isNext
                    ? t('home.remindersNext', { reps: plural(r.repsPerSession, t('common.rep')) })
                    : plural(r.repsPerSession, t('common.rep'))
                }
                value={r.timeOfDay}
                onPress={() => {
                  onClose();
                  onOpenExercise(r.exerciseId);
                }}
              />
            );
          })}
        </ListCard>
      ) : (
        <Text variant="body14" color="neutral500">
          {t('home.remindersEmpty')}
        </Text>
      )}

      <ListCard tone="bg">
        <ListRow
          first
          title={t('settings.notificationsOn')}
          chevron={false}
          right={
            <Toggle
              value={settings.notificationsOn}
              accessibilityLabel={t('settings.notificationsOn')}
              onChange={(v) => {
                update({ notificationsOn: v });
                void resyncNotifications();
              }}
            />
          }
        />
      </ListCard>
      <View style={{ paddingHorizontal: 4 }}>
        <Text variant="caption12" color="neutral500">
          {t('settings.notificationsHint')}
        </Text>
      </View>
    </BottomSheet>
  );
}
