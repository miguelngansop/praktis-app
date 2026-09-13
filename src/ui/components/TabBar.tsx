import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { BlurView } from 'expo-blur';
import { Archive, ChartLineUp, GearSix, Waveform, type Icon } from 'phosphor-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../ThemeProvider';
import { layout } from '../tokens';
import { Text } from './Text';

const ICONS: Record<string, Icon> = {
  index: Waveform,
  history: ChartLineUp,
  archives: Archive,
  settings: GearSix,
};

/** Barre d'onglets de la maquette : 84 pt, fond flouté, icône Phosphor pleine quand active. */
export function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const { palette, name } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <BlurView
      intensity={40}
      tint={name}
      style={[
        styles.bar,
        {
          height: layout.tabBarHeight + insets.bottom,
          paddingBottom: insets.bottom,
          borderTopColor: palette.divider,
          backgroundColor: `${palette.bg}d6`,
        },
      ]}
    >
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const { options } = descriptors[route.key]!;
        const IconCmp = ICONS[route.name] ?? Waveform;
        const label = typeof options.title === 'string' ? options.title : route.name;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={label}
            onPress={() => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
            }}
            style={styles.tab}
          >
            <IconCmp
              size={26}
              weight={focused ? 'fill' : 'regular'}
              color={focused ? palette.accentRamp[300] : palette.neutral[500]}
            />
            <Text
              variant="caption11"
              weight="medium"
              color={focused ? 'accent300' : 'neutral500'}
              style={{ fontSize: 10 }}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
      <View />
    </BlurView>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    paddingTop: 8,
    paddingHorizontal: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  tab: { flex: 1, alignItems: 'center', gap: 4, paddingTop: 4 },
});
