import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowLeft,
  ChatCircleDots,
  Microphone,
  MicrophoneSlash,
  Pause,
  Stop,
  Waveform as WaveformIcon,
  X,
} from 'phosphor-react-native';
import React, { useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { repos, useLive } from '@/db';
import { VoiceOrb, type OrbMode } from '@/features/practice/VoiceOrb';
import { t } from '@/i18n';
import { IconButton, PillButton, Screen, Tappable, Text, motion, useTheme } from '@/ui';

import { visibleItems } from './talkMachine';
import { useTalk } from './useTalk';

/** Conversation en direct avec le partenaire de la situation (F-90). */
export function TalkScreen() {
  const router = useRouter();
  const { exerciseId } = useLocalSearchParams<{ exerciseId: string }>();
  return <TalkBody key={exerciseId} exerciseId={exerciseId} onBack={() => router.back()} />;
}

function TalkBody({ exerciseId, onBack }: { exerciseId: string; onBack: () => void }) {
  const { palette } = useTheme();
  const { height: windowHeight } = useWindowDimensions();
  const compact = windowHeight < 760;
  const exercise = useLive(() => repos.exercises.get(exerciseId), [exerciseId]);
  const talk = useTalk(exercise);
  const { state } = talk;
  const scroll = useRef<ScrollView>(null);
  const items = visibleItems(state);
  const lastText = items[items.length - 1]?.text ?? '';

  // La transcription suit la conversation.
  useEffect(() => {
    scroll.current?.scrollToEnd({ animated: true });
  }, [lastText, items.length]);

  const live = state.status === 'live';
  const mode: OrbMode = state.userSpeaking
    ? 'recording'
    : state.partner === 'speaking'
      ? 'speaking'
      : state.partner === 'thinking'
        ? 'thinking'
        : live || state.status === 'closing'
          ? 'listening'
          : 'idle';

  const hint =
    state.status === 'connecting'
      ? t('talk.connecting')
      : state.status === 'closing'
        ? t('talk.closing')
        : state.status === 'ended'
          ? t('talk.ended')
          : state.status === 'error'
            ? (state.error ?? t('talk.errorGeneric'))
            : state.userSpeaking
              ? t('talk.stateYou')
              : state.partner === 'speaking'
                ? t('talk.stateSpeaking')
                : state.partner === 'thinking'
                  ? t('talk.stateThinking')
                  : t('talk.stateListening');

  const timer =
    state.status === 'connecting' || state.status === 'error'
      ? t('talk.cost')
      : clock(talk.secondsLeft);

  const leave = () => {
    talk.end(false);
    onBack();
  };

  return (
    <Screen
      testID="talk"
      scroll={false}
      energy={state.userSpeaking ? 0.7 : state.partner === 'speaking' ? 0.45 : 0}
      header={
        <View style={styles.topBar}>
          <IconButton
            size={40}
            accessibilityLabel={t('common.close')}
            onPress={leave}
            icon={<X size={18} weight="bold" color={palette.neutral[300]} />}
          />
          <View
            style={[
              styles.pill,
              { backgroundColor: palette.glass, borderColor: palette.glassBorder },
            ]}
          >
            <ChatCircleDots size={14} weight="fill" color={palette.accentRamp[300]} />
            <Text variant="caption13" weight="medium" color="accent300">
              {t('talk.title')}
            </Text>
            {exercise ? (
              <>
                <View style={[styles.dotSep, { backgroundColor: palette.neutral[600] }]} />
                <Text variant="caption13" weight="medium" color="neutral300" numberOfLines={1}>
                  {exercise.kicker}
                </Text>
              </>
            ) : null}
          </View>
          <IconButton
            size={40}
            variant={talk.muted ? 'accent' : 'outline'}
            accessibilityLabel={talk.muted ? t('talk.unmute') : t('talk.mute')}
            onPress={talk.toggleMute}
            disabled={!live}
            icon={
              talk.muted ? (
                <MicrophoneSlash size={17} weight="fill" color={palette.accentRamp[300]} />
              ) : (
                <Microphone size={17} color={palette.neutral[300]} />
              )
            }
          />
        </View>
      }
    >
      {exercise ? (
        <View style={styles.titleBlock}>
          <Text variant="title26" accessibilityRole="header" numberOfLines={2}>
            {exercise.title}
          </Text>
        </View>
      ) : null}

      <ScrollView
        ref={scroll}
        style={styles.transcript}
        contentContainerStyle={styles.transcriptContent}
        showsVerticalScrollIndicator={false}
      >
        {items.length === 0 ? (
          <Text variant="body15" color="neutral600" style={{ paddingTop: 12 }}>
            {state.status === 'error' ? t('talk.errorTitle') : t('talk.intro')}
          </Text>
        ) : null}
        {items.map((it, i) => {
          const roleChanged = i === 0 || items[i - 1]!.role !== it.role;
          return (
            <Animated.View
              key={it.id}
              entering={FadeInDown.springify().damping(motion.enter.damping)}
              style={[styles.line, roleChanged && i > 0 ? { marginTop: 12 } : null]}
            >
              {roleChanged ? (
                <Text variant="caption11" weight="medium" color="neutral500">
                  {it.role === 'user' ? t('talk.you') : t('talk.partner')}
                </Text>
              ) : null}
              <Text
                variant={it.role === 'partner' ? 'body18' : 'body15'}
                weight={it.role === 'partner' ? 'medium' : 'regular'}
                color={it.role === 'partner' ? 'text' : 'accent300'}
                style={it.role === 'partner' ? { lineHeight: 27 } : { lineHeight: 22 }}
              >
                {it.text}
                {!it.final ? <Text color="accent400">▍</Text> : null}
              </Text>
            </Animated.View>
          );
        })}
      </ScrollView>

      <View style={styles.stage}>
        <StageAction
          label={talk.muted ? t('talk.micOff') : t('talk.micOn')}
          accessibilityLabel={talk.muted ? t('talk.unmute') : t('talk.mute')}
          onPress={talk.toggleMute}
          disabled={!live}
          active={live && !talk.muted}
          icon={
            talk.muted ? (
              <MicrophoneSlash size={20} weight="fill" color={palette.neutral[300]} />
            ) : (
              <Microphone size={20} weight="fill" color={palette.accentRamp[300]} />
            )
          }
        />
        <VoiceOrb
          mode={mode}
          level={state.userSpeaking ? 0.8 : 0}
          done={0}
          total={0}
          size={compact ? 168 : 210}
          disabled={!live || state.partner !== 'speaking'}
          onPress={talk.interrupt}
          accessibilityLabel={t('talk.interrupt')}
          icon={
            state.partner === 'speaking' ? (
              <Pause size={34} weight="fill" color={palette.onPrimary} />
            ) : state.userSpeaking ? (
              <WaveformIcon size={34} weight="fill" color={palette.onPrimary} />
            ) : (
              <WaveformIcon size={34} weight="fill" color={palette.accentRamp[200]} />
            )
          }
        />
        <StageAction
          label={t('talk.end')}
          accessibilityLabel={t('talk.end')}
          onPress={() => talk.end(true)}
          disabled={!live}
          icon={<Stop size={20} weight="fill" color={palette.neutral[300]} />}
        />
      </View>

      <View style={styles.status}>
        <Text variant="title22" tabular align="center">
          {timer}
        </Text>
        <Text variant="caption12" color="neutral500" align="center" style={{ maxWidth: 300 }}>
          {hint}
        </Text>
      </View>

      {state.status === 'ended' || state.status === 'error' ? (
        <Animated.View entering={FadeInDown.springify().damping(motion.enter.damping)}>
          <PillButton
            label={t('talk.back')}
            onPress={onBack}
            icon={<ArrowLeft size={18} weight="bold" color={palette.onPrimary} />}
          />
        </Animated.View>
      ) : (
        <Text variant="caption11" color="neutral600" align="center" style={styles.endHint}>
          {t('talk.endHint')}
        </Text>
      )}
    </Screen>
  );
}

function clock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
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
      pressScale={0.92}
      style={[styles.action, { opacity: disabled ? 0.4 : 1 }]}
    >
      <View
        style={[
          styles.actionCircle,
          {
            backgroundColor: active ? `${palette.accent}2e` : palette.glass,
            borderColor: active ? `${palette.accent}8c` : palette.glassBorder,
          },
        ]}
      >
        {icon}
      </View>
      <Text variant="caption11" weight="medium" color="neutral500">
        {label}
      </Text>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    flexShrink: 1,
  },
  dotSep: { width: 3, height: 3, borderRadius: 999 },
  titleBlock: { paddingTop: 8 },
  transcript: { flex: 1, marginTop: 12 },
  transcriptContent: { paddingBottom: 24, gap: 6 },
  line: { gap: 3 },
  stage: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    paddingTop: 6,
  },
  action: { alignItems: 'center', gap: 7, width: 72 },
  actionCircle: {
    width: 56,
    height: 56,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  status: { alignItems: 'center', gap: 4, paddingTop: 2, paddingBottom: 10 },
  endHint: { minHeight: 44, paddingVertical: 8 },
});
