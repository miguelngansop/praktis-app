import '@/i18n';

import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import * as Notifications from 'expo-notifications';
import { Stack, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { AppState } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, useSession } from '@/auth';
import { BillingSync } from '@/billing';
import { bumpDb, repos } from '@/db';
import { useDatabaseReady } from '@/db/useDatabaseReady';
import { resyncNotifications } from '@/features/notifications';
import { useSettings } from '@/features/settings/useSettings';
import { configureNotifications, routeFromResponse } from '@/notifications';
import { Splash, ThemeProvider, ToastProvider, useTheme } from '@/ui';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const { ready, error } = useDatabaseReady();
  const [fontsLoaded] = useFonts({
    PlusJakartaSans: PlusJakartaSans_400Regular,
    'PlusJakartaSans-Medium': PlusJakartaSans_500Medium,
    'PlusJakartaSans-SemiBold': PlusJakartaSans_600SemiBold,
  });

  useEffect(() => {
    if (ready || error) void SplashScreen.hideAsync();
  }, [ready, error]);

  if (!ready || !fontsLoaded) return <Splash error={error} />;
  return (
    <AuthProvider>
      <App />
    </AuthProvider>
  );
}

function App() {
  const router = useRouter();
  const { settings } = useSettings();
  const session = useSession();
  // Premier lancement : le parcours de bienvenue, avant tout le reste.
  const onboarded = settings.onboardingDone;
  // Sans clé Clerk : pas de compte, tout est ouvert. Avec : connexion obligatoire.
  const signedIn = !session.configured || session.signedIn;

  useEffect(() => {
    void configureNotifications();
    void repos.sessions.abandonStale();
    void resyncNotifications();

    // Tap sur une notification → écran visé (app fermée ou en arrière-plan).
    void Notifications.getLastNotificationResponseAsync().then((r) => {
      const route = routeFromResponse(r);
      if (route && route !== '/') router.push(route as never);
    });
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const route = routeFromResponse(r);
      if (route && route !== '/') router.push(route as never);
    });
    // Au retour au premier plan : les écrans relisent la base (les lectures liées à l'heure —
    // « aujourd'hui », « il y a 2 h » — datent du dernier rendu) et on réconcilie les
    // notifications (l'OS a pu en purger).
    const app = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      bumpDb();
      void resyncNotifications();
    });
    return () => {
      sub.remove();
      app.remove();
    };
  }, [router]);

  // Clerk restaure la session depuis le trousseau : on garde le splash le temps de savoir.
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
