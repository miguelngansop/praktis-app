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
| **Archives**                         | Ce qui est maîtrisé      | « Maîtrisés — plus de rappels » · date d'archivage · bouton **Réactiver**                                                                                                                                                                                                                                                                                               |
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

- [ ] Onboarding minimal : langue, accent, voix.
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

### Proxy IA

La clé OpenAI ne quitte jamais le serveur. Voir [proxy/README.md](proxy/README.md).

```bash
cd proxy && cp .env.example .env   # OPENAI_API_KEY
npm install && npm run dev         # http://localhost:8787
```

Puis, dans `.env` de l'app : `EXPO_PUBLIC_AI_PROXY_URL=http://<ip-locale>:8787`.

### Variables d'environnement

| Variable                                          | Où    | Rôle                                                                                                             |
| ------------------------------------------------- | ----- | ---------------------------------------------------------------------------------------------------------------- |
| `EXPO_PUBLIC_AI_PROXY_URL`                        | app   | URL du proxy ; vide → IA simulée et lecture du modèle silencieuse (mode démo)                                    |
| `EXPO_PUBLIC_SENTRY_DSN`                          | app   | Si renseignée, brancher un rapporteur via `setErrorReporter` dans `app/_layout.tsx` (`src/lib/log.ts`)           |
| `OPENAI_API_KEY`                                  | proxy | Clé OpenAI (texte et voix)                                                                                       |
| `DAILY_CREDITS`                                   | proxy | Crédits IA par appareil et par jour (défaut 60 ; reformuler 1, générer 6, modifier 2, voix 2–5, conversation 20) |
| `DAILY_BUDGET_CREDITS` / `MONTHLY_BUDGET_CREDITS` | proxy | Plafonds globaux du service (défaut 5 000 / 100 000)                                                             |
| `DATA_DIR`, `TTS_CACHE_MB`                        | proxy | Persistance des compteurs et cache voix (défaut `./data`, 200 Mo)                                                |
| `TEXT_MODEL_*`, `TEXT_EFFORT_*`                   | proxy | Modèles et effort de raisonnement par route                                                                      |
| `REALTIME_MODEL`, `REALTIME_DISABLED`             | proxy | Modèle de la conversation en direct (défaut `gpt-realtime-2.1`) ; `1` pour couper la route                       |

## 8. Structure du code

```
app/                        Expo Router (fichiers = routes)
  _layout.tsx               providers, migrations, notifications, polices
  (tabs)/                   Entraîner · Historique · Archives · Réglages
  create/                   context → model → schedule
  practice/[exerciseId]     session de pratique
  exercise/[exerciseId]     détail d'un entraînement
  privacy.tsx
src/
  ai/                       AiClient (HTTP vers le proxy) + MockAiClient
  features/talk/            conversation en direct (WebRTC ↔ OpenAI Realtime), machine d'état, écran
  audio/                    recorder, player, stt, ttsCache (audio OpenAI en cache), storage
  db/                       schema Drizzle, migrations, repos, selectors, useLive
  features/                 écrans et hooks par domaine (home, create, practice, history, settings)
  i18n/fr.ts                toutes les chaînes visibles
  notifications/            planification pure + scheduler expo-notifications
  store/createFlow.ts       état du flux de création (zustand)
  ui/                       tokens Nocturne, ThemeProvider, composants
  test/                     helpers de test, mocks des modules natifs
proxy/                      service Hono (API OpenAI) — déployable sur Railway
docs/                       PRD.md · PLAN.md · PRIVACY.md · CHANGES.md
design/                     maquette Claude Design (source de vérité UI)
```

Principes : toute écriture BD passe par `src/db/repos` ; toute chaîne visible par `src/i18n/fr.ts` ; les modules natifs sont derrière une interface (`Recorder`, `Player`, `Tts`, `Stt`, `AiClient`, `NotificationPort`) et mockés dans `src/test/mocks`.

## 9. Décisions techniques

Détail dans [docs/PRD.md](docs/PRD.md) §7–8 ; écarts d'implémentation dans [docs/CHANGES.md](docs/CHANGES.md).

| Sujet                               | Décision                                                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------- |
| App mobile                          | Expo SDK 57 / React Native + TypeScript strict, Expo Router — iOS d'abord, Android ensuite              |
| BD embarquée                        | SQLite (`expo-sqlite`) + Drizzle ORM, migrations versionnées ; audio sur disque, chemins en BD          |
| Génération / modification du modèle | OpenAI (`gpt-5.4-mini` · `gpt-5.4`, sorties structurées) via un mini-proxy Hono (aucune clé dans l'app) |
| Synthèse vocale                     | OpenAI `gpt-4o-mini-tts` via le proxy (`/tts`), audio mis en cache sur l'appareil ; pas de voix native  |
| Transcription (dictée)              | Reconnaissance vocale native du téléphone                                                               |
| Comptes                             | Aucun compte en v1, tout est local et privé ([docs/PRIVACY.md](docs/PRIVACY.md))                        |
| Rappels                             | Notifications locales quotidiennes, une par créneau horaire, réconciliées au démarrage                  |
| Monétisation                        | Gratuit en v1, freemium prévu plus tard                                                                 |
