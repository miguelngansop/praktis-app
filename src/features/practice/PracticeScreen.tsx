import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Archive,
  ArrowCounterClockwise,
  ChatCircleDots,
  Check,
  CheckCircle,
  DotsThree,
  Eye,
  EyeSlash,
  Headphones,
  Microphone,
  Pause,
  Play,
  SlidersHorizontal,
  Smiley,
  X,
} from 'phosphor-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View, useWindowDimensions } from 'react-native';

import { isAiMocked } from '@/ai';
import { usePlayer } from '@/audio';
import { durationLabel } from '@/db';
import { useModelPlayback } from '@/features/model/useModelPlayback';
import { t } from '@/i18n';
import {
  BottomSheet,
  GradientBar,
  IconButton,
  PillButton,
  Screen,
  SegmentedControl,
  Tappable,
  Text,
  useTheme,
} from '@/ui';

import { FeelingSheet } from './FeelingSheet';
import { Prompter, type PrompterSpeed } from './Prompter';
import { allDone, repIndex, showRate, type TakeInfo } from './sessionMachine';
import { usePracticeSession } from './usePracticeSession';
import { VoiceOrb, type OrbMode } from './VoiceOrb';

const SPEEDS: PrompterSpeed[] = ['slow', 'normal', 'fast'];

export function PracticeScreen() {
  const router = useRouter();
  const { exerciseId } = useLocalSearchParams<{ exerciseId: string }>();
  return (
    <PracticeBody key={exerciseId} exerciseId={exerciseId} onHome={() => router.dismissAll()} />
  );
}

