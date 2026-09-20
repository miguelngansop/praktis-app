import { router } from 'expo-router';
import React from 'react';

import { __setAiClient, createMockAiClient } from '@/ai';
import { repos } from '@/db';
import { testDb } from '@/test/mocks/db';
import { useCreateFlow } from '@/store/createFlow';
import { act, fireEvent, renderWithProviders, screen, waitFor } from '@/test/render';

import { HomeScreen } from '../home/HomeScreen';
import { ContextScreen } from './ContextScreen';
import { ModelScreen } from './ModelScreen';
import { ScheduleScreen } from './ScheduleScreen';

beforeAll(() => {
  __setAiClient(createMockAiClient(0));
  repos.settings.ensure();
});
afterAll(() => testDb.close());
beforeEach(() => {
  jest.clearAllMocks();
  useCreateFlow.getState().reset();
});

describe('Accueil', () => {
  it('affiche l’état vide puis ouvre la création', () => {
    renderWithProviders(<HomeScreen />);
    expect(screen.getByText('Petites actions, tous les jours')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Créer un entraînement'));
    expect(router.push).toHaveBeenCalledWith('/create/context');
  });
});

describe('Flux de création', () => {
  it('Contexte : saisie au clavier → Générer', () => {
    renderWithProviders(<ContextScreen />);
    // Durée maximale : 30 s par défaut, choisie avant la génération.
    expect(useCreateFlow.getState().maxSeconds).toBe(30);
    fireEvent.press(screen.getByLabelText('Durée maximale du modèle : 30 secondes'));
    fireEvent.press(screen.getByText('60 s'));
    expect(useCreateFlow.getState().maxSeconds).toBe(60);
    expect(screen.getByText('60 s max')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Écrire le contexte'));
    fireEvent.changeText(
      screen.getByLabelText('Saisie manuelle'),
      'Un pitch de trente secondes pour un investisseur',
    );
    // En saisie manuelle : pas de micro, « Générer » valide le brouillon directement.
    expect(screen.queryByLabelText('Commencer à enregistrer')).toBeNull();
    fireEvent.press(screen.getByText('Générer le modèle'));
    expect(useCreateFlow.getState().contextText).toMatch(/pitch/);
    expect(router.push).toHaveBeenCalledWith('/create/model');
  });

  it('Modèle : génération via le mock, modification IA, enregistrement', async () => {
    useCreateFlow.getState().setContext('Un pitch investisseur');
    renderWithProviders(<ModelScreen />);
    expect(screen.getByText("L'IA prépare ton modèle…")).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Modèle · modifiable')).toBeTruthy());
    expect(useCreateFlow.getState().versions).toHaveLength(1);
    expect(screen.queryByTestId('versions')).toBeNull(); // une seule version : pas de sélecteur

    fireEvent.press(screen.getByText('IA'));
    fireEvent.press(screen.getByText('Plus court'));
    fireEvent.press(screen.getByText('Envoyer'));
    await waitFor(() => expect(useCreateFlow.getState().versions).toHaveLength(2));
    await waitFor(() => expect(screen.getByText('V2 · modifiée')).toBeTruthy());
    expect(screen.getByRole('tab', { name: 'V2 · modifiée', selected: true })).toBeTruthy();

    fireEvent.press(screen.getByText('Enregistrer ce modèle'));
    expect(router.push).toHaveBeenCalledWith('/create/schedule');
  });

  it('Planning : crée l’entraînement en BD, planifie, ouvre la sheet', async () => {
    const s = useCreateFlow.getState();
    s.setContext('Un pitch investisseur');
    s.setGenerated({
      title: 'Pitch investisseurs — 30 s',
      kicker: 'Pitch · EN',
      kind: 'pitch',
      text: 'Hello there.',
      estimatedSeconds: 12,
    });
    renderWithProviders(<ScheduleScreen />);
    expect(screen.getByText('5 répétitions à 08:00, 18:30')).toBeTruthy();

    fireEvent.press(screen.getByText('Répétitions par session'));
    fireEvent.press(screen.getByText('8 répétitions'));
    expect(useCreateFlow.getState().reps).toBe(8);

    fireEvent.press(screen.getByText('Rappel 1'));
    fireEvent.press(screen.getByText('07:00'));
    expect(screen.getByText('8 répétitions à 07:00, 18:30')).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByText('Enregistrer et planifier'));
    });
    await waitFor(() => expect(screen.getByText('Entraînement créé')).toBeTruthy());
    const created = repos.exercises.listActive();
    expect(created).toHaveLength(1);
    expect(created[0]?.repsPerSession).toBe(8);
    expect(repos.reminders.listByExercise(created[0]!.id).map((r) => r.timeOfDay)).toEqual([
      '07:00',
      '18:30',
    ]);

    fireEvent.press(screen.getByText('Commencer la première session'));
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/practice/[exerciseId]',
      params: { exerciseId: created[0]!.id },
    });
    expect(useCreateFlow.getState().versions).toHaveLength(0);
  });

  it('Accueil : liste l’entraînement créé avec son prochain rappel', () => {
    renderWithProviders(<HomeScreen />);
    expect(screen.getByText('1 entraînement actif')).toBeTruthy();
    // Le prochain rappel (07:00 ou 18:30) dépend de l'heure réelle du test.
    expect(screen.getByText(/Prochain rappel · (07:00|18:30)/)).toBeTruthy();
    expect(screen.getAllByText('Pitch investisseurs — 30 s')).toHaveLength(2);

    fireEvent.press(screen.getByLabelText('Lancer ma session — Pitch investisseurs — 30 s'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/practice/[exerciseId]',
      params: { exerciseId: repos.exercises.listActive()[0]!.id },
    });
    fireEvent.press(screen.getByRole('button', { name: /Voir ma progression/ }));
    expect(router.push).toHaveBeenCalledWith('/history');

    // La cloche ouvre la feuille « Rappels » : l'entraînement avec son heure, et le bouton
    // de la ligne ouvre la session.
    fireEvent.press(screen.getByLabelText('Rappels'));
    fireEvent.press(screen.getByLabelText('Pitch investisseurs — 30 s, 07:00'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/practice/[exerciseId]',
      params: { exerciseId: expect.any(String) },
    });
  });
});
