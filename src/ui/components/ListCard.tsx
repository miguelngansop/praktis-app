import { CaretRight } from 'phosphor-react-native';
import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '../ThemeProvider';
import { radius } from '../tokens';
import { Tappable } from './Tappable';
import { Text } from './Text';

interface CardProps {
  children: React.ReactNode;
  /** Fond : verre translucide (défaut) ou bg (cartes imbriquées dans une sheet). */
  tone?: 'surface' | 'bg';
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Carte en verre (rayon 20, liseré lavande) qui laisse transparaître l'aurore. */
export function ListCard({ children, tone = 'surface', padded, style, testID }: CardProps) {
  const { palette } = useTheme();
  return (
    <View
      testID={testID}
      style={[
        styles.card,
        tone === 'surface'
          ? { backgroundColor: palette.glass, borderColor: palette.glassBorder }
          : { backgroundColor: palette.bg, borderColor: 'transparent' },
        padded ? styles.padded : null,
        style,
      ]}
    >
      {children}
    </View>
  );
}

interface RowProps {
  title: string;
  subtitle?: string;
  /** Valeur à droite (« 5 × », « Anglais »). */
  value?: string;
  /** Contenu à droite (sparkline, toggle…). */
  right?: React.ReactNode;
  /** Contenu à gauche (icône). */
  left?: React.ReactNode;
  onPress?: () => void;
  chevron?: boolean;
  first?: boolean;
  minHeight?: number;
  titleColor?: string;
  subtitleColor?: string;
  /** Tronque le titre (listes denses). */
  titleLines?: number;
  testID?: string;
  accessibilityLabel?: string;
}

/** Rangée de liste : titre + sous-titre, valeur/chevron à droite, séparateur en haut sauf la première. */
export function ListRow({
  title,
  subtitle,
  value,
  right,
  left,
  onPress,
  chevron = !!onPress,
  first,
  minHeight = 52,
  titleColor,
  subtitleColor,
  titleLines,
  testID,
  accessibilityLabel,
}: RowProps) {
  const { palette } = useTheme();
  const label = accessibilityLabel ?? (value ? `${title}, ${value}` : title);
  const rowStyle = [
    styles.row,
    {
      minHeight,
      borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
      borderTopColor: palette.divider,
    },
  ];
  // Sans action, la rangée n'est pas un bouton. Si elle porte un contrôle à droite (interrupteur,
  // bouton « Réactiver »), regrouper toute la rangée en un seul élément le rendrait injoignable
  // avec VoiceOver : seul le texte est alors regroupé, le contrôle reste un élément à part.
  const groupText = !onPress && !!right;
  const content = (
    <>
      {left}
      <View
        style={styles.rowText}
        accessible={groupText || undefined}
        accessibilityLabel={groupText ? label : undefined}
      >
        <Text
          variant="body17"
          color={titleColor ?? 'text'}
          numberOfLines={titleLines}
          weight="medium"
          style={{ lineHeight: 21 }}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption13" color={subtitleColor ?? 'neutral500'}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text
          variant="body17"
          color="neutral500"
          tabular
          // Déjà lue avec le titre quand le texte est regroupé.
          accessible={groupText ? false : undefined}
        >
          {value}
        </Text>
      ) : null}
      {right}
      {chevron ? <CaretRight size={16} weight="bold" color={palette.accentRamp[500]} /> : null}
    </>
  );

  if (onPress) {
    return (
      <Tappable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        pressScale={0.985}
        style={rowStyle}
      >
        {content}
      </Tappable>
    );
  }
  if (groupText) {
    return (
      <View testID={testID} style={rowStyle}>
        {content}
      </View>
    );
  }
  // Rangée d'information pure (« Version 1.0.0 ») : un seul élément, lu d'une traite.
  return (
    <View testID={testID} accessible accessibilityLabel={label} style={rowStyle}>
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderWidth: 1, overflow: 'hidden' },
  padded: { padding: 16 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingLeft: 16,
    paddingRight: 14,
  },
  rowText: { flex: 1, minWidth: 0, gap: 3 },
});
