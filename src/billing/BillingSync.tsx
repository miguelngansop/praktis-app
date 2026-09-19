import { useEffect } from 'react';

import { useSession } from '@/auth';

import { startBilling, stopBilling } from './purchases';

/** Suit la session : connecté → RevenueCat identifié par l'utilisateur ; déconnecté → anonyme. */
export function BillingSync() {
  const { loaded, signedIn, userId } = useSession();
  useEffect(() => {
    if (!loaded) return;
    if (signedIn && userId) void startBilling(userId);
    else void stopBilling();
  }, [loaded, signedIn, userId]);
  return null;
}
