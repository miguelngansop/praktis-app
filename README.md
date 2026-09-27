# Praktis

> Petites actions, tous les jours. À force de discipline, à l'aise en anglais dans 6 mois.

Praktis est une application mobile pour **pratiquer une langue à l'oral** (anglais en priorité, d'autres langues prises en charge) par la répétition régulière de courts modèles audio générés par l'IA. Le cœur du produit n'est pas le contenu : c'est la **régularité**. Des rappels à heures fixes, quelques répétitions par session, un ressenti noté à chaque fois, et une courbe de progression qui se dessine semaine après semaine.

Cas d'usage typiques : se présenter, pitcher un projet à un investisseur, répondre à « Parlez-moi de vous » en entretien, travailler une prononciation précise (« /θ/ », voyelles longues), etc.

> **Note de nommage** — la maquette Claude Design importée s'appelle « Écho ». Le produit s'appelle **Praktis** ; les écrans, la logique et les textes de la maquette sont repris tels quels, seul le nom change.

---

## 1. Le concept en une phrase

**Dire ce qu'on veut travailler → l'IA renvoie un modèle audio → on l'écoute, on le répète en s'enregistrant, on note son ressenti → l'app rappelle à heures fixes → on suit sa progression.**

C'est une boucle courte (2 à 5 minutes) conçue pour être répétée chaque jour, pas une leçon longue à suivre une fois.

## 2. La boucle utilisateur

```
 ┌─────────────┐    ┌──────────────┐    ┌──────────────┐    ┌─────────────┐
 │ 1. Contexte │ →  │ 2. Modèle IA │ →  │ 3. Planning  │ →  │ Entraînement│
 │ (dicté ou   │    │ (texte +     │    │ (répétitions,│    │   créé      │
 │  écrit)     │    │  voix TTS)   │    │  rappels,    │    │             │
 └─────────────┘    └──────────────┘    │  heures)     │    └──────┬──────┘
                                        └──────────────┘           │
                          ┌──────────────────────────────────────┘
                          ▼
 ┌──────────────────────────────────────────────────────────────────┐
 │  À chaque rappel — SESSION DE PRATIQUE                            │
 │   ① Écouter le modèle (mot à mot surligné, vitesse réglable)      │
 │   ② Répéter N fois en s'enregistrant (prompteur défilant,         │
 │      texte masquable pour tester la mémoire)                      │
 │   ③ Noter son ressenti : Laborieux · Hésitant · Correct ·         │
 │      Fluide · Naturel                                             │
 └──────────────────────────────────────────────────────────────────┘
                          │
                          ▼
 ┌──────────────┐     ┌──────────────┐
 │  Historique  │ ──→ │   Archives   │   « Je le répète bien » →
 │  (courbe de  │     │  (maîtrisé,  │   plus de rappels, réactivable
 │   ressenti)  │     │   sans rappel)│
 └──────────────┘     └──────────────┘
```

## 3. Écrans (d'après la maquette `design/Echo.dc.html`)

L'app est un flux d'écrans unique dans un cadre iPhone (402 × 874), thème sombre par défaut avec un thème clair, 4 onglets en bas.

