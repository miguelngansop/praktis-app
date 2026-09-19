type TokenGetter = () => Promise<string | null>;

let getter: TokenGetter | null = null;

/** Enregistré par le fournisseur de session ; `null` quand personne n'est connecté. */
export function setSessionTokenGetter(fn: TokenGetter | null): void {
  getter = fn;
}

/** Jeton de session Clerk pour les appels au proxy ; `null` sans compte (ou hors ligne). */
export async function getSessionToken(): Promise<string | null> {
  if (!getter) return null;
  try {
    return (await getter()) ?? null;
  } catch {
    return null;
  }
}
