import type { PurchasesPackage } from 'react-native-purchases';

import { t } from '@/i18n';

export type PackagePeriod = 'monthly' | 'yearly' | 'lifetime' | 'other';

/** Période d'un forfait, d'après son type RevenueCat (`$rc_monthly`…) ou l'ISO 8601 du produit. */
export function packagePeriod(
  pkg: Pick<PurchasesPackage, 'packageType' | 'product'>,
): PackagePeriod {
  switch (pkg.packageType) {
    case 'MONTHLY':
      return 'monthly';
    case 'ANNUAL':
      return 'yearly';
    case 'LIFETIME':
      return 'lifetime';
    default: {
      const p = pkg.product.subscriptionPeriod;
      if (p === 'P1M') return 'monthly';
      if (p === 'P1Y') return 'yearly';
      return 'other';
    }
  }
}

export interface PackageView {
  id: string;
  period: PackagePeriod;
  title: string;
  price: string;
  /** « ≈ 2,49 € / mois » pour l'annuel, sinon vide. */
  hint: string;
  badge: string | null;
}

/** Présentation d'un forfait pour la carte du paywall. */
export function describePackage(pkg: PurchasesPackage): PackageView {
  const period = packagePeriod(pkg);
  const price = pkg.product.priceString;
  return {
    id: pkg.identifier,
    period,
    title: t(`paywall.periods.${period}`),
    price:
      period === 'monthly'
        ? t('paywall.perMonth', { price })
        : period === 'yearly'
          ? t('paywall.perYear', { price })
          : price,
    hint:
      period === 'yearly'
        ? t('paywall.perMonthApprox', {
            price: priceLike(price, pkg.product.price / 12, pkg.product.currencyCode),
          })
        : '',
    badge: period === 'yearly' ? t('paywall.bestValue') : null,
  };
}

const NUMBER_RE = /\d(?:[\d.,\s\u00a0\u202f]*\d)?/;

/**
 * Écrit `amount` dans le même format que `sample`, le prix tel que la boutique l'affiche
 * (« US$79.99 » → « US$6.67 », « 79,99 € » → « 6,67 € », « ¥12000 » → « ¥1000 ») : même symbole,
 * même place, mêmes séparateurs, même nombre de décimales. Les deux montants se lisent alors
 * d'un seul œil. Sans nombre reconnaissable, on formate avec la devise.
 */
export function priceLike(sample: string, amount: number, currency: string): string {
  const m = NUMBER_RE.exec(sample);
  if (!m) return fallbackPrice(amount, currency);
  const digits = m[0];
  // Le dernier séparateur suivi de 1 ou 2 chiffres est la virgule décimale ; le reste groupe.
  const dec = /([.,])(\d{1,2})$/.exec(digits);
  const decimals = dec?.[2]?.length ?? 0;
  const decimalSep = dec?.[1] ?? '';
  const groupMatch = /[.,\s\u00a0\u202f]/.exec(dec ? digits.slice(0, dec.index) : digits);
  const groupSep = groupMatch ? groupMatch[0] : '';
  const [int = '0', frac] = amount.toFixed(decimals).split('.');
  const grouped = groupSep ? int.replace(/\B(?=(\d{3})+(?!\d))/g, groupSep) : int;
  const formatted = frac ? `${grouped}${decimalSep}${frac}` : grouped;
  return sample.slice(0, m.index) + formatted + sample.slice(m.index + digits.length);
}

function fallbackPrice(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('fr-FR', { style: 'currency', currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}
