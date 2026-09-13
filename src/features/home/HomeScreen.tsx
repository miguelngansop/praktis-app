import { useRouter } from 'expo-router';
import { Bell, Moon, Play, Plus, Sun } from 'phosphor-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { plural } from '@/db';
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

import { useHome, type HomeExercise } from './useHome';

export function HomeScreen() {
  const router = useRouter();
  const { palette, name, toggle } = useTheme();
  const insets = useSafeAreaInsets();
  const { active, next, nextExercise } = useHome();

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
            onPress={() => router.push('/settings')}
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
                  onPress={() => openPractice(e.id)}
                />
              ))}
            </ListCard>
          </View>
        </>
      )}
    </Screen>
  );
}

function ExerciseRow({
  exercise,
  first,
  onPress,
}: {
  exercise: HomeExercise;
  first: boolean;
  onPress: () => void;
}) {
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
      subtitle={subtitle}
      onPress={onPress}
      right={<Sparkline values={exercise.stats.feelings.slice(-6)} />}
      accessibilityLabel={`${exercise.title}, ${subtitle}`}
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
