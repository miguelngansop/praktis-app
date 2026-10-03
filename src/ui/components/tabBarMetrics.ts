import { layout } from '../tokens';

/** Écart minimal entre la capsule et le bas de l'écran (appareils sans barre d'accueil). */
export const TAB_BAR_MIN_BOTTOM = 12;

/**
 * Haut de la barre d'onglets flottante, mesuré depuis le bas de l'écran : la capsule flotte au
 * niveau de la safe area. Partagé par la barre, les écrans (marge sous le contenu) et les toasts,
 * pour que les trois restent d'accord si la capsule change.
 */
export function tabBarTop(safeBottom: number): number {
  return layout.tabCapsuleHeight + Math.max(safeBottom, TAB_BAR_MIN_BOTTOM);
}
