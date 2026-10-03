# praktis-proxy

Mini-proxy IA de Praktis : relaie trois appels texte et la synthèse vocale vers l'API OpenAI, en gardant la clé côté serveur. Aucune donnée n'est stockée ; les logs ne contiennent que la route, la latence et le code d'erreur.

## Routes

| Route                    | Modèle                    | Crédits          | Rôle                                                                          |
| ------------------------ | ------------------------- | ---------------- | ----------------------------------------------------------------------------- |
| `POST /polish-context`   | gpt-5.4-mini (effort bas) | 1                | Reformule le contexte dicté                                                   |
| `POST /generate-model`   | gpt-5.4 (effort moyen)    | 6                | Génère le modèle oral (titre, kicker, texte, durée)                           |
| `POST /modify-model`     | gpt-5.4-mini (effort bas) | 2                | Applique une instruction de modification                                      |
| `POST /tts`              | gpt-4o-mini-tts           | 1 + 1 / 400 car. | Synthèse vocale du modèle → MP3 (`audio/mpeg`)                                |
| `POST /tts/align`        | whisper-1                 | 0 (120 / h)      | Temps de chaque mot d'un audio déjà synthétisé (surlignage « karaoké »)       |
| `POST /realtime/session` | gpt-realtime-2.1          | 20 (forfait)     | Signe une clé éphémère pour une conversation en direct (WebRTC), 4 min max    |
| `GET /credits`           | —                         | 0                | Solde de l'appareil, barème, heure de remise à zéro                           |
| `GET /health`            | —                         | 0                | Sonde de vie (le processus répond)                                            |
| `GET /ready`             | —                         | 0                | Disponibilité : `select 1` sur Postgres si configuré ; 503 sinon ou à l'arrêt |

En-têtes requis : `X-Device-Id` (uuid anonyme, 8–64 caractères), `X-App-Version`.

## Crédits et maîtrise des coûts

Chaque route coûte un nombre de crédits proportionnel à ce qu'elle facture réellement chez OpenAI (1 crédit ≈ 0,3 c€). Règles :

- **Cache d'abord, gratuit.** Les réponses texte sont gardées 1 h (clé = route + entrée) et les audios sont adressés par contenu sur disque (`data/tts`, LRU `TTS_CACHE_MB`). Un résultat resservi ne coûte rien — y compris pour un autre appareil (l'extrait des Réglages n'est synthétisé qu'une fois pour tout le monde).
- **Une entrée identique en vol = un seul appel amont.** Le retry du client après timeout ou « Réessayer » rejoint la requête en cours au lieu de refacturer.
- **Réservation puis remboursement.** Les crédits sont réservés avant l'appel et rendus si OpenAI échoue.
- **Trois plafonds.** Par appareil et par jour (`DAILY_CREDITS`, → `429` `code: credits`), global par jour et par mois (`DAILY_BUDGET_CREDITS`, `MONTHLY_BUDGET_CREDITS`, → `503` `code: budget`). Les compteurs sont persistés dans Postgres quand `DATABASE_URL` est défini (table `usage_counters`, écriture différée d'une seconde, vidée à l'arrêt), sinon dans `data/usage.json` — un redémarrage ne les remet pas à zéro. Au premier démarrage avec une base vide, l'ancien `usage.json` est importé.
- **Alignement des mots (`/tts/align`).** Même corps que `/tts` (il désigne l'audio), plus `audioSha256`, l'empreinte du MP3 lu par l'app. Le proxy transcrit son exemplaire avec Whisper (horodatage par mot), aligne la transcription sur les mots du texte (découpés sur les blancs, comme l'app) et renvoie `{ words: [[début, fin], …], duration, matched }`, un couple par mot. Gratuit pour l'utilisateur (≈ 0,6 c$/min) mais identifié, calculé une fois par audio (cache `data/align`, `ALIGN_CACHE_MB`) et limité à `ALIGN_HOURLY_LIMIT` calculs par heure et par identité (`429` `code: rate_limit`). Audio absent du cache, ou différent de celui de l'app : `404` — l'app garde son estimation. `ALIGN_DISABLED=1` coupe la route (404).
- Chaque réponse porte `X-Credits-Remaining`, `X-Credits-Total`, `X-Credits-Reset` et `X-Cache` (`hit` / `join` / `miss`) ; l'app affiche le solde dans Réglages.

- **Garde-fous.** Corps limité à 64 Ko sur les routes IA (256 Ko en `/admin`, → `413` `code: too_large`) ; appels OpenAI coupés à 45 s (6 s pour signer une conversation), un seul nouvel essai ; RevenueCat coupé à 3 s (plan déjà connu, sinon gratuit) et `refresh=1` limité à un appel par minute et par utilisateur. En production (Railway ou `NODE_ENV=production`), le proxy refuse de démarrer sans `CLERK_SECRET_KEY` ni `CLERK_JWT_KEY`. À l'arrêt (`SIGTERM`), les requêtes en cours ont 15 s pour finir avant l'écriture des compteurs.

