# praktis-proxy

A small Hono server between the Praktis app and OpenAI. It keeps the OpenAI key, checks who is calling, counts credits, caches results and serves the library. Logs hold the route, the duration and the error code, never the content.

The overall picture is in [docs/architecture.md](../docs/architecture.md).

## Routes

| Route                    | Model                    | Credits            | Role                                                        |
| ------------------------ | ------------------------ | ------------------ | ----------------------------------------------------------- |
| `POST /polish-context`   | gpt-5.4-mini, low effort | 1                  | Cleans up a dictated situation                              |
| `POST /generate-model`   | gpt-5.4, medium effort   | 6                  | Writes the text to say (title, label, text, duration)       |
| `POST /modify-model`     | gpt-5.4-mini, low effort | 2                  | Applies a change to a text                                  |
| `POST /tts`              | gpt-4o-mini-tts          | 1 + 1 per 400 char | Reads the text aloud, returns an MP3                        |
| `POST /tts/align`        | whisper-1                | 0, 120 per hour    | Start and end of each word of an MP3 it already synthesised |
| `POST /realtime/session` | gpt-realtime-2.1         | 20                 | Signs a short-lived key for a live conversation             |
| `GET /credits`           |                          | 0                  | Balance, prices, reset time                                 |
| `GET /library?lang=en`   |                          | 0                  | Library, public, with `ETag`                                |
| `GET /health`            |                          | 0                  | The process answers                                         |
| `GET /ready`             |                          | 0                  | The database answers too, if there is one                   |

The app sends `X-Device-Id` (an anonymous id, 8 to 64 characters), `X-App-Version` and, with Clerk, `Authorization: Bearer <session token>`. Paid answers carry `X-Credits-Remaining`, `X-Credits-Total`, `X-Credits-Reset` and `X-Cache` (`hit`, `join` or `miss`).

## Run it

```bash
npm ci
cp .env.example .env   # set OPENAI_API_KEY
npm run dev            # http://localhost:8787
```

Everything else in [`.env.example`](.env.example) is optional in development:

- **Without Clerk**, credits are counted per device. In production the proxy refuses to start in that case.
- **Without RevenueCat**, everyone is on the free plan.
- **Without `DATABASE_URL`**, counters go to `data/usage.json` and the library is read from [`content/library`](content/library).

## Errors the app relies on

| Status and `code`  | Meaning                                             |
| ------------------ | --------------------------------------------------- |
| `401`              | Missing or invalid session token                    |
| `403 test_account` | Clerk test address that is not on the allow list    |
| `413 too_large`    | Body over 64 KB (256 KB on `/admin`)                |
| `429 credits`      | The user has no credits left today                  |
| `429 rate_limit`   | Too many word alignments this hour                  |
| `503 budget`       | The service has reached its daily or monthly budget |

### Clerk test addresses

If an instance runs in Clerk's test mode, accounts such as `name+clerk_test@example.com` are created without a real e-mail check. The per-user quota would then stop protecting the global budget, so these accounts get `403` whenever a call would spend credits. `REVIEW_EMAILS` lists the exceptions. `REVIEW_EMPTY_EMAILS` lists accounts that always appear to be out of credits, which is useful to show that state.

## Library administration

With Postgres, the library is edited without a redeploy. Every route needs `Authorization: Bearer $ADMIN_TOKEN` (at least 32 characters). The [MCP server](../mcp/README.md) uses these routes.

| Route                                      | Role                                                               |
| ------------------------------------------ | ------------------------------------------------------------------ |
| `GET /admin/library`                       | Languages, versions, number of texts                               |
| `GET /admin/library/:lang`                 | All texts, drafts included                                         |
| `PUT /admin/library/:lang/items/:id`       | Creates or updates a text; `?dryRun=1` only validates it           |
| `DELETE /admin/library/:lang/items/:id`    | Removes a text; exercises already created from it are not affected |
| `PUT /admin/library/:lang/order`           | Puts the given ids first                                           |
| `GET /admin/library/:lang/revisions`       | History of edits                                                   |
| `POST /admin/library/revisions/:id/revert` | Restores the state before an edit                                  |
| `GET /admin/library/:lang/export`          | Published catalogue in the file format                             |

The JSON files are also a seed: a language missing from the database is imported at start-up, and an existing one is never overwritten.

## Deploy

[`railway.json`](railway.json) describes the build and the start command for Railway. Any host that runs Node 22 will do if it provides:

- `OPENAI_API_KEY` and `CLERK_SECRET_KEY` (or `CLERK_JWT_KEY`);
- a persistent disk, with `DATA_DIR` pointing to it, for the speech cache;
- `DATABASE_URL` to edit the library, and to keep counters in Postgres.

Migrations in `drizzle/` run at start-up. Create a new one with `npx drizzle-kit generate` after changing [`src/db/schema.ts`](src/db/schema.ts).

## Tests

```bash
npm run typecheck && npm test
```

Database tests run on PGlite, with the real migrations and transactions.
