export interface TokenOptions {
  /** Ignore le jeton en cache et en redemande un à Clerk (après un 401 du proxy). */
  skipCache?: boolean;
}

/**
 * Renvoie `null` quand il n'y a pas de session ; lève une erreur quand une session existe (ou
 * n'est pas encore restaurée) mais que le jeton n'a pas pu être obtenu (hors ligne…).
 */
type TokenGetter = (opts?: TokenOptions) => Promise<string | null>;

let getter: TokenGetter | null = null;

/** Enregistré par le fournisseur de session ; `null` quand personne n'est connecté. */
export function setSessionTokenGetter(fn: TokenGetter | null): void {
  getter = fn;
}

/**
 * Jeton de session Clerk pour les appels au proxy ; `null` sans compte ou sans session.
 * Un échec n'est plus avalé : partir sans `Authorization` alors qu'on est connecté valait un
 * 401 du proxy, affiché « Ta session a expiré » à quelqu'un de simplement hors ligne. Les clients
 * du proxy le traduisent en erreur réseau.
 */
export async function getSessionToken(opts?: TokenOptions): Promise<string | null> {
  if (!getter) return null;
  return (await getter(opts)) ?? null;
}
