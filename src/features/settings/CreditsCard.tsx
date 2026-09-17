import React, { useEffect } from 'react';

import { refreshCredits, resetTimeLabel, useCredits } from '@/ai';
import { t } from '@/i18n';
import { GradientBar, ListCard, Text } from '@/ui';

/** Solde de crédits IA du jour : rafraîchi à l'ouverture, tenu à jour par chaque réponse IA. */
export function CreditsCard({ proxyUrl, deviceId }: { proxyUrl: string; deviceId: string }) {
  const credits = useCredits((s) => s.credits);

  useEffect(() => {
    void refreshCredits({ baseUrl: proxyUrl, deviceId });
  }, [proxyUrl, deviceId]);

  const reset = credits ? resetTimeLabel(credits.resetAt) : null;

  return (
    <ListCard padded style={{ gap: 10 }}>
      <Text variant="body15" weight="medium">
        {credits
          ? t('settings.creditsLine', { remaining: credits.remaining, total: credits.total })
          : t('settings.creditsUnknown')}
      </Text>
      {credits ? (
        <GradientBar
          progress={credits.total ? credits.remaining / credits.total : 0}
          height={6}
          accessibilityValue={{ min: 0, max: credits.total, now: credits.remaining }}
        />
      ) : null}
      <Text variant="caption12" color="neutral500">
        {t('settings.creditsHint')}
        {reset ? ` ${t('settings.creditsReset', { time: reset })}` : ''}
      </Text>
    </ListCard>
  );
}
