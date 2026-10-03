import * as Notifications from 'expo-notifications';
import { useNavigationContainerRef, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { log } from '@/lib/log';

import { routeFromResponse } from './scheduler';

/**
 * Dernière réponse traitée. Au niveau du module : un remontage du layout (ou l'écouteur qui
 * reçoit aussi le tap de lancement) ne rouvre pas deux fois le même écran.
 */
let lastHandled: string | null = null;

/** Un rappel quotidien garde le même identifiant d'un jour à l'autre : la date le distingue. */
function responseKey(r: Notifications.NotificationResponse): string {
  return `${r.notification.request.identifier}:${r.notification.date}:${r.actionIdentifier}`;
}

/**
 * Route à ouvrir pour ce tap, une seule fois par réponse ; `null` si déjà traitée ou si elle
 * mène à l'accueil (déjà l'écran de départ).
 */
export function claimRoute(
  response: Notifications.NotificationResponse | null | undefined,
): string | null {
  if (!response) return null;
  const key = responseKey(response);
  if (key === lastHandled) return null;
  lastHandled = key;
  const route = routeFromResponse(response);
  return route && route !== '/' ? route : null;
}

/** Pour les tests. */
export function __resetClaimedRoutes(): void {
  lastHandled = null;
}

/**
 * Ouvre l'écran visé par un tap sur un rappel, app fermée ou en arrière-plan.
 *
 * Le tap est capté dès le montage, mais la navigation attend `canNavigate` (session restaurée,
 * accueil passé, connecté) puis que le Stack soit prêt : au lancement à froid le layout affiche
 * le splash sans navigateur, et `router.push` y levait « Attempted to navigate before mounting
 * the Root Layout » — plantage fatal.
 */
export function useNotificationRouting(canNavigate: boolean): void {
  const router = useRouter();
  const navigation = useNavigationContainerRef();
  const [pending, setPending] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    Notifications.getLastNotificationResponseAsync()
      .then((r) => {
        const route = claimRoute(r);
        if (alive && route) setPending(route);
      })
      .catch((e: unknown) => log.handled(e, { where: 'notifications.lastResponse' }));
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const route = claimRoute(r);
      if (route) setPending(route);
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (!canNavigate || !pending) return;
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      setPending(null);
      try {
        router.push(pending as never);
      } catch (e) {
        // Jamais de plantage pour un raccourci : au pire, l'utilisateur reste sur l'accueil.
        log.error(e, { where: 'notifications.route', route: pending });
      }
      Notifications.clearLastNotificationResponseAsync().catch(() => {});
    };
    if (navigation.isReady()) {
      go();
      return;
    }
    // Le Stack vient de remplacer le splash : on attend que la navigation soit prête.
    const offReady = navigation.addListener('ready', go);
    const offState = navigation.addListener('state', go);
    return () => {
      offReady();
      offState();
    };
  }, [canNavigate, pending, router, navigation]);
}
