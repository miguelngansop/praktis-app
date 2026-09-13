import { CheckCircle } from 'phosphor-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Feeling } from '@/db';
import { FEELINGS, t } from '@/i18n';
import { BottomSheet, PillButton, Text, useTheme } from '@/ui';

interface Props {
  visible: boolean;
  feeling: Feeling | null;
  onPick: (f: Feeling) => void;
  onSave: () => void;
  onClose: () => void;
}

/** ③ Ressenti — feuille montante : cinq niveaux, puis « Enregistrer la session ». */
export function FeelingSheet({ visible, feeling, onPick, onSave, onClose }: Props) {
  const { palette } = useTheme();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('practice.feelingQ')}>
      <View style={{ gap: 6 }}>
        {FEELINGS.map((label, i) => {
          const f = (i + 1) as Feeling;
          const on = feeling === f;
          return (
            <Pressable
              key={label}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={label}
              onPress={() => onPick(f)}
              style={[
                styles.feeling,
                {
                  borderColor: on ? palette.accent : palette.neutral[800],
                  backgroundColor: on ? palette.accentRamp[800] : 'transparent',
                },
              ]}
            >
              <View style={styles.dots}>
                {[1, 2, 3, 4, 5].map((d) => (
                  <View
                    key={d}
                    style={[
                      styles.dot,
                      { backgroundColor: d <= f ? palette.accentRamp[400] : palette.neutral[800] },
                    ]}
                  />
                ))}
              </View>
              <Text variant="body15" color={on ? 'accent100' : 'neutral300'}>
                {label}
              </Text>
              {on ? (
                <CheckCircle
                  size={16}
                  weight="fill"
                  color={palette.accentRamp[300]}
                  style={{ marginLeft: 'auto' }}
                />
              ) : null}
            </Pressable>
          );
        })}
      </View>
      <PillButton
        label={t('practice.saveSession')}
        height={50}
        dimmed={!feeling}
        disabled={!feeling}
        onPress={onSave}
      />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  feeling: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  dots: { flexDirection: 'row', gap: 3, alignItems: 'flex-end', height: 14 },
  dot: { width: 4, height: 4, borderRadius: 999 },
});
