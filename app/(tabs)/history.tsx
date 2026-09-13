import React from 'react';

import { Screen, Text, TitleRow } from '@/ui';

export default function Placeholder() {
  return (
    <Screen header={<TitleRow title="history" />} withTabBar>
      <Text color="neutral500">Bientôt</Text>
    </Screen>
  );
}
