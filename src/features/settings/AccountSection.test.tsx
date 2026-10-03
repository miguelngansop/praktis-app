import React from 'react';
import { Alert } from 'react-native';

import { useCredits } from '@/ai';
import { SessionProvider } from '@/auth';
import { useBilling } from '@/billing';
import { __setEnv } from '@/lib/env';
import { router } from '@/test/mocks/expo-router';
import { act, fireEvent, renderWithProviders, screen, waitFor } from '@/test/render';

import { AccountActions, AccountSection } from './AccountSection';

beforeEach(() => {
  jest.clearAllMocks();
  useCredits.setState({ credits: null });
  __setEnv({ EXPO_PUBLIC_REVENUECAT_IOS_KEY: 'appl_test' });
  useBilling
    .getState()
    .set({ available: true, loaded: true, pro: false, expiresAt: null, managementUrl: null });
});
afterAll(() => __setEnv(null));

const signedIn = { configured: true, signedIn: true, userId: 'u', email: 'sarah@exemple.com' };

describe('Réglages → Compte', () => {
  it('sans Clerk configuré : ni compte ni actions', () => {
    renderWithProviders(
      <SessionProvider value={{ configured: false }}>
        <AccountSection deviceId="d" />
        <AccountActions />
      </SessionProvider>,
    );
    expect(screen.queryByText('Compte')).toBeNull();
    expect(screen.queryByText('Se déconnecter')).toBeNull();
  });

  it('identité (initiale, e-mail, plan) et invitation Pro', () => {
    renderWithProviders(
      <SessionProvider value={signedIn}>
        <AccountSection deviceId="d" />
      </SessionProvider>,
    );
    expect(screen.getByText('S')).toBeTruthy();
    expect(screen.getByText('sarah@exemple.com')).toBeTruthy();
    // Solde encore inconnu : le plan seul, aucun quota inventé.
    expect(screen.getByText('Plan gratuit')).toBeTruthy();
    // Le quota affiché est celui que renvoie le proxy.
    act(() =>
      useCredits
        .getState()
        .set({ remaining: 52, total: 60, resetAt: null, plan: 'free', updatedAt: 0 }),
    );
    expect(screen.getByText('Plan gratuit · 60 crédits IA par jour')).toBeTruthy();
    fireEvent.press(screen.getByTestId('pro-discover'));
    expect(router.push).toHaveBeenCalledWith('/paywall');
  });

  it('abonné : état actif, date et gestion', () => {
    useBilling.getState().set({
      pro: true,
      expiresAt: '2026-12-01T12:00:00Z',
      managementUrl: 'https://apps.apple.com/account/subscriptions',
    });
    renderWithProviders(
      <SessionProvider value={signedIn}>
        <AccountSection deviceId="d" />
      </SessionProvider>,
    );
    expect(screen.getAllByText('Praktis Pro · actif').length).toBeGreaterThan(0);
    expect(screen.getByText(/1 décembre 2026/)).toBeTruthy();
    expect(screen.getByText('Gérer l’abonnement')).toBeTruthy();
    expect(screen.queryByTestId('pro-discover')).toBeNull();
  });
});

describe('Réglages → actions du compte', () => {
  it('se déconnecter demande confirmation puis appelle signOut', async () => {
    const signOut = jest.fn(async () => {});
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
      buttons?.find((b) => b.style === 'destructive')?.onPress?.();
    });
    renderWithProviders(
      <SessionProvider value={{ ...signedIn, signOut }}>
        <AccountActions />
      </SessionProvider>,
    );
    await act(async () => {
      fireEvent.press(screen.getByTestId('sign-out'));
    });
    expect(alert).toHaveBeenCalledWith('Se déconnecter ?', expect.any(String), expect.any(Array));
    expect(signOut).toHaveBeenCalled();
    alert.mockRestore();
  });

  it('supprimer le compte : confirmation, appel, toast ; échec → message', async () => {
    const deleteAccount = jest
      .fn<Promise<void>, []>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(undefined);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
      buttons?.find((b) => b.style === 'destructive')?.onPress?.();
    });
    renderWithProviders(
      <SessionProvider value={{ ...signedIn, deleteAccount }}>
        <AccountActions />
      </SessionProvider>,
    );
    await act(async () => {
      fireEvent.press(screen.getByTestId('delete-account'));
    });
    expect(alert).toHaveBeenCalledWith(
      'Supprimer ton compte ?',
      expect.stringMatching(/restent sur ce téléphone/),
      expect.any(Array),
    );
    await waitFor(() => expect(screen.getByText(/suppression a échoué/)).toBeTruthy());

    await act(async () => {
      fireEvent.press(screen.getByTestId('delete-account'));
    });
    expect(deleteAccount).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(screen.getByText('Compte supprimé')).toBeTruthy());
    alert.mockRestore();
  });
});
