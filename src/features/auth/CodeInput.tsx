import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Text, font, radius, useTheme } from '@/ui';

export const CODE_LENGTH = 6;

interface Props {
  value: string;
  onChange: (code: string) => void;
  /** Rempli et en cours de vérification : cases atténuées, saisie bloquée. */
  busy?: boolean;
  /** Code refusé : cases en corail. */
  invalid?: boolean;
  autoFocus?: boolean;
  accessibilityLabel: string;
  testID?: string;
}

/**
 * Six cases pour le code reçu par e-mail. Un seul champ invisible porte la saisie : le
 * remplissage automatique d'iOS (« Depuis Mail ») et le clavier numérique s'y branchent, les
 * cases ne font que refléter sa valeur. Toucher n'importe quelle case ramène le clavier.
 */
export function CodeInput({
  value,
  onChange,
  busy,
  invalid,
  autoFocus,
  accessibilityLabel,
  testID,
}: Props) {
  const { palette } = useTheme();
  const ref = useRef<TextInput>(null);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (autoFocus) {
      const id = setTimeout(() => ref.current?.focus(), 350);
      return () => clearTimeout(id);
    }
  }, [autoFocus]);

  const digits = value.split('');
  const active = Math.min(digits.length, CODE_LENGTH - 1);

  return (
    <Pressable
      onPress={() => ref.current?.focus()}
      accessible={false}
      style={[styles.row, busy ? { opacity: 0.55 } : null]}
    >
      {Array.from({ length: CODE_LENGTH }, (_, i) => {
        const filled = digits[i] !== undefined;
        const cursor = focused && !busy && i === active && !filled;
        return (
          <View
            key={i}
            accessible={false}
            style={[
              styles.cell,
              {
                backgroundColor: palette.glass,
                borderColor: invalid
                  ? palette.danger
                  : cursor || (filled && focused)
                    ? palette.accent
                    : palette.glassBorder,
                borderWidth: cursor || invalid ? 1.5 : StyleSheet.hairlineWidth,
              },
            ]}
          >
            {filled ? (
              <Text
                variant="title26"
                color={invalid ? 'danger' : 'text'}
                style={{ fontFamily: font.family.semibold }}
              >
                {digits[i]}
              </Text>
            ) : cursor ? (
              <View style={[styles.caret, { backgroundColor: palette.accent }]} />
            ) : null}
          </View>
        );
      })}
      <TextInput
        ref={ref}
        value={value}
        onChangeText={(v) => onChange(v.replace(/\D/g, '').slice(0, CODE_LENGTH))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={CODE_LENGTH}
        editable={!busy}
        caretHidden
        accessibilityLabel={accessibilityLabel}
        testID={testID}
        style={styles.hidden}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  cell: {
    width: 46,
    height: 56,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  caret: { width: 2, height: 24, borderRadius: 1 },
  // Posé sur les cases, presque transparent : iOS retire de l'accessibilité les vues à
  // opacité nulle, et VoiceOver (comme les tests d'interface) ne trouverait plus le champ.
  hidden: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    opacity: 0.02,
    color: 'transparent',
  },
});
