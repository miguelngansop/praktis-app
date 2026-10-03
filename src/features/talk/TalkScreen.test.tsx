import React from 'react';
import { AppState } from 'react-native';

import { __setTalkClient, AiError } from '@/ai';
import { repos } from '@/db';
import { testDb } from '@/test/mocks/db';
import { __setParams } from '@/test/mocks/expo-router';
import { act, renderWithProviders, screen, waitFor } from '@/test/render';

import { TalkScreen } from './TalkScreen';

let exerciseId = '';

beforeAll(() => {
  repos.settings.ensure();
  const ex = repos.exercises.create({
    title: 'Entretien — questions classiques',
    kicker: 'Entretien · EN',
    kind: 'interview',
    language: 'en',
    accent: 'en-GB',
    voice: 'male',
    contextRaw: 'Un entretien pour un poste de designer',
    repsPerSession: 3,
    remindersPerDay: 1,
    keepRecordings: false,
    versions: [{ text: 'Tell me about yourself.', origin: 'ai_initial', estimatedSeconds: 4 }],
    reminderTimes: ['09:00'],
  });
  exerciseId = ex.id;
  __setParams({ exerciseId });
});
afterAll(() => {
  __setTalkClient(null);
  testDb.close();
});

describe('Conversation en direct', () => {
  it('se connecte, puis affiche l’erreur du proxy sans planter', async () => {
    const mint = jest.fn(async () => {
      throw new AiError('quota');
    });
    __setTalkClient({ mint });
    renderWithProviders(<TalkScreen />);
    expect(screen.getByText('Connexion au partenaire…')).toBeTruthy();
    expect(screen.getByText('Entretien — questions classiques')).toBeTruthy();
    await waitFor(() => expect(screen.getByText(/crédits IA du jour sont épuisés/)).toBeTruthy());
    expect(mint).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'interview',
        targetLanguage: 'en',
        accent: 'en-GB',
        voice: 'male',
        modelText: 'Tell me about yourself.',
      }),
    );
    expect(screen.getByText('Retour à la session')).toBeTruthy();
  });

  it('app en arrière-plan pendant la connexion : on raccroche', async () => {
    __setTalkClient({ mint: () => new Promise(() => {}) });
    const listen = AppState.addEventListener as jest.Mock;
    listen.mockClear();
    renderWithProviders(<TalkScreen />);
    expect(screen.getByText('Connexion au partenaire…')).toBeTruthy();
    // D'autres composants écoutent aussi AppState : on prévient tous les abonnés.
    const handlers = listen.mock.calls
      .filter(([type]) => type === 'change')
      .map(([, fn]) => fn as (s: string) => void);
    act(() => handlers.forEach((fn) => fn('background')));
    expect(screen.getByText('Conversation terminée')).toBeTruthy();
    expect(screen.getByTestId('talk-back')).toBeTruthy();
  });

  it('entraînement introuvable : pas de « Connexion… » sans fin', () => {
    const mint = jest.fn(() => new Promise<never>(() => {}));
    __setTalkClient({ mint });
    __setParams({ exerciseId: 'disparu' });
    try {
      renderWithProviders(<TalkScreen />);
      expect(screen.getByText('Entraînement introuvable')).toBeTruthy();
      expect(screen.queryByText('Connexion au partenaire…')).toBeNull();
      expect(screen.getByTestId('talk-back')).toBeTruthy();
      expect(mint).not.toHaveBeenCalled();
    } finally {
      __setParams({ exerciseId });
    }
  });
});
