import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { AppState, Pressable, Text as RNText, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, useSession } from '@/auth';
import { BillingSync } from '@/billing';
import { bumpDb, repos } from '@/db';
import { useDatabaseReady } from '@/db/useDatabaseReady';
import { resyncNotifications } from '@/features/notifications';
import { useSettings } from '@/features/settings/useSettings';
// Importer `t` initialise aussi i18n, avant le premier rendu.
import { t } from '@/i18n';
import { createCrashReporter, log, setErrorReporter } from '@/lib/log';
import { configureNotifications, useNotificationRouting } from '@/notifications';
import { BrandMark, Splash, ThemeProvider, ToastProvider, brand, palettes, useTheme } from '@/ui';

void SplashScreen.preventAutoHideAsync();

// Rapporteur de plantages : branché seulement s'il existe (aucun SDK installé pour l'instant,
// voir le TODO Sentry dans src/lib/log.ts).
const crashReporter = createCrashReporter();
if (crashReporter) setErrorReporter(crashReporter);

/**
 * Réconcilie les rappels en tâche de fond. Un échec (permission retirée, OS…) est journalisé,
 * jamais remonté en rejet non géré ; le prochain retour au premier plan rattrape.
 */
function resyncInBackground(where: string): void {
  resyncNotifications().catch((e: unknown) =>
    log.handled(e, { where: `notifications.resync.${where}` }),
  );
}

export default function RootLayout() {
  const { ready, error, retry } = useDatabaseReady();
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans: PlusJakartaSans_400Regular,
    'PlusJakartaSans-Medium': PlusJakartaSans_500Medium,
    'PlusJakartaSans-SemiBold': PlusJakartaSans_600SemiBold,
  });

  useEffect(() => {
    if (ready || error) void SplashScreen.hideAsync();
  }, [ready, error]);

  // Polices introuvables : l'app continue avec la police système plutôt que de rester au splash.
  useEffect(() => {
    if (fontError) log.error(fontError, { where: 'fonts' });
  }, [fontError]);

  if (!ready || !(fontsLoaded || fontError)) return <Splash error={error} onRetry={retry} />;
  return (
    <AuthProvider>
      <App />
    </AuthProvider>
  );
}

function App() {
  const { settings } = useSettings();
  const session = useSession();
  // Premier lancement : le parcours de bienvenue, avant tout le reste.
  const onboarded = settings.onboardingDone;
  // Sans clé Clerk : pas de compte, tout est ouvert. Avec : connexion obligatoire.
  const signedIn = !session.configured || session.signedIn;

  // Tap sur un rappel → écran visé, une fois le Stack monté et l'écran accessible.
  useNotificationRouting(session.loaded && onboarded && signedIn);

  useEffect(() => {
    configureNotifications().catch((e: unknown) =>
      log.handled(e, { where: 'notifications.configure' }),
    );
    repos.sessions
      .abandonStale()
      .catch((e: unknown) => log.error(e, { where: 'sessions.abandonStale' }));
    resyncInBackground('mount');

    // Au retour au premier plan : les écrans relisent la base (les lectures liées à l'heure —
    // « aujourd'hui », « il y a 2 h » — datent du dernier rendu) et on réconcilie les
    // notifications (l'OS a pu en purger).
    const app = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      bumpDb();
      resyncInBackground('foreground');
    });
    return () => app.remove();
  }, []);

  // Clerk restaure la session depuis le trousseau : on garde le splash le temps de savoir
  // (borné : hors ligne, AuthProvider bascule sur la dernière session connue).
  if (!session.loaded) return <Splash />;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider
          initial={settings.theme}
          onChange={(theme) => repos.settings.update({ theme })}
        >
          <ToastProvider>
            <ThemedStatusBar />
            <BillingSync />
            <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
              <Stack.Protected guard={!onboarded}>
                <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
              </Stack.Protected>
              <Stack.Protected guard={onboarded && signedIn}>
                <Stack.Screen name="(tabs)" />
                <Stack.Screen name="create/context" options={{ animation: 'slide_from_bottom' }} />
                <Stack.Screen name="create/model" />
                <Stack.Screen name="create/schedule" />
                <Stack.Screen name="practice/[exerciseId]" />
                <Stack.Screen
                  name="talk/[exerciseId]"
                  options={{ animation: 'slide_from_bottom', gestureEnabled: false }}
                />
                <Stack.Screen name="exercise/[exerciseId]" />
                <Stack.Screen name="library/[itemId]" />
                <Stack.Screen name="archives" />
                <Stack.Screen name="paywall" options={{ animation: 'slide_from_bottom' }} />
              </Stack.Protected>
              <Stack.Protected guard={onboarded && !signedIn}>
                <Stack.Screen name="sign-in" options={{ animation: 'fade' }} />
              </Stack.Protected>
              <Stack.Screen name="privacy" />
              <Stack.Screen name="sso-callback" />
            </Stack>
          </ToastProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** Barre de statut lisible quel que soit le thème de l'app (qui peut différer de celui du système). */
function ThemedStatusBar() {
  const { name } = useTheme();
  return <StatusBar style={name === 'dark' ? 'light' : 'dark'} />;
}

/**
 * Filet de sécurité d'expo-router : une erreur de rendu non rattrapée affiche cet écran au lieu
 * d'un plantage. Rendu hors des fournisseurs (thème, polices peut-être absentes) : couleurs des
 * tokens et `Text` natif. « Réessayer » rejoue le rendu de la route.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    log.error(error, { where: 'ErrorBoundary' });
  }, [error]);
  // Si l'erreur survient avant la fin du démarrage, le splash natif masquerait cet écran.
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  const p = palettes.dark;
  return (
    <View style={[crash.root, { backgroundColor: brand.indigo }]} accessibilityRole="alert">
      <BrandMark width={72} />
      <RNText style={[crash.title, { color: p.neutral[100] }]}>{t('common.crashTitle')}</RNText>
      <RNText style={[crash.body, { color: p.neutral[300] }]}>{t('common.crashBody')}</RNText>
      {__DEV__ ? (
        <RNText style={[crash.body, { color: p.neutral[500] }]}>{error.message}</RNText>
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={() => void retry()}
        style={({ pressed }) => [crash.button, { opacity: pressed ? 0.8 : 1 }]}
      >
        <RNText style={[crash.buttonLabel, { color: brand.indigo }]}>{t('common.retry')}</RNText>
      </Pressable>
    </View>
  );
}

const crash = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32 },
  title: { fontSize: 17, lineHeight: 23, fontWeight: '600', textAlign: 'center', maxWidth: 320 },
  body: { fontSize: 15, lineHeight: 21, textAlign: 'center', maxWidth: 320 },
  button: {
    marginTop: 8,
    minHeight: 48,
    paddingHorizontal: 28,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
  },
  buttonLabel: { fontSize: 15, fontWeight: '600' },
});
