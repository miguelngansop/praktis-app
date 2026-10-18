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
    // Le voisin paraît aujourd'hui : la pastille « Nouveau » (14 jours) ne dépend pas de la date du test.
    const today = new Date().toISOString().slice(0, 10);
    __setLibraryClient(
      createMockLibraryClient({
        ...MOCK_LIBRARY,
        items: MOCK_LIBRARY.items.map((it) =>
          it.id === 'en-meet-neighbor' ? { ...it, publishedAt: today } : it,
        ),
      }),
    );
    renderWithProviders(<LibraryScreen />);
    expect(screen.getByTestId('library-loading')).toBeTruthy();
    // Niveau par défaut : Débutant (A1 – A2).
    await waitFor(() => expect(screen.getByText('Se présenter à un voisin')).toBeTruthy());
    expect(screen.queryByText('Refuser poliment une invitation')).toBeNull();
    expect(screen.getByText(/Rencontrer · 16 s · A1/)).toBeTruthy();
    expect(screen.getByText('Nouveau')).toBeTruthy();

    // Le niveau se change dans la feuille « Filtres ».
    fireEvent.press(screen.getByLabelText('Filtres'));
    fireEvent.press(screen.getByLabelText('Intermédiaire · B1'));
    await waitFor(() => expect(screen.getByText('Voir 1 situation')).toBeTruthy());
    fireEvent.press(screen.getByText('Voir 1 situation'));
    expect(screen.getByText('Refuser poliment une invitation')).toBeTruthy();
    expect(repos.settings.get().libraryLevel).toBe('B1');
    expect(screen.getByText('1 situation')).toBeTruthy();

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

  it('un texte déjà ajouté : « Lancer ma session » (fiche si archivé) et coche dans la liste', async () => {
    __setParams({ itemId: 'en-out-decline' });
    const ex = repos.exercises.getByLibraryItem('en-out-decline')!;
    const r = renderWithProviders(<LibraryItemScreen />);
    // Actif : droit en session, comme depuis l'accueil.
    fireEvent.press(screen.getByText('Lancer ma session'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/practice/[exerciseId]',
      params: { exerciseId: ex.id },
    });
    r.unmount();

    // Archivé : la fiche, d'où on le restaure.
    repos.exercises.archive(ex.id);
    await flushLive();
    const r1 = renderWithProviders(<LibraryItemScreen />);
    fireEvent.press(screen.getByText('Ouvrir mon entraînement'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/exercise/[exerciseId]',
      params: { exerciseId: ex.id },
    });
    r1.unmount();
    repos.exercises.restore(ex.id);
    await flushLive();

    repos.settings.update({ libraryLevel: 'B1' });
    await flushLive();
    const r2 = renderWithProviders(<LibraryScreen />);
    await waitFor(() => expect(screen.getByText(/· Ajouté$/)).toBeTruthy());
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

  it('recherche locale sans accents, thème, état vide et remise à zéro', async () => {
    repos.library.replaceAll('en', 3, [
      ...MOCK_LIBRARY.items,
      {
        ...MOCK_LIBRARY.items[0]!,
        id: 'en-out-coffee',
        theme: 'out',
        title: 'Commander au café',
        situation: 'Tu choisis une boisson au comptoir.',
      },
    ]);
    repos.settings.update({ libraryLevel: 'A1' });
    await flushLive();
    renderWithProviders(<LibraryScreen />);
    await waitFor(() => expect(screen.getByText('Commander au café')).toBeTruthy());

    fireEvent.changeText(screen.getByLabelText('Rechercher une situation'), 'CAFE');
    expect(screen.getByText('Commander au café')).toBeTruthy();
    expect(screen.queryByText('Se présenter à un voisin')).toBeNull();
    fireEvent.changeText(screen.getByLabelText('Rechercher une situation'), 'boisson comptoir');
    expect(screen.getByText('Commander au café')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Filtres'));
    fireEvent.press(screen.getByLabelText('Thème : Rencontrer'));
    // Le compte du bouton ignore la recherche : 1 texte « Rencontrer » à ce niveau.
    fireEvent.press(screen.getByText('Voir 1 situation'));
    expect(screen.getByText('Pas encore les bons mots ?')).toBeTruthy();
    fireEvent.press(screen.getByText('Effacer les filtres'));
    expect(screen.getByText('Se présenter à un voisin')).toBeTruthy();
    expect(screen.getByText('Commander au café')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Filtres'));
    fireEvent.press(screen.getByLabelText('Thème : Sortir & manger'));
    // Un thème absent du niveau est grisé ; le statut se cumule au thème.
    expect(screen.getByLabelText('Thème : Se déplacer')).toBeDisabled();
    fireEvent.press(screen.getByText('Déjà ajoutées'));
    // Le bouton de la feuille et la ligne de résumé disent la même chose.
    expect(screen.getAllByText('Aucune situation')).toHaveLength(2);
    fireEvent.press(screen.getByText('Toutes'));
    fireEvent.press(screen.getByLabelText('Avancé · B2'));
    await waitFor(() => expect(screen.getByText('Voir 1 situation')).toBeTruthy());
    fireEvent.press(screen.getByText('Voir 1 situation'));
    expect(screen.getByText('Exprimer un désaccord en réunion')).toBeTruthy();
    expect(repos.settings.get().libraryLevel).toBe('B2');
  });

  it('débutant : traduction visible, repliable, et mention adaptée à la voix personnalisée', async () => {
    repos.settings.update({ voice: 'custom' });
    await flushLive();
    __setParams({ itemId: 'en-meet-neighbor' });
    const r = renderWithProviders(<LibraryItemScreen />);
    expect(screen.getByTestId('library-translation')).toBeTruthy();
    expect(screen.queryByText('Écoute et pratique sans crédit')).toBeNull();
    expect(screen.getByText('La voix personnalisée peut utiliser des crédits.')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Masquer la traduction'));
    expect(screen.queryByTestId('library-translation')).toBeNull();
    fireEvent.press(screen.getByLabelText('Voir la traduction'));
    expect(screen.getByTestId('library-translation')).toBeTruthy();
    r.unmount();
    repos.settings.update({ voice: 'female' });
    await flushLive();
  });

  it('affiche la dernière pratique et le ressenti d’un texte déjà ajouté', async () => {
    const ex = repos.exercises.getByLibraryItem('en-out-decline')!;
    const session = repos.sessions.start(ex.id);
    repos.sessions.complete(session.id, 4);
    await flushLive();
    __setParams({ itemId: 'en-out-decline' });
    renderWithProviders(<LibraryItemScreen />);
    expect(screen.getByText('Dans tes entraînements')).toBeTruthy();
    expect(screen.getByText(/Dernière pratique · .* ·/)).toBeTruthy();
    fireEvent.press(screen.getByText('Lancer ma session'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/practice/[exerciseId]',
      params: { exerciseId: ex.id },
    });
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
