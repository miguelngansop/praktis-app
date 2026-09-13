import { act, render, type RenderOptions } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider, type Metrics } from 'react-native-safe-area-context';

import { ThemeProvider } from '@/ui/ThemeProvider';
import { ToastProvider } from '@/ui/components/Toast';
import type { ThemePreference } from '@/ui/tokens';

const metrics: Metrics = {
  frame: { x: 0, y: 0, width: 402, height: 874 },
  insets: { top: 59, left: 0, right: 0, bottom: 34 },
};

/** `render` enveloppé des providers de l'app (thème, toasts, safe area). */
export function renderWithProviders(
  ui: React.ReactElement,
  { theme = 'dark', ...options }: RenderOptions & { theme?: ThemePreference } = {},
) {
  return render(ui, {
    wrapper: ({ children }) => (
      <SafeAreaProvider initialMetrics={metrics}>
        <ThemeProvider initial={theme}>
          <ToastProvider>{children}</ToastProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    ),
    ...options,
  });
}

export * from '@testing-library/react-native';

/** Laisse passer les microtâches (bump BD différé de `withLive`) dans `act`. */
export const flushLive = () => act(async () => {});
