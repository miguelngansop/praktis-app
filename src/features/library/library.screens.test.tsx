import { router } from 'expo-router';
import React from 'react';

import { __setLibraryClient, AiError, createMockLibraryClient, MOCK_LIBRARY } from '@/ai';
import { repos } from '@/db';
import { testDb } from '@/test/mocks/db';
import { __setParams } from '@/test/mocks/expo-router';
import { useCreateFlow } from '@/store/createFlow';
import { act, fireEvent, flushLive, renderWithProviders, screen, waitFor } from '@/test/render';

import { ScheduleScreen } from '../create/ScheduleScreen';
import { HomeScreen } from '../home/HomeScreen';
import { LibraryItemScreen } from './LibraryItemScreen';
import { LibraryScreen } from './LibraryScreen';
import { emphasizedWords } from '../model/WordText';

beforeAll(() => repos.settings.ensure());
afterAll(() => testDb.close());
beforeEach(() => {
  jest.clearAllMocks();
  __setLibraryClient(createMockLibraryClient());
});

describe('Bibliothèque', () => {
  it('charge le catalogue, filtre par niveau, ouvre une situation', async () => {
    renderWithProviders(<LibraryScreen />);
    expect(screen.getByTestId('library-loading')).toBeTruthy();
    // Niveau par défaut : Débutant (A1 – A2).
    await waitFor(() => expect(screen.getByText('Se présenter à un voisin')).toBeTruthy());
    expect(screen.queryByText('Refuser poliment une invitation')).toBeNull();
    expect(screen.getByText('Rencontrer')).toBeTruthy();
    expect(screen.getByText('Nouveau')).toBeTruthy();

    fireEvent.press(screen.getByText('Intermédiaire'));
    await waitFor(() => expect(screen.getByText('Refuser poliment une invitation')).toBeTruthy());
    expect(repos.settings.get().libraryLevel).toBe('B1');
    expect(screen.getByText('Sortir & manger')).toBeTruthy();

    fireEvent.press(screen.getByLabelText(/Refuser poliment une invitation, 24 s · B1/));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/library/[itemId]',
      params: { itemId: 'en-out-decline' },
    });
  });

  it('sans cache et sans réseau : une carte d’erreur ; avec cache : l’ancien catalogue reste', async () => {
    repos.library.replaceAll('en', 0, []);
    __setLibraryClient({
      fetch: async () => {
        throw new AiError('network', 'hors ligne');
      },
    });
    const r = renderWithProviders(<LibraryScreen />);
    await waitFor(() => expect(screen.getByText('Réessayer')).toBeTruthy());
    r.unmount();

    repos.library.replaceAll('en', 1, MOCK_LIBRARY.items);
    repos.settings.update({ libraryLevel: 'B1' });
    await flushLive();
    const r2 = renderWithProviders(<LibraryScreen />);
    await waitFor(() => expect(screen.getByText('Refuser poliment une invitation')).toBeTruthy());
    expect(screen.queryByText('Réessayer')).toBeNull();
    r2.unmount();
  });

  it('fiche : expression clé, traduction repliée en B1, ajout → planning → entraînement', async () => {
    repos.library.replaceAll('en', 1, MOCK_LIBRARY.items);
    __setParams({ itemId: 'en-out-decline' });
    const r = renderWithProviders(<LibraryItemScreen />);
    expect(screen.getByText('Refuser poliment une invitation')).toBeTruthy();
    expect(screen.getByText('Écoute et pratique sans crédit')).toBeTruthy();
    expect(screen.queryByTestId('library-translation')).toBeNull();
    fireEvent.press(screen.getByLabelText('Voir la traduction'));
    expect(screen.getByTestId('library-translation')).toBeTruthy();

    fireEvent.press(screen.getByText('Ajouter à mes entraînements'));
    expect(router.push).toHaveBeenCalledWith('/create/schedule');
    const flow = useCreateFlow.getState();
    expect(flow.library?.id).toBe('en-out-decline');
    expect(flow.meta).toMatchObject({ kind: 'daily', kicker: 'Quotidien · EN' });
    expect(flow.perDay).toBe(1);
    r.unmount();

    const r2 = renderWithProviders(<ScheduleScreen />);
    expect(screen.getByLabelText('Bibliothèque')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByText('Enregistrer et planifier'));
    });
    await waitFor(() => expect(screen.getByText('Entraînement créé')).toBeTruthy());
    const ex = repos.exercises.getByLibraryItem('en-out-decline')!;
    expect(ex).toMatchObject({
      source: 'library',
      kind: 'daily',
      accent: 'en-US',
      language: 'en',
      title: 'Refuser poliment une invitation',
      remindersPerDay: 1,
    });
    expect(ex.currentVersion).toMatchObject({ origin: 'library', estimatedSeconds: 24 });
    expect(repos.reminders.listActive().map((x) => x.timeOfDay)).toEqual(['18:30']);
    fireEvent.press(screen.getByText('Plus tard, au prochain rappel'));
    expect(router.dismissAll).toHaveBeenCalled();
    expect(useCreateFlow.getState().library).toBeNull();
    r2.unmount();
  });

  it('un texte déjà ajouté : « Ouvrir mon entraînement » et coche dans la liste', async () => {
    __setParams({ itemId: 'en-out-decline' });
    const ex = repos.exercises.getByLibraryItem('en-out-decline')!;
    const r = renderWithProviders(<LibraryItemScreen />);
    fireEvent.press(screen.getByText('Ouvrir mon entraînement'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/exercise/[exerciseId]',
      params: { exerciseId: ex.id },
    });
    r.unmount();

    repos.settings.update({ libraryLevel: 'B1' });
    await flushLive();
    const r2 = renderWithProviders(<LibraryScreen />);
    await waitFor(() => expect(screen.getByText('Ajouté')).toBeTruthy());
    r2.unmount();
  });

  it('accueil : rangée « Situations du quotidien » et « Tout voir »', async () => {
    const r = renderWithProviders(<HomeScreen />);
    expect(screen.getByTestId('home-daily')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Tout voir'));
    expect(router.push).toHaveBeenCalledWith('/library');
    r.unmount();
  });

  it('retirer un texte du catalogue ne touche pas l’entraînement', () => {
    repos.library.replaceAll(
      'en',
      2,
      MOCK_LIBRARY.items.filter((i) => i.id !== 'en-out-decline'),
    );
    expect(repos.library.get('en-out-decline')).toBeNull();
    expect(repos.exercises.getByLibraryItem('en-out-decline')?.currentVersion?.text).toMatch(
      /I'd love to, but/,
    );
  });
});

describe('emphasizedWords', () => {
  it('couvre les mots de l’expression, même coupée en milieu de mot', () => {
    expect([...emphasizedWords("Oh, I'd love to, but I can't.", "I'd love to, but")]).toEqual([
      1, 2, 3, 4,
    ]);
    expect(emphasizedWords('Hello there', 'absent').size).toBe(0);
    expect(emphasizedWords('Hello there', null).size).toBe(0);
  });
});
