import React from 'react';

import { __setTalkClient, AiError } from '@/ai';
import { repos } from '@/db';
import { testDb } from '@/test/mocks/db';
import { __setParams } from '@/test/mocks/expo-router';
import { renderWithProviders, screen, waitFor } from '@/test/render';

import { TalkScreen } from './TalkScreen';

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
  __setParams({ exerciseId: ex.id });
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
});
