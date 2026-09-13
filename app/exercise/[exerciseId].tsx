import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';

import { t } from '@/i18n';
import { BackRow, Screen, Text } from '@/ui';

// Remplacé à l'étape 8 (détail d'un entraînement).
export default function ExercisePlaceholder() {
  const router = useRouter();
  const { exerciseId } = useLocalSearchParams<{ exerciseId: string }>();
  return (
    <Screen header={<BackRow label={t('tabs.history')} onPress={() => router.back()} />}>
      <Text color="neutral500">{exerciseId}</Text>
    </Screen>
  );
}
