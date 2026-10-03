import { router } from 'expo-router';
import React from 'react';

import { AiError, __setAiClient, createMockAiClient } from '@/ai';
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
    fireEvent.press(screen.getByLabelText('Durée maximale du texte : 30 secondes'));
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
    fireEvent.press(screen.getByText('Écrire mon texte'));
    expect(useCreateFlow.getState().contextText).toMatch(/pitch/);
    expect(router.push).toHaveBeenCalledWith('/create/model');
  });

  it('Texte : génération via le mock, modification IA, enregistrement', async () => {
    useCreateFlow.getState().setContext('Un pitch investisseur');
    renderWithProviders(<ModelScreen />);
    expect(screen.getByText("L'IA écrit ton texte…")).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Texte · modifiable')).toBeTruthy());
    expect(useCreateFlow.getState().versions).toHaveLength(1);
    expect(screen.queryByTestId('versions')).toBeNull(); // une seule version : pas de sélecteur

    fireEvent.press(screen.getByText('IA'));
    fireEvent.press(screen.getByText('Plus court'));
    fireEvent.press(screen.getByText('Envoyer'));
    await waitFor(() => expect(useCreateFlow.getState().versions).toHaveLength(2));
    await waitFor(() => expect(screen.getByText('V2 · modifiée')).toBeTruthy());
    expect(screen.getByRole('tab', { name: 'V2 · modifiée', selected: true })).toBeTruthy();

    fireEvent.press(screen.getByText('Garder ce texte'));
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

    // Pas de second entraînement si l'on réappuie pendant que la sheet est ouverte.
    await act(async () => {
      fireEvent.press(screen.getByText('Enregistrer et planifier'));
    });
    expect(repos.exercises.listActive()).toHaveLength(1);

    fireEvent.press(screen.getByText('Commencer la première session'));
    // Les écrans de création quittent la pile avant d'ouvrir la séance.
    expect(router.dismissAll).toHaveBeenCalled();
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/practice/[exerciseId]',
      params: { exerciseId: created[0]!.id },
    });
    expect(useCreateFlow.getState().versions).toHaveLength(0);
  });

  it('Planning : « Ce qui va se passer » se lit naturellement', () => {
    const s = useCreateFlow.getState();
    s.setContext('Un pitch');
    s.setGenerated({ title: 'T', kicker: 'K', kind: 'pitch', text: 'Hello.', estimatedSeconds: 5 });
    renderWithProviders(<ScheduleScreen />);
    expect(screen.getByText(/tu le répètes 5 fois, tu notes ton ressenti/)).toBeTruthy();
  });

  it('Planning : une erreur de création est signalée, sans entraînement fantôme', async () => {
    // Pas de modèle : buildExerciseInput refuse (« Modèle manquant »).
    renderWithProviders(<ScheduleScreen />);
    await act(async () => {
      fireEvent.press(screen.getByText('Enregistrer et planifier'));
    });
    expect(screen.getByText('L’entraînement n’a pas pu être enregistré. Réessaie.')).toBeTruthy();
    expect(screen.queryByText('Entraînement créé')).toBeNull();
    expect(useCreateFlow.getState().createdId).toBeNull();
  });

  it('Contexte : un flux abandonné (bibliothèque) ne pré-remplit pas un nouveau contexte', () => {
    const s = useCreateFlow.getState();
    s.setContext('Ancienne situation');
    s.setGenerated({ title: 'T', kicker: 'K', kind: 'daily', text: 'Old.', estimatedSeconds: 5 });
    renderWithProviders(<ContextScreen />);
    const flow = useCreateFlow.getState();
    expect(flow.contextText).toBe('');
    expect(flow.versions).toHaveLength(0);
    expect(screen.queryByText('Ancienne situation')).toBeNull();
  });

  it('Contexte : corriger le contexte jette le modèle et la reformulation', async () => {
    renderWithProviders(<ContextScreen />);
    fireEvent.press(screen.getByLabelText('Écrire le contexte'));
    fireEvent.changeText(screen.getByLabelText('Saisie manuelle'), 'Un pitch investisseur');
    fireEvent.press(screen.getByText('Terminer'));
    // Reformulé par l'IA, puis un modèle écrit…
    await act(async () => {
      fireEvent.press(screen.getByText('Reformuler'));
    });
    const polished = useCreateFlow.getState().contextPolished;
    expect(polished).toBeTruthy();
    useCreateFlow
      .getState()
      .setGenerated({ title: 'T', kicker: 'K', kind: 'pitch', text: 'Old.', estimatedSeconds: 5 });
    // …puis retouché à la main : l'ancien modèle et la reformulation ne valent plus.
    fireEvent.press(screen.getByText('Modifier'));
    fireEvent.changeText(screen.getByLabelText('Saisie manuelle'), 'Un pitch pour une banque');
    fireEvent.press(screen.getByText('Terminer'));
    const flow = useCreateFlow.getState();
    expect(flow.contextText).toBe('Un pitch pour une banque');
    expect(flow.contextPolished).toBeNull();
    expect(flow.versions).toHaveLength(0);
    expect(flow.meta).toBeNull();
  });

  it('Texte : la retouche est validée avant « Garder ce texte », qui est masqué pendant l’édition', () => {
    const s = useCreateFlow.getState();
    s.setContext('Un pitch');
    s.setGenerated({ title: 'T', kicker: 'K', kind: 'pitch', text: 'Hello.', estimatedSeconds: 5 });
    renderWithProviders(<ModelScreen />);
    fireEvent.press(screen.getByText('Modifier'));
    fireEvent.changeText(screen.getByLabelText('Saisie manuelle'), 'Hello there, investors.');
    // Pendant l'édition, le pied disparaît : impossible de partir avec l'ancien texte.
    expect(screen.queryByText('Garder ce texte')).toBeNull();
    fireEvent.press(screen.getByText('Terminer'));
    fireEvent.press(screen.getByText('Garder ce texte'));
    fireEvent.press(screen.getByText('Garder ce texte'));
    const flow = useCreateFlow.getState();
    expect(flow.versions[flow.currentVersion]).toMatchObject({
      text: 'Hello there, investors.',
      origin: 'manual',
    });
    // Double appui : un seul écran Planning.
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  it('Texte : « Réessayer » renvoie la demande de modification qui a échoué', async () => {
    const mock = createMockAiClient(0);
    const modifyModel = jest
      .fn<ReturnType<typeof mock.modifyModel>, Parameters<typeof mock.modifyModel>>()
      .mockRejectedValueOnce(new AiError('network'))
      .mockImplementation((input) => mock.modifyModel(input));
    __setAiClient({ ...mock, modifyModel });
    const s = useCreateFlow.getState();
    s.setContext('Un pitch');
    s.setGenerated({ title: 'T', kicker: 'K', kind: 'pitch', text: 'Hello.', estimatedSeconds: 5 });
    try {
      renderWithProviders(<ModelScreen />);
      fireEvent.press(screen.getByText('IA'));
      fireEvent.press(screen.getByText('Plus court'));
      await act(async () => {
        fireEvent.press(screen.getByText('Envoyer'));
      });
      await waitFor(() => expect(screen.getByText('Réessayer')).toBeTruthy());
      await act(async () => {
        fireEvent.press(screen.getByText('Réessayer'));
      });
      await waitFor(() => expect(useCreateFlow.getState().versions).toHaveLength(2));
      expect(modifyModel).toHaveBeenCalledTimes(2);
      expect(modifyModel.mock.calls[1]![0].instruction).toBe(
        modifyModel.mock.calls[0]![0].instruction,
      );
    } finally {
      __setAiClient(createMockAiClient(0));
    }
  });

  it('Accueil : liste l’entraînement créé avec son prochain rappel', () => {
    renderWithProviders(<HomeScreen />);
    expect(screen.getByText('1 entraînement actif')).toBeTruthy();
    // Le prochain rappel (07:00 ou 18:30) dépend de l'heure réelle du test.
    expect(screen.getByText(/Prochain rappel · (07:00|18:30)/)).toBeTruthy();
    // Le titre suit la version gardée (12 s), pas la durée annoncée par la V1 (30 s).
    expect(screen.getAllByText('Pitch investisseurs — 12 s')).toHaveLength(2);

    fireEvent.press(screen.getByLabelText('Lancer ma session — Pitch investisseurs — 12 s'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/practice/[exerciseId]',
      params: { exerciseId: repos.exercises.listActive()[0]!.id },
    });
    fireEvent.press(screen.getByRole('button', { name: /Voir ma progression/ }));
    expect(router.push).toHaveBeenCalledWith('/history');

    // La cloche ouvre la feuille « Rappels » : l'entraînement avec son heure, et le bouton
    // de la ligne ouvre la session.
    fireEvent.press(screen.getByLabelText('Rappels'));
    fireEvent.press(screen.getByLabelText('Pitch investisseurs — 12 s, 07:00'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/practice/[exerciseId]',
      params: { exerciseId: expect.any(String) },
    });
  });
});
