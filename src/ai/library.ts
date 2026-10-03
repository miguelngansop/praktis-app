import type { CatalogItem } from '@/db/repos';

import { proxyHeaders, type ProxyContext } from './headers';
import { AiError } from './types';

export interface LibraryCatalog {
  language: string;
  version: number;
  items: CatalogItem[];
}

export type LibraryFetch =
  { status: 'fresh'; catalog: LibraryCatalog; etag: string | null } | { status: 'same' };

export interface LibraryClient {
  /** Catalogue d'une langue ; `same` si l'`etag` fourni est encore le bon (304). */
  fetch(language: string, etag: string | null): Promise<LibraryFetch>;
}

interface HttpOptions extends ProxyContext {
  baseUrl: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

/** Client HTTP de la bibliothèque (`GET /library`) : public, sans crédit, timeout 15 s. */
export function createHttpLibraryClient(opts: HttpOptions): LibraryClient {
  const fetchFn = opts.fetchFn ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 15_000;
  return {
    async fetch(language, etag) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        // Route publique : un jeton indisponible (hors ligne) ne doit pas bloquer le catalogue.
        const headers = await proxyHeaders(opts, false, { tokenOptional: true });
        if (etag) headers['If-None-Match'] = etag;
        const res = await fetchFn(
          `${opts.baseUrl.replace(/\/$/, '')}/library?lang=${encodeURIComponent(language)}`,
          { headers, signal: controller.signal },
        );
        if (res.status === 304) return { status: 'same' };
        if (!res.ok)
          throw new AiError(res.status === 404 ? 'invalid' : 'server', `HTTP ${res.status}`);
        const catalog = (await res.json()) as LibraryCatalog;
        return { status: 'fresh', catalog, etag: res.headers.get('etag') };
      } catch (e) {
        if (e instanceof AiError) throw e;
        if ((e as Error).name === 'AbortError') throw new AiError('timeout');
        throw new AiError('network', (e as Error).message);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

/** Mode démo : trois situations en anglais, pour que la bibliothèque ne soit jamais vide. */
export const MOCK_LIBRARY: LibraryCatalog = {
  language: 'en',
  version: 1,
  items: [
    {
      id: 'en-meet-neighbor',
      level: 'A1',
      theme: 'meet',
      accent: 'en-US',
      title: 'Se présenter à un voisin',
      situation: "Tu croises ton nouveau voisin dans l'escalier et tu te présentes.",
      text: "Hi! I don't think we've met. I just moved in upstairs, last week. It's a nice building, very quiet. Do you live here too? Great. Well, nice to meet you. If you ever need anything, just knock. See you around!",
      translation:
        "Salut ! Je crois qu'on ne s'est pas encore rencontrés. Je viens d'emménager à l'étage, la semaine dernière. C'est un bel immeuble, très calme. Vous habitez ici aussi ? Super. Eh bien, enchanté. Si jamais vous avez besoin de quoi que ce soit, frappez à ma porte. À bientôt !",
      keyPhrase: "I don't think we've met",
      seconds: 16,
      publishedAt: '2026-09-20',
    },
    {
      id: 'en-out-decline',
      level: 'B1',
      theme: 'out',
      accent: 'en-US',
      title: 'Refuser poliment une invitation',
      situation:
        'Un ami te propose une soirée, tu ne peux pas venir et tu veux le dire sans froisser.',
      text: "Oh, that sounds really fun, thanks for thinking of me. I'd love to, but I can't make it on Friday. I've already got something I can't move. Honestly, I'm a bit disappointed. Can we do something the week after? I'm free most evenings. And please, tell me how it goes, I want all the details!",
      translation:
        "Oh, ça a l'air vraiment sympa, merci d'avoir pensé à moi. J'adorerais, mais je ne peux pas vendredi. J'ai déjà quelque chose que je ne peux pas déplacer. Franchement, ça m'embête un peu. On se fait quelque chose la semaine d'après ? Je suis libre presque tous les soirs. Et s'il te plaît, raconte-moi comment ça s'est passé, je veux tous les détails !",
      keyPhrase: "I'd love to, but",
      seconds: 24,
      publishedAt: '2026-09-20',
    },
    {
      id: 'en-work-disagree',
      level: 'B2',
      theme: 'work',
      accent: 'en-US',
      title: 'Exprimer un désaccord en réunion',
      situation:
        'En réunion, on propose une décision qui te semble risquée ; tu veux le dire clairement, sans braquer personne.',
      text: "Can I push back on that for a second? I see where you're coming from, and I agree we need to move fast. My concern is the timing. If we launch before the testing is done, we'll be fixing problems in front of customers, and that costs more than a two-week delay. So here's what I'd suggest: we keep the date for the announcement, but we ship the feature in two steps. That way we protect the launch, and we still deliver on time. What do you think?",
      translation:
        "Je peux revenir là-dessus une seconde ? Je comprends votre point de vue, et je suis d'accord qu'il faut aller vite. Ce qui m'inquiète, c'est le calendrier. Si on lance avant la fin des tests, on corrigera les problèmes devant les clients, et ça coûte plus cher que deux semaines de retard. Donc voilà ce que je proposerais : on garde la date pour l'annonce, mais on livre la fonctionnalité en deux étapes. Comme ça, on protège le lancement, et on livre quand même à temps. Qu'en pensez-vous ?",
      keyPhrase: "I see where you're coming from",
      seconds: 36,
      publishedAt: '2026-09-20',
    },
  ],
};

export function createMockLibraryClient(catalog: LibraryCatalog = MOCK_LIBRARY): LibraryClient {
  return {
    async fetch(language, etag) {
      if (language !== catalog.language) throw new AiError('invalid', 'langue sans bibliothèque');
      if (etag === 'mock') return { status: 'same' };
      return { status: 'fresh', catalog, etag: 'mock' };
    },
  };
}
