import React from 'react';

import { repos } from '@/db';
import { router } from '@/test/mocks/expo-router';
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
  it('quatre pages au discours de la page d’attente, puis l’acceptation enregistre le niveau', async () => {
    const r = renderWithProviders(<OnboardingScreen />);
    // Le même discours que la page d'attente, page par page.
    expect(screen.getByText('Prépare les conversations que tu vas réellement avoir.')).toBeTruthy();
    expect(screen.getByText('Tu sais souvent ce que tu veux dire.')).toBeTruthy();
    expect(screen.getByText('Dis simplement à Praktis ce que tu dois préparer.')).toBeTruthy();
    expect(screen.getByText('Passer')).toBeTruthy();
    // La promesse parle de la langue choisie, pas de l'anglais d'office.
    repos.settings.update({ targetLanguage: 'es' });
    await flushLive();
    expect(screen.getByText(/ce que tu veux vraiment dire en espagnol/)).toBeTruthy();
    repos.settings.update({ targetLanguage: 'en' });
    await flushLive();

    fireEvent.press(screen.getByText('Continuer'));
    fireEvent.press(screen.getByText('Continuer'));
    fireEvent.press(screen.getByText('Continuer'));
    // Dernière page : plus de « Passer » ; le consentement IA nomme OpenAI, et le bouton dit
    // qu'on accepte.
    expect(screen.queryByText('Passer')).toBeNull();
    expect(screen.getByLabelText('Débutant · A1 – A2')).toBeChecked();
    expect(screen.getByTestId('onboarding-consent')).toBeTruthy();
    expect(screen.getByText(/envoie à OpenAI/)).toBeTruthy();
    fireEvent.press(screen.getByTestId('onboarding-privacy'));
    expect(router.push).toHaveBeenCalledWith('/privacy');

    fireEvent.press(screen.getByLabelText('Avancé · B2'));
    expect(screen.getByText('J’accepte et je commence')).toBeTruthy();
    fireEvent.press(screen.getByTestId('onboarding-start'));
    await flushLive();
    expect(repos.settings.get()).toMatchObject({ onboardingDone: true, libraryLevel: 'B2' });
    r.unmount();
  });

  it('« Passer » mène au consentement, sans le sauter ni toucher au niveau', async () => {
    const r = renderWithProviders(<OnboardingScreen />);
    fireEvent.press(screen.getByText('Passer'));
    await flushLive();
    // Rien n'est enregistré tant que la personne n'a pas accepté.
    expect(repos.settings.get().onboardingDone).toBe(false);
    expect(screen.queryByText('Passer')).toBeNull();
    fireEvent.press(screen.getByText('J’accepte et je commence'));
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
