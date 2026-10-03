import { useAudioRecorder as useAudioRecorderMock } from 'expo-audio';
import { router } from 'expo-router';
import React from 'react';

import { repos } from '@/db';
import { testDb } from '@/test/mocks/db';
import { __setParams } from '@/test/mocks/expo-router';
import {
  act,
  fireEvent,
  flushLive,
  renderWithProviders,
  screen,
  waitFor,
  within,
} from '@/test/render';

import { PracticeScreen } from './PracticeScreen';

let exerciseId = '';
/** L'enregistreur du mock (le même objet à chaque appel), pour simuler un micro occupé. */
const useAudioRecorder = useAudioRecorderMock as unknown as () => {
  prepareToRecordAsync: jest.Mock;
};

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
    versions: [
      {
        text: 'Hello, I am Miguel and this is Praktis.',
        origin: 'ai_initial',
        estimatedSeconds: 5,
      },
    ],
    reminderTimes: ['18:30'],
  });
  exerciseId = ex.id;
  __setParams({ exerciseId });
});
afterAll(() => testDb.close());
beforeEach(() => jest.clearAllMocks());

describe('Session de pratique', () => {
  it('enregistre, s’écoute, termine, note le ressenti, persiste et ouvre le détail', async () => {
    renderWithProviders(<PracticeScreen />);
    await flushLive();
    expect(screen.getByText('Session 1')).toBeTruthy();
    expect(screen.getByText('À toi de jouer')).toBeTruthy();
    expect(screen.queryByText('Reprendre')).toBeNull();

    fireEvent.press(screen.getByLabelText('Masquer'));
    expect(screen.queryByLabelText('Hello, I am Miguel and this is Praktis.')).toBeNull();
    expect(screen.getByText('Fais-toi confiance.')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Afficher'));
    expect(screen.getByLabelText('Hello, I am Miguel and this is Praktis.')).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByLabelText('Commencer à enregistrer'));
    });
    await waitFor(() => expect(screen.getByLabelText("Arrêter l'enregistrement")).toBeTruthy());
    expect(screen.getByText('Enregistrement en cours')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Arrêter l'enregistrement"));
    });

    // Rien ne s'ouvre tout seul : on peut s'écouter, puis terminer ou reprendre.
    await waitFor(() => expect(screen.getByText('C’est enregistré')).toBeTruthy());
    expect(screen.queryByText('Comment ça s’est passé ?')).toBeNull();
    expect(screen.getByText('Réécouter')).toBeTruthy();
    expect(screen.getByText('Reprendre')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Terminer'));
    expect(screen.getByText('Comment ça s’est passé ?')).toBeTruthy();
    // Fermer le ressenti ne perd rien : on peut encore terminer. (Le fond et la croix ferment tous deux.)
    fireEvent.press(
      within(screen.getByTestId('practice-feeling')).getAllByRole('button', { name: 'Fermer' })[0]!,
    );
    expect(screen.getByText('Reprendre')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Terminer'));
    fireEvent.press(screen.getByLabelText('Fluide'));
    await act(async () => {
      fireEvent.press(screen.getByText('Enregistrer la session'));
    });

    const stats = repos.sessions.statsByExercise(exerciseId);
    expect(stats.sessionCount).toBe(1);
    expect(stats.totalReps).toBe(1);
    expect(stats.feelings).toEqual([4]);
    expect(repos.sessions.listByExercise(exerciseId)[0]?.takes.map((t) => t.audioPath)).toEqual([
      `recordings/${repos.sessions.listByExercise(exerciseId)[0]!.id}/1.m4a`,
    ]);
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/exercise/[exerciseId]',
      params: { exerciseId },
    });
  });

  it('Reprendre jette l’enregistrement et relance le micro', async () => {
    renderWithProviders(<PracticeScreen />);
    await flushLive();
    expect(screen.getByText('Session 2')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Commencer à enregistrer'));
    });
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Arrêter l'enregistrement"));
    });
    await waitFor(() => expect(screen.getByText('Reprendre')).toBeTruthy());
    // `start` renvoie la session ouverte (non notée) sans en créer une autre.
    const open = repos.sessions.start(exerciseId);
    expect(open.takes).toHaveLength(1);

    await act(async () => {
      fireEvent.press(screen.getByText('Reprendre'));
    });
    // L'enregistrement est retiré de la base, le micro est reparti.
    expect(repos.sessions.get(open.id)!.takes).toHaveLength(0);
    expect(repos.sessions.get(open.id)!.completedReps).toBe(0);
    await waitFor(() => expect(screen.getByLabelText("Arrêter l'enregistrement")).toBeTruthy());
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Arrêter l'enregistrement"));
    });
    await waitFor(() => expect(screen.getByText('Reprendre')).toBeTruthy());
    expect(repos.sessions.get(open.id)!.takes).toHaveLength(1);
    expect(repos.sessions.get(open.id)!.takes[0]!.audioPath).toBe(`recordings/${open.id}/1.m4a`);

    fireEvent.press(screen.getByLabelText('Terminer'));
    fireEvent.press(screen.getByLabelText('Hésitant'));
    await act(async () => {
      fireEvent.press(screen.getByText('Enregistrer la session'));
    });
    expect(repos.sessions.statsByExercise(exerciseId).feelings).toEqual([4, 2]);
  });

  it('micro pris par un appel : un toast, et rien ne bascule en prise', async () => {
    useAudioRecorder().prepareToRecordAsync.mockRejectedValueOnce(new Error('session busy'));
    renderWithProviders(<PracticeScreen />);
    await flushLive();
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Commencer à enregistrer'));
    });
    expect(screen.getByText(/Le micro est déjà pris/)).toBeTruthy();
    expect(screen.getByLabelText('Commencer à enregistrer')).toBeTruthy();
    expect(screen.queryByText('Enregistrement en cours')).toBeNull();
  });

  it('double appui sur stop puis sur « Enregistrer » : une prise, une session, une navigation', async () => {
    renderWithProviders(<PracticeScreen />);
    await flushLive();
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Commencer à enregistrer'));
    });
    await waitFor(() => expect(screen.getByLabelText("Arrêter l'enregistrement")).toBeTruthy());
    const stop = screen.getByLabelText("Arrêter l'enregistrement");
    await act(async () => {
      fireEvent.press(stop);
      fireEvent.press(stop);
    });
    await waitFor(() => expect(screen.getByText('C’est enregistré')).toBeTruthy());
    // L'orbe annonce la prise faite, pas « Bien joué ! » : rien n'est encore gardé.
    expect(screen.getByTestId('practice-record').props.accessibilityLabel).toBe('C’est enregistré');
    expect(screen.queryByText(/interrompu/)).toBeNull();
    const open = repos.sessions.start(exerciseId);
    expect(open.takes).toHaveLength(1);

    fireEvent.press(screen.getByLabelText('Terminer'));
    fireEvent.press(screen.getByLabelText('Correct'));
    const save = screen.getByTestId('practice-save');
    await act(async () => {
      fireEvent.press(save);
      fireEvent.press(save);
    });
    expect(repos.sessions.statsByExercise(exerciseId).feelings).toEqual([4, 2, 3]);
    expect(router.replace).toHaveBeenCalledTimes(1);
  });

  it('Fermer revient à l’écran d’origine (détail, bibliothèque) au lieu de vider la pile', async () => {
    renderWithProviders(<PracticeScreen />);
    await flushLive();
    (router.canGoBack as jest.Mock).mockReturnValueOnce(true);
    fireEvent.press(screen.getAllByLabelText('Fermer')[0]!);
    expect(router.back).toHaveBeenCalled();
    expect(router.dismissAll).not.toHaveBeenCalled();
  });

  it('entraînement introuvable : on le dit, avec un retour', async () => {
    __setParams({ exerciseId: 'disparu' });
    try {
      renderWithProviders(<PracticeScreen />);
      await flushLive();
      expect(screen.getByText('Entraînement introuvable')).toBeTruthy();
      expect(screen.queryByText('Aucune session terminée pour l’instant.')).toBeNull();
      fireEvent.press(screen.getByText('Retour'));
      // Rien derrière (lien profond) : retour à l'accueil plutôt qu'un écran vide.
      expect(router.replace).toHaveBeenCalledWith('/');
    } finally {
      __setParams({ exerciseId });
    }
  });

  it('archiver stoppe les rappels', async () => {
    renderWithProviders(<PracticeScreen />);
    await flushLive();
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Options de la session'));
    });
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Je le répète bien — archiver'));
    });
    expect(repos.exercises.get(exerciseId)?.status).toBe('archived');
    expect(repos.reminders.listActive()).toHaveLength(0);
    expect(router.dismissAll).toHaveBeenCalled();
  });
});
