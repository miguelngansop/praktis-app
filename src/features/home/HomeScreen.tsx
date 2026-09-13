import { useRouter } from 'expo-router';
import { Bell, Moon, Pause, Play, Plus, Sun } from 'phosphor-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { plural } from '@/db';
import { useModelPlayback } from '@/features/model/useModelPlayback';
import { feelingLabel, t } from '@/i18n';
import {
  IconButton,
  ListCard,
  ListRow,
  PillButton,
  Screen,
  SectionLabel,
  Sparkline,
  Text,
  TitleRow,
  layout,
  useTheme,
} from '@/ui';

import { RemindersSheet } from './RemindersSheet';
import { useHome, type HomeExercise } from './useHome';

export function HomeScreen() {
  const router = useRouter();
  const { palette, name, toggle } = useTheme();
  const insets = useSafeAreaInsets();
  const { active, next, nextExercise } = useHome();
  /** Entraînement dont on écoute le modèle depuis la liste (un seul à la fois). */
  const [listeningId, setListeningId] = useState<string | null>(null);
  const [remindersOpen, setRemindersOpen] = useState(false);

  const openPractice = (id: string) =>
    router.push({ pathname: '/practice/[exerciseId]', params: { exerciseId: id } });
  const goCreate = () => router.push('/create/context');

  const header = (
    <TitleRow
      title={t('app.name')}
      subtitle={t('home.activeCount', { count: active.length })}
      right={
        <>
          <IconButton
            accessibilityLabel={t('home.toggleTheme')}
            onPress={toggle}
            icon={
              name === 'dark' ? (
                <Sun size={18} color={palette.neutral[300]} />
              ) : (
                <Moon size={18} color={palette.neutral[300]} />
              )
            }
          />
          <IconButton
            accessibilityLabel={t('home.reminders')}
            badge={!!next}
            onPress={() => setRemindersOpen(true)}
            icon={<Bell size={18} color={palette.neutral[300]} />}
          />
        </>
      }
    />
  );

  // Bouton « + » de la maquette : 58 pt, à 16 pt au-dessus de la barre d'onglets.
  const fab = (
    <View
      style={[styles.fab, { bottom: layout.tabBarHeight + insets.bottom + 16 }]}
      pointerEvents="box-none"
    >
      <IconButton
        variant="filled"
        size={58}
        accessibilityLabel={t('home.newExercise')}
        onPress={goCreate}
        icon={<Plus size={24} weight="bold" color={palette.bg} />}
        style={palette.shadow.lg}
      />
    </View>
  );

  return (
    <Screen
      header={header}
      withTabBar
      overlay={fab}
      contentStyle={active.length === 0 ? styles.emptyContent : undefined}
      testID="home"
    >
      {active.length === 0 ? (
        <EmptyState onCreate={goCreate} />
      ) : (
        <>
          {next && nextExercise ? (
            <View
              style={[styles.nextCard, { backgroundColor: `${palette.accent}29` }]}
              accessibilityRole="summary"
            >
              <View style={{ flex: 1, gap: 4 }}>
                <Text variant="caption13" weight="medium" color="accent300">
                  {t('home.nextReminder', { time: next.timeOfDay })}
                </Text>
                <Text variant="body15">{nextExercise.title}</Text>
                <Text variant="caption12" color="neutral500">
                  {t('home.nextReminderMeta', {
                    reps: plural(nextExercise.repsPerSession, t('common.rep')),
                    perDay: t('common.times', { count: nextExercise.remindersPerDay }),
                  })}
                </Text>
              </View>
              <IconButton
                variant="accent"
                size={46}
                accessibilityLabel={`${t('practice.listen')} — ${nextExercise.title}`}
                onPress={() => openPractice(nextExercise.id)}
                icon={<Play size={17} weight="fill" color={palette.accentRamp[300]} />}
              />
            </View>
          ) : null}

          <View style={{ gap: 10 }}>
            <SectionLabel>{t('home.inProgress')}</SectionLabel>
            <ListCard>
              {active.map((e, i) => (
                <ExerciseRow
                  key={e.id}
                  exercise={e}
                  first={i === 0}
                  listening={listeningId === e.id}
                  onListen={() => setListeningId(listeningId === e.id ? null : e.id)}
                  onStopped={() => setListeningId(null)}
                  onPress={() => openPractice(e.id)}
                />
              ))}
            </ListCard>
          </View>
        </>
      )}
      <RemindersSheet
        visible={remindersOpen}
        onClose={() => setRemindersOpen(false)}
        nextTime={next?.timeOfDay ?? null}
        nextExerciseId={next?.exerciseId ?? null}
        onOpenExercise={openPractice}
      />
    </Screen>
  );
}

