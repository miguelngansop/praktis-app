import React from 'react';
import { View } from 'react-native';

/** En test, le masque est ignoré : on rend les enfants tels quels. */
export default function MaskedView({
  children,
  style,
}: {
  children?: React.ReactNode;
  style?: unknown;
  maskElement?: React.ReactNode;
  pointerEvents?: string;
}) {
  return <View style={style as never}>{children}</View>;
}
