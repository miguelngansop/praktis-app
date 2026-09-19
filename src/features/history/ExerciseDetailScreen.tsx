import { useLocalSearchParams, useRouter } from 'expo-router';
import { Archive, Pause, Play, Trash } from 'phosphor-react-native';
import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { usePlayer } from '@/audio';
import { durationLabel, groupSessionsByDay, plural, repos, timeLabel, trend } from '@/db';
import type { SessionWithTakes } from '@/db/repos';
import { resyncNotifications } from '@/features/notifications';
import { feelingLabel, t } from '@/i18n';
import {
  BackRow,
  IconButton,
  ListCard,
  PillButton,
  Screen,
  Sparkline,
  Text,
  useTheme,
  useToast,
} from '@/ui';

import { useExerciseDetail } from './useHistory';

/** Détail d'un entraînement (F-52, F-53). */
export function ExerciseDetailScreen() {
  const router = useRouter();
  const { exerciseId } = useLocalSearchParams<{ exerciseId: string }>();
  const { palette } = useTheme();
  const { flash } = useToast();
  const insets = useSafeAreaInsets();
  const { exercise, sessions, stats, versionNumbers } = useExerciseDetail(exerciseId);
  const [busy, setBusy] = useState(false);

  if (!exercise) {
    return (
      <Screen header={<BackRow label={t('tabs.history')} onPress={() => router.back()} />}>
        <Text color="neutral500">{t('detail.noSessions')}</Text>
      </Screen>
    );
  }

  const tr = trend(stats.feelings);
  const groups = groupSessionsByDay(sessions);
  const archived = exercise.status === 'archived';

  const archive = async () => {
    setBusy(true);
    repos.exercises.archive(exercise.id);
    await resyncNotifications();
    setBusy(false);
    flash(t('practice.archivedToast'));
    router.back();
  };
  const restore = async () => {
    setBusy(true);
    repos.exercises.restore(exercise.id);
    await resyncNotifications();
    setBusy(false);
    flash(t('detail.restoredToast'));
  };
  const confirmDelete = () => {
    Alert.alert(t('detail.deleteTitle'), t('detail.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          await repos.exercises.delete(exercise.id);
          await resyncNotifications();
          flash(t('detail.deletedToast'));
          router.back();
        },
      },
    ]);
  };

  return (
    <Screen
      testID="exercise-detail"
      gap={18}
      contentStyle={{ paddingBottom: 0 }}
      header={
        <>
          <BackRow label={t('tabs.history')} onPress={() => router.back()} />
          <View style={{ gap: 5 }}>
            <Text variant="caption13" weight="medium" color="accent300">
              {archived ? `${exercise.kicker} ${t('history.archivedSuffix')}` : exercise.kicker}
            </Text>
            <Text variant="title26" accessibilityRole="header">
              {exercise.title}
            </Text>
          </View>
        </>
      }
    >
      <ListCard style={styles.stats}>
        <Stat value={String(stats.totalReps)} label={t('detail.reps')} />
        <Stat
          value={feelingLabel(stats.lastSession?.feeling)}
          label={t('detail.feeling')}
          divider
        />
        <Stat value={tr == null ? '—' : `+${tr}`} label={t('detail.trend')} accent divider />
      </ListCard>

      <View style={{ gap: 8 }}>
        <Sparkline values={stats.feelings} height={54} proportional />
        <Text variant="caption11" color="neutral600">
          {t('detail.chartCaption')}
        </Text>
      </View>

      {groups.length === 0 ? (
        <Text variant="caption13" color="neutral500">
          {t('detail.noSessions')}
        </Text>
      ) : (
        groups.map((g) => (
          <View key={g.label} style={{ gap: 8 }}>
            <View style={[styles.groupHead, { borderBottomColor: palette.divider }]}>
              <Text
                variant="caption12"
                color="neutral400"
                style={{ letterSpacing: 0.7, textTransform: 'uppercase' }}
              >
                {g.label}
              </Text>
              <Text variant="caption11" color="neutral600">
                {plural(g.items.length, t('common.rep'))}
              </Text>
            </View>
            {g.items.map((s) => (
              <SessionRow
                key={s.id}
                session={s}
                versionNumber={versionNumbers.get(s.modelVersionId) ?? 1}
              />
            ))}
          </View>
        ))
      )}

      <View
        style={[
          styles.footer,
          {
            borderTopColor: palette.divider,
            backgroundColor: `${palette.bg}e6`,
            paddingBottom: 12 + insets.bottom,
          },
        ]}
      >
        {archived ? (
          <PillButton label={t('detail.restore')} height={48} disabled={busy} onPress={restore} />
        ) : (
          <PillButton
            label={t('detail.resume')}
            height={48}
            onPress={() =>
              router.push({
                pathname: '/practice/[exerciseId]',
                params: { exerciseId: exercise.id },
              })
            }
            icon={<Play size={15} weight="fill" color={palette.accentRamp[100]} />}
          />
        )}
        <View style={styles.footerLinks}>
          {!archived ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('detail.archive')}
              onPress={archive}
              disabled={busy}
              style={styles.link}
            >
              <Archive size={15} color={palette.neutral[500]} />
              <Text variant="caption13" color="neutral500">
                {t('detail.archive')}
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.delete')}
            onPress={confirmDelete}
            style={styles.link}
          >
            <Trash size={15} color={palette.neutral[500]} />
            <Text variant="caption13" color="neutral500">
              {t('common.delete')}
            </Text>
          </Pressable>
        </View>
      </View>
    </Screen>
  );
}

