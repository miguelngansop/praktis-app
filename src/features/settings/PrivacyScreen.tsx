import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';

import { PRIVACY_SECTIONS } from '@/content/privacy';
import { t } from '@/i18n';
import { BackRow, Screen, StepTitle, Text } from '@/ui';

export function PrivacyScreen() {
  const router = useRouter();
  return (
    <Screen header={<BackRow label={t('settings.title')} onPress={() => router.back()} />} gap={18}>
      <StepTitle title={t('settings.privacy')} />
      {PRIVACY_SECTIONS.map((s) => (
        <View key={s.title} style={{ gap: 6 }}>
          <Text variant="body15" weight="medium">
            {s.title}
          </Text>
          <Text variant="body14" color="neutral400">
            {s.body}
          </Text>
        </View>
      ))}
    </Screen>
  );
}
