import { Check } from 'phosphor-react-native';
import React from 'react';

import { useTheme } from '../ThemeProvider';
import { BottomSheet } from './BottomSheet';
import { ListCard, ListRow } from './ListCard';

export interface PickerOption {
  key: string;
  label: string;
  subtitle?: string;
  /** Option affichée mais non sélectionnable (ex. heure déjà prise). */
  disabled?: boolean;
}

interface Props {
  visible: boolean;
  title: string;
  options: PickerOption[];
  selected: string | null;
  onPick: (key: string) => void;
  onClose: () => void;
  maxHeight?: number;
}

/** Feuille de choix unique : liste d'options, coche sur la sélection, ferme au choix. */
export function PickerSheet({
  visible,
  title,
  options,
  selected,
  onPick,
  onClose,
  maxHeight,
}: Props) {
  const { palette } = useTheme();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={title} maxHeight={maxHeight}>
      <ListCard tone="bg">
        {options.map((o, i) => {
          const on = o.key === selected;
          return (
            <ListRow
              key={o.key}
              first={i === 0}
              minHeight={50}
              title={o.label}
              subtitle={o.subtitle}
              titleColor={
                on ? palette.text : o.disabled ? palette.neutral[600] : palette.neutral[300]
              }
              chevron={false}
              right={on ? <Check size={18} weight="bold" color={palette.accentRamp[300]} /> : null}
              onPress={o.disabled ? undefined : () => onPick(o.key)}
            />
          );
        })}
      </ListCard>
    </BottomSheet>
  );
}
