import { CheckCircle, Sparkle } from 'phosphor-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { durationLabel, type Feeling } from '@/db';
import { FEELINGS, t } from '@/i18n';
import { BottomSheet, PillButton, Tappable, Text, useTheme } from '@/ui';

interface Props {
  visible: boolean;
  durationMs?: number;
  feeling: Feeling | null;
  onPick: (f: Feeling) => void;
  onSave: () => void;
  onClose: () => void;
}

/** ③ Ressenti — feuille montante : cinq niveaux, puis « Enregistrer la session ». */
export function FeelingSheet({ visible, feeling, onPick, onSave, onClose, durationMs = 0 }: Props) {
  const { palette } = useTheme();
  return (
    <BottomSheet
      testID="practice-feeling"
      visible={visible}
      onClose={onClose}
      title={t('practice.feelingQ')}
      maxHeight={0.9}
    >
      <View
        style={[
          styles.recap,
          { backgroundColor: `${palette.accent}14`, borderColor: `${palette.accent}26` },
        ]}
      >
        <Sparkle size={28} weight="duotone" color={palette.accentRamp[300]} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="body15" weight="semibold">
            {t('practice.feelingIntro')}
          </Text>
          <Text variant="caption12" color="neutral500">
            {t('practice.sessionRecap', { duration: durationLabel(durationMs) })}
          </Text>
        </View>
      </View>
      <Text variant="caption13" color="neutral500">
        {t('practice.feelingHint')}
      </Text>
      <View style={{ gap: 8 }} accessibilityRole="radiogroup">
        {FEELINGS.map((label, i) => {
          const f = (i + 1) as Feeling;
          const on = feeling === f;
          return (
            <Tappable
              key={label}
              pressScale={0.97}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={label}
              onPress={() => onPick(f)}
              testID={`feeling-${f}`}
              style={[
                styles.feeling,
                {
                  borderColor: on ? palette.accent : palette.glassBorder,
                  backgroundColor: on ? `${palette.accent}33` : palette.glass,
                },
              ]}
            >
              <View style={styles.dots}>
                {[1, 2, 3, 4, 5].map((d) => (
                  <View
                    key={d}
                    style={[
                      styles.dot,
                      {
                        height: 5 + d * 3,
                        backgroundColor: d <= f ? palette.accentRamp[400] : palette.hairline,
                      },
                    ]}
                  />
                ))}
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text
                  variant="body15"
                  weight={on ? 'semibold' : 'medium'}
                  color={on ? 'accent100' : 'neutral300'}
                >
                  {label}
                </Text>
                <Text variant="caption11" color="neutral500">
                  {t(`practice.feelingDescriptions.${i}`)}
                </Text>
              </View>
              {on ? (
                <CheckCircle
                  size={16}
                  weight="fill"
                  color={palette.accentRamp[300]}
                  style={{ marginLeft: 'auto' }}
                />
              ) : null}
            </Tappable>
          );
        })}
      </View>
      <PillButton
        label={t('practice.saveSession')}
        height={50}
        dimmed={!feeling}
        disabled={!feeling}
        onPress={onSave}
        testID="practice-save"
      />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  recap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
  },
  feeling: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  dots: { flexDirection: 'row', gap: 3, alignItems: 'flex-end', height: 20 },
  dot: { width: 4, height: 4, borderRadius: 999 },
});
