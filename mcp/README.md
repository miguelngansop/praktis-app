# praktis-mcp

An MCP server (stdio) that lets Claude edit the Praktis library without a commit or a redeploy. It only forwards requests: the proxy validates each text, keeps the history and generates the audio through its `/admin/library` routes.

## Set up

You need a proxy running with Postgres and an `ADMIN_TOKEN` (see [proxy/README.md](../proxy/README.md)).

```bash
npm ci
cp .env.example .env   # set PRAKTIS_ADMIN_TOKEN to the proxy's ADMIN_TOKEN
```

The server is declared in [`.mcp.json`](../.mcp.json) at the root, so Claude Code offers it when started in this repository. By default it talks to `http://127.0.0.1:8787`; `PRAKTIS_PROXY_URL` changes that.

## Tools

| Tool                | Effect                                                                   |
| ------------------- | ------------------------------------------------------------------------ |
| `library_rules`     | Editorial rules: levels, lengths, fields                                 |
| `library_languages` | Languages, versions, number of texts                                     |
| `library_list`      | Texts of a language, drafts included                                     |
| `library_get`       | One full text                                                            |
| `library_check`     | Validates a text without saving it                                       |
| `library_save`      | Creates or updates a text; a new one is a draft unless told otherwise    |
| `library_remove`    | Removes a text; can be undone                                            |
| `library_reorder`   | Puts texts first                                                         |
| `library_history`   | Latest revisions                                                         |
| `library_revert`    | Undoes a revision                                                        |
| `library_export`    | Published catalogue in the format of `proxy/content/library/<lang>.json` |

The `library_brief` prompt gives the same rules as a slash command. Tool descriptions are in French.

## Tests

```bash
npm run typecheck && npm test
```
