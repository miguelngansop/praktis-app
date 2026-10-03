import { LinearGradient } from 'expo-linear-gradient';
import { Check, Microphone, Stop } from 'phosphor-react-native';
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { t } from '@/i18n';
import { Tappable, motion, radius, useTheme } from '@/ui';

/** idle · listening (écoute, respiration) · recording (ta voix) · speaking (sa voix) · thinking. */
export type OrbMode = 'idle' | 'listening' | 'recording' | 'speaking' | 'thinking';

interface Props {
  mode: OrbMode;
  /** Niveau micro 0–1 pendant une prise. */
  level?: number;
  /** Répétitions faites / prévues (anneau segmenté). */
  done: number;
  total: number;
  disabled?: boolean;
  /**
   * Bascule en cours (micro qui s'ouvre ou se ferme) : l'appui est ignoré sans griser l'orbe,
   * pour ne pas faire clignoter l'interface à chaque début ou fin de prise.
   */
  busy?: boolean;
  onPress: () => void;
  /** Diamètre total (anneau compris) ; 210 par défaut, moins sur les petits écrans. */
  size?: number;
  /** Icône du cœur (défaut : micro / stop / coche). */
  icon?: React.ReactNode;
  /** Libellé d'accessibilité (défaut : commencer / arrêter l'enregistrement). */
  accessibilityLabel?: string;
  testID?: string;
}

const BARS = 48;

/** Géométrie proportionnelle : cœur 61 %, barres de 34 % à 44 %, anneau à 48 % du diamètre. */
function geometry(size: number) {
  return {
    center: size / 2,
    core: Math.round(size * 0.64),
    barIn: size * 0.36,
    barAmp: size * 0.07,
    ringR: size * 0.48,
  };
}
type Geometry = ReturnType<typeof geometry>;

/**
 * L'orbe vocal : le seul contrôle qui compte pendant la session. Le cœur enregistre
 * (micro → stop, dégradé plein et anneaux qui s'échappent) ; autour, une onde circulaire
 * suit la voix en direct et un anneau segmenté compte les répétitions.
 */
