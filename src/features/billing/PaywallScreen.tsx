import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import {
  Check,
  ChatsCircle,
  Lightning,
  Sparkle,
  Waveform as WaveformIcon,
} from 'phosphor-react-native';
import React, { useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import type { PurchasesPackage } from 'react-native-purchases';

import { refreshCredits } from '@/ai';
import { getSessionToken } from '@/auth';
import {
  describePackage,
  fetchPackages,
  purchase,
  restore,
  useBilling,
  type PackageView,
} from '@/billing';
import { useSettings } from '@/features/settings/useSettings';
import { t } from '@/i18n';
import { log } from '@/lib/log';
import {
  BackRow,
  ListCard,
  PillButton,
  Screen,
  Tappable,
  Text,
  radius,
  useTheme,
  useToast,
} from '@/ui';

/** CLUF standard d'Apple : Praktis n'a pas de conditions propres (App Review 3.1.2). */
const APPLE_EULA_URL = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';

const BENEFITS = [
  { key: 'credits', Icon: Lightning },
  { key: 'talk', Icon: ChatsCircle },
  { key: 'voice', Icon: WaveformIcon },
  { key: 'support', Icon: Sparkle },
] as const;

/**
 * Praktis Pro : avantages, forfaits de l'offre courante RevenueCat, achat, restauration.
 * Après un achat, le solde est relu avec `refresh=1` pour que le proxy voie le nouveau plan.
 */
export function PaywallScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const { flash } = useToast();
  const { settings } = useSettings();
  const billing = useBilling();
  // `null` = forfaits pas encore chargés ; `attempt` relance le chargement (« Réessayer »).
  const [packages, setPackages] = useState<Item[] | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [working, setWorking] = useState<'buy' | 'restore' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const proxyUrl = process.env.EXPO_PUBLIC_AI_PROXY_URL?.trim();
  const loading = billing.available && packages === null && !error;

  useEffect(() => {
    if (!billing.available) return;
    let active = true;
    fetchPackages().then(
      (list) => {
        if (!active) return;
        const items = list.map((pkg) => ({ pkg, view: describePackage(pkg) }));
        // L'annuel d'abord (meilleur prix), sélectionné par défaut.
        items.sort((a, b) => rank(a.view) - rank(b.view));
        setPackages(items);
        setSelected(items[0]?.view.id ?? null);
      },
      (e: unknown) => {
        if (!active) return;
        log.handled(e, { where: 'paywall.load' });
        setError(t('paywall.errors.offerings'));
      },
    );
    return () => {
      active = false;
    };
  }, [billing.available, attempt]);

  const reload = () => {
    setError(null);
    setPackages(null);
    setAttempt((a) => a + 1);
  };

  const syncPlan = async () => {
    if (!proxyUrl) return;
    await refreshCredits({
      baseUrl: proxyUrl,
      deviceId: settings.deviceId,
      getToken: getSessionToken,
      fresh: true,
    });
  };

  const buy = async () => {
    const item = packages?.find((p) => p.view.id === selected);
    if (!item || working) return;
    setWorking('buy');
    setError(null);
    try {
      const outcome = await purchase(item.pkg);
      if (outcome === 'purchased') {
        await syncPlan();
        flash(t('paywall.welcome'));
        router.back();
      }
    } catch (e) {
      log.handled(e, { where: 'paywall.buy' });
      setError(t('paywall.errors.purchase'));
    } finally {
      setWorking(null);
    }
  };

  const restorePurchases = async () => {
    if (working) return;
    setWorking('restore');
    setError(null);
    try {
      const pro = await restore();
      if (pro) {
        await syncPlan();
        flash(t('paywall.restored'));
        router.back();
      } else flash(t('paywall.nothingToRestore'));
    } catch (e) {
      log.handled(e, { where: 'paywall.restore' });
      setError(t('paywall.errors.restore'));
    } finally {
      setWorking(null);
    }
  };

  return (
    <Screen
      header={<BackRow label={t('common.close')} onPress={() => router.back()} />}
      testID="paywall"
      footer={
        billing.available && !billing.pro ? (
          <View style={{ gap: 6 }}>
            <PillButton
              label={working === 'buy' ? t('paywall.buying') : t('paywall.cta')}
              onPress={buy}
              disabled={!selected || !!working || loading}
              testID="paywall-buy"
            />
            <PillButton
              label={working === 'restore' ? t('paywall.restoring') : t('paywall.restore')}
              variant="ghost"
              height={36}
              disabled={!!working}
              onPress={restorePurchases}
              testID="paywall-restore"
            />
          </View>
        ) : undefined
      }
    >
      <View style={styles.hero}>
        <LinearGradient
          colors={palette.gradient.hero}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius: radius.card }]}
        />
        <Text variant="label13" color={palette.onPrimary} style={{ opacity: 0.8 }}>
          {t('paywall.kicker')}
        </Text>
        <Text variant="title28" color={palette.onPrimary} accessibilityRole="header">
          {t('paywall.title')}
        </Text>
        <Text variant="body15" color={palette.onPrimary} style={{ opacity: 0.85, maxWidth: 300 }}>
          {t('paywall.intro')}
        </Text>
      </View>

      <ListCard padded style={{ gap: 14 }}>
        {BENEFITS.map(({ key, Icon }) => (
          <View key={key} style={styles.benefit}>
            <View style={[styles.benefitIcon, { backgroundColor: palette.primaryFill }]}>
              <Icon size={18} weight="fill" color={palette.accentRamp[200]} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="body15" weight="medium">
                {t(`paywall.benefits.${key}.title`)}
              </Text>
              <Text variant="caption12" color="neutral500">
                {t(`paywall.benefits.${key}.body`)}
              </Text>
            </View>
          </View>
        ))}
      </ListCard>

      {billing.pro ? (
        <ListCard padded style={{ gap: 6 }}>
          <Text variant="body15" weight="medium">
            {t('paywall.alreadyPro')}
          </Text>
          <Text variant="caption12" color="neutral500">
            {t('paywall.manageHint')}
          </Text>
        </ListCard>
      ) : !billing.available ? (
        <ListCard padded style={{ gap: 6 }}>
          <Text variant="body15" weight="medium">
            {t('paywall.unavailableTitle')}
          </Text>
          <Text variant="caption12" color="neutral500">
            {t('paywall.unavailableBody')}
          </Text>
        </ListCard>
      ) : loading ? (
        <Text variant="caption13" color="neutral500" align="center">
          {t('paywall.loading')}
        </Text>
      ) : !packages || packages.length === 0 ? (
        <ListCard padded>
          <Text variant="caption13" color="neutral500">
            {t('paywall.errors.offerings')}
          </Text>
          <PillButton
            label={t('common.retry')}
            variant="secondary"
            height={40}
            block={false}
            style={{ marginTop: 10 }}
            onPress={reload}
          />
        </ListCard>
      ) : (
        <View style={{ gap: 10 }}>
          {packages.map(({ view }) => {
            const on = view.id === selected;
            return (
              <Tappable
                key={view.id}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${view.title}, ${view.price}`}
                onPress={() => setSelected(view.id)}
                pressScale={0.98}
                testID={`paywall-package-${view.period}`}
                style={[
                  styles.package,
                  {
                    backgroundColor: on ? palette.accentRamp[900] : palette.glass,
                    borderColor: on ? palette.accent : palette.glassBorder,
                  },
                ]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={styles.packageTitle}>
                    <Text variant="body17" weight="medium">
                      {view.title}
                    </Text>
                    {view.badge ? (
                      <View style={[styles.badge, { backgroundColor: palette.primaryFill }]}>
                        <Text variant="caption11" color="accent200" weight="medium">
                          {view.badge}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text variant="caption13" color="neutral500">
                    {view.price}
                    {view.hint ? ` · ${view.hint}` : ''}
                  </Text>
                </View>
                <View
                  style={[
                    styles.radio,
                    { borderColor: on ? palette.accent : palette.neutral[600] },
                    on ? { backgroundColor: palette.accent } : null,
                  ]}
                >
                  {on ? <Check size={12} weight="bold" color={palette.onPrimary} /> : null}
                </View>
              </Tappable>
            );
          })}
        </View>
      )}

      {error ? (
        <Text variant="caption13" color="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}

      <Text variant="caption11" color="neutral500" style={{ paddingHorizontal: 4 }}>
        {t('paywall.legal')}
      </Text>
      <View style={styles.links}>
        <LegalLink
          label={t('paywall.terms')}
          onPress={() => void Linking.openURL(APPLE_EULA_URL)}
          testID="paywall-terms"
        />
        <LegalLink
          label={t('paywall.privacy')}
          onPress={() => router.push('/privacy')}
          testID="paywall-privacy"
        />
      </View>
    </Screen>
  );
}

/** Lien texte (conditions, confidentialité) avec une cible de 44 pt. */
function LegalLink({
  label,
  onPress,
  testID,
}: {
  label: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Tappable
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={onPress}
      pressScale={0.97}
      style={styles.link}
      testID={testID}
    >
      <Text variant="caption12" color="accent300" weight="medium">
        {label}
      </Text>
    </Tappable>
  );
}

interface Item {
  pkg: PurchasesPackage;
  view: PackageView;
}

function rank(v: PackageView): number {
  return v.period === 'yearly' ? 0 : v.period === 'monthly' ? 1 : v.period === 'lifetime' ? 2 : 3;
}

const styles = StyleSheet.create({
  hero: { padding: 22, gap: 8, borderRadius: radius.card, overflow: 'hidden', marginTop: 8 },
  benefit: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  benefitIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  package: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: radius.card,
    borderWidth: 1,
  },
  packageTitle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, paddingHorizontal: 4 },
  link: { minHeight: 44, justifyContent: 'center' },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