Modèles et efforts de raisonnement sont réglables par variables d'env (`TEXT_MODEL_*`, `TEXT_EFFORT_*`) ; les sorties sont plafonnées (`max_output_tokens`).

## Conversation en direct

`POST /realtime/session` reçoit la situation (titre, type, contexte, texte préparé, langue, accent, voix) et renvoie `{ clientSecret, expiresAt, model, maxSeconds }`. La clé `ek_…` n'est valable que deux minutes pour se connecter ; l'app ouvre ensuite une connexion WebRTC directe avec OpenAI (audio dans les deux sens, détection sémantique de tour de parole, transcription de l'utilisateur), sans repasser par le proxy. Les instructions de session font jouer au modèle l'interlocuteur de la situation (investisseur, recruteur, public…) dans la langue cible, avec des tours courts, et un retour en français quand l'utilisateur le demande. Le forfait de 20 crédits est réservé avant la signature et rendu si OpenAI refuse ; la durée est plafonnée par l'app (`maxSeconds`, 4 min). `REALTIME_MODEL` change le modèle, `REALTIME_DISABLED=1` coupe la route (l'app masque alors le bouton grâce à `talkEnabled` dans `GET /credits`).

## Lancer en local

```bash
cd proxy
cp .env.example .env   # renseigner OPENAI_API_KEY (chargé par `npm run dev` via node --env-file)
npm install
npm run dev            # http://localhost:8787
```

Puis dans l'app : `EXPO_PUBLIC_AI_PROXY_URL=http://<ip-locale>:8787` dans `.env`.

## Bibliothèque (situations du quotidien)

Servie par `GET /library?lang=en` (public, gratuit, `ETag` / 304). Chaque texte est validé (niveau, durée, aucun trou à remplir, expression clé présente), puis synthétisé pour les deux voix et **épinglé** dans le cache voix : l'écoute depuis l'app est servie sans crédit. `LIBRARY_WARM=0` désactive la pré-synthèse au démarrage.

**Deux sources, choisies au démarrage :**

- **Postgres** (`DATABASE_URL` défini — la production). La bibliothèque s'édite **sans redéployer** via `/admin/library` (jeton `ADMIN_TOKEN`, 32 caractères au moins) ou le serveur MCP du dépôt (`mcp/`). Chaque écriture est validée texte par texte puis sur le catalogue entier, dans une transaction : une écriture qui le rendrait invalide est annulée. Chaque écriture incrémente la version (donc l'ETag) et garde une révision (état avant / après) ; toute révision peut être annulée. Un nouveau texte peut rester en **brouillon**, invisible des apps. Si la base ne répond plus, `/library` sert le dernier catalogue en mémoire.
- **Fichiers** (sans `DATABASE_URL` — développement, tests). `content/library/<lang>.json`, validés au démarrage : un fichier invalide empêche le démarrage. `LIBRARY_DIR` change le dossier.

Les fichiers servent aussi de **semence** : une langue absente de la base y est importée au démarrage, une langue présente n'est jamais écrasée. Même contenu = même ETag, donc les apps déjà synchronisées ne retéléchargent rien après la migration. Ils ne sont plus mis à jour depuis la production : une fois une langue en base, la base est la seule source de vérité. `GET /admin/library/:lang/export` produit le fichier à jour si besoin.

| Route (`Authorization: Bearer $ADMIN_TOKEN`)       | Rôle                                                                               |
| -------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `GET /admin/library`                               | langues présentes, version, nombre de textes                                       |
| `GET /admin/library/:lang`                         | tous les textes, brouillons compris, avec statut et position                       |
| `PUT /admin/library/:lang/items/:id` (`?dryRun=1`) | crée ou met à jour ; `status`, `position` facultatifs ; 422 + `issues` si invalide |
| `DELETE /admin/library/:lang/items/:id`            | retire un texte (les entraînements déjà créés ne sont pas touchés)                 |
| `PUT /admin/library/:lang/order`                   | `{ ids }` : ces textes en tête, dans cet ordre                                     |
| `GET /admin/library/:lang/revisions` (`?item=`)    | historique des écritures                                                           |
| `POST /admin/library/revisions/:id/revert`         | rétablit l'état d'avant une révision                                               |
| `GET /admin/library/:lang/export`                  | le catalogue publié au format du fichier                                           |

Schéma dans `src/db/schema.ts`, migrations générées dans `drizzle/` (`npx drizzle-kit generate`) et appliquées au démarrage.

## Tests

```bash
npm run typecheck && npm test
```

Les tests de la base tournent sur PGlite (Postgres en processus) : mêmes migrations, vraies transactions, sans serveur.
