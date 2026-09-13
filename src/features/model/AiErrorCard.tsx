import React from 'react';
import { View } from 'react-native';

import type { AiError } from '@/ai';
import { t } from '@/i18n';
import { ListCard, PillButton, Text } from '@/ui';

/** Carte d'erreur IA (F-26) : message actionnable + Réessayer, le contexte reste intact. */
export function AiErrorCard({ error, onRetry }: { error: AiError | Error; onRetry: () => void }) {
  const code = 'code' in error ? error.code : 'server';
  return (
    <ListCard padded>
      <View style={{ gap: 8 }}>
        <Text variant="body15" weight="medium">
          {t('create.aiErrorTitle')}
        </Text>
        <Text variant="caption13" color="neutral500">
          {t(`create.aiError_${code}`)}
        </Text>
        <PillButton
          label={t('common.retry')}
          variant="secondary"
          height={40}
          onPress={onRetry}
          block={false}
          style={{ marginTop: 6 }}
        />
      </View>
    </ListCard>
  );
}
