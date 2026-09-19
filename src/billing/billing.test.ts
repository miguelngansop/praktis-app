import { __setEnv } from '@/lib/env';
import Purchases, { __state } from '@/test/mocks/react-native-purchases';

import { packagePeriod, priceLike } from './packages';
import {
  __resetBilling,
  ENTITLEMENT_PRO,
  readEntitlement,
  startBilling,
  stopBilling,
  useBilling,
} from './purchases';

beforeEach(() => {
  __setEnv({ EXPO_PUBLIC_REVENUECAT_IOS_KEY: 'appl_test' });
  __resetBilling();
  __state.configured = false;
  __state.appUserID = '$RCAnonymousID:abc';
  __state.info = { entitlements: { active: {} }, managementURL: null };
  jest.clearAllMocks();
});
afterAll(() => __setEnv(null));

const proInfo = {
  entitlements: { active: { [ENTITLEMENT_PRO]: { expirationDate: '2026-12-01T00:00:00Z' } } },
  managementURL: 'https://apps.apple.com/account/subscriptions',
};

describe('droit pro', () => {
  it('se lit dans les infos client', () => {
    expect(readEntitlement(proInfo as never)).toEqual({
      pro: true,
      expiresAt: '2026-12-01T00:00:00Z',
    });
    expect(readEntitlement({ entitlements: { active: {} } } as never)).toEqual({
      pro: false,
      expiresAt: null,
    });
  });

  it('période d’un forfait : type RevenueCat, sinon période ISO du produit', () => {
    expect(
      packagePeriod({ packageType: 'ANNUAL', product: { subscriptionPeriod: null } } as never),
    ).toBe('yearly');
    expect(
      packagePeriod({ packageType: 'MONTHLY', product: { subscriptionPeriod: null } } as never),
    ).toBe('monthly');
    expect(
      packagePeriod({ packageType: 'CUSTOM', product: { subscriptionPeriod: 'P1Y' } } as never),
    ).toBe('yearly');
    expect(
      packagePeriod({ packageType: 'CUSTOM', product: { subscriptionPeriod: 'P1W' } } as never),
    ).toBe('other');
  });
});

describe('cycle de vie', () => {
  it('configure RevenueCat avec l’identifiant Clerk, suit les mises à jour, se déconnecte', async () => {
    await startBilling('user_1');
    expect(Purchases.configure).toHaveBeenCalledWith({ apiKey: 'appl_test', appUserID: 'user_1' });
    expect(useBilling.getState()).toMatchObject({ available: true, loaded: true, pro: false });

    // Un autre compte sur le même téléphone : logIn, pas de reconfiguration.
    await startBilling('user_2');
    expect(Purchases.configure).toHaveBeenCalledTimes(1);
    expect(Purchases.logIn).toHaveBeenCalledWith('user_2');

    Purchases.__emit(proInfo);
    expect(useBilling.getState()).toMatchObject({
      pro: true,
      managementUrl: 'https://apps.apple.com/account/subscriptions',
    });

    await stopBilling();
    expect(Purchases.logOut).toHaveBeenCalled();
    expect(useBilling.getState()).toMatchObject({ pro: false, available: true, loaded: true });
  });

  it('sans clé : indisponible mais chargé, aucun appel natif', async () => {
    __setEnv({ EXPO_PUBLIC_REVENUECAT_IOS_KEY: '' });
    await startBilling('user_1');
    expect(Purchases.configure).not.toHaveBeenCalled();
    expect(useBilling.getState()).toMatchObject({ available: false, loaded: true });
  });
});

describe('priceLike', () => {
  const cases: [string, string, number][] = [
    ['US$79.99', 'US$6.67', 79.99 / 12],
    ['79,99 €', '6,67 €', 79.99 / 12],
    ['€79.99', '€6.67', 79.99 / 12],
    ['¥12000', '¥1000', 1000],
    ['$1,199.99', '$100.00', 100],
    ['1 199,99 €', '100,00 €', 1199.99 / 12],
    ['13 199,99 €', '1 100,00 €', 13199.99 / 12],
    ['79.99 $US', '6.67 $US', 79.99 / 12],
  ];
  it.each(cases)('%s → %s', (sample, expected, amount) => {
    expect(priceLike(sample, amount, 'USD')).toBe(expected);
  });
  it('sans nombre : formate avec la devise', () => {
    expect(priceLike('Gratuit', 6.67, 'EUR')).toMatch(/6,67/);
  });
});
