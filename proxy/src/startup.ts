import type { Server } from 'node:http';

/**
 * Démarrage et arrêt du proxy : de petites fonctions pures, testables sans lancer `index.ts`
 * (qui quitte le processus si la configuration manque).
 */

/** Production : Railway (qui injecte `RAILWAY_ENVIRONMENT*`) ou `NODE_ENV=production`. */
export function isProduction(env: NodeJS.ProcessEnv): boolean {
  return !!(
    env.RAILWAY_ENVIRONMENT ||
    env.RAILWAY_ENVIRONMENT_NAME ||
    env.RAILWAY_ENVIRONMENT_ID ||
    env.NODE_ENV === 'production'
  );
}

/**
 * Sans Clerk, le proxy compte les crédits par appareil : un `X-Device-Id` inventé à chaque
 * requête donne des crédits illimités. Acceptable en développement, jamais en production : on
 * refuse de démarrer plutôt que de servir en silence sans authentification (une variable perdue
 * lors d'un redéploiement suffirait).
 */
export function clerkConfigError(env: NodeJS.ProcessEnv): string | undefined {
  if (!isProduction(env)) return undefined;
  if (env.CLERK_SECRET_KEY || env.CLERK_JWT_KEY) return undefined;
  return 'CLERK_SECRET_KEY (ou CLERK_JWT_KEY) manquante en production : démarrage refusé (sinon crédits comptés par appareil, donc illimités)';
}

/**
 * Ferme le serveur HTTP en laissant finir les requêtes en cours (une génération peut durer
 * plusieurs dizaines de secondes), dans la limite de `deadlineMs`. Passé ce délai, les
 * connexions restantes sont coupées : les compteurs doivent être écrits avant que la plateforme
 * ne tue le processus.
 */
export function closeServer(server: Server, deadlineMs: number): Promise<'closed' | 'timeout'> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (outcome: 'closed' | 'timeout') => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      clearInterval(sweep);
      resolve(outcome);
    };
    const timer = setTimeout(() => {
      server.closeAllConnections?.();
      finish('timeout');
    }, deadlineMs);
    // Une requête terminée laisse sa connexion keep-alive ouverte (5 s par défaut) : on ferme
    // les connexions inactives au fil de l'eau pour sortir dès la dernière réponse envoyée.
    const sweep = setInterval(() => server.closeIdleConnections?.(), 100);
    server.close(() => finish('closed'));
    server.closeIdleConnections?.();
  });
}