function ExerciseRow({
  exercise,
  first,
  listening,
  onListen,
  onStopped,
  onPress,
}: {
  exercise: HomeExercise;
  first: boolean;
  listening: boolean;
  onListen: () => void;
  onStopped: () => void;
  onPress: () => void;
}) {
  const { palette } = useTheme();
  const last = exercise.stats.lastSession;
  const subtitle = `${exercise.kicker} · ${
    exercise.stats.sessionCount === 0
      ? t('home.metaNew')
      : t('home.metaReps', {
          reps: plural(exercise.stats.totalReps, t('common.rep')),
          feeling: feelingLabel(last?.feeling),
        })
  }`;
  return (
    <ListRow
      first={first}
      minHeight={64}
      title={exercise.title}
      titleLines={2}
      subtitle={subtitle}
      onPress={onPress}
      right={
        <>
          {listening && exercise.currentVersion ? (
            <QuickListen
              text={exercise.currentVersion.text}
              accent={exercise.accent}
              title={exercise.title}
              onStop={onListen}
              onStopped={onStopped}
            />
          ) : (
            <IconButton
              size={34}
              accessibilityLabel={`${t('practice.listen')} — ${exercise.title}`}
              onPress={onListen}
              disabled={!exercise.currentVersion}
              icon={<Play size={12} weight="fill" color={palette.accentRamp[300]} />}
              style={{ borderColor: palette.accentRamp[700] }}
            />
          )}
          <Sparkline values={exercise.stats.feelings} slots={6} />
        </>
      }
      accessibilityLabel={`${exercise.title}, ${subtitle}`}
    />
  );
}

/**
 * Écoute rapide depuis la liste : monté quand la rangée est active, lance la voix du modèle
 * aussitôt, se retire à la fin (le lecteur audio est libéré au démontage).
 */
function QuickListen({
  text,
  accent,
  title,
  onStop,
  onStopped,
}: {
  text: string;
  accent: string;
  title: string;
  onStop: () => void;
  onStopped: () => void;
}) {
  const { palette } = useTheme();
  const pb = useModelPlayback(text, accent);
  const started = useRef(false);
  const wasPlaying = useRef(false);

  useEffect(() => {
    if (!started.current) {
      started.current = true;
      pb.toggle();
    }
    // Lancement unique au montage ; `toggle` est recréé à chaque rendu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fin de lecture (ou échec de synthèse) : la rangée repasse en « Écouter ».
  useEffect(() => {
    if (pb.playing) wasPlaying.current = true;
    else if (wasPlaying.current && !pb.loading) onStopped();
  }, [pb.playing, pb.loading, onStopped]);

  return (
    <IconButton
      size={34}
      variant="accent"
      accessibilityLabel={`Pause — ${title}`}
      onPress={onStop}
      icon={
        pb.loading ? (
          <ActivityIndicator size="small" color={palette.accentRamp[200]} />
        ) : (
          <Pause size={12} weight="fill" color={palette.accentRamp[200]} />
        )
      }
    />
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <Pressable
      onPress={onCreate}
      style={styles.empty}
      accessibilityRole="button"
      accessibilityLabel={t('home.emptyCta')}
    >
      <Text variant="title22" align="center">
        {t('home.emptyTitle')}
      </Text>
      <Text variant="body15" color="neutral500" align="center" style={{ maxWidth: 300 }}>
        {t('home.emptyBody')}
      </Text>
      <PillButton
        label={t('home.emptyCta')}
        onPress={onCreate}
        block={false}
        style={{ marginTop: 8, alignSelf: 'center' }}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  nextCard: { borderRadius: 16, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14 },
  fab: { position: 'absolute', right: 20 },
  /** État vide centré dans l'espace sous le header (le FAB reste en bas à droite). */
  emptyContent: { flexGrow: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingBottom: 80 },
});