function Stat({
  value,
  label,
  accent,
  divider,
}: {
  value: string;
  label: string;
  accent?: boolean;
  divider?: boolean;
}) {
  const { palette } = useTheme();
  return (
    <View
      style={[
        styles.stat,
        divider ? { borderLeftWidth: 1, borderLeftColor: palette.divider } : null,
      ]}
    >
      {/* Un mot (« Correct ») ne se coupe pas : la taille s'adapte à la largeur de la case. */}
      <Text
        variant="title26"
        color={accent ? 'accent300' : 'text'}
        tabular
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
      >
        {value}
      </Text>
      <Text variant="caption11" color="neutral600">
        {label}
      </Text>
    </View>
  );
}

function SessionRow({
  session,
  versionNumber,
}: {
  session: SessionWithTakes;
  versionNumber: number;
}) {
  const { palette } = useTheme();
  const first = session.takes.find((tk) => tk.audioPath)?.audioPath ?? null;
  const player = usePlayer(first);
  const dur = session.takes.reduce((a, tk) => a + tk.durationMs, 0);
  return (
    <View style={styles.sessionRow}>
      <IconButton
        size={42}
        accessibilityLabel={`${timeLabel(session.startedAt)} — ${player.playing ? 'Pause' : 'Écouter'}`}
        onPress={player.toggle}
        disabled={!first}
        icon={
          player.playing ? (
            <Pause size={13} weight="fill" color={palette.neutral[400]} />
          ) : (
            <Play size={13} weight="fill" color={palette.neutral[400]} />
          )
        }
      />
      <View>
        <Text variant="body14" color="neutral200" tabular>
          {timeLabel(session.startedAt)}
        </Text>
        <Text variant="caption11" color="neutral600">
          {t('detail.sub', { dur: durationLabel(dur), version: versionNumber })}
        </Text>
      </View>
      <View style={styles.feelingCol}>
        <View style={{ flexDirection: 'row', gap: 3 }}>
          {[1, 2, 3, 4, 5].map((d) => (
            <View
              key={d}
              style={{
                width: 4,
                height: 4,
                borderRadius: 999,
                backgroundColor:
                  d <= (session.feeling ?? 0) ? palette.accentRamp[400] : palette.neutral[800],
              }}
            />
          ))}
        </View>
        <Text variant="caption12" color="neutral400" style={{ width: 66, textAlign: 'right' }}>
          {feelingLabel(session.feeling)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', minHeight: 72 },
  stat: { flex: 1, padding: 16, gap: 4 },
  groupHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 10,
    borderBottomWidth: 1,
    paddingBottom: 6,
  },
  sessionRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  feelingCol: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 8 },
  footer: {
    marginTop: 'auto',
    marginHorizontal: -20,
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 6,
    borderTopWidth: 1,
  },
  footerLinks: { flexDirection: 'row', justifyContent: 'center', gap: 18 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 7, padding: 10 },
});
