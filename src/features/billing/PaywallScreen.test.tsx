import React from 'react';

import { useBilling } from '@/billing';
import { __resetBilling, ENTITLEMENT_PRO } from '@/billing/purchases';
import { repos } from '@/db';
import { __setEnv } from '@/lib/env';
import { testDb } from '@/test/mocks/db';
import { router } from '@/test/mocks/expo-router';
import Purchases, { __state, PURCHASES_ERROR_CODE } from '@/test/mocks/react-native-purchases';
import { act, fireEvent, renderWithProviders, screen, waitFor } from '@/test/render';

import { PaywallScreen } from './PaywallScreen';

const monthly = {
  identifier: '$rc_monthly',
  packageType: 'MONTHLY',
  product: { priceString: '4,99 €', price: 4.99, currencyCode: 'EUR', subscriptionPeriod: 'P1M' },
};
const yearly = {
  identifier: '$rc_annual',
  packageType: 'ANNUAL',
  product: { priceString: '29,99 €', price: 29.99, currencyCode: 'EUR', subscriptionPeriod: 'P1Y' },
};

beforeAll(() => repos.settings.ensure());
afterAll(() => testDb.close());
beforeEach(() => {
  jest.clearAllMocks();
  __resetBilling();
  __setEnv({ EXPO_PUBLIC_REVENUECAT_IOS_KEY: 'appl_test' });
  __state.packages = [monthly, yearly];
  __state.info = { entitlements: { active: {} }, managementURL: null };
});
afterEach(() => __setEnv(null));

describe('Paywall Praktis Pro', () => {
  it('sans module natif ni clé : explique que les achats sont indisponibles', () => {
    __setEnv({ EXPO_PUBLIC_REVENUECAT_IOS_KEY: '' });
    renderWithProviders(<PaywallScreen />);
    expect(screen.getByText('Achats indisponibles dans cette version')).toBeTruthy();
    expect(screen.queryByTestId('paywall-buy')).toBeNull();
  });

  it('liste les forfaits (annuel d’abord, sélectionné) et achète', async () => {
    useBilling.getState().set({ available: true, loaded: true });
    renderWithProviders(<PaywallScreen />);
    await waitFor(() => expect(screen.getByTestId('paywall-package-yearly')).toBeTruthy());
    expect(screen.getByText('29,99 € / an · ≈ 2,50 € / mois')).toBeTruthy();
    expect(screen.getByText('Meilleur prix')).toBeTruthy();
    expect(screen.getByTestId('paywall-package-yearly').props.accessibilityState.selected).toBe(
      true,
    );

    fireEvent.press(screen.getByTestId('paywall-package-monthly'));
    expect(screen.getByTestId('paywall-package-monthly').props.accessibilityState.selected).toBe(
      true,
    );

    Purchases.purchasePackage.mockImplementationOnce(async () => ({
      productIdentifier: 'praktis_pro_monthly',
      customerInfo: {
        entitlements: { active: { [ENTITLEMENT_PRO]: { expirationDate: '2026-10-18T00:00:00Z' } } },
        managementURL: 'https://apps.apple.com/account/subscriptions',
      },
    }));
    await act(async () => {
      fireEvent.press(screen.getByTestId('paywall-buy'));
    });
    expect(Purchases.purchasePackage).toHaveBeenCalledWith(monthly);
    expect(useBilling.getState().pro).toBe(true);
    expect(router.back).toHaveBeenCalled();
    await waitFor(() => expect(screen.getByText('Bienvenue dans Praktis Pro')).toBeTruthy());
  });

  it('achat annulé : rien ne change ; erreur : message', async () => {
    useBilling.getState().set({ available: true, loaded: true });
    renderWithProviders(<PaywallScreen />);
    await waitFor(() => expect(screen.getByTestId('paywall-buy')).toBeTruthy());
    Purchases.purchasePackage.mockImplementationOnce(async () => {
      throw { code: PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR };
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('paywall-buy'));
    });
    expect(useBilling.getState().pro).toBe(false);
    expect(router.back).not.toHaveBeenCalled();
    expect(screen.queryByText(/n’a pas abouti/)).toBeNull();

    Purchases.purchasePackage.mockImplementationOnce(async () => {
      throw new Error('store down');
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('paywall-buy'));
    });
    expect(screen.getByText('L’achat n’a pas abouti. Aucun montant n’a été prélevé.')).toBeTruthy();
  });

  it('déjà Pro : pas de bouton d’achat', async () => {
    useBilling.getState().set({ available: true, loaded: true, pro: true });
    renderWithProviders(<PaywallScreen />);
    await act(async () => {});
    expect(screen.getByText('Tu es déjà Pro')).toBeTruthy();
    expect(screen.queryByTestId('paywall-buy')).toBeNull();
  });
});
