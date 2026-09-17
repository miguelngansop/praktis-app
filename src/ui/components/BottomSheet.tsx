import { X } from 'phosphor-react-native';
import React, { useEffect } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../ThemeProvider';
import { motion, radius } from '../tokens';
import { IconButton } from './IconButton';
import { Text } from './Text';

interface Props {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  /** Masque le bouton × (sheets de confirmation). */
  closable?: boolean;
  /** Hauteur max en fraction de l'écran (listes longues). */
  maxHeight?: number;
  testID?: string;
}

/** Feuille montante : fond assombri, poignée, montée à ressort depuis le bas. */
export function BottomSheet({
  visible,
  onClose,
  title,
  children,
  closable = true,
  maxHeight,
  testID,
}: Props) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = visible ? withSpring(1, motion.enter) : withTiming(0, { duration: 180 });
  }, [visible, progress]);

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.value) * 120 }],
    opacity: Math.min(1, progress.value * 1.5),
  }));

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      testID={testID}
    >
      <Pressable
        accessibilityLabel="Fermer"
        onPress={closable ? onClose : undefined}
        style={[styles.backdrop, { backgroundColor: `${palette.accentRamp[900]}99` }]}
      >
        <Animated.View
          style={[
            styles.sheet,
            palette.shadow.lg,
            {
              backgroundColor: palette.surface,
              borderColor: palette.glassBorder,
              paddingBottom: 24 + insets.bottom,
              maxHeight: maxHeight ? `${maxHeight * 100}%` : undefined,
            },
            sheetStyle,
          ]}
          onStartShouldSetResponder={() => true}
        >
          <View style={[styles.handle, { backgroundColor: `${palette.text}38` }]} />
          {title ? (
            <View style={styles.titleRow}>
              <Text variant="title22" weight="semibold">
                {title}
              </Text>
              {closable ? (
                <IconButton
                  size={30}
                  variant="subtle"
                  accessibilityLabel="Fermer"
                  onPress={onClose}
                  icon={<X size={13} weight="bold" color={palette.neutral[400]} />}
                />
              ) : null}
            </View>
          ) : null}
          <ScrollView
            bounces={false}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingTop: 8,
    paddingHorizontal: 20,
    gap: 16,
  },
  handle: { width: 36, height: 5, borderRadius: 999, alignSelf: 'center', marginBottom: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  content: { gap: 14 },
});
