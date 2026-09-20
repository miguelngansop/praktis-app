import React from 'react';

import { repos } from '@/db';
import { testDb } from '@/test/mocks/db';
import { fireEvent, flushLive, renderWithProviders, screen } from '@/test/render';

import { SettingsScreen } from '../settings/SettingsScreen';
import { OnboardingScreen } from './OnboardingScreen';

beforeAll(() => repos.settings.ensure());
afterAll(() => testDb.close());
beforeEach(async () => {
  repos.settings.update({ onboardingDone: false, libraryLevel: 'A2' });
  await flushLive();
});

describe('Bienvenue', () => {
  it('quatre pages au discours de la page d’attente, puis « Commencer » enregistre le niveau', async () => {
    const r = renderWithProviders(<OnboardingScreen />);
    // Le même discours que la page d'attente, page par page.
    expect(
      screen.getByText('Ne pratique plus un anglais que tu n’utiliseras jamais.'),
    ).toBeTruthy();
    expect(screen.getByText('Tu sais souvent ce que tu veux dire.')).toBeTruthy();
    expect(screen.getByText('Dis simplement à Praktis ce que tu dois préparer.')).toBeTruthy();
    expect(screen.getByText('Passer')).toBeTruthy();

    fireEvent.press(screen.getByText('Continuer'));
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

describe('Réglages → Revoir la présentation', () => {
  it('remet le parcours à zéro', async () => {
    repos.settings.update({ onboardingDone: true });
    await flushLive();
    const r = renderWithProviders(<SettingsScreen />);
    fireEvent.press(screen.getByText('Revoir la présentation'));
    await flushLive();
    expect(repos.settings.get().onboardingDone).toBe(false);
    r.unmount();
  });
});
