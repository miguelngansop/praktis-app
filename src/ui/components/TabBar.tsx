import { useRouter } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { BlurView } from 'expo-blur';
import { BookOpen, ChartLineUp, GearSix, Plus, Waveform, type Icon } from 'phosphor-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n';

import { useTheme } from '../ThemeProvider';
import { layout, motion, radius } from '../tokens';
import { IconButton } from './IconButton';
import { TAB_BAR_MIN_BOTTOM } from './tabBarMetrics';
import { Tappable } from './Tappable';
import { Text } from './Text';

const ICONS: Record<string, Icon> = {
  index: Waveform,
  history: ChartLineUp,
  library: BookOpen,
  settings: GearSix,
};

const INSET = 16;
const PAD = 6;
const CREATE_SLOT = 64;

/**
 * Barre d'onglets flottante : capsule floutée détachée du bord, pastille lumineuse qui
 * glisse sous l'onglet actif. Le bouton central ouvre la création depuis tous les onglets.
 */
export function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const { palette, name } = useTheme();
  const router = useRouter();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const count = state.routes.length;
  const createIndex = Math.ceil(count / 2);
  const slot = count ? Math.max(0, width - PAD * 2 - CREATE_SLOT) / count : 0;
  const x = useSharedValue(0);
  const placed = useRef(false);

  useEffect(() => {
    if (slot <= 0) return;
    const target = state.index * slot + (state.index >= createIndex ? CREATE_SLOT : 0);
    // Première mesure : la pastille se pose directement sous l'onglet ouvert, sans glisser.
    if (!placed.current || reduced) {
      placed.current = true;
      x.value = target;
      return;
    }
    x.value = withSpring(target, motion.snap);
  }, [slot, state.index, createIndex, reduced, x]);

  const pill = useAnimatedStyle(() => ({
    width: slot,
    transform: [{ translateX: x.value }],
  }));

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.host,
        palette.shadow.lg,
        {
          bottom: Math.max(insets.bottom, TAB_BAR_MIN_BOTTOM),
          height: layout.tabCapsuleHeight,
          backgroundColor: `${palette.surface}c8`,
        },
      ]}
    >
      <BlurView
        pointerEvents="none"
        intensity={60}
        tint={name}
        style={[StyleSheet.absoluteFill, styles.backdrop, { borderColor: palette.glassBorder }]}
      />
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={styles.bar}>
        {slot > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[styles.pill, { backgroundColor: `${palette.accent}2e` }, pill]}
          />
        ) : null}
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const { options } = descriptors[route.key]!;
          const IconCmp = ICONS[route.name] ?? Waveform;
          const label = typeof options.title === 'string' ? options.title : route.name;
          return (
            <React.Fragment key={route.key}>
              {index === createIndex ? (
                <View style={styles.createSlot}>
                  <IconButton
                    size={50}
                    variant="filled"
                    accessibilityLabel={t('home.newExercise')}
                    icon={<Plus size={26} weight="bold" color={palette.onPrimary} />}
                    onPress={() => router.push('/create/context')}
                    testID="tab-create"
                  />
                </View>
              ) : null}
              <Tappable
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={label}
                pressScale={0.9}
                onPress={() => {
                  const event = navigation.emit({
                    type: 'tabPress',
                    target: route.key,
                    canPreventDefault: true,
                  });
                  if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
                }}
                style={styles.tab}
                testID={`tab-${route.name}`}
              >
                <IconCmp
                  size={24}
                  weight={focused ? 'fill' : 'regular'}
                  color={focused ? palette.accentRamp[300] : palette.neutral[500]}
                />
                <Text
                  variant="caption11"
                  weight={focused ? 'semibold' : 'medium'}
                  color={focused ? 'accent300' : 'neutral500'}
                  style={{ fontSize: 10 }}
                  numberOfLines={1}
                  // Capsule de hauteur fixe : le libellé grandit un peu, sans déborder de la barre.
                  maxFontSizeMultiplier={1.15}
                >
                  {label}
                </Text>
              </Tappable>
            </React.Fragment>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: INSET, right: INSET, borderRadius: radius.pill },
  bar: {
    flex: 1,
    flexDirection: 'row',
    padding: PAD,
  },
  backdrop: {
    borderRadius: radius.pill,
    borderWidth: 1,
    overflow: 'hidden',
  },
  pill: {
    position: 'absolute',
    top: PAD,
    bottom: PAD,
    left: PAD,
    borderRadius: radius.pill,
  },
  tab: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  createSlot: { width: CREATE_SLOT, alignItems: 'center', justifyContent: 'center' },
});
