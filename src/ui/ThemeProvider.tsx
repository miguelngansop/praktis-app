import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';

import { palettes, type Palette, type ThemeName, type ThemePreference } from './tokens';

interface ThemeContextValue {
  name: ThemeName;
  preference: ThemePreference;
  palette: Palette;
  setPreference: (p: ThemePreference) => void;
  toggle: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

interface Props {
  children: React.ReactNode;
  /** Préférence initiale (lue en BD par l'appelant). */
  initial?: ThemePreference;
  /** Appelé à chaque changement pour persister. */
  onChange?: (p: ThemePreference) => void;
}

export function ThemeProvider({ children, initial = 'dark', onChange }: Props) {
  const system = useColorScheme();
  const [preference, setPref] = useState<ThemePreference>(initial);

  const setPreference = useCallback(
    (p: ThemePreference) => {
      setPref(p);
      onChange?.(p);
    },
    [onChange],
  );

  const name: ThemeName =
    preference === 'system' ? (system === 'light' ? 'light' : 'dark') : preference;

  const value = useMemo<ThemeContextValue>(
    () => ({
      name,
      preference,
      palette: palettes[name],
      setPreference,
      toggle: () => setPreference(name === 'dark' ? 'light' : 'dark'),
    }),
    [name, preference, setPreference],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme doit être utilisé sous <ThemeProvider>');
  return ctx;
}
