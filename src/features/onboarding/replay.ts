/**
 * « Revoir la présentation » (Réglages) rejoue l'accueil en repassant `onboardingDone` à faux : le
 * garde du RootLayout remplace alors toute la pile, et la fin du parcours retombait sur le premier
 * onglet. On note d'où l'on vient pour y revenir.
 */
let returnTo: string | null = null;

export function markOnboardingReplay(route: string): void {
  returnTo = route;
}

/** Route à rouvrir après l'accueil (une seule fois), ou `null` pour un premier lancement. */
export function takeOnboardingReturn(): string | null {
  const route = returnTo;
  returnTo = null;
  return route;
}
