import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { refreshCredits, resetTimeLabel, useCredits } from '@/ai';
import { t } from '@/i18n';
import { ListCard, Text, useTheme } from '@/ui';

/** Solde de crédits IA du jour : rafraîchi à l'ouverture, tenu à jour par chaque réponse IA. */
export function CreditsCard({ proxyUrl, deviceId }: { proxyUrl: string; deviceId: string }) {
  const { palette } = useTheme();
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
        <View
          style={[styles.track, { backgroundColor: palette.neutral[800] }]}
          accessible
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: credits.total, now: credits.remaining }}
        >
          <View
            style={{
              height: '100%',
              width: `${Math.round((100 * credits.remaining) / credits.total)}%`,
              backgroundColor: palette.accent,
            }}
          />
        </View>
      ) : null}
      <Text variant="caption12" color="neutral500">
        {t('settings.creditsHint')}
        {reset ? ` ${t('settings.creditsReset', { time: reset })}` : ''}
      </Text>
    </ListCard>
  );
}

const styles = StyleSheet.create({
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
});
