import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Archive,
  ArrowCounterClockwise,
  ArrowLeft,
  ChatCircleDots,
  Check,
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
import { canFinish } from './sessionMachine';
import { usePracticeSession } from './usePracticeSession';
import { VoiceOrb, type OrbMode } from './VoiceOrb';

const SPEEDS: PrompterSpeed[] = ['slow', 'normal', 'fast'];

export function PracticeScreen() {
  const router = useRouter();
  const { exerciseId } = useLocalSearchParams<{ exerciseId: string }>();
  return (
    <PracticeBody
      key={exerciseId}
      exerciseId={exerciseId}
      // Retour à l'écran d'origine (détail, fiche de la bibliothèque, accueil) : vider toute la
      // pile renvoyait aux onglets et sautait le détail d'où la séance avait été lancée.
      onHome={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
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
    busy,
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
  // Ta voix : l'enregistrement de la session, réécoutable avant de terminer ou de reprendre.
  const voice = usePlayer(state.take?.audioPath ?? null);
  const { pause: pauseVoice, playing: voicePlaying } = voice;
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
    if (rating && voicePlaying) pauseVoice();
  }, [rating, modelPlaying, stopModel, voicePlaying, pauseVoice]);
  // Une seule voix à la fois : le modèle ou la tienne.
  useEffect(() => {
    if (modelPlaying && voicePlaying) pauseVoice();
  }, [modelPlaying, voicePlaying, pauseVoice]);

  const leave = () => {
    pb.stop();
    voice.pause();
    onHome();
  };
  const finishSession = () => {
    pb.stop();
    voice.pause();
    finish();
  };
  const toggleVoice = () => {
    if (!voice.playing) pb.stop();
    voice.toggle();
  };

  // Lien périmé (entraînement supprimé) : on le dit, avec une sortie — pas un studio vide.
  if (!exercise?.currentVersion) {
    return (
      <Screen
        testID="practice"
        header={
          <IconButton
            accessibilityLabel={t('common.close')}
            onPress={onHome}
            icon={<X color={palette.text} />}
          />
        }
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
            onPress={onHome}
            icon={<ArrowLeft size={18} weight="bold" />}
          />
        </View>
      </Screen>
    );
  }

  const take = state.take;
  const done = state.phase === 'done';
  const listening = pb.playing || voice.playing;
  const mode: OrbMode = recording ? 'recording' : listening ? 'listening' : 'idle';
  const step = done || rating ? 2 : recording || take ? 1 : 0;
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
            : take
              ? t('practice.reviewHint')
              : t('practice.studioReadyHint');
  const status = recording
    ? t('practice.recordingNow')
    : pb.playing
      ? t('practice.listeningNow')
      : voice.playing
        ? t('practice.yourVoiceNow')
        : done
          ? t('practice.sessionComplete')
          : take
            ? t('practice.recorded')
            : t('practice.yourVoice');
  // Le chrono suit ce qui se passe : la prise, le modèle, ta voix — puis la durée de l'enregistrement.
  const timer = recording
    ? durationLabel(recorder.durationMs)
    : pb.playing
      ? durationLabel(pb.positionSec * 1000)
      : voice.playing
        ? durationLabel(voice.position * 1000)
        : durationLabel(take?.durationMs ?? 0);
  const showTimer = recording || listening || !!take;
  const orbSize = Math.max(132, Math.min(done ? 148 : compact ? 160 : 184, width - 188));

  return (
    <Screen
      testID="practice"
      scroll={scroll}
      gap={0}
      aurora={0.65}
      energy={recording ? recorder.level : listening ? 0.25 : 0}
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
        <View style={styles.timer}>
          {recording ? (
            <View style={[styles.liveDot, { backgroundColor: palette.accentRamp[400] }]} />
          ) : null}
          <Text
            variant="title22"
            tabular
            color={recording ? 'accent300' : 'neutral400'}
            style={{ opacity: showTimer ? 1 : 0 }}
            accessibilityElementsHidden={!showTimer}
          >
            {timer}
          </Text>
        </View>

        <View style={styles.stage}>
          <StageAction
            label={t('practice.steps.listen')}
            accessibilityLabel={pb.playing ? t('practice.pauseModel') : t('practice.listen')}
            onPress={pb.toggle}
            disabled={pb.loading || rating || done}
            active={pb.playing}
            testID="practice-listen"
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
            done={take ? 1 : 0}
            total={1}
            onPress={toggleRecording}
            disabled={!!take || rating || done || pb.loading}
            busy={busy}
            size={orbSize}
            testID="practice-record"
          />
          <StageAction
            label={t('practice.finish')}
            accessibilityLabel={t('practice.finish')}
            onPress={finishSession}
            disabled={!canFinish(state)}
            icon={<Check size={22} weight="bold" color={palette.neutral[300]} />}
            testID="practice-finish"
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

        {/* C'est enregistré : tu t'écoutes, puis tu termines — ou tu reprends. */}
        {take && !recording && !done ? (
          <View style={styles.review}>
            {take.audioPath ? (
              <PillButton
                label={voice.playing ? t('common.pause') : t('practice.listenVoice')}
                variant="secondary"
                height={40}
                block={false}
                disabled={rating || pb.loading}
                onPress={toggleVoice}
                icon={
                  voice.playing ? (
                    <Pause size={14} weight="fill" />
                  ) : (
                    <Play size={14} weight="fill" />
                  )
                }
              />
            ) : null}
            <PillButton
              label={t('practice.retake')}
              variant="accentOutline"
              height={40}
              block={false}
              disabled={rating || pb.loading || busy}
              onPress={() => {
                pb.stop();
                voice.pause();
                void retake();
              }}
              icon={<ArrowCounterClockwise size={14} weight="bold" />}
              testID="practice-retake"
            />
          </View>
        ) : null}
        {!recording && !isAiMocked() ? (
          <View style={styles.rate}>
            <PillButton
              label={t('talk.cta')}
              variant="accentOutline"
              height={40}
              block={false}
              style={{ alignSelf: 'center' }}
              onPress={() => {
                pb.stop();
                voice.pause();
                router.push({ pathname: '/talk/[exerciseId]', params: { exerciseId } });
              }}
              icon={<ChatCircleDots size={16} weight="fill" />}
              testID="practice-talk"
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
        durationMs={take?.durationMs ?? 0}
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
  testID,
}: {
  label: string;
  accessibilityLabel: string;
  icon: React.ReactNode;
  onPress: () => void;
  disabled?: boolean;
  active?: boolean;
  testID?: string;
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
      testID={testID}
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
  timer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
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
  review: { flexDirection: 'row', justifyContent: 'center', gap: 10, marginTop: 14 },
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
  notFound: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingBottom: 48 },
});
