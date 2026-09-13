import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';

import { t } from '@/i18n';
import { BackRow, Screen, Text } from '@/ui';

// Remplacé à l'étape 7 (session de pratique).
export default function PracticePlaceholder() {
  const router = useRouter();
  const { exerciseId } = useLocalSearchParams<{ exerciseId: string }>();
  return (
    <Screen header={<BackRow label={t('common.home')} onPress={() => router.dismissAll()} />}>
      <Text color="neutral500">{exerciseId}</Text>
    </Screen>
  );
}
