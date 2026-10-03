import { router } from 'expo-router';
import React from 'react';
import { Alert } from 'react-native';

import { repos } from '@/db';
import { t } from '@/i18n';
import { testDb } from '@/test/mocks/db';
import { __setParams } from '@/test/mocks/expo-router';
import { act, fireEvent, renderWithProviders, screen } from '@/test/render';

import { SettingsScreen } from '../settings/SettingsScreen';
import { ArchivesScreen } from './ArchivesScreen';
import { ExerciseDetailScreen } from './ExerciseDetailScreen';
import { HistoryScreen } from './HistoryScreen';

let id = '';

beforeAll(() => {
  repos.settings.ensure();
  const ex = repos.exercises.create({
    title: 'Pitch investisseurs — 30 s',
    kicker: 'Pitch · EN',
    kind: 'pitch',
    language: 'en',
    accent: 'en-US',
    voice: 'female',
    contextRaw: 'ctx',
    repsPerSession: 3,
    remindersPerDay: 1,
    keepRecordings: true,
    versions: [{ text: 'Hello.', origin: 'ai_initial', estimatedSeconds: 5 }],
    reminderTimes: ['18:30'],
  });
  id = ex.id;
  for (const f of [2, 3, 4] as const) {
    const s = repos.sessions.start(id);
    repos.sessions.addTake(s.id, { durationMs: 20_000, audioPath: null });
    repos.sessions.complete(s.id, f);
  }
  __setParams({ exerciseId: id });
});
afterAll(() => testDb.close());
beforeEach(() => jest.clearAllMocks());

describe('Historique', () => {
  it('accorde « répétition enregistrée » : 0 et 1 au singulier', () => {
    expect(t('history.totalReps', { count: 0 })).toBe('Aucune répétition enregistrée');
    expect(t('history.totalReps', { count: 1 })).toBe('1 répétition enregistrée');
    expect(t('history.totalReps', { count: 2 })).toBe('2 répétitions enregistrées');
  });

  it('liste, recherche et ouvre le détail', () => {
    renderWithProviders(<HistoryScreen />);
    expect(screen.getByText('3 répétitions enregistrées')).toBeTruthy();
    expect(screen.getByText('Pitch investisseurs — 30 s')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Entraînement, date, heure…'), 'entretien');
    expect(screen.getByText('Aucun résultat')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Entraînement, date, heure…'), "aujourd'hui");
    fireEvent.press(screen.getByText('Pitch investisseurs — 30 s'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/exercise/[exerciseId]',
      params: { exerciseId: id },
    });
  });
});

describe('Détail', () => {
  it('stats, journal, archiver puis supprimer', async () => {
    renderWithProviders(<ExerciseDetailScreen />);
    expect(screen.getByText('+2')).toBeTruthy(); // 4 − 2
    expect(screen.getByText(/Dernière session : Fluide/)).toBeTruthy(); // légende de la courbe
    expect(screen.getAllByText('Fluide').length).toBeGreaterThanOrEqual(1); // journal
    expect(screen.getByText("Aujourd'hui")).toBeTruthy();
    expect(screen.getAllByText(/texte v1/)).toHaveLength(3);

    await act(async () => {
      fireEvent.press(screen.getByLabelText('Archiver cet entraînement'));
    });
    expect(repos.exercises.get(id)?.status).toBe('archived');
    expect(router.back).toHaveBeenCalled();
  });
});

describe('Archives', () => {
  it('réactive', async () => {
    renderWithProviders(<ArchivesScreen />);
    expect(screen.getByText(/Archivé le/)).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByText('Réactiver'));
    });
    expect(repos.exercises.get(id)?.status).toBe('active');
    expect(repos.reminders.listActive()).toHaveLength(1);
  });
});

describe('Suppression', () => {
  it('demande confirmation puis efface en cascade', async () => {
    const spy = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
      const del = buttons?.find((b) => b.style === 'destructive');
      void del?.onPress?.();
    });
    renderWithProviders(<ExerciseDetailScreen />);
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Supprimer'));
    });
    expect(repos.exercises.get(id)).toBeNull();
    expect(repos.sessions.totalReps()).toBe(0);
    spy.mockRestore();
  });
});

describe('Réglages', () => {
  it('change de langue (accent remis par défaut) et de voix', async () => {
    renderWithProviders(<SettingsScreen />);
    expect(screen.getByText('Anglais')).toBeTruthy();
    fireEvent.press(screen.getByText('Langue'));
    await act(async () => {
      fireEvent.press(screen.getByText('Allemand'));
    });
    expect(repos.settings.get()).toMatchObject({ targetLanguage: 'de', accent: 'de-DE' });
    fireEvent.press(screen.getByText('Voix'));
    await act(async () => {
      fireEvent.press(screen.getByText('Personnalisée'));
    });
    await act(async () => {
      fireEvent.changeText(screen.getByLabelText('Décris la voix que tu veux'), 'grave et posée');
    });
    expect(repos.settings.get()).toMatchObject({ voice: 'custom', voiceCustom: 'grave et posée' });
    await act(async () => {
      fireEvent.press(screen.getByRole('switch', { name: 'Rappels activés' }));
    });
    expect(repos.settings.get().notificationsOn).toBe(false);
  });
});
