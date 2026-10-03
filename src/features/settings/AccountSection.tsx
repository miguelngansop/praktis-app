import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Alert, Linking, StyleSheet, View } from 'react-native';

import { useCredits } from '@/ai';
import { useSession } from '@/auth';
import { isBillingConfigured, useBilling } from '@/billing';
import { t } from '@/i18n';
import { log } from '@/lib/log';
import { ListCard, ListRow, PillButton, SectionLabel, Text, useTheme, useToast } from '@/ui';

import { CreditsCard } from './CreditsCard';

/**
 * Réglages → Compte : qui est connecté, son solde de crédits (il appartient au compte) et
 * Praktis Pro. Les actions sensibles vivent à part, tout en bas (`AccountActions`).
 */
export function AccountSection({ proxyUrl, deviceId }: { proxyUrl?: string; deviceId: string }) {
  const router = useRouter();
  const { palette } = useTheme();
  const session = useSession();
  const billing = useBilling();
  const credits = useCredits((s) => s.credits);
  const showPro = session.signedIn && (isBillingConfigured() || billing.pro);

  if (!session.configured) {
    return proxyUrl ? (
      <View style={styles.section}>
        <SectionLabel>{t('settings.credits')}</SectionLabel>
        <CreditsCard proxyUrl={proxyUrl} deviceId={deviceId} />
      </View>
    ) : null;
  }

  const email = session.email ?? '';
  const initial = (email[0] ?? '?').toUpperCase();
  const plan = billing.pro || credits?.plan === 'pro' ? 'pro' : 'free';
  const until = billing.expiresAt ? formatDate(billing.expiresAt) : null;
  const planName = plan === 'pro' ? t('settings.accountPro') : t('settings.accountFree');
  // Le quota affiché est celui que le proxy applique (dernier solde connu), jamais un chiffre
  // figé dans l'app qui pourrait ne plus correspondre au serveur.
  const planLine =
    credits && credits.plan === plan
      ? t('settings.accountPlanDaily', { plan: planName, count: credits.total })
      : planName;

  return (
    <View style={styles.section}>
      <SectionLabel>{t('settings.account')}</SectionLabel>
      <ListCard padded style={styles.identity} testID="account-card">
        <View style={[styles.avatar, palette.shadow.sm]}>
          <LinearGradient
            colors={palette.gradient.primary}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <Text variant="body17" weight="semibold" color={palette.onPrimary}>
            {initial}
          </Text>
        </View>
        <View style={styles.identityText}>
          <Text variant="body15" weight="medium" numberOfLines={1} ellipsizeMode="tail">
            {email || t('settings.accountNoEmail')}
          </Text>
          <Text
            variant="caption12"
            color={plan === 'pro' ? 'accent300' : 'neutral500'}
            numberOfLines={1}
          >
            {planLine}
          </Text>
        </View>
      </ListCard>

      {proxyUrl ? <CreditsCard proxyUrl={proxyUrl} deviceId={deviceId} /> : null}

      {showPro ? (
        <ListCard padded style={{ gap: 10 }} testID="pro-card">
          <Text variant="body15" weight="medium">
            {billing.pro ? t('settings.proActive') : t('settings.pro')}
          </Text>
          <Text variant="caption12" color="neutral500">
            {billing.pro
              ? until
                ? `${t('settings.proActiveHint')} ${t('settings.proUntil', { date: until })}`
                : t('settings.proActiveHint')
              : t('settings.proPitch')}
          </Text>
          {billing.pro ? (
            billing.managementUrl ? (
              <PillButton
                label={t('settings.proManage')}
                variant="secondary"
                height={40}
                block={false}
                onPress={() => void Linking.openURL(billing.managementUrl as string)}
              />
            ) : null
          ) : (
            <PillButton
              label={t('settings.proDiscover')}
              height={46}
              onPress={() => router.push('/paywall')}
              testID="pro-discover"
            />
          )}
        </ListCard>
      ) : null}
    </View>
  );
}

/**
 * Tout en bas des réglages : se déconnecter (les données locales restent) et supprimer le
 * compte (Clerk ; la session se ferme, les entraînements restent sur le téléphone).
 */
export function AccountActions() {
  const { flash } = useToast();
  const session = useSession();
  const [deleting, setDeleting] = useState(false);

  if (!session.configured || !session.signedIn) return null;

  const confirmSignOut = () => {
    Alert.alert(t('settings.signOutConfirmTitle'), t('settings.signOutConfirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('settings.signOut'),
        style: 'destructive',
        onPress: () => {
          session.signOut().then(
            () => flash(t('settings.signedOut')),
            (e) => log.handled(e, { where: 'signOut' }),
          );
        },
      },
    ]);
  };

  const confirmDelete = () => {
    Alert.alert(t('settings.deleteConfirmTitle'), t('settings.deleteConfirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('settings.deleteConfirmAction'),
        style: 'destructive',
        onPress: () => {
          setDeleting(true);
          session.deleteAccount().then(
            () => flash(t('settings.deleted')),
            (e) => {
              log.handled(e, { where: 'deleteAccount' });
              setDeleting(false);
              flash(t('settings.deleteFailed'));
            },
          );
        },
      },
    ]);
  };

  return (
    <View style={styles.section}>
      <ListCard>
        <ListRow
          first
          title={t('settings.signOut')}
          onPress={confirmSignOut}
          chevron={false}
          testID="sign-out"
        />
        <ListRow
          title={deleting ? t('settings.deleting') : t('settings.deleteAccount')}
          titleColor="danger"
          onPress={deleting ? undefined : confirmDelete}
          chevron={false}
          testID="delete-account"
        />
      </ListCard>
      <Text variant="caption12" color="neutral500" style={{ paddingHorizontal: 4 }}>
        {t('settings.deleteHint')}
      </Text>
    </View>
  );
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  identityText: { flex: 1, minWidth: 0, gap: 2 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