/** Un studio personnel : parcours, texte et console vocale dans trois zones distinctes. */
function PracticeBody({ exerciseId, onHome }: { exerciseId: string; onHome: () => void }) {
  const router = useRouter();
  const { palette } = useTheme();
  const {
    exercise,
    stats,
    state,
    recorder,
    toggleRecording,
    retake,
    finish,
    cancelRating,
    pickFeeling,
    save,
    archive,
    dispatch,
  } = usePracticeSession(exerciseId);
  const text = exercise?.currentVersion?.text ?? '';
  const pb = useModelPlayback(text, exercise?.accent);
  const { stop: stopModel, playing: modelPlaying } = pb;
  const [prompterSpeed, setPrompterSpeed] = useState<PrompterSpeed>('slow');
  const [hidden, setHidden] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const { height, width, fontScale } = useWindowDimensions();
  const compact = height < 760;
  // Le contenu reste accessible avec une grande police ou un petit écran.
  const scroll = compact || fontScale > 1.2;
  const recording = state.phase === 'recording';
  const rating = state.phase === 'rating';

  useEffect(() => {
    dispatch({ type: pb.playing ? 'LISTEN_START' : 'LISTEN_END' });
  }, [pb.playing, dispatch]);

  useEffect(() => {
    if (rating && modelPlaying) stopModel();
  }, [rating, modelPlaying, stopModel]);

  const leave = () => {
    pb.stop();
    onHome();
  };
  const finishSession = () => {
    pb.stop();
    finish();
  };

  if (!exercise?.currentVersion) {
    return (
      <Screen
        header={
          <IconButton
            accessibilityLabel={t('common.close')}
            onPress={onHome}
            icon={<X color={palette.text} />}
          />
        }
      >
        <Text color="neutral500">{t('detail.noSessions')}</Text>
      </Screen>
    );
  }

  const rep = repIndex(state);
  const done = allDone(state);
  const last = state.takes.at(-1) ?? null;
  const mode: OrbMode = recording ? 'recording' : pb.playing ? 'listening' : 'idle';
  const canFinish = state.takes.length > 0 && !recording && !rating && state.phase !== 'done';
  const step = done || rating ? 2 : recording || state.takes.length > 0 ? 1 : 0;
  const hint = pb.loading
    ? t('create.voiceLoading')
    : pb.simulated && pb.playing
      ? t('create.voiceUnavailable')
      : recording
        ? t('practice.studioRecordingHint')
        : done
          ? t('practice.hintDone')
          : pb.playing
            ? t('practice.studioListeningHint')
            : t('practice.studioReadyHint');
  const status = recording
    ? t('practice.recordingNow')
    : pb.playing
      ? t('practice.listeningNow')
      : done
        ? t('practice.sessionComplete')
        : t('practice.yourVoice');
  // Le chrono ne parle que de ce qui se passe : la prise en cours ou l'écoute du modèle.
  // Au repos il s'efface (sans bouger la mise en page) : la somme des prises n'intéresse personne.
  const live = recording || pb.playing;
  const timer = recording
    ? durationLabel(recorder.durationMs)
    : pb.playing
      ? durationLabel(pb.positionSec * 1000)
      : durationLabel(last?.durationMs ?? 0);
  const orbSize = Math.max(132, Math.min(done ? 148 : compact ? 160 : 184, width - 188));

  return (
    <Screen
      testID="practice"
      scroll={scroll}
      gap={0}
      aurora={0.65}
      energy={recording ? recorder.level : pb.playing ? 0.25 : 0}
      header={
        <View style={styles.topBar}>
          <IconButton
            size={44}
            accessibilityLabel={t('common.close')}
            onPress={leave}
            icon={<X size={19} color={palette.neutral[300]} />}
          />
          <View style={styles.headerCenter}>
            <Text variant="caption11" color="neutral500" weight="semibold" style={styles.overline}>
              {t('practice.studio')}
            </Text>
            <Text variant="caption13" weight="medium">
              {t('practice.sessionN', { n: stats.sessionCount + 1 })}
            </Text>
          </View>
          <IconButton
            size={44}
            accessibilityLabel={t('practice.options')}
            onPress={() => setOptionsOpen(true)}
            icon={<DotsThree size={24} weight="bold" color={palette.neutral[300]} />}
          />
        </View>
      }
    >
      <View style={[styles.titleBlock, compact && styles.compactTitle]}>
        <Text variant="caption12" weight="medium" color="accent300">
          {exercise.kicker}
        </Text>
        <Text
          variant={compact ? 'title22' : 'title26'}
          accessibilityRole="header"
          numberOfLines={2}
        >
          {exercise.title}
        </Text>
      </View>

      <View style={styles.journey} accessibilityLabel={t('practice.stepOf', { n: step + 1 })}>
        {[Headphones, Microphone, Smiley].map((Icon, i) => (
          <View key={i} style={styles.journeyItem}>
            <View style={styles.journeyLabel}>
              <Icon
                size={14}
                weight={i === step ? 'fill' : 'regular'}
                color={i <= step ? palette.accentRamp[300] : palette.neutral[500]}
              />
              <Text
                variant="caption12"
                weight={i === step ? 'semibold' : 'regular'}
                color={i <= step ? 'accent300' : 'neutral500'}
              >
                {t(`practice.steps.${['listen', 'repeat', 'feel'][i]}`)}
              </Text>
            </View>
            <View
              style={[
                styles.journeyLine,
                { backgroundColor: i <= step ? palette.accentRamp[400] : palette.hairline },
              ]}
            />
          </View>
        ))}
      </View>

      <View
        style={[
          styles.reader,
          { backgroundColor: palette.surface, borderColor: palette.glassBorder },
          scroll ? { height: compact ? 228 : 300 } : styles.readerFlexible,
        ]}
      >
        <LinearGradient
          pointerEvents="none"
          colors={[`${palette.accent}12`, `${palette.accent}00`]}
          style={[StyleSheet.absoluteFill, styles.readerGradient]}
        />
        <View style={styles.readerHeader}>
          <View style={styles.readerLabel}>
            <Headphones size={16} color={palette.accentRamp[300]} />
            <Text variant="caption11" weight="semibold" color="accent300" style={styles.overline}>
              {hidden ? t('practice.memoryMode') : t('practice.script')}
            </Text>
          </View>
          <IconButton
            size={44}
            variant="subtle"
            accessibilityLabel={hidden ? t('practice.show') : t('practice.hide')}
            onPress={() => setHidden((value) => !value)}
            icon={
              hidden ? (
                <Eye size={18} color={palette.neutral[400]} />
              ) : (
                <EyeSlash size={18} color={palette.neutral[400]} />
              )
            }
          />
        </View>
        <Prompter
          text={text}
          current={pb.wordIndex}
          active={recording}
          speed={prompterSpeed}
          hidden={hidden}
          surface={palette.surface}
        />
        <View style={[styles.readerFooter, { borderTopColor: palette.hairline }]}>
          <View style={styles.readerMeta}>
            <Text
              variant="caption12"
              color="neutral500"
              numberOfLines={1}
              style={{ flexShrink: 1 }}
            >
              {pb.loading
                ? t('create.voiceLoading')
                : pb.simulated
                  ? t('create.voiceUnavailable')
                  : pb.voiceLabel}
            </Text>
            <Text variant="caption12" color="neutral500" tabular>
              {durationLabel(pb.durationSec * 1000)}
            </Text>
          </View>
          <Tappable
            accessibilityRole="button"
            accessibilityLabel={t('practice.prompterSettings')}
            onPress={() => setOptionsOpen(true)}
            style={styles.settingsButton}
          >
            <SlidersHorizontal size={16} color={palette.accentRamp[300]} />
            <Text variant="caption12" color="accent300">
              {t(`practice.speeds.${prompterSpeed}`)}
            </Text>
          </Tappable>
        </View>
        {pb.playing ? (
          <View style={styles.audioProgress}>
            <GradientBar progress={pb.progress} height={2} />
          </View>
        ) : null}
      </View>

      <View style={styles.console}>
        <View style={styles.sessionProgress}>
          <View style={{ gap: 5 }}>
            <Text variant="caption13" weight="medium" color="neutral300">
              {t('practice.repOf', { i: rep, n: state.plannedReps })}
            </Text>
            <View
              style={styles.repDots}
              accessible
              accessibilityLabel={t('practice.repsCompleted', {
                count: state.takes.length,
                total: state.plannedReps,
              })}
            >
              {Array.from({ length: state.plannedReps }, (_, i) => (
                <View
                  key={i}
                  style={[
                    styles.repDot,
                    {
                      width: i === rep - 1 && !done ? 22 : 7,
                      backgroundColor:
                        i < state.takes.length
                          ? palette.accentRamp[400]
                          : i === rep - 1 && !done
                            ? `${palette.accent}66`
                            : palette.hairline,
                    },
                  ]}
                />
              ))}
            </View>
          </View>
          <View style={styles.timer}>
            {recording ? (
              <View style={[styles.liveDot, { backgroundColor: palette.accentRamp[400] }]} />
            ) : null}
            <Text
              variant="title22"
              tabular
              color={recording ? 'accent300' : 'neutral400'}
              style={{ opacity: live ? 1 : 0 }}
              accessibilityElementsHidden={!live}
            >
              {timer}
            </Text>
          </View>
        </View>

        <View style={styles.stage}>
          <StageAction
            label={t('practice.steps.listen')}
            accessibilityLabel={pb.playing ? t('practice.pauseModel') : t('practice.listen')}
            onPress={pb.toggle}
            disabled={pb.loading || rating || state.phase === 'done'}
            active={pb.playing}
            icon={
              pb.loading ? (
                <ActivityIndicator size="small" color={palette.accentRamp[300]} />
              ) : pb.playing ? (
                <Pause size={19} weight="fill" color={palette.accentRamp[300]} />
              ) : (
                <Play size={19} weight="fill" color={palette.accentRamp[300]} />
              )
            }
          />
          <VoiceOrb
            mode={mode}
            level={recorder.level}
            done={state.takes.length}
            total={state.plannedReps}
            onPress={toggleRecording}
            disabled={done || rating || state.phase === 'done' || pb.loading}
            size={orbSize}
          />
          <StageAction
            label={t('practice.finish')}
            accessibilityLabel={t('practice.finish')}
            onPress={finishSession}
            disabled={!canFinish}
            icon={<Check size={22} weight="bold" color={palette.neutral[300]} />}
          />
        </View>

        <View style={styles.status}>
          <Text variant="body17" weight="semibold" align="center">
            {status}
          </Text>
          <Text variant="caption12" color="neutral500" align="center">
            {hint}
          </Text>
        </View>

        {/* La dernière prise, et deux gestes simples : l'écouter, ou la reprendre. */}
        {last && !recording && state.phase !== 'done' ? (
          <LastTake
            take={last}
            disabled={pb.playing || pb.loading || rating}
            onRetake={() => void retake()}
          />
        ) : null}
        {showRate(state) ? (
          <View style={styles.rate}>
            <PillButton
              label={t('practice.rateSession')}
              onPress={finishSession}
              icon={<CheckCircle size={18} weight="fill" color={palette.onPrimary} />}
            />
          </View>
        ) : null}
        {!showRate(state) && !recording && !isAiMocked() ? (
          <View style={styles.rate}>
            <PillButton
              label={t('talk.cta')}
              variant="accentOutline"
              height={40}
              block={false}
              style={{ alignSelf: 'center' }}
              onPress={() => {
                pb.stop();
                router.push({ pathname: '/talk/[exerciseId]', params: { exerciseId } });
              }}
              icon={<ChatCircleDots size={16} weight="fill" color={palette.accentRamp[200]} />}
            />
          </View>
        ) : null}
      </View>

      <BottomSheet
        visible={optionsOpen}
        onClose={() => setOptionsOpen(false)}
        title={t('practice.options')}
        maxHeight={0.85}
      >
        <Text variant="caption13" color="neutral400">
          {t('practice.scroll')}
        </Text>
        <SegmentedControl
          height={44}
          options={SPEEDS.map((speed) => ({ label: t(`practice.speeds.${speed}`) }))}
          selected={SPEEDS.indexOf(prompterSpeed)}
          onChange={(index) => setPrompterSpeed(SPEEDS[index]!)}
        />
        <Tappable
          accessibilityRole="button"
          accessibilityLabel={t('practice.playbackSpeed', { speed: pb.speed })}
          onPress={pb.cycleSpeed}
          disabled={pb.loading}
          style={[styles.optionRow, { backgroundColor: palette.glass }]}
        >
          <Text variant="body14">{t('practice.modelSpeed')}</Text>
          <Text variant="body14" color="accent300" weight="semibold">{`${pb.speed}×`}</Text>
        </Tappable>
        <Text variant="caption12" color="neutral500">
          {t('practice.settingsHint')}
        </Text>
        <Tappable
          accessibilityRole="button"
          accessibilityLabel={t('practice.archiveLink')}
          onPress={() => {
            setOptionsOpen(false);
            pb.stop();
            void archive();
          }}
          style={styles.archive}
        >
          <Archive size={18} color={palette.neutral[400]} />
          <Text variant="body14" color="neutral400">
            {t('practice.archiveLink')}
          </Text>
        </Tappable>
      </BottomSheet>
      <FeelingSheet
        visible={rating}
        feeling={state.feeling}
        onPick={pickFeeling}
        onSave={save}
        onClose={cancelRating}
        takes={state.takes.length}
        durationMs={state.takes.reduce((sum, take) => sum + take.durationMs, 0)}
      />
    </Screen>
  );
}

