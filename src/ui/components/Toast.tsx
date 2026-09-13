import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';

import { useTheme } from '../ThemeProvider';
import { radius } from '../tokens';
import { Text } from './Text';

interface ToastContextValue {
  flash: (message: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const DURATION_MS = 2200;

/** Fournit `useToast().flash('…')` et affiche la pilule au-dessus de la barre d'onglets. */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flash = useCallback((m: string) => {
    if (timer.current) clearTimeout(timer.current);
    setMessage(m);
    timer.current = setTimeout(() => setMessage(null), DURATION_MS);
  }, []);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const value = useMemo(() => ({ flash }), [flash]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {message ? <ToastView message={message} /> : null}
    </ToastContext.Provider>
  );
}

function ToastView({ message }: { message: string }) {
  const { palette } = useTheme();
  return (
    <View pointerEvents="none" style={styles.host}>
      <Animated.View
        entering={FadeInDown.duration(220)}
        exiting={FadeOut.duration(160)}
        accessibilityLiveRegion="polite"
        style={[
          styles.pill,
          { backgroundColor: palette.accentRamp[900], borderColor: palette.accentRamp[700] },
          palette.shadow.md,
        ]}
      >
        <Text variant="caption13" color="accent200">
          {message}
        </Text>
      </Animated.View>
    </View>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast doit être utilisé sous <ToastProvider>');
  return ctx;
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 20,
    right: 20,
    bottom: 150,
    alignItems: 'center',
    zIndex: 30,
  },
  pill: { paddingVertical: 11, paddingHorizontal: 18, borderRadius: radius.pill, borderWidth: 1 },
});
