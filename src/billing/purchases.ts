import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';
import type PurchasesType from 'react-native-purchases';
import type { CustomerInfo, PurchasesPackage } from 'react-native-purchases';
import { create } from 'zustand';

import { env } from '@/lib/env';
import { log } from '@/lib/log';

/** Droit RevenueCat qui donne le plan Pro (même identifiant côté proxy). */
export const ENTITLEMENT_PRO = 'praktis_pro';

export interface BillingState {
  /** Clé RevenueCat présente et module natif chargé. */
  available: boolean;
  /** Infos client lues au moins une fois. */
  loaded: boolean;
  pro: boolean;
  /** Fin de la période en cours (ISO), `null` à vie ou sans abonnement. */
  expiresAt: string | null;
  /** Page de gestion de l'abonnement (App Store / Play). */
  managementUrl: string | null;
}

const INITIAL: BillingState = {
  available: false,
  loaded: false,
  pro: false,
  expiresAt: null,
  managementUrl: null,
};

export const useBilling = create<BillingState & { set: (patch: Partial<BillingState>) => void }>(
  (set) => ({ ...INITIAL, set: (patch) => set(patch) }),
);

/** Clé publique de l'app pour la plateforme courante. */
export function revenueCatApiKey(): string | null {
  return (
    env(
      Platform.OS === 'android'
        ? 'EXPO_PUBLIC_REVENUECAT_ANDROID_KEY'
        : 'EXPO_PUBLIC_REVENUECAT_IOS_KEY',
    ) ?? null
  );
}

/** Clé présente et hors Expo Go (où le SDK n'a que des API factices : rien à acheter). */
export function isBillingConfigured(): boolean {
  return (
    !!revenueCatApiKey() && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient
  );
}

type PurchasesModule = typeof PurchasesType;
let cachedModule: PurchasesModule | null | undefined;

/**
 * Le module natif est chargé à la demande : dans Expo Go il n'existe pas (le SDK bascule en
 * mode aperçu) et un import au niveau du module ferait planter les routes au démarrage.
 */
function purchases(): PurchasesModule | null {
  if (cachedModule !== undefined) return cachedModule;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cachedModule = (require('react-native-purchases') as { default: PurchasesModule }).default;
  } catch (e) {
    log.handled(e, { where: 'purchases' });
    cachedModule = null;
  }
  return cachedModule;
}

/** Droit `pro` lu dans les infos client. */
export function readEntitlement(info: CustomerInfo): Pick<BillingState, 'pro' | 'expiresAt'> {
  const e = info.entitlements.active[ENTITLEMENT_PRO];
  return { pro: !!e, expiresAt: e?.expirationDate ?? null };
}

function apply(info: CustomerInfo) {
  useBilling
    .getState()
    .set({ ...readEntitlement(info), managementUrl: info.managementURL, loaded: true });
}

let listening = false;

/**
 * Configure RevenueCat pour l'utilisateur connecté (identifiant Clerk = identifiant client :
 * l'abonnement suit le compte d'un téléphone à l'autre) et lit son droit.
 */
export async function startBilling(userId: string): Promise<void> {
  const P = purchases();
  const apiKey = revenueCatApiKey();
  if (!P || !apiKey || !isBillingConfigured()) {
    useBilling.getState().set({ ...INITIAL, loaded: true });
    return;
  }
  try {
    if (await P.isConfigured()) {
      if ((await P.getAppUserID()) !== userId) await P.logIn(userId);
    } else {
      P.configure({ apiKey, appUserID: userId });
    }
    if (!listening) {
      listening = true;
      P.addCustomerInfoUpdateListener(apply);
    }
    useBilling.getState().set({ available: true });
    apply(await P.getCustomerInfo());
  } catch (e) {
    log.handled(e, { where: 'startBilling' });
    useBilling.getState().set({ loaded: true });
  }
}

/** À la déconnexion : le client RevenueCat redevient anonyme, l'état local est vidé. */
export async function stopBilling(): Promise<void> {
  const P = purchases();
  try {
    if (P && (await P.isConfigured()) && !(await P.isAnonymous())) await P.logOut();
  } catch (e) {
    log.handled(e, { where: 'stopBilling' });
  }
  useBilling
    .getState()
    .set({ ...INITIAL, available: useBilling.getState().available, loaded: true });
}

/** Forfaits de l'offre courante (mensuel, annuel…), vides si rien n'est configuré. */
export async function fetchPackages(): Promise<PurchasesPackage[]> {
  const P = purchases();
  if (!P || !useBilling.getState().available) return [];
  const offerings = await P.getOfferings();
  return offerings.current?.availablePackages ?? [];
}

export type PurchaseOutcome = 'purchased' | 'cancelled';

/** Achète un forfait ; « annulé » n'est pas une erreur. */
export async function purchase(pkg: PurchasesPackage): Promise<PurchaseOutcome> {
  const P = purchases();
  if (!P) throw new Error('billing unavailable');
  try {
    const { customerInfo } = await P.purchasePackage(pkg);
    apply(customerInfo);
    return 'purchased';
  } catch (e) {
    if ((e as { code?: string }).code === P.PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR)
      return 'cancelled';
    throw e;
  }
}

/** Restaure les achats du compte App Store / Play ; renvoie `true` si le droit est actif. */
export async function restore(): Promise<boolean> {
  const P = purchases();
  if (!P) throw new Error('billing unavailable');
  const info = await P.restorePurchases();
  apply(info);
  return readEntitlement(info).pro;
}

/** Pour les tests : remet le module et l'état à zéro. */
export function __resetBilling() {
  cachedModule = undefined;
  listening = false;
  useBilling.getState().set(INITIAL);
}