function StageAction({
  label,
  accessibilityLabel,
  icon,
  onPress,
  disabled,
  active,
}: {
  label: string;
  accessibilityLabel: string;
  icon: React.ReactNode;
  onPress: () => void;
  disabled?: boolean;
  active?: boolean;
}) {
  const { palette } = useTheme();
  return (
    <Tappable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      pressScale={0.94}
      style={[styles.action, { opacity: disabled ? 0.38 : 1 }]}
    >
      <View
        style={[
          styles.actionCircle,
          {
            backgroundColor: active ? palette.primaryFill : palette.glass,
            borderColor: active ? `${palette.accent}8c` : palette.glassBorder,
          },
        ]}
      >
        {icon}
      </View>
      <Text variant="caption12" weight="medium" color="neutral400">
        {label}
      </Text>
    </Tappable>
  );
}

function LastTake({
  take,
  disabled,
  onRetake,
}: {
  take: TakeInfo;
  disabled: boolean;
  onRetake: () => void;
}) {
  const { palette } = useTheme();
  const player = usePlayer(take.audioPath);
  const { pause } = player;
  useEffect(() => {
    if (disabled) pause();
  }, [disabled, pause]);
  return (
    <View style={styles.lastTake}>
      <View style={{ flex: 1, gap: 1 }}>
        <Text variant="body15" weight="medium">
          {t('practice.take', { n: take.n })}
        </Text>
        <Text variant="caption12" color="neutral500" tabular>
          {durationLabel(take.durationMs)}
        </Text>
      </View>
      {take.audioPath ? (
        <PillButton
          label={player.playing ? t('common.pause') : t('practice.listenShort')}
          variant="secondary"
          height={36}
          block={false}
          disabled={disabled}
          onPress={player.toggle}
          accessibilityLabel={t(player.playing ? 'practice.pauseTake' : 'practice.listenTake', {
            n: take.n,
          })}
          icon={
            player.playing ? (
              <Pause size={13} weight="fill" color={palette.neutral[200]} />
            ) : (
              <Play size={13} weight="fill" color={palette.neutral[200]} />
            )
          }
        />
      ) : null}
      <PillButton
        label={t('practice.retake')}
        variant="accentOutline"
        height={36}
        block={false}
        disabled={disabled}
        onPress={onRetake}
        accessibilityLabel={t('practice.retakeLabel', { n: take.n })}
        icon={<ArrowCounterClockwise size={13} weight="bold" color={palette.accentRamp[200]} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  headerCenter: { alignItems: 'center', gap: 3 },
  overline: { letterSpacing: 1.6, textTransform: 'uppercase' },
  titleBlock: { gap: 6, paddingTop: 8, paddingBottom: 18 },
  compactTitle: { paddingTop: 2, paddingBottom: 12 },
  journey: { flexDirection: 'row', gap: 12, paddingBottom: 18 },
  journeyItem: { flex: 1, gap: 9 },
  journeyLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  journeyLine: { height: 2, borderRadius: 2 },
  reader: { borderWidth: 1, borderRadius: 24, paddingHorizontal: 18, overflow: 'hidden' },
  readerGradient: { borderRadius: 24 },
  readerFlexible: { flex: 1, minHeight: 180 },
  readerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 3,
    marginRight: -8,
  },
  readerLabel: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  readerFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  readerMeta: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  settingsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    minWidth: 60,
  },
  audioProgress: { position: 'absolute', bottom: 0, left: 16, right: 16 },
  console: { paddingTop: 18, paddingBottom: 8 },
  sessionProgress: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  repDots: { flexDirection: 'row', gap: 5, alignItems: 'center', height: 8 },
  repDot: { height: 5, borderRadius: 3 },
  timer: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  liveDot: { width: 6, height: 6, borderRadius: 3 },
  stage: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingTop: 4,
  },
  action: { alignItems: 'center', gap: 8, width: 66, minHeight: 76 },
  actionCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  status: { alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingTop: 2 },
  lastTake: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
  rate: { marginTop: 14 },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    borderRadius: 14,
    paddingHorizontal: 16,
  },
  archive: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52 },
});
