# praktis-proxy

Mini-proxy IA de Praktis : relaie trois appels texte et la synthèse vocale vers l'API OpenAI, en gardant la clé côté serveur. Aucune donnée n'est stockée ; les logs ne contiennent que la route, la latence et le code d'erreur.

## Routes

| Route | Modèle | Crédits | Rôle |
| --- | --- | --- | --- |
| `POST /polish-context` | gpt-5.4-mini (effort bas) | 1 | Reformule le contexte dicté |
| `POST /generate-model` | gpt-5.4 (effort moyen) | 6 | Génère le modèle oral (titre, kicker, texte, durée) |
| `POST /modify-model` | gpt-5.4-mini (effort bas) | 2 | Applique une instruction de modification |
| `POST /tts` | gpt-4o-mini-tts | 1 + 1 / 400 car. | Synthèse vocale du modèle → MP3 (`audio/mpeg`) |
| `POST /realtime/session` | gpt-realtime-2.1 | 20 (forfait) | Signe une clé éphémère pour une conversation en direct (WebRTC), 4 min max |
| `GET /credits` | — | 0 | Solde de l'appareil, barème, heure de remise à zéro |
| `GET /health` | — | 0 | Sonde |

En-têtes requis : `X-Device-Id` (uuid anonyme, 8–64 caractères), `X-App-Version`.

## Crédits et maîtrise des coûts

Chaque route coûte un nombre de crédits proportionnel à ce qu'elle facture réellement chez OpenAI (1 crédit ≈ 0,3 c€). Règles :

- **Cache d'abord, gratuit.** Les réponses texte sont gardées 1 h (clé = route + entrée) et les audios sont adressés par contenu sur disque (`data/tts`, LRU `TTS_CACHE_MB`). Un résultat resservi ne coûte rien — y compris pour un autre appareil (l'extrait des Réglages n'est synthétisé qu'une fois pour tout le monde).
- **Une entrée identique en vol = un seul appel amont.** Le retry du client après timeout ou « Réessayer » rejoint la requête en cours au lieu de refacturer.
- **Réservation puis remboursement.** Les crédits sont réservés avant l'appel et rendus si OpenAI échoue.
- **Trois plafonds.** Par appareil et par jour (`DAILY_CREDITS`, → `429` `code: credits`), global par jour et par mois (`DAILY_BUDGET_CREDITS`, `MONTHLY_BUDGET_CREDITS`, → `503` `code: budget`). Les compteurs sont persistés dans `data/usage.json` (un redémarrage ne les remet pas à zéro).
- Chaque réponse porte `X-Credits-Remaining`, `X-Credits-Total`, `X-Credits-Reset` et `X-Cache` (`hit` / `join` / `miss`) ; l'app affiche le solde dans Réglages.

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

`content/library/<lang>.json` : un catalogue par langue, versionné dans le dépôt, servi par `GET /library?lang=en` (public, gratuit, `ETag` / 304). Au démarrage, chaque texte est validé (niveau, durée, aucun trou à remplir, expression clé présente) — un fichier invalide empêche le démarrage — puis synthétisé pour les deux voix et **épinglé** dans le cache voix : l'écoute depuis l'app est servie sans crédit. Publier un texte = éditer le JSON, incrémenter `version`, déployer. `LIBRARY_DIR` change le dossier, `LIBRARY_WARM=0` désactive la pré-synthèse.

## Tests

```bash
npm run typecheck && npm test
```
