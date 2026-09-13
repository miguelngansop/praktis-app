# praktis-proxy

Mini-proxy IA de Praktis : relaie trois appels texte et la synthèse vocale vers l'API OpenAI, en gardant la clé côté serveur. Aucune donnée n'est stockée ; les logs ne contiennent que la route, la latence et le code d'erreur.

## Routes

| Route | Modèle | Rôle |
| --- | --- | --- |
| `POST /polish-context` | gpt-5.4-mini (effort bas) | Reformule le contexte dicté |
| `POST /generate-model` | gpt-5.4 (effort moyen) | Génère le modèle oral (titre, kicker, texte, durée) |
| `POST /modify-model` | gpt-5.4 (effort bas) | Applique une instruction de modification |
| `POST /tts` | gpt-4o-mini-tts | Synthèse vocale du modèle → MP3 (`audio/mpeg`) |
| `GET /health` | — | Sonde |

En-têtes requis : `X-Device-Id` (uuid anonyme, 8–64 caractères), `X-App-Version`. Quota : `DAILY_QUOTA` appels par appareil et par jour (défaut 50) → `429`.

## Lancer en local

```bash
cd proxy
cp .env.example .env   # renseigner OPENAI_API_KEY
npm install
npm run dev            # http://localhost:8787
```

Puis dans l'app : `EXPO_PUBLIC_AI_PROXY_URL=http://<ip-locale>:8787` dans `.env`.

## Tests

```bash
npm run typecheck && npm test
```
