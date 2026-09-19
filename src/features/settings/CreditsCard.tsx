import React, { useEffect } from 'react';
import { View } from 'react-native';

import { refreshCredits, resetTimeLabel, useCredits } from '@/ai';
import { getSessionToken } from '@/auth';
import { useBilling } from '@/billing';
import { t } from '@/i18n';
import { GradientBar, ListCard, Text } from '@/ui';

/**
 * Solde de crédits IA du jour : rafraîchi à l'ouverture et dès que le droit Pro change (achat,
 * restauration, expiration — le proxy relit alors le plan), tenu à jour par chaque réponse IA.
 */
export function CreditsCard({ proxyUrl, deviceId }: { proxyUrl: string; deviceId: string }) {
  const credits = useCredits((s) => s.credits);
  const pro = useBilling((s) => s.pro);

  useEffect(() => {
    void refreshCredits({ baseUrl: proxyUrl, deviceId, getToken: getSessionToken, fresh: pro });
  }, [proxyUrl, deviceId, pro]);

  const reset = credits ? resetTimeLabel(credits.resetAt) : null;

  return (
    <ListCard padded style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
        <Text variant="body15" weight="medium" style={{ flex: 1 }}>
          {t('settings.credits')}
        </Text>
        {credits ? (
          <Text variant="body15" color="neutral500" tabular>
            {t('settings.creditsLine', { remaining: credits.remaining, total: credits.total })}
          </Text>
        ) : null}
      </View>
      {credits ? (
        <GradientBar
          progress={credits.total ? credits.remaining / credits.total : 0}
          height={6}
          accessibilityValue={{ min: 0, max: credits.total, now: credits.remaining }}
        />
      ) : null}
      <Text variant="caption12" color="neutral500">
        {credits
          ? `${t('settings.creditsHint')}${reset ? ` ${t('settings.creditsReset', { time: reset })}` : ''}`
          : t('settings.creditsUnknown')}
      </Text>
    </ListCard>
  );
}