export function VoiceOrb({
  mode,
  level = 0,
  done,
  total,
  disabled,
  busy,
  onPress,
  size = 210,
  icon,
  accessibilityLabel,
  testID,
}: Props) {
  const { palette } = useTheme();
  const reduced = useReducedMotion();
  const g = geometry(size);
  const lvl = useSharedValue(0);
  const rippleA = useSharedValue(0);
  const rippleB = useSharedValue(0);
  const breath = useSharedValue(0);

  useEffect(() => {
    lvl.value = withSpring(Math.max(0, Math.min(1, level)), { damping: 14, stiffness: 160 });
  }, [level, lvl]);

  useEffect(() => {
    const recording = mode === 'recording';
    if (recording && !reduced) {
      rippleA.value = withRepeat(withTiming(1, { duration: 1800 }), -1, false);
      rippleB.value = withDelay(900, withRepeat(withTiming(1, { duration: 1800 }), -1, false));
    } else {
      cancelAnimation(rippleA);
      cancelAnimation(rippleB);
      rippleA.value = 0;
      rippleB.value = 0;
    }
    if (mode !== 'idle' && !reduced) {
      breath.value = withRepeat(
        withSequence(
          withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.sin) }),
          withTiming(0, { duration: 1200, easing: Easing.inOut(Easing.sin) }),
        ),
        -1,
        false,
      );
    } else {
      cancelAnimation(breath);
      breath.value = withTiming(0, { duration: 300 });
    }
    return () => {
      cancelAnimation(rippleA);
      cancelAnimation(rippleB);
      cancelAnimation(breath);
    };
  }, [mode, reduced, rippleA, rippleB, breath]);

  const ringStyleA = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + rippleA.value * 0.55 }],
    opacity: 0.55 * (1 - rippleA.value),
  }));
  const ringStyleB = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + rippleB.value * 0.55 }],
    opacity: 0.55 * (1 - rippleB.value),
  }));
  const coreStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + breath.value * 0.04 + lvl.value * 0.05 }],
  }));

  const recording = mode === 'recording';
  const completed = done >= total;
  const barColor =
    mode === 'recording'
      ? palette.accent
      : mode === 'speaking'
        ? palette.accentRamp[300]
        : mode === 'listening' || mode === 'thinking'
          ? palette.accentRamp[400]
          : `${palette.text}30`;

  return (
    <View style={[styles.host, { width: size, height: size }]}>
      <LinearGradient
        pointerEvents="none"
        colors={[`${palette.accent}00`, `${palette.accent}18`, `${palette.accent}00`]}
        style={[StyleSheet.absoluteFill, { borderRadius: size / 2 }]}
      />
      <Svg
        width={size}
        height={size}
        viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`}
        style={StyleSheet.absoluteFill}
      >
        {segments(total, g.ringR).map((d, i) => (
          <Path
            key={i}
            d={d}
            fill="none"
            stroke={i < done ? palette.accentRamp[400] : `${palette.accent}24`}
            strokeWidth={2}
            strokeLinecap="round"
          />
        ))}
      </Svg>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {Array.from({ length: BARS }).map((_, i) => (
          <Bar key={i} index={i} mode={mode} level={lvl} color={barColor} reduced={reduced} g={g} />
        ))}
      </View>
      <Tappable
        accessibilityRole="button"
        accessibilityLabel={
          accessibilityLabel ??
          (recording
            ? t('practice.stopRecording')
            : completed
              ? // Prise faite mais pas encore gardée : « Bien joué ! » mentirait à VoiceOver.
                t('practice.recorded')
              : t('practice.startRecording'))
        }
        accessibilityState={{ disabled: !!disabled, busy: !!busy }}
        testID={testID}
        disabled={disabled || busy}
        onPress={onPress}
        pressScale={0.93}
        style={[
          styles.coreWrap,
          { width: g.core, height: g.core, opacity: disabled && !completed ? 0.45 : 1 },
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[styles.ripple, { borderColor: palette.accent }, ringStyleA]}
        />
        <Animated.View
          pointerEvents="none"
          style={[styles.ripple, { borderColor: palette.accentRamp[400] }, ringStyleB]}
        />
        <Animated.View
          style={[
            styles.core,
            { width: g.core, height: g.core },
            { borderColor: `${palette.accentRamp[300]}66` },
            palette.shadow.glow,
            coreStyle,
          ]}
        >
          <LinearGradient
            pointerEvents="none"
            colors={palette.gradient.primary}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[StyleSheet.absoluteFill, { borderRadius: radius.pill }]}
          />
          <LinearGradient
            pointerEvents="none"
            colors={palette.gradient.glow}
            start={{ x: 0.15, y: 0 }}
            end={{ x: 0.7, y: 0.8 }}
            style={[StyleSheet.absoluteFill, { borderRadius: radius.pill }]}
          />
          {icon ??
            (completed ? (
              <Check size={34} weight="bold" color={palette.onPrimary} />
            ) : recording ? (
              <Stop size={34} weight="fill" color={palette.onPrimary} />
            ) : (
              <Microphone size={36} weight="fill" color={palette.onPrimary} />
            ))}
        </Animated.View>
      </Tappable>
    </View>
  );
}

/** Une barre de l'onde circulaire : tournée autour du centre, elle pousse vers l'extérieur. */
function Bar({
  index,
  mode,
  level,
  color,
  reduced,
  g,
}: {
  index: number;
  mode: OrbMode;
  level: SharedValue<number>;
  color: string;
  reduced: boolean;
  g: Geometry;
}) {
  const s = useSharedValue(0.15);
  useEffect(() => {
    if (reduced) {
      s.value = mode === 'idle' ? 0.15 : 0.5;
      return;
    }
    if (mode === 'recording' || mode === 'speaking') {
      const d = 220 + ((index * 37) % 160);
      s.value = withDelay(
        (index * 23) % 400,
        withRepeat(
          withSequence(withTiming(1, { duration: d }), withTiming(0.3, { duration: d })),
          -1,
          false,
        ),
      );
    } else if (mode === 'listening' || mode === 'thinking') {
      s.value = withDelay(
        (index * 60) % 1400,
        withRepeat(
          withSequence(
            withTiming(0.6, { duration: 900, easing: Easing.inOut(Easing.sin) }),
            withTiming(0.25, { duration: 900, easing: Easing.inOut(Easing.sin) }),
          ),
          -1,
          false,
        ),
      );
    } else {
      cancelAnimation(s);
      s.value = withSpring(0.15, motion.enter);
    }
    return () => cancelAnimation(s);
  }, [index, mode, reduced, s]);

  const angle = (360 / BARS) * index;
  const radians = (angle * Math.PI) / 180;
  const distance = g.barIn + g.barAmp / 2;
  const style = useAnimatedStyle(() => {
    const gain = mode === 'recording' ? 0.35 + level.value * 0.65 : mode === 'thinking' ? 0.6 : 1;
    return { transform: [{ rotate: `${angle}deg` }, { scaleY: s.value * gain }] };
  });

  return (
    <Animated.View
      style={[
        styles.bar,
        {
          left: g.center + Math.sin(radians) * distance - 1.2,
          top: g.center - Math.cos(radians) * distance - g.barAmp / 2,
          height: g.barAmp,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}

/** Arcs de l'anneau des répétitions : `total` segments de rayon `r`, séparés par un écart. */
function segments(total: number, r: number): string[] {
  const gap = 10;
  const seg = (360 - gap * total) / total;
  const pt = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    return [Math.cos(a) * r, Math.sin(a) * r] as const;
  };
  const rr = r.toFixed(1);
  const large = seg > 180 ? 1 : 0;
  return Array.from({ length: total }, (_, i) => {
    const start = -90 + i * (seg + gap);
    const [x1, y1] = pt(start);
    const [x2, y2] = pt(start + seg);
    return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${rr} ${rr} 0 ${large} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  });
}

const styles = StyleSheet.create({
  host: { alignItems: 'center', justifyContent: 'center' },
  bar: {
    position: 'absolute',
    width: 2.4,
    borderRadius: 2,
  },
  coreWrap: { alignItems: 'center', justifyContent: 'center' },
  ripple: {
    position: 'absolute',
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    borderRadius: radius.pill,
    borderWidth: 1.5,
  },
  core: {
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
