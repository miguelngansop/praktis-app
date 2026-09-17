import { NavigationContext } from 'expo-router/build/react-navigation/core';
import { useContext, useEffect, useState } from 'react';
import { AppState } from 'react-native';

/**
 * `true` quand l'écran est visible : au premier plan de l'app ET focalisé dans le navigateur.
 * Hors navigateur (tests, splash), toujours `true`. Sert à mettre en pause les animations
 * décoratives des écrans cachés (onglets non visibles, écrans sous la pile).
 */
export function useScreenActive(): boolean {
  const navigation = useContext(NavigationContext);
  const [focused, setFocused] = useState(() => navigation?.isFocused() ?? true);
  const [foreground, setForeground] = useState(AppState.currentState !== 'background');

  useEffect(() => {
    if (!navigation) return;
    const a = navigation.addListener('focus', () => setFocused(true));
    const b = navigation.addListener('blur', () => setFocused(false));
    return () => {
      a();
      b();
    };
  }, [navigation]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setForeground(s === 'active'));
    return () => sub.remove();
  }, []);

  return focused && foreground;
}
