import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Archive,
  CheckCircle,
  Eye,
  EyeSlash,
  Microphone,
  Pause,
  Play,
} from 'phosphor-react-native';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { usePlayer } from '@/audio';
import { durationLabel, type Feeling } from '@/db';
import { ProgressLine } from '@/features/model/PlayerControls';
import { useModelPlayback } from '@/features/model/useModelPlayback';
import { FEELINGS, t } from '@/i18n';
import {
  BackRow,
  IconButton,
  ListCard,
  MicButton,
  PillButton,
  Screen,
  StepTitle,
  Text,
  Waveform,
  useTheme,
} from '@/ui';

import { Prompter, type PrompterSpeed } from './Prompter';
import { allDone, repIndex, showContinue } from './sessionMachine';
import { usePracticeSession } from './usePracticeSession';

/** Session de pratique : ① écouter ② répéter ③ ressenti (F-40 → F-49). */
export function PracticeScreen() {
  const router = useRouter();
  const { exerciseId } = useLocalSearchParams<{ exerciseId: string }>();
  return (
    <PracticeBody key={exerciseId} exerciseId={exerciseId} onHome={() => router.dismissAll()} />
  );
}

function PracticeBody({ exerciseId, onHome }: { exerciseId: string; onHome: () => void }) {
  const { palette } = useTheme();
  const {
    exercise,
    stats,
    state,
    recorder,
    toggleRecording,
    finish,
    pickFeeling,
    save,
    archive,
    dispatch,
  } = usePracticeSession(exerciseId);
  const text = exercise?.currentVersion?.text ?? '';
  const pb = useModelPlayback(text, exercise?.accent);
  const [prompterSpeed, setPrompterSpeed] = useState<PrompterSpeed>('slow');
  const [hidden, setHidden] = useState(false);

  const recording = state.phase === 'recording';

  // La lecture TTS pilote l'état « listening ».
  useEffect(() => {
    dispatch({ type: pb.playing ? 'LISTEN_START' : 'LISTEN_END' });
  }, [pb.playing, dispatch]);

  if (!exercise || !exercise.currentVersion) {
    return (
      <Screen header={<BackRow label={t('common.home')} onPress={onHome} />}>
        <Text color="neutral500">{t('detail.noSessions')}</Text>
      </Screen>
    );
  }

  const rep = repIndex(state);
  const hint = recording
    ? t('practice.hintRecording')
    : allDone(state)
      ? t('practice.hintDone')
      : state.takes.length
        ? t('practice.hintKept')
        : t('practice.hintFirst');

  return (
    <Screen
      testID="practice"
      header={
        <BackRow
          label={t('common.home')}
          onPress={() => {
            pb.stop();
            onHome();
          }}
          right={
            <Text variant="caption12" color="neutral600">
              {t('practice.sessionN', { n: stats.sessionCount + 1 })}
            </Text>
          }
        />
      }
      gap={12}
    >
      <StepTitle size={26} title={exercise.title} intro={exercise.kicker} />

      {/* ① Écouter */}
      <ListCard
        padded
        style={[
          styles.block,
          { borderColor: pb.playing ? palette.accentRamp[700] : palette.neutral[800] },
        ]}
      >
        <View style={styles.blockHead}>
          <StepBadge n={1} />
          <Text variant="caption13" color="neutral300">
            {recording ? t('practice.readAlong') : t('practice.listen')}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? t('practice.show') : t('practice.hide')}
            onPress={() => setHidden((h) => !h)}
            style={styles.hideBtn}
            hitSlop={8}
          >
            {hidden ? (
              <Eye size={14} color={palette.neutral[500]} />
            ) : (
              <EyeSlash size={14} color={palette.neutral[500]} />
            )}
            <Text variant="caption11" color="neutral500">
              {hidden ? t('practice.show') : t('practice.hide')}
            </Text>
          </Pressable>
        </View>
        <View style={styles.speedRow}>
          <Text variant="caption12" color="neutral500">
            {t('practice.scroll')}
          </Text>
          <View style={[styles.seg, { backgroundColor: `${palette.text}14` }]}>
            {(['slow', 'normal', 'fast'] as const).map((k) => {
              const on = prompterSpeed === k;
              return (
                <Pressable
                  key={k}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={t(`practice.speeds.${k}`)}
                  onPress={() => setPrompterSpeed(k)}
                  style={[styles.segOpt, on ? { backgroundColor: palette.neutral[700] } : null]}
                >
                  <Text variant="caption12" weight="medium" color={on ? 'text' : 'neutral400'}>
                    {t(`practice.speeds.${k}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        <Prompter
          text={text}
          current={pb.wordIndex}
          active={recording}
          speed={prompterSpeed}
          hidden={hidden}
        />
        <View style={styles.playRow}>
          <IconButton
            variant="accent"
            size={42}
            accessibilityLabel={pb.playing ? 'Pause' : t('practice.listen')}
            onPress={pb.toggle}
            icon={
              pb.playing ? (
                <Pause size={16} weight="fill" color={palette.accentRamp[200]} />
              ) : (
                <Play size={16} weight="fill" color={palette.accentRamp[200]} />
              )
            }
          />
          <ProgressLine
            inline
            progress={pb.progress}
            positionSec={pb.positionSec}
            durationSec={pb.durationSec}
          />
          <Text variant="caption11" color="neutral600" tabular>
            {durationLabel(pb.positionSec * 1000)}
          </Text>
        </View>
      </ListCard>

      {/* ② Répéter */}
      <ListCard
        padded
        style={[
          styles.block,
          { borderColor: recording ? palette.accentRamp[700] : palette.neutral[800] },
        ]}
      >
        <View style={styles.blockHead}>
          <StepBadge n={2} />
          <Text variant="caption13" color="neutral300">
            {t('practice.yourTurn', { i: rep, n: state.plannedReps })}
          </Text>
          <View
            style={styles.dots}
            accessible
            accessibilityLabel={`${state.takes.length} / ${state.plannedReps}`}
          >
            {Array.from({ length: state.plannedReps }).map((_, i) => (
              <View
                key={i}
                style={[
                  styles.dot,
                  {
                    borderColor: i < state.takes.length ? palette.accent : palette.track,
                    backgroundColor: i < state.takes.length ? palette.accent : 'transparent',
                  },
                ]}
              />
            ))}
          </View>
        </View>
        <View style={styles.recRow}>
          <MicButton
            size={54}
            recording={recording}
            onPress={toggleRecording}
            disabled={allDone(state) || state.phase === 'rating' || state.phase === 'done'}
          />
          <View style={{ flex: 1, height: 34 }}>
            <Waveform active={recording} level={recorder.level} height={34} bars={12} stretch />
          </View>
          <Text variant="caption12" color="neutral500" tabular>
            {durationLabel(recording ? recorder.durationMs : 0)}
          </Text>
        </View>
        <Text variant="caption12" color="neutral600">
          {hint}
        </Text>
        {state.takes.length ? (
          <View style={[styles.takes, { borderTopColor: `${palette.text}12` }]}>
            {state.takes.map((tk) => (
              <TakeRow key={tk.n} n={tk.n} durationMs={tk.durationMs} audioPath={tk.audioPath} />
            ))}
          </View>
        ) : null}
      </ListCard>

      {showContinue(state) ? (
        <View style={styles.continueRow}>
          <PillButton
            label={t('practice.nextRep', { n: rep })}
            height={48}
            style={{ flex: 1 }}
            onPress={toggleRecording}
            icon={<Microphone size={16} color={palette.accentRamp[100]} />}
          />
          <PillButton
            label={t('practice.finish')}
            variant="secondary"
            height={48}
            block={false}
            onPress={finish}
          />
        </View>
      ) : null}

      {/* ③ Ressenti */}
      {state.phase === 'rating' ? (
        <Animated.View entering={FadeInDown.duration(260)}>
          <ListCard
            padded
            style={[
              styles.block,
              { borderColor: palette.accentRamp[800], backgroundColor: palette.accentRamp[900] },
            ]}
          >
            <View style={styles.blockHead}>
              <StepBadge n={3} />
              <Text variant="caption13" color="neutral200">
                {t('practice.feelingQ')}
              </Text>
            </View>
            <View style={{ gap: 6 }}>
              {FEELINGS.map((label, i) => {
                const f = (i + 1) as Feeling;
                const on = state.feeling === f;
                return (
                  <Pressable
                    key={label}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={label}
                    onPress={() => pickFeeling(f)}
                    style={[
                      styles.feeling,
                      {
                        borderColor: on ? palette.accent : palette.neutral[800],
                        backgroundColor: on ? palette.accentRamp[800] : 'transparent',
                      },
                    ]}
                  >
                    <View style={styles.feelingDots}>
                      {[1, 2, 3, 4, 5].map((d) => (
                        <View
                          key={d}
                          style={[
                            styles.feelingDot,
                            {
                              backgroundColor:
                                d <= f ? palette.accentRamp[400] : palette.neutral[800],
                            },
                          ]}
                        />
                      ))}
                    </View>
                    <Text variant="body14" color={on ? 'accent100' : 'neutral300'}>
                      {label}
                    </Text>
                    {on ? (
                      <CheckCircle
                        size={15}
                        weight="fill"
                        color={palette.accentRamp[300]}
                        style={{ marginLeft: 'auto' }}
                      />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
            <PillButton
              label={t('practice.saveSession')}
              height={46}
              dimmed={!state.feeling}
              disabled={!state.feeling}
              onPress={save}
            />
          </ListCard>
        </Animated.View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('practice.archiveLink')}
        onPress={archive}
        style={styles.archive}
      >
        <Archive size={15} color={palette.neutral[500]} />
        <Text variant="caption13" color="neutral500">
          {t('practice.archiveLink')}
        </Text>
      </Pressable>
    </Screen>
  );
}

function StepBadge({ n }: { n: number }) {
  const { palette } = useTheme();
  return (
    <View style={[styles.badge, { borderColor: palette.accentRamp[700] }]}>
      <Text variant="caption11" color="accent300">
        {String(n)}
      </Text>
    </View>
  );
}

function TakeRow({
  n,
  durationMs,
  audioPath,
}: {
  n: number;
  durationMs: number;
  audioPath: string | null;
}) {
  const { palette } = useTheme();
  const player = usePlayer(audioPath);
  return (
    <View style={styles.takeRow}>
      <IconButton
        size={34}
        accessibilityLabel={`${t('practice.take', { n })} — ${player.playing ? 'Pause' : 'Écouter'}`}
        onPress={player.toggle}
        disabled={!audioPath}
        icon={
          player.playing ? (
            <Pause size={11} weight="fill" color={palette.neutral[300]} />
          ) : (
            <Play size={11} weight="fill" color={palette.neutral[300]} />
          )
        }
      />
      <Text variant="caption13" color="neutral300">
        {t('practice.take', { n })}
      </Text>
      <Text variant="caption12" color="neutral600" tabular style={{ marginLeft: 'auto' }}>
        {durationLabel(durationMs)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { borderWidth: 1, gap: 14 },
  blockHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: {
    width: 20,
    height: 20,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hideBtn: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 32,
  },
  speedRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  seg: { flexDirection: 'row', gap: 2, padding: 2, borderRadius: 8 },
  segOpt: {
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dots: { marginLeft: 'auto', flexDirection: 'row', gap: 4 },
  dot: { width: 7, height: 7, borderRadius: 999, borderWidth: 1 },
  recRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  takes: { borderTopWidth: 1, paddingTop: 10, gap: 2 },
  takeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  continueRow: { flexDirection: 'row', gap: 8 },
  feeling: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  feelingDots: { flexDirection: 'row', gap: 3, alignItems: 'flex-end', height: 14 },
  feelingDot: { width: 4, height: 4, borderRadius: 999 },
  archive: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    padding: 12,
  },
});
