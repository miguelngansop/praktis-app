import React from 'react';

import { __setEnv } from '@/lib/env';
import { __signIn, __signUp, ClerkAPIResponseError } from '@/test/mocks/clerk-expo';
import { act, fireEvent, renderWithProviders, screen, waitFor } from '@/test/render';

import { SignInScreen } from './SignInScreen';

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  __signIn.status = 'needs_first_factor';
  __signUp.status = 'complete';
  __signUp.missingFields = [];
  __setEnv(null);
});
afterEach(() => jest.useRealTimers());

async function sendTo(email: string) {
  fireEvent.changeText(screen.getByTestId('sign-in-email'), email);
  await act(async () => {
    fireEvent.press(screen.getByTestId('sign-in-send'));
  });
}

/** Saisit le code ; la vérification part toute seule au 6ᵉ chiffre, la coche dure 650 ms. */
async function typeCode(code: string) {
  await act(async () => {
    fireEvent.changeText(screen.getByTestId('sign-in-code'), code);
  });
  await act(async () => {
    jest.advanceTimersByTime(700);
  });
}

describe('Connexion par code e-mail', () => {
  it('envoie un code, le vérifie au dernier chiffre et ouvre la session', async () => {
    renderWithProviders(<SignInScreen />);
    expect(screen.getByText('Praktis')).toBeTruthy();
    expect(screen.queryByText('Continuer avec Google')).toBeNull();

    await sendTo(' Sarah@Exemple.com ');
    expect(__signIn.create).toHaveBeenCalledWith({
      identifier: 'sarah@exemple.com',
      signUpIfMissing: true,
    });
    expect(__signIn.emailCode.sendCode).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByText('Regarde tes e-mails')).toBeTruthy());
    expect(screen.getByText('sarah@exemple.com')).toBeTruthy();

    // Cinq chiffres : rien ne part.
    fireEvent.changeText(screen.getByTestId('sign-in-code'), '12345');
    expect(__signIn.emailCode.verifyCode).not.toHaveBeenCalled();

    __signIn.emailCode.verifyCode.mockImplementationOnce(async () => {
      __signIn.status = 'complete';
      return { error: null };
    });
    await typeCode('12-34-56');
    expect(__signIn.emailCode.verifyCode).toHaveBeenCalledWith({ code: '123456' });
    expect(screen.getByText('C’est parti')).toBeTruthy();
    expect(__signIn.finalize).toHaveBeenCalled();
  });

  it('compte inexistant : transfère vers une inscription et la finalise', async () => {
    renderWithProviders(<SignInScreen />);
    await sendTo('new@exemple.com');
    __signIn.emailCode.verifyCode.mockImplementationOnce(async () => ({
      error: new ClerkAPIResponseError([{ code: 'sign_up_if_missing_transfer', message: '' }]),
    }));
    await typeCode('654321');
    expect(__signUp.create).toHaveBeenCalledWith({ transfer: true });
    expect(__signUp.finalize).toHaveBeenCalled();
    expect(__signIn.finalize).not.toHaveBeenCalled();
  });

  it('code refusé : message traduit, cases vidées', async () => {
    renderWithProviders(<SignInScreen />);
    await sendTo('a@b.co');
    __signIn.emailCode.verifyCode.mockImplementationOnce(async () => ({
      error: new ClerkAPIResponseError([{ code: 'form_code_incorrect', message: 'x' }]),
    }));
    await typeCode('000000');
    expect(screen.getByTestId('sign-in-error').props.children).toBe(
      'Code incorrect. Vérifie et réessaie.',
    );
    expect(screen.getByTestId('sign-in-code').props.value).toBe('');
  });

  it('inscription bloquée par un champ manquant : message dédié, pas de finalisation', async () => {
    renderWithProviders(<SignInScreen />);
    await sendTo('new@exemple.com');
    __signIn.emailCode.verifyCode.mockImplementationOnce(async () => ({
      error: new ClerkAPIResponseError([{ code: 'sign_up_if_missing_transfer', message: '' }]),
    }));
    __signUp.status = 'missing_requirements';
    __signUp.missingFields = ['password'];
    await typeCode('654321');
    expect(__signUp.finalize).not.toHaveBeenCalled();
    expect(screen.getByTestId('sign-in-error').props.children).toMatch(
      /momentanément indisponible/,
    );
  });

  it('renvoi du code : bloqué 30 s après un envoi, puis disponible', async () => {
    renderWithProviders(<SignInScreen />);
    await sendTo('a@b.co');
    expect(screen.getByText('Renvoyer le code dans 30 s')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByTestId('sign-in-resend'));
    });
    expect(__signIn.emailCode.sendCode).toHaveBeenCalledTimes(1);
    // Une seconde par tic : chaque tic programme le suivant après le rendu.
    for (let i = 0; i < 30; i++) {
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
    }
    expect(screen.getByText('Renvoyer le code')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByTestId('sign-in-resend'));
    });
    expect(__signIn.emailCode.sendCode).toHaveBeenCalledTimes(2);
  });

  it('e-mail invalide : indication après la tentative, pas d’envoi', async () => {
    renderWithProviders(<SignInScreen />);
    await sendTo('pas-un-email');
    expect(__signIn.create).not.toHaveBeenCalled();
    expect(screen.getByText('Cette adresse e-mail ne semble pas valide.')).toBeTruthy();
  });

  it('propose Apple et Google quand ils sont activés', () => {
    __setEnv({ EXPO_PUBLIC_CLERK_SSO: 'apple,google' });
    renderWithProviders(<SignInScreen />);
    expect(screen.getByText('Continuer avec Apple')).toBeTruthy();
    expect(screen.getByText('Continuer avec Google')).toBeTruthy();
  });
});
