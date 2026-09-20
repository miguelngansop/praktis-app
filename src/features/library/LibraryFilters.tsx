import { Check } from 'phosphor-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { LIBRARY_THEMES, type LibraryTheme } from '@/db';
import { t } from '@/i18n';
import { alpha, BottomSheet, PillButton, SectionLabel, Tappable, Text, useTheme } from '@/ui';

import { LEVEL_GROUPS, type LevelGroupKey } from './useLibrary';

export type LibraryStatus = 'all' | 'todo' | 'added';
export const LIBRARY_STATUSES: LibraryStatus[] = ['all', 'todo', 'added'];

interface Props {
  visible: boolean;
  onClose: () => void;
  group: LevelGroupKey;
  onGroup: (key: LevelGroupKey) => void;
  /** Thèmes présents au niveau choisi, dans l'ordre du catalogue. */
  themes: LibraryTheme[];
  theme: LibraryTheme | null;
  onTheme: (theme: LibraryTheme | null) => void;
  status: LibraryStatus;
  onStatus: (status: LibraryStatus) => void;
  /** Nombre de situations que la combinaison affiche. */
  count: number;
  onReset: () => void;
}

/** Feuille « Filtres » (L-04) : niveau, thème et statut, avec le compte en direct sur le bouton. */
export function LibraryFilters({
  visible,
  onClose,
  group,
  onGroup,
  themes,
  theme,
  onTheme,
  status,
  onStatus,
  count,
  onReset,
}: Props) {
  const { palette } = useTheme();
  const active = (theme ? 1 : 0) + (status !== 'all' ? 1 : 0);

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t('library.filters')}
      maxHeight={0.85}
      testID="library-filters"
    >
      <View style={{ gap: 10 }}>
        <SectionLabel>{t('library.yourLevel')}</SectionLabel>
        <View
          style={[
            styles.levels,
            { backgroundColor: alpha(palette.text, 0.04), borderColor: palette.glassBorder },
          ]}
          accessibilityRole="radiogroup"
        >
          {LEVEL_GROUPS.map((g) => {
            const selected = group === g.key;
            return (
              <Tappable
                key={g.key}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={`${t(`library.levels.${g.key}`)} · ${t(`library.levelCodes.${g.key}`)}`}
                onPress={() => onGroup(g.key)}
                style={[
                  styles.level,
                  selected && {
                    backgroundColor: palette.surface,
                    borderColor: palette.glassBorder,
                    ...palette.shadow.sm,
                  },
                ]}
              >
                <Text
                  variant="caption12"
                  weight="semibold"
                  color={selected ? 'accent300' : 'neutral400'}
                >
                  {t(`library.levels.${g.key}`)}
                </Text>
                <Text variant="caption11" color={selected ? 'accent300' : 'neutral500'}>
                  {t(`library.levelCodes.${g.key}`)}
                </Text>
              </Tappable>
            );
          })}
        </View>
      </View>

      <View style={{ gap: 10 }}>
        <SectionLabel>{t('library.theme')}</SectionLabel>
        <View style={styles.chips}>
          {([null, ...LIBRARY_THEMES] as const).map((key) => {
            const available = key === null || themes.includes(key);
            const selected = theme === key;
            return (
              <Chip
                key={key ?? 'all'}
                label={key ? t(`library.themes.${key}`) : t('library.allThemes')}
                accessibilityLabel={
                  key ? t('library.filterTheme', { theme: t(`library.themes.${key}`) }) : undefined
                }
                selected={selected}
                disabled={!available}
                onPress={() => onTheme(key)}
              />
            );
          })}
        </View>
      </View>

      <View style={{ gap: 10 }}>
        <SectionLabel>{t('library.status')}</SectionLabel>
        <View style={styles.chips}>
          {LIBRARY_STATUSES.map((key) => (
            <Chip
              key={key}
              label={t(`library.statuses.${key}`)}
              selected={status === key}
              onPress={() => onStatus(key)}
            />
          ))}
        </View>
      </View>

      <View style={{ gap: 8, marginTop: 6 }}>
        <PillButton label={t('library.showResults', { count })} onPress={onClose} />
        {active > 0 ? (
          <PillButton
            label={t('library.resetFilters')}
            variant="ghost"
            height={46}
            onPress={onReset}
          />
        ) : null}
      </View>
    </BottomSheet>
  );
}

function Chip({
  label,
  accessibilityLabel,
  selected,
  disabled,
  onPress,
}: {
  label: string;
  accessibilityLabel?: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { palette } = useTheme();
  return (
    <Tappable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: selected ? palette.primaryFill : palette.glass,
          borderColor: selected ? alpha(palette.accent, 0.4) : palette.glassBorder,
          opacity: disabled ? 0.38 : 1,
        },
      ]}
    >
      {selected ? <Check size={13} weight="bold" color={palette.accentRamp[200]} /> : null}
      <Text
        variant="caption13"
        color={selected ? 'accent200' : 'neutral400'}
        weight={selected ? 'semibold' : 'regular'}
      >
        {label}
      </Text>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  levels: { flexDirection: 'row', borderRadius: 18, padding: 4, borderWidth: 1, gap: 3 },
  level: {
    flex: 1,
    minHeight: 56,
    paddingVertical: 8,
    paddingHorizontal: 2,
    gap: 3,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
  },
});
