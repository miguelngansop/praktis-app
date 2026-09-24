# praktis-mcp

Serveur MCP (stdio) pour éditer la **bibliothèque de production** depuis Claude, sans commit ni
déploiement. Il ne fait que transporter : le proxy valide chaque texte, garde l'historique et
synthétise les voix (routes `/admin/library`, voir `proxy/README.md`).

## Installer

```bash
cd mcp && npm install
cp .env.example .env   # puis y mettre PRAKTIS_ADMIN_TOKEN (= ADMIN_TOKEN sur Railway)
```

Le serveur est déclaré dans `.mcp.json` à la racine : Claude Code le propose au lancement de
`claude` dans le dépôt (à approuver une fois). Pour Claude Desktop, même commande :
`<dépôt>/mcp/node_modules/.bin/tsx <dépôt>/mcp/src/index.ts`.

## Outils

| Outil               | Effet                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------- |
| `library_rules`     | règles éditoriales (niveaux, durées, champs) — à lire avant d'écrire                   |
| `library_languages` | langues en production, versions, nombre de textes                                      |
| `library_list`      | textes d'une langue, ordre éditorial, brouillons compris                               |
| `library_get`       | un texte complet                                                                       |
| `library_check`     | validation par le proxy, **sans rien enregistrer**                                     |
| `library_save`      | crée ou met à jour ; un **nouveau** texte part en brouillon sauf `status: "published"` |
| `library_remove`    | retire un texte (annulable)                                                            |
| `library_reorder`   | place des textes en tête                                                               |
| `library_history`   | dernières révisions                                                                    |
| `library_revert`    | annule une révision                                                                    |
| `library_export`    | catalogue publié au format de `proxy/content/library/<langue>.json`                    |

Et le prompt `library_brief` (les mêmes règles, en commande `/`).

Exemple : « Écris trois situations A2 sur le thème téléphone, vérifie-les, et enregistre-les en
brouillon. » Puis, après relecture : « Publie les brouillons. »

## Tests

```bash
npm run typecheck && npm test
```
