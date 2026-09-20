/**
 * Instantanés clair + sombre des écrans principaux : garantit que chaque écran
 * rend dans les deux thèmes et signale tout changement visuel involontaire.
 */
import React from 'react';

import { MOCK_LIBRARY } from '@/ai';
import { repos } from '@/db';
import { testDb } from '@/test/mocks/db';
import { __setParams } from '@/test/mocks/expo-router';
import { renderWithProviders } from '@/test/render';

import { ContextScreen } from './create/ContextScreen';
import { ScheduleScreen } from './create/ScheduleScreen';
import { ArchivesScreen } from './history/ArchivesScreen';
import { ExerciseDetailScreen } from './history/ExerciseDetailScreen';
import { HistoryScreen } from './history/HistoryScreen';
import { HomeScreen } from './home/HomeScreen';
import { LibraryItemScreen } from './library/LibraryItemScreen';
import { LibraryScreen } from './library/LibraryScreen';
import { OnboardingScreen } from './onboarding/OnboardingScreen';
import { PracticeScreen } from './practice/PracticeScreen';
import { SettingsScreen } from './settings/SettingsScreen';

// Horloge figée : les libellés « aujourd'hui à HH:MM » doivent être stables.
const FIXED_NOW = new Date(2026, 8, 12, 18, 32).getTime();

beforeAll(() => {
  jest.useFakeTimers({ now: FIXED_NOW, advanceTimers: true });
  repos.settings.ensure();
  const ex = repos.exercises.create({
    title: 'Pitch investisseurs — 30 s',
    kicker: 'Pitch · EN',
    kind: 'pitch',
    language: 'en',
    accent: 'en-US',
    voice: 'female',
    contextRaw: 'ctx',
    repsPerSession: 5,
    remindersPerDay: 2,
    keepRecordings: true,
    versions: [{ text: 'Hello, I am Miguel.', origin: 'ai_initial', estimatedSeconds: 5 }],
    reminderTimes: ['08:00', '18:30'],
  });
  const s = repos.sessions.start(ex.id);
  repos.sessions.addTake(s.id, { durationMs: 27_000, audioPath: null });
  repos.sessions.complete(s.id, 4);
  repos.library.replaceAll('en', 1, MOCK_LIBRARY.items);
  __setParams({ exerciseId: ex.id, itemId: 'en-out-decline' });
});
afterAll(() => {
  jest.useRealTimers();
  testDb.close();
});

const SCREENS: [string, React.ReactElement][] = [
  ['Bienvenue', <OnboardingScreen key="o" />],
  ['Accueil', <HomeScreen key="h" />],
  ['Historique', <HistoryScreen key="hi" />],
  ['Archives', <ArchivesScreen key="a" />],
  ['Bibliothèque', <LibraryScreen key="l" />],
  ['Situation', <LibraryItemScreen key="li" />],
  ['Réglages', <SettingsScreen key="s" />],
  ['Contexte', <ContextScreen key="c" />],
  ['Planning', <ScheduleScreen key="p" />],
  ['Détail', <ExerciseDetailScreen key="d" />],
];

describe.each(['dark', 'light'] as const)('thème %s', (theme) => {
  it.each(SCREENS)('%s', (_name, el) => {
    const r = renderWithProviders(el, { theme });
    expect(r.toJSON()).toMatchSnapshot();
    r.unmount();
  });
  it('Session de pratique', () => {
    const r = renderWithProviders(<PracticeScreen />, { theme });
    expect(r.toJSON()).toMatchSnapshot();
    r.unmount();
  });
});
