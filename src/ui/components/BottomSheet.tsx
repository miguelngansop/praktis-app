import { X } from 'phosphor-react-native';
import React, { useEffect } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n';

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

/**
 * Feuille montante : fond assombri, poignée, montée à ressort depuis le bas.
 *
 * Le fond qui ferme la feuille est un frère de la feuille, pas son parent : un Pressable
 * parent serait un seul élément accessible (« Fermer ») et masquerait tout le contenu à
 * VoiceOver. La feuille remonte au-dessus du clavier pour ne pas cacher ses champs.
 */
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
  const reduced = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (reduced) progress.value = visible ? 1 : 0;
    else progress.value = visible ? withSpring(1, motion.enter) : withTiming(0, { duration: 180 });
  }, [visible, progress, reduced]);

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
      <View style={styles.fill}>
        <Pressable
          accessibilityLabel={t('common.close')}
          accessibilityRole="button"
          onPress={closable ? onClose : undefined}
          style={[StyleSheet.absoluteFill, { backgroundColor: `${palette.accentRamp[900]}99` }]}
        />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.fill}
          pointerEvents="box-none"
        >
          <Animated.View
            accessibilityViewIsModal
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
          >
            <View style={[styles.handle, { backgroundColor: `${palette.text}38` }]} />
            {title ? (
              <View style={styles.titleRow}>
                <Text variant="title22" weight="semibold" accessibilityRole="header">
                  {title}
                </Text>
                {closable ? (
                  <IconButton
                    size={30}
                    variant="subtle"
                    accessibilityLabel={t('common.close')}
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
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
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
