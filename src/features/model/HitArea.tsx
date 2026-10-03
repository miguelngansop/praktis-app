import React from 'react';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';

/**
 * Agrandit la zone tactile d'un petit bouton (pilule de 30 pt, chip de 36 pt) jusqu'à 44 pt
 * sans changer son dessin : une marge transparente l'entoure et relaie l'appui. Le bouton
 * garde son rebond et son libellé VoiceOver ; la marge, elle, est invisible pour VoiceOver.
 * Le parent doit réserver la hauteur (44 pt) et la compenser par une marge négative, sinon
 * la marge déborderait et ne recevrait pas les touches.
 */
export function HitArea({
  onPress,
  disabled,
  slop,
  style,
  children,
}: {
  onPress?: () => void;
  disabled?: boolean;
  /** Marge verticale ajoutée de chaque côté, en points. */
  slop: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessible={false}
      importantForAccessibility="no"
      style={[{ paddingVertical: slop, justifyContent: 'center' }, style]}
    >
      {children}
    </Pressable>
  );
}
