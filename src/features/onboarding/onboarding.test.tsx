import React from 'react';

import { repos } from '@/db';
import { testDb } from '@/test/mocks/db';
import { fireEvent, flushLive, renderWithProviders, screen } from '@/test/render';

import { OnboardingScreen } from './OnboardingScreen';

beforeAll(() => repos.settings.ensure());
afterAll(() => testDb.close());
beforeEach(async () => {
  repos.settings.update({ onboardingDone: false, libraryLevel: 'A2' });
  await flushLive();
});

describe('Bienvenue', () => {
  it('trois pages, puis « Commencer » enregistre le niveau et termine le parcours', async () => {
    const r = renderWithProviders(<OnboardingScreen />);
    expect(
      screen.getByText('Parle avec assurance, dans les situations qui comptent.'),
    ).toBeTruthy();
    expect(screen.getByText('Passer')).toBeTruthy();

    fireEvent.press(screen.getByText('Continuer'));
    fireEvent.press(screen.getByText('Continuer'));
    // Dernière page : plus de « Passer », le bouton devient « Commencer ».
    expect(screen.queryByText('Passer')).toBeNull();
    expect(screen.getByLabelText('Débutant · A1 – A2')).toBeChecked();

    fireEvent.press(screen.getByLabelText('Avancé · B2'));
    fireEvent.press(screen.getByText('Commencer'));
    await flushLive();
    expect(repos.settings.get()).toMatchObject({ onboardingDone: true, libraryLevel: 'B2' });
    r.unmount();
  });

  it('« Passer » termine le parcours sans toucher au niveau', async () => {
    const r = renderWithProviders(<OnboardingScreen />);
    fireEvent.press(screen.getByText('Passer'));
    await flushLive();
    expect(repos.settings.get()).toMatchObject({ onboardingDone: true, libraryLevel: 'A2' });
    r.unmount();
  });
});
