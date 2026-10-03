import { ArrowCounterClockwise, Pause, Play } from 'phosphor-react-native';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { durationLabel } from '@/db';
import { t } from '@/i18n';
import { GradientBar, IconButton, Text, useTheme } from '@/ui';

import type { ModelPlayback } from './useModelPlayback';

/** Barre de progression fine + temps. */
export function ProgressLine({
  progress,
  positionSec,
  durationSec,
  inline,
}: {
  progress: number;
  positionSec: number;
  durationSec: number;
  inline?: boolean;
}) {
  const bar = (
    <GradientBar progress={progress} height={3} live style={inline ? { flex: 1 } : undefined} />
  );
  if (inline) return bar;
  return (
    <View style={{ gap: 7 }}>
      {bar}
      <View style={styles.times}>
        <Text variant="caption11" color="neutral600" tabular>
          {durationLabel(positionSec * 1000)}
        </Text>
        <Text variant="caption11" color="neutral600" tabular>
          {durationLabel(durationSec * 1000)}
        </Text>
      </View>
    </View>
  );
}

/** Play/pause 52 pt, restart, vitesse, étiquette de voix. */
export function PlayerControls({ pb }: { pb: ModelPlayback }) {
  const { palette } = useTheme();
  return (
    <View style={styles.row}>
      <IconButton
        variant="accent"
        size={52}
        accessibilityLabel={pb.playing ? t('player.pause') : t('player.play')}
        onPress={pb.toggle}
        disabled={pb.loading}
        icon={
          pb.loading ? (
            <ActivityIndicator color={palette.accentRamp[200]} />
          ) : pb.playing ? (
            <Pause size={19} weight="fill" color={palette.accentRamp[200]} />
          ) : (
            <Play size={19} weight="fill" color={palette.accentRamp[200]} />
          )
        }
      />
      <IconButton
        size={40}
        accessibilityLabel={t('player.restart')}
        onPress={pb.restart}
        icon={<ArrowCounterClockwise size={16} color={palette.neutral[400]} />}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('player.speed', { speed: speedLabel(pb.speed) })}
        onPress={pb.cycleSpeed}
        style={[styles.speed, { borderColor: palette.glassBorder, backgroundColor: palette.glass }]}
      >
        <Text variant="caption13" color="neutral300" tabular>
          {`${speedLabel(pb.speed)}×`}
        </Text>
      </Pressable>
      <Text
        variant="caption11"
        color="neutral600"
        style={{ marginLeft: 'auto', flexShrink: 1 }}
        numberOfLines={1}
      >
        {pb.loading
          ? t('create.voiceLoading')
          : pb.simulated
            ? t('create.voiceUnavailable')
            : pb.voiceLabel}
      </Text>
    </View>
  );
}

/** « 0,75 » : virgule décimale française, à l'écran comme pour VoiceOver. */
function speedLabel(speed: number): string {
  return String(speed).replace('.', ',');
}

const styles = StyleSheet.create({
  times: { flexDirection: 'row', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  speed: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