| Écran                                | Rôle                     | Éléments clés                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------ | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Accueil (« Entraîner »)**          | Point d'entrée quotidien | Compteur d'entraînements actifs · carte « Prochain rappel · 18:30 » avec bouton Play · liste « En cours » avec mini-sparkline de ressenti par entraînement · bouton flottant **+** pour en créer un · toggle thème · cloche                                                                                                                                             |
| **Décrire le contexte**              | Étape 1 de création      | Micro avec transcription en direct (ou saisie clavier) · bouton **Reformuler** (l'IA nettoie le contexte) · édition manuelle · **Générer le modèle**                                                                                                                                                                                                                    |
| **Modèle proposé**                   | Étape 2 de création      | Texte du modèle mot à mot · lecteur audio (play/pause, restart, vitesse 0,75× / 1× / 1,25×) · étiquette de voix (« voix femme · Américain ») · **Modifier** à la main · **Demander une modification** à l'IA via chips (Plus court, Plus lent, Plus formel, Moins de jargon, Ajouter une accroche) ou dictée · versions V1 / V2 comparables · **Enregistrer ce modèle** |
| **Écoute & répétition (planning)**   | Étape 3 de création      | Répétitions par session (3 / 5 / 8) · rappels par jour (1 / 2 / 3) · heures (08:00, 12:30, 18:30, 21:00) · toggle « M'enregistrer à chaque session » · résumé « Ce qui va se passer » · **Enregistrer et planifier**                                                                                                                                                    |
| **Entraînement créé** (bottom sheet) | Confirmation             | Rappel des 3 promesses (notification, écoute/répète/ressenti, progression dans Historique) · **Commencer la première session** / Plus tard                                                                                                                                                                                                                              |
| **Session de pratique**              | Le cœur quotidien        | ① Écouter le modèle (surlignage mot à mot, vitesse de défilement du prompteur Lent/Normal/Rapide, masquer le texte) · ② « À toi — répétition i/N » avec micro, forme d'onde, chrono, points de progression, liste des prises · ③ Ressenti sur 5 niveaux · **Enregistrer la session** · lien « Je le répète bien — archiver »                                            |
| **Historique**                       | Suivi de progression     | Total des répétitions · recherche (entraînement, « hier », « 18:32 ») · liste avec sparkline · accès au détail                                                                                                                                                                                                                                                          |
| **Détail d'un entraînement**         | Analyse                  | 3 stats (répétitions, ressenti actuel, progression +N) · histogramme de ressenti première → dernière session · journal groupé par jour (heure, durée, version du modèle, points de ressenti, bouton Play sur chaque prise) · **Reprendre** / Archiver                                                                                                                   |
| **Bibliothèque**                     | Situations du quotidien  | Niveau (Débutant · Intermédiaire · Avancé) · situations par thème · fiche : texte mot à mot, expression clé, écoute **sans crédit**, traduction · **Ajouter à mes entraînements** → planning → entraînement ordinaire. Catalogue servi par le proxy (`GET /library`), gardé hors ligne, enrichi sans mise à jour de l'app                                               |
| **Archives** (depuis l'Historique)   | Ce qui est maîtrisé      | « Maîtrisés — plus de rappels » · date d'archivage · bouton **Réactiver**                                                                                                                                                                                                                                                                                               |
| **Réglages**                         | Configuration            | Langue à apprendre (Anglais, Français, Espagnol, Allemand, Italien, Portugais, Japonais, Mandarin) · Accent selon la langue (ex. Anglais : Américain / Canadien / Britannique) · Voix (Femme / Homme / Personnalisée avec description libre) · Écouter un extrait                                                                                                       |

Modales / feedback transverses : bottom sheets (pickers langue / accent / voix / répétitions / rappels), sheet « Demander une modification », toasts (« Session enregistrée · ressenti Fluide », « Archivé — les rappels sont arrêtés », « Réactivé · rappels repris »…).

## 4. Modèle de données (déduit de la maquette)

```ts
type Feeling = 1 | 2 | 3 | 4 | 5; // Laborieux · Hésitant · Correct · Fluide · Naturel

interface Exercise {
  id: string;
  kicker: string; // "Pitch · FR", "Prononciation · EN", "Entretien · FR"
  title: string; // "Pitch investisseurs — 30 s"
  context: string; // ce que l'utilisateur a dicté / écrit
  models: ModelVersion[]; // V1 initiale, V2 modifiée, édition manuelle…
  language: string; // "Anglais"
  accent: string; // "Américain"
  voice: 'Femme' | 'Homme' | string; // ou description libre
  schedule: {
    repsPerSession: 3 | 5 | 8;
    remindersPerDay: 1 | 2 | 3;
    hours: string[]; // ["08:00", "18:30"]
    keepRecordings: boolean;
  };
  archived: boolean;
  archivedOn?: string;
  log: SessionEntry[]; // du plus récent au plus ancien
}

interface ModelVersion {
  version: number;
  text: string;
  audioUrl?: string; // TTS généré
  durationSec: number; // ex. 28
}

interface SessionEntry {
  ts: number; // date de la session
  time: string; // "18:32"
  dur: string; // "0:27"
  version: number; // version du modèle utilisée
  feeling: Feeling;
  takes?: { n: number; dur: string; audioUrl?: string }[];
}

interface Settings {
  language: string;
  accent: string;
  voice: string;
  voiceCustom: string;
  theme: 'dark' | 'light';
}
```

La **progression** est calculée uniquement à partir des ressentis auto-déclarés : sparkline des 6–8 derniers, tendance `dernier − premier`, histogramme complet dans le détail. C'est volontairement simple et honnête ; une évaluation automatique de la prononciation peut venir plus tard (la maquette y fait allusion : « Répète par-dessus le modèle — je compare ensuite »).

## 5. Fonctionnalités à construire

### MVP

- [x] Bienvenue au premier lancement (promesse, déroulé, niveau) ; langue, accent et voix se règlent dans Réglages.
- [ ] Création d'un entraînement : dictée (speech-to-text) ou saisie, reformulation IA du contexte.
- [ ] Génération du modèle par l'IA (texte) + synthèse vocale (TTS) dans la langue / l'accent / la voix choisis.
- [ ] Itération sur le modèle : chips de modification, dictée d'une demande, édition manuelle, versions comparables.
- [ ] Planification : répétitions par session, rappels par jour, heures ; **notifications locales**.
- [ ] Session de pratique : lecture avec surlignage mot à mot et vitesse, prompteur défilant, masquage du texte, enregistrement des prises, ressenti sur 5 niveaux.
- [ ] Historique + détail avec courbes de ressenti, recherche.
- [ ] Archivage / réactivation.
- [ ] Persistance locale (les entraînements, prises et journaux vivent sur l'appareil).
- [ ] Thème sombre / clair.

### Plus tard

- Comparaison automatique prise vs modèle (score de prononciation, mots ratés).
- Streaks / rappels adaptatifs quand on décroche.
- Voix personnalisée (clonage ou description libre).
- Synchronisation cloud / multi-appareils.
- Export / partage d'une prise (préparer un vrai pitch).

## 6. Design system

La maquette suit **Nocturne** (voir [design/_ds/nocturne/readme.md](design/_ds/nocturne/readme.md) et [design/nocturne.css](design/nocturne.css)) :

- Fond sombre `#161826`, surface `#232532`, texte `#e9e9ed`, **un seul accent** blurple `#9184d9` avec rampe 100–900.
- Inter, poids 500 pour les titres, hiérarchie par la taille et l'espace, jamais par le gras.
- Rayons 16 px sur les cartes / listes, boutons pilules (999 px), actions primaires en teinte d'accent à 24 % (pas de fond plein).
- Icônes **Phosphor** (regular / fill / bold).
- Animations discrètes : pulsation du micro, forme d'onde, shimmer pendant que l'IA « réfléchit », montée des bottom sheets.
- Thème clair défini par surcharge des mêmes variables (`[data-theme="light"]`).

## 7. Lancer le projet

### Pré-requis

- Node ≥ 20, npm, Xcode (simulateur iOS) ou un iPhone avec Expo Go / un development build.
- Les modules natifs (micro, reconnaissance vocale, notifications, SQLite) exigent un **development build** ; Expo Go suffit pour naviguer dans l'interface avec l'IA en mode démo.

### Application mobile

```bash
npm install
cp .env.example .env          # EXPO_PUBLIC_AI_PROXY_URL vide = IA simulée (MockAiClient)
npm run ios                   # ou : npx expo run:ios pour un development build
```

Scripts utiles :

| Commande              | Rôle                                                                      |
| --------------------- | ------------------------------------------------------------------------- |
| `npm run check`       | typecheck + lint + tests (la vérification de référence)                   |
| `npm test`            | tests Jest (base SQLite en mémoire, modules natifs mockés)                |
| `npm run export:ios`  | bundle iOS hors ligne (vérifie que Metro compile tout)                    |
| `npm run db:generate` | régénère les migrations Drizzle après un changement de `src/db/schema.ts` |

**Development build sans Xcode récent** (le SDK 57 exige Xcode 26) : EAS compile un dev client
pour le simulateur dans le cloud, profil `development` de `eas.json` (projet EAS `your-expo-account/praktis`).

```bash
npx eas-cli@latest login
npx eas-cli@latest build --profile development --platform ios   # ~10 min, .tar.gz à télécharger
tar -xzf build.tar.gz && xcrun simctl install booted Praktis.app
npx expo start --dev-client                                       # puis ouvrir l'app Praktis sur le simulateur
```

Le JS vient de Metro (donc du `.env` local) : le build n'est à refaire qu'après l'ajout d'un module
natif. C'est la seule façon de tester les achats (RevenueCat), la conversation WebRTC et les
notifications ; Expo Go ne les embarque pas.

### Proxy IA

La clé OpenAI ne quitte jamais le serveur. Voir [proxy/README.md](proxy/README.md).

```bash
cd proxy && cp .env.example .env   # OPENAI_API_KEY
npm install && npm run dev         # http://localhost:8787
```

Puis, dans `.env` de l'app : `EXPO_PUBLIC_AI_PROXY_URL=http://<ip-locale>:8787`.

### Comptes et abonnements (Clerk + RevenueCat)

Sans clé Clerk, l'app s'ouvre directement (mode démo, Expo Go, tests). Avec, l'écran de connexion s'impose au premier lancement : e-mail → code à 6 chiffres (le compte est créé au passage s'il n'existe pas). Le jeton de session est joint à chaque appel du proxy, qui compte les crédits par utilisateur et non plus par appareil.

Réglage de l'instance Clerk (dashboard → _User & authentication_) : **Email address** requis, vérifié à l'inscription par **code**, connexion par **code e-mail** ; **Password** désactivé ; _Sign in with Apple / Google_ seulement si `EXPO_PUBLIC_CLERK_SSO` les liste (ajouter `praktis://sso-callback` aux _Redirect URLs_ des _Native applications_).

Réglage RevenueCat (projet Praktis) : un droit (**entitlement**) `praktis_pro`, une offre (**offering**) `default` avec les forfaits `$rc_monthly` et `$rc_annual` reliés aux produits App Store Connect (`com.softlydesign.praktis.pro.monthly` / `.yearly`). Le proxy lit ce droit avec la clé secrète REST (`REVENUECAT_SECRET_KEY`) ; l'identifiant client RevenueCat est l'identifiant utilisateur Clerk, donc l'abonnement suit le compte. Les achats ne fonctionnent que dans une build native (TestFlight / dev client, cf. plus haut), pas dans Expo Go ; avec une clé **Test Store** (`test_…`), RevenueCat simule la feuille d'achat sur le simulateur, sans App Store Connect.

### Variables d'environnement

| Variable                                          | Où    | Rôle                                                                                                                                                          |
| ------------------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `EXPO_PUBLIC_AI_PROXY_URL`                        | app   | URL du proxy ; vide → IA simulée et lecture du modèle silencieuse (mode démo)                                                                                 |
| `EXPO_PUBLIC_SENTRY_DSN`                          | app   | Si renseignée, brancher un rapporteur via `setErrorReporter` dans `app/_layout.tsx` (`src/lib/log.ts`)                                                        |
| `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`               | app   | Clé publique Clerk : connexion obligatoire (e-mail + code) ; vide → pas de compte, app ouverte (démo, tests)                                                  |
| `EXPO_PUBLIC_CLERK_SSO`                           | app   | Boutons sociaux sur l'écran de connexion : `apple,google` (à activer aussi dans le dashboard Clerk)                                                           |
| `EXPO_PUBLIC_REVENUECAT_IOS_KEY` / `_ANDROID_KEY` | app   | Clés publiques RevenueCat par plateforme : active Praktis Pro (paywall, section Réglages) ; build native requise                                              |
| `OPENAI_API_KEY`                                  | proxy | Clé OpenAI (texte et voix)                                                                                                                                    |
| `DAILY_CREDITS` / `PRO_DAILY_CREDITS`             | proxy | Crédits IA par compte et par jour, plan gratuit / Pro (défaut 60 / 300 ; reformuler 1, générer 6, modifier 2, voix 2–5, conversation 20)                      |
| `CLERK_SECRET_KEY` (ou `CLERK_JWT_KEY`)           | proxy | Vérifie le jeton de session Clerk (`Authorization: Bearer`) ; les crédits sont comptés par utilisateur. Vide → par appareil (développement)                   |
| `REVENUECAT_SECRET_KEY`                           | proxy | Clé secrète REST v1 : lit le droit `praktis_pro` de l'utilisateur (cache 5 min, `GET /credits?refresh=1` force la relecture). Vide → tout le monde en gratuit |
| `DAILY_BUDGET_CREDITS` / `MONTHLY_BUDGET_CREDITS` | proxy | Plafonds globaux du service (défaut 5 000 / 100 000)                                                                                                          |
| `DATA_DIR`, `TTS_CACHE_MB`                        | proxy | Persistance des compteurs et cache voix (défaut `./data`, 200 Mo)                                                                                             |
| `TEXT_MODEL_*`, `TEXT_EFFORT_*`                   | proxy | Modèles et effort de raisonnement par route                                                                                                                   |
| `REALTIME_MODEL`, `REALTIME_DISABLED`             | proxy | Modèle de la conversation en direct (défaut `gpt-realtime-2.1`) ; `1` pour couper la route                                                                    |

## 8. Architecture

![Architecture technique de Praktis : ce qui tourne sur le téléphone, ce que fait le proxy, les services tiers, puis les contrôles du proxy à chaque appel payant](docs/architecture/architecture-technique.gif)

Une ligne par fonctionnalité, une couleur par ligne ; les points rouges suivent le sens des requêtes.

- **Texte IA, voix, conversation** : l'app n'appelle jamais OpenAI avec une clé. Elle passe par le proxy, qui garde la clé et facture des crédits. Seule exception : une fois la clé éphémère signée (`/realtime/session`), l'audio de la conversation passe en WebRTC directement entre l'app et OpenAI.
- **Compte et plan** : le jeton Clerk accompagne chaque appel ; le proxy le vérifie et lit le plan chez RevenueCat (60 crédits / jour en Free, 300 en Pro).
- **Bibliothèque** : servie depuis Postgres (`GET /library`, ETag, sans crédit), copiée dans SQLite sur le téléphone, éditée sans redéploiement via `/admin/library` ou le serveur MCP (`mcp/`).
- **Rappels, entraînements, prises** : 100 % locaux (SQLite + fichiers audio).

Source : [`docs/architecture/architecture-technique.html`](docs/architecture/architecture-technique.html), un SVG animé qui s'ouvre dans un navigateur. Après une modification, régénérer le GIF avec les commandes en tête de [`docs/architecture/capture.py`](docs/architecture/capture.py) (échelle `2` pour un rendu net).

## 9. Structure du code

```
app/                        Expo Router (fichiers = routes)
  _layout.tsx               providers, migrations, notifications, polices, garde de connexion
  sign-in.tsx               connexion (e-mail + code, Apple / Google en option)
  paywall.tsx               Praktis Pro (forfaits RevenueCat, achat, restauration)
  (tabs)/                   Entraîner · Historique · Bibliothèque · Réglages
  library/[itemId]          fiche d'une situation de la bibliothèque
  archives.tsx              archives (depuis l'Historique)
  create/                   context → model → schedule
  practice/[exerciseId]     session de pratique
  exercise/[exerciseId]     détail d'un entraînement
  privacy.tsx
src/
  ai/                       AiClient (HTTP vers le proxy) + MockAiClient ; jeton de session joint aux appels
  auth/                     Clerk : AuthProvider / useSession, jeton pour les clients IA, erreurs traduites
  billing/                  RevenueCat : configuration liée au compte, droit `praktis_pro`, forfaits, achat, restauration
  features/talk/            conversation en direct (WebRTC ↔ OpenAI Realtime), machine d'état, écran
  audio/                    recorder, player, stt, ttsCache (audio OpenAI en cache), storage
  db/                       schema Drizzle, migrations, repos, selectors, useLive
  features/                 écrans et hooks par domaine (home, create, practice, history, settings, auth, billing)
  i18n/fr.ts                toutes les chaînes visibles
  notifications/            planification pure + scheduler expo-notifications
  store/createFlow.ts       état du flux de création (zustand)
  ui/                       tokens Nocturne, ThemeProvider, composants
  test/                     helpers de test, mocks des modules natifs
proxy/                      service Hono (API OpenAI) — déployable sur Railway
docs/                       PRD.md · PLAN.md · BACKLOG.md · PRIVACY.md · CHANGES.md
  architecture/             schéma d'architecture animé (HTML source, GIF, script de capture)
design/                     maquette Claude Design (source de vérité UI)
```

Principes : toute écriture BD passe par `src/db/repos` ; toute chaîne visible par `src/i18n/fr.ts` ; les modules natifs sont derrière une interface (`Recorder`, `Player`, `Tts`, `Stt`, `AiClient`, `NotificationPort`) et mockés dans `src/test/mocks`.

## 10. Décisions techniques

Détail dans [docs/PRD.md](docs/PRD.md) §7–8 ; écarts d'implémentation dans [docs/CHANGES.md](docs/CHANGES.md).

| Sujet                               | Décision                                                                                                                                                                                       |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App mobile                          | Expo SDK 57 / React Native + TypeScript strict, Expo Router — iOS d'abord, Android ensuite                                                                                                     |
| BD embarquée                        | SQLite (`expo-sqlite`) + Drizzle ORM, migrations versionnées ; audio sur disque, chemins en BD                                                                                                 |
| Génération / modification du modèle | OpenAI (`gpt-5.4-mini` · `gpt-5.4`, sorties structurées) via un mini-proxy Hono (aucune clé dans l'app)                                                                                        |
| Synthèse vocale                     | OpenAI `gpt-4o-mini-tts` (voix `marin` / `cedar`) via le proxy (`/tts`), audio mis en cache sur l'appareil ; pas de voix native                                                                |
| Transcription (dictée)              | Reconnaissance vocale native du téléphone                                                                                                                                                      |
| Comptes                             | Clerk (e-mail + code, Apple / Google en option) ; le proxy vérifie le jeton et compte les crédits par utilisateur. Entraînements et prises restent locaux ([docs/PRIVACY.md](docs/PRIVACY.md)) |
| Rappels                             | Notifications locales quotidiennes, une par créneau horaire, réconciliées au démarrage                                                                                                         |
| Monétisation                        | Freemium : 60 crédits IA / jour gratuits, Praktis Pro (RevenueCat + StoreKit / Play Billing) = 300 / jour                                                                                      |
