/**
 * Règles éditoriales de la bibliothèque (docs/PRD-BIBLIOTHEQUE.md §5), pour que Claude écrive
 * des textes conformes du premier coup. Le proxy reste seul juge : il revalide tout.
 */

export const LEVELS = ['A1', 'A2', 'B1', 'B2'] as const;
export const THEMES = [
  'meet',
  'work',
  'out',
  'phone',
  'travel',
  'health',
  'home',
  'studies',
] as const;

export const THEME_LABELS: Record<(typeof THEMES)[number], string> = {
  meet: 'Rencontrer',
  work: 'Au travail',
  out: 'Sortir & manger',
  phone: 'Au téléphone',
  travel: 'Se déplacer',
  health: 'Santé & rendez-vous',
  home: 'Chez soi',
  studies: 'Études',
};

/** Rappel court, placé dans la description de l'outil d'écriture. */
export const RULES_SHORT = `Règles (le proxy refuse sinon) : id « <langue>-<thème>-<mots-en-anglais> » en minuscules (ex. en-out-order-coffee) ; texte à la première personne, une seule voix, jamais un dialogue ; aucun trou à remplir (pas de crochets, de « X » isolé, de « ... » ni « … ») ; keyPhrase = sous-chaîne exacte du texte ; durée à 2,5 mots/s dans les bornes du niveau — A1 25–55 mots, A2 30–60, B1 45–80, B2 65–105 ; title en français (3–40 car.), situation en français (une phrase, « Tu … »), translation en français.`;

export const BRIEF = `# Écrire un texte pour la bibliothèque Praktis

Un texte = **la personne qui apprend parle**, à la première personne, dans une situation courante. Une seule voix, jamais un dialogue : c'est ce que Praktis fait écouter puis répéter à voix haute. Le texte est lu par une synthèse vocale, puis répété tel quel.

## Champs

| Champ | Langue | Règle |
|---|---|---|
| id | — | « <langue>-<thème>-<mots-clés> », minuscules et tirets, stable (ne change jamais une fois publié). Ex. en-out-order-coffee |
| level | — | A1, A2, B1 ou B2 |
| theme | — | ${THEMES.map((t) => `${t} (${THEME_LABELS[t]})`).join(', ')} |
| accent | — | locale de la voix, ex. en-US, en-GB |
| title | français | 3 à 40 caractères, ce que la personne va faire : « Commander un café » |
| situation | français | une phrase : où, avec qui, pourquoi. « Tu commandes un café au comptoir, avant le travail. » |
| text | langue cible | le texte à dire, complet et prononçable du premier au dernier mot |
| translation | français | traduction fidèle et naturelle du texte |
| keyPhrase | langue cible | facultatif : l'expression à retenir, **copiée exactement** depuis le texte |
| publishedAt | — | « AAAA-MM-JJ » ; laissé vide, le serveur MCP met la date du jour (ou garde celle d'un texte existant) |

## Niveaux

| Niveau | Ce que ça veut dire | Viser | Bornes acceptées |
|---|---|---|---|
| A1–A2 (Débutant) | présent, phrases de 5 à 9 mots, les 1 000 mots les plus courants | 12–20 s | A1 25–55 mots, A2 30–60 mots |
| B1 (Intermédiaire) | passé et futur, connecteurs, une expression idiomatique | 20–30 s | 45–80 mots |
| B2 (Avancé) | nuances (concéder, atténuer, relancer), registre adapté | 30–40 s | 65–105 mots |

La durée est estimée à 2,5 mots par seconde.

## Règles d'écriture

- Phrases courtes, rythme naturel à l'oral, ponctuation classique. Aucune liste, aucun markdown, aucune didascalie.
- **Jamais de trou à remplir** : aucun crochet, aucun « [nom] », aucun « X » isolé, aucun « ... » ni « … ».
- N'invente pas de détails précis inutiles (noms de marque, adresses, chiffres exacts) : on formule comme à l'oral, « la gare centrale », « vers six heures ».
- Respecte l'orthographe de l'accent (colour / color).
- Chaque situation existe à un seul niveau au départ : celui où elle est la plus naturelle.

## Méthode

1. \`library_list\` pour voir ce qui existe (éviter les doublons de situation).
2. Écrire le texte, puis \`library_check\` : le proxy valide sans rien publier et renvoie les problèmes précis.
3. Corriger jusqu'à ce que la vérification passe, puis \`library_save\` — en brouillon (\`status: "draft"\`) pour une relecture, ou publié directement.
4. Un texte publié est visible dans les apps en moins de 6 h (tout de suite en tirant la liste), avec ses deux voix déjà prêtes.
5. En cas d'erreur : \`library_history\` puis \`library_revert\`.`;
