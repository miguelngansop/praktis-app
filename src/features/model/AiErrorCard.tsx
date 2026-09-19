import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';

import type { AiError } from '@/ai';
import { isBillingConfigured, useBilling } from '@/billing';
import { t } from '@/i18n';
import { ListCard, PillButton, Text } from '@/ui';

/**
 * Carte d'erreur IA (F-26) : message actionnable + Réessayer, le contexte reste intact.
 * Crédits épuisés et pas encore Pro : propose Praktis Pro.
 */
export function AiErrorCard({ error, onRetry }: { error: AiError | Error; onRetry: () => void }) {
  const router = useRouter();
  const pro = useBilling((s) => s.pro);
  const code = 'code' in error ? error.code : 'server';
  const upgrade = code === 'quota' && !pro && isBillingConfigured();
  return (
    <ListCard padded>
      <View style={{ gap: 8 }}>
        <Text variant="body15" weight="medium">
          {t('create.aiErrorTitle')}
        </Text>
        <Text variant="caption13" color="neutral500">
          {t(`create.aiError_${code}`)}
        </Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
          {upgrade ? (
            <PillButton
              label={t('create.aiErrorUpgrade')}
              height={40}
              block={false}
              onPress={() => router.push('/paywall')}
              testID="ai-error-upgrade"
            />
          ) : null}
          <PillButton
            label={t('common.retry')}
            variant="secondary"
            height={40}
            onPress={onRetry}
            block={false}
          />
        </View>
      </View>
    </ListCard>
  );
}
