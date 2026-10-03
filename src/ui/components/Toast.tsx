import { LinearGradient } from 'expo-linear-gradient';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../ThemeProvider';
import { motion, radius } from '../tokens';
import { tabBarTop } from './tabBarMetrics';
import { Text } from './Text';

interface ToastContextValue {
  flash: (message: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);
/** Les écrans déclarent ce qui occupe le bas (pied collant, barre d'onglets) : `id → hauteur`. */
const ClearanceContext = createContext<((id: string, height: number) => void) | null>(null);

const DURATION_MS = 2200;
/** Écart entre la pilule et ce qu'elle doit éviter (pied, barre d'onglets). */
const GAP = 12;

/**
 * Fournit `useToast().flash('…')` et affiche la pilule au-dessus de ce qui occupe le bas de
 * l'écran visible : la barre d'onglets, ou le pied collant (bouton principal) d'un écran.
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearances = useRef(new Map<string, number>());
  const [clearance, setClearance] = useState(0);

  const flash = useCallback((m: string) => {
    if (timer.current) clearTimeout(timer.current);
    setMessage(m);
    timer.current = setTimeout(() => setMessage(null), DURATION_MS);
    // VoiceOver ignore `accessibilityLiveRegion` (Android seulement) : on annonce le message.
    // En file d'attente, pour ne pas couper la lecture du bouton qui vient d'être touché.
    if (Platform.OS === 'ios')
      AccessibilityInfo.announceForAccessibilityWithOptions(m, { queue: true });
  }, []);

  const register = useCallback((id: string, height: number) => {
    if (height > 0) clearances.current.set(id, height);
    else clearances.current.delete(id);
    setClearance(Math.max(0, ...clearances.current.values()));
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
      <ClearanceContext.Provider value={register}>
        {children}
        {message ? <ToastView message={message} clearance={clearance} /> : null}
      </ClearanceContext.Provider>
    </ToastContext.Provider>
  );
}

/**
 * Réserve `height` points en bas de l'écran pour les toasts, tant que l'écran est visible
 * (`active`) : la pilule s'affiche au-dessus, au lieu de masquer le bouton principal.
 * Sans `ToastProvider` (tests de composants), ne fait rien.
 */
export function useToastClearance(height: number, active = true) {
  const register = useContext(ClearanceContext);
  const id = useId();
  const h = active ? Math.round(height) : 0;
  useEffect(() => {
    if (!register) return;
    register(id, h);
    return () => register(id, 0);
  }, [register, id, h]);
}

function ToastView({ message, clearance }: { message: string; clearance: number }) {
  const { palette } = useTheme();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  // Par défaut (aucun écran n'a rien déclaré), la hauteur de la barre d'onglets flottante.
  const bottom = (clearance || tabBarTop(insets.bottom)) + GAP;
  return (
    <View pointerEvents="none" style={[styles.host, { bottom }]} testID="toast">
      <Animated.View
        // Mouvement réduit : la pilule apparaît et disparaît sans glisser.
        entering={
          reduced
            ? undefined
            : FadeInDown.springify().damping(motion.enter.damping).stiffness(motion.enter.stiffness)
        }
        exiting={reduced ? undefined : FadeOutDown.duration(180)}
        accessibilityLiveRegion="polite"
        style={[styles.pill, palette.shadow.glow]}
      >
        <LinearGradient
          colors={palette.gradient.hero}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius: radius.pill }]}
        />
        <Text variant="caption13" color={palette.onPrimary} weight="medium" align="center">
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
    alignItems: 'center',
    zIndex: 30,
  },
  pill: {
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: radius.pill,
  },
});
