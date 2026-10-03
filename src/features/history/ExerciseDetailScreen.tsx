import { useLocalSearchParams, useRouter } from 'expo-router';
import { Archive, ArrowLeft, Headphones, Pause, Play, Trash } from 'phosphor-react-native';
import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { usePlayer } from '@/audio';
import { durationLabel, groupSessionsByDay, plural, repos, timeLabel, trend } from '@/db';
import type { SessionWithTakes } from '@/db/repos';
import { resyncNotifications } from '@/features/notifications';
import { feelingLabel, t } from '@/i18n';
import { accentLabel, languageByCode } from '@/lib/languages';
import { log } from '@/lib/log';
import {
  BackRow,
  IconButton,
  ListCard,
  PillButton,
  Screen,
  Text,
  feelingColor,
  useTheme,
  useToast,
} from '@/ui';

import { FeelingChart } from './FeelingChart';
import { useExerciseDetail } from './useHistory';

/**
 * Détail d'un entraînement (F-52, F-53) : la courbe de ressenti en tête, les chiffres en une
 * ligne dessous, le modèle relisible, le journal des sessions, et l'action principale dans un
 * pied collant.
 */
export function ExerciseDetailScreen() {
  const router = useRouter();
  const { exerciseId } = useLocalSearchParams<{ exerciseId: string }>();
  const { palette } = useTheme();
  const { flash } = useToast();
  const { exercise, sessions, stats, versionNumbers } = useExerciseDetail(exerciseId);
  const [busy, setBusy] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);

  if (!exercise) {
    // Supprimé ailleurs, ou lien vers un entraînement qui n'existe plus.
    return (
      <Screen
        testID="exercise-detail"
        header={<BackRow label={t('common.back')} onPress={() => router.back()} />}
      >
        <View style={styles.notFound}>
          <Text variant="title22" accessibilityRole="header" align="center">
            {t('common.exerciseNotFound')}
          </Text>
          <Text variant="body15" color="neutral500" align="center">
            {t('common.exerciseNotFoundBody')}
          </Text>
          <PillButton
            label={t('common.back')}
            block={false}
            onPress={() => router.back()}
            icon={<ArrowLeft size={18} weight="bold" />}
          />
        </View>
      </Screen>
    );
  }

  const tr = trend(stats.feelings);
  const groups = groupSessionsByDay(sessions);
  const archived = exercise.status === 'archived';
  const lastFeeling = stats.feelings.at(-1);
  const practiceMs = sessions.reduce(
    (a, s) => a + s.takes.reduce((b, tk) => b + tk.durationMs, 0),
    0,
  );
  const model = exercise.currentVersion;
  const meta = [
    languageByCode(exercise.language).label,
    accentLabel(exercise.language, exercise.accent),
    model ? durationLabel(model.estimatedSeconds * 1000) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  /**
   * Applique une mutation puis réplanifie les rappels. Ne lève jamais et rend toujours la main
   * (`busy` retombe quoi qu'il arrive) : avant, une synchro qui échouait laissait les boutons
   * désactivés pour de bon. Un échec de la synchro n'annule pas l'action déjà faite — le
   * prochain retour au premier plan la rattrape ; un échec de la mutation affiche une erreur.
   */
  const mutate = async (where: string, action: () => unknown): Promise<boolean> => {
    setBusy(true);
    try {
      await action();
    } catch (e) {
      log.error(e, { where });
      flash(t('common.actionFailed'));
      setBusy(false);
      return false;
    }
    try {
      await resyncNotifications();
    } catch (e) {
      log.handled(e, { where: `${where}.resync` });
    } finally {
      setBusy(false);
    }
    return true;
  };

  const archive = async () => {
    if (!(await mutate('detail.archive', () => repos.exercises.archive(exercise.id)))) return;
    flash(t('practice.archivedToast'));
    router.back();
  };
  const restore = async () => {
    if (!(await mutate('detail.restore', () => repos.exercises.restore(exercise.id)))) return;
    flash(t('detail.restoredToast'));
  };
  const remove = async () => {
    if (!(await mutate('detail.delete', () => repos.exercises.delete(exercise.id)))) return;
    flash(t('detail.deletedToast'));
    router.back();
  };
  const confirmDelete = () => {
    Alert.alert(t('detail.deleteTitle'), t('detail.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: () => void remove() },
    ]);
  };

  return (
    <Screen
      testID="exercise-detail"
      gap={16}
      header={
        <>
          <BackRow label={t('common.back')} onPress={() => router.back()} />
          <View style={{ gap: 4 }}>
            <Text variant="caption13" weight="medium" color="accent300">
              {archived ? `${exercise.kicker} ${t('history.archivedSuffix')}` : exercise.kicker}
            </Text>
            <Text variant="title26" accessibilityRole="header">
              {exercise.title}
            </Text>
            <Text variant="caption12" color="neutral500">
              {meta}
            </Text>
          </View>
        </>
      }
      footer={
        <View style={{ gap: 2 }}>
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
              icon={<Play size={15} weight="fill" />}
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
                <Archive size={14} color={palette.neutral[500]} />
                <Text variant="caption12" color="neutral500">
                  {t('detail.archive')}
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.delete')}
              onPress={confirmDelete}
              disabled={busy}
              style={styles.link}
            >
              <Trash size={14} color={palette.neutral[500]} />
              <Text variant="caption12" color="neutral500">
                {t('common.delete')}
              </Text>
            </Pressable>
          </View>
        </View>
      }
    >
      {/* La courbe : une session par point. C'est l'élément qui raconte le chemin parcouru. */}
      <ListCard padded style={{ gap: 12 }}>
        <View style={styles.cardHead}>
          <Text variant="body15" weight="medium">
            {t('detail.curve')}
          </Text>
          {tr != null ? (
            <View
              style={[
                styles.chip,
                { backgroundColor: tr > 0 ? palette.primaryFill : palette.glass },
              ]}
            >
              <Text
                variant="caption12"
                weight="semibold"
                color={tr > 0 ? 'accent300' : 'neutral400'}
                tabular
              >
                {tr > 0 ? `+${tr}` : t('detail.stable')}
              </Text>
              {tr > 0 ? (
                <Text variant="caption12" color="accent300">
                  {` ${t('detail.sinceStart')}`}
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>
        <FeelingChart values={stats.feelings} />
        {lastFeeling != null ? (
          <View style={styles.legend}>
            <View style={[styles.dot, { backgroundColor: feelingColor(palette, lastFeeling) }]} />
            <Text variant="caption12" color="neutral400" style={{ flex: 1 }}>
              {t(stats.feelings.length === 1 ? 'detail.firstSession' : 'detail.lastSession', {
                feeling: feelingLabel(lastFeeling),
              })}
            </Text>
          </View>
        ) : (
          <Text variant="caption12" color="neutral500">
            {t('detail.noSessions')}
          </Text>
        )}
        <View style={[styles.figures, { borderTopColor: palette.hairline }]}>
          <Figure value={String(stats.totalReps)} label={t('detail.reps')} />
          <Figure
            value={String(stats.sessionCount)}
            label={t(stats.sessionCount > 1 ? 'detail.sessionMany' : 'detail.sessionOne')}
          />
          <Figure value={durationLabel(practiceMs)} label={t('detail.practice')} />
        </View>
      </ListCard>

      {model ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={modelOpen ? t('detail.collapse') : t('detail.showAll')}
          onPress={() => setModelOpen((v) => !v)}
        >
          <ListCard padded style={{ gap: 10 }}>
            <View style={styles.cardHead}>
              <View style={styles.modelLabel}>
                <Headphones size={15} color={palette.accentRamp[300]} />
                <Text variant="caption12" weight="semibold" color="accent300">
                  {t('detail.model')}
                </Text>
                <Text variant="caption12" color="neutral600">
                  {t('detail.modelVersion', { version: model.version })}
                </Text>
              </View>
              <Text variant="caption12" color="neutral500">
                {modelOpen ? t('detail.collapse') : t('detail.showAll')}
              </Text>
            </View>
            <Text
              variant="body15"
              color="neutral200"
              numberOfLines={modelOpen ? undefined : 3}
              style={{ lineHeight: 23 }}
            >
              {model.text}
            </Text>
          </ListCard>
        </Pressable>
      ) : null}

      {groups.map((g) => (
        <View key={g.label} style={{ gap: 8 }}>
          <View style={styles.groupHead}>
            <Text variant="caption13" weight="medium" color="neutral300">
              {g.label}
            </Text>
            <Text variant="caption12" color="neutral600">
              {plural(g.items.length, t('detail.sessionOne'), t('detail.sessionMany'))}
            </Text>
          </View>
          <ListCard>
            {g.items.map((s, i) => (
              <SessionRow
                key={s.id}
                session={s}
                versionNumber={versionNumbers.get(s.modelVersionId) ?? 1}
                divider={i > 0}
              />
            ))}
          </ListCard>
        </View>
      ))}
    </Screen>
  );
}

function Figure({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.figure}>
      <Text variant="body15" weight="semibold" tabular>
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
  divider,
}: {
  session: SessionWithTakes;
  versionNumber: number;
  divider: boolean;
}) {
  const { palette } = useTheme();
  const first = session.takes.find((tk) => tk.audioPath)?.audioPath ?? null;
  const player = usePlayer(first);
  const dur = session.takes.reduce((a, tk) => a + tk.durationMs, 0);
  return (
    <View
      style={[
        styles.sessionRow,
        divider ? { borderTopWidth: 1, borderTopColor: palette.hairline } : null,
      ]}
    >
      <IconButton
        size={40}
        accessibilityLabel={`${timeLabel(session.startedAt)} — ${t(player.playing ? 'common.pause' : 'common.listen')}`}
        onPress={player.toggle}
        disabled={!first}
        icon={
          player.playing ? (
            <Pause size={13} weight="fill" color={palette.accentRamp[200]} />
          ) : (
            <Play size={13} weight="fill" color={palette.accentRamp[200]} />
          )
        }
      />
      <View style={{ flex: 1, gap: 1 }}>
        <Text variant="body15" tabular>
          {timeLabel(session.startedAt)}
        </Text>
        <Text variant="caption12" color="neutral500">
          {t('detail.sub', { dur: durationLabel(dur), version: versionNumber })}
        </Text>
      </View>
      {session.feeling ? (
        <View style={styles.feeling}>
          <View style={[styles.dot, { backgroundColor: feelingColor(palette, session.feeling) }]} />
          <Text variant="caption13" color="neutral300">
            {feelingLabel(session.feeling)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  notFound: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingTop: 48 },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  figures: { flexDirection: 'row', gap: 12, paddingTop: 12, borderTopWidth: 1 },
  figure: { flex: 1, gap: 1 },
  modelLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  groupHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 4,
  },
  sessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  feeling: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  footerLinks: { flexDirection: 'row', justifyContent: 'center', gap: 14 },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
});
