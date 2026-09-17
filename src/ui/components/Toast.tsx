import { LinearGradient } from 'expo-linear-gradient';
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
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';

import { useTheme } from '../ThemeProvider';
import { motion, radius } from '../tokens';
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
        entering={FadeInDown.springify()
          .damping(motion.enter.damping)
          .stiffness(motion.enter.stiffness)}
        exiting={FadeOutDown.duration(180)}
        accessibilityLiveRegion="polite"
        style={[styles.pill, palette.shadow.glow]}
      >
        <LinearGradient
          colors={palette.gradient.hero}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius: radius.pill }]}
        />
        <Text variant="caption13" color={palette.onPrimary} weight="medium">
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
    bottom: 120,
    alignItems: 'center',
    zIndex: 30,
  },
  pill: {
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: radius.pill,
  },
});
