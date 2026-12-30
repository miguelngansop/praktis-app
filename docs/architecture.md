# Architecture

Praktis has two running parts: a mobile app that keeps the user's work on the device, and a small server, the proxy, that holds every secret and pays for every AI call. A third package, the MCP server, is an editing tool for the library.

![Diagram: what runs on the phone, what the proxy does, the third-party services, then the checks made on every paid call](architecture/diagram.gif)

_The source is [`architecture/diagram.html`](architecture/diagram.html). [`capture.mjs`](architecture/capture.mjs) turns it into the GIF._

## Components

| Component     | Where                                        | Responsibility                                                              |
| ------------- | -------------------------------------------- | --------------------------------------------------------------------------- |
| Routes        | [`app/`](../app)                             | Expo Router screens, start-up, sign-in guard                                |
| Features      | [`src/features/`](../src/features)           | One folder per domain: create, practice, talk, library, history, settings   |
| AI clients    | [`src/ai/`](../src/ai)                       | HTTP clients for the proxy, and a mock for each one                         |
| Audio         | [`src/audio/`](../src/audio)                 | Recorder, player, dictation, on-device speech cache                         |
| Local data    | [`src/db/`](../src/db)                       | SQLite schema, migrations, repositories. All writes go through a repository |
| Reminders     | [`src/notifications/`](../src/notifications) | Pure planning, plus the code that applies the plan                          |
| Accounts      | [`src/auth/`](../src/auth)                   | Clerk session, behind an interface the screens can use without Clerk        |
| Subscriptions | [`src/billing/`](../src/billing)             | RevenueCat purchases and entitlement                                        |
| Proxy         | [`proxy/src/`](../proxy/src)                 | Identity, validation, cache, credits, OpenAI calls, library                 |
| MCP server    | [`mcp/src/`](../mcp/src)                     | Library editing tools over stdio                                            |

Native modules sit behind small interfaces (recorder, player, dictation, notifications, AI client). Tests replace them with the mocks in [`src/test/mocks`](../src/test/mocks).

## Creating an exercise

```mermaid
sequenceDiagram
  actor U as User
  participant A as App
  participant P as Proxy
  participant O as OpenAI
  participant D as SQLite

  U->>A: Dictates or types a situation
  A->>P: POST /polish-context (1 credit)
  P->>O: gpt-5.4-mini
  O-->>A: Clean context
  A->>P: POST /generate-model (6 credits)
  P->>O: gpt-5.4, structured output
  O-->>A: Title, text, duration
  A->>P: POST /tts (1 credit + 1 per 400 characters)
  P->>O: gpt-4o-mini-tts
  O-->>A: MP3, cached on the server and on the device
  A->>P: POST /tts/align (free)
  P->>O: whisper-1
  O-->>A: Start and end of each word
  opt The user asks for a change
    A->>P: POST /modify-model (2 credits)
    P-->>A: New version, earlier ones kept
  end
  U->>A: Picks repetitions and reminder times
  A->>D: Saves exercise, versions, reminders
  A->>A: Reconciles local notifications
```

Replies from OpenAI go through the proxy; the diagram shortens that step. Dictation uses the phone's own speech recognition, so the voice is not sent to the proxy.

If word timings cannot be computed, the app estimates them from syllables and pauses ([`src/audio/text.ts`](../src/audio/text.ts)). Highlighting is then less exact, but playback is not affected.

## A practice session

The session is a pure state machine in [`sessionMachine.ts`](../src/features/practice/sessionMachine.ts). [`usePracticeSession.ts`](../src/features/practice/usePracticeSession.ts) connects it to the recorder, the player and the database.

```mermaid
stateDiagram-v2
  direction LR
  [*] --> idle
  idle --> listening: listen
  listening --> idle: end
  idle --> recording: record
  recording --> idle: stop
  idle --> rating: finish
  rating --> idle: cancel
  rating --> done: save
  done --> [*]
```

- A session holds one take. Recording again means discarding the previous one, and finishing needs a take.
- A phone call or a switch to another app discards the take in progress. The session itself can be resumed.
- Audio files stay in the app's documents folder and the database stores relative paths. If the user turned recordings off, only the duration is kept.

## A live conversation

```mermaid
sequenceDiagram
  participant A as App
  participant P as Proxy
  participant O as OpenAI Realtime

  A->>P: POST /realtime/session (20 credits)
  P->>O: Asks for a short-lived key with the session instructions
  O-->>P: Key valid for 2 minutes
  P-->>A: Key, model, maximum duration
  A->>O: Connects directly with that key
  loop Up to 4 minutes
    A->>O: Microphone audio
    O-->>A: Partner audio and transcripts
  end
  A->>O: Asks for feedback at the end
  O-->>A: Spoken feedback
  A->>O: Hangs up
```

- [`talkMachine.ts`](../src/features/talk/talkMachine.ts) turns the event stream into screen state. It is a pure reducer.
- [`transport.ts`](../src/features/talk/transport.ts) offers two transports with the same interface: WebRTC in a native build, WebSocket in Expo Go.
- The app hangs up when it goes to the background, and gives up on the closing feedback after 45 seconds.
- The proxy never receives the audio. It also cannot end the call: the four-minute limit is enforced by the app.

## Credits and billing

One credit stands for roughly €0.003 of OpenAI cost. This is an order of magnitude used to set prices, not a measurement.

```mermaid
flowchart TD
  req["Request"] --> id{"Valid identity?"}
  id -- no --> e401["401"]
  id -- yes --> val{"Valid body?"}
  val -- no --> e422["400 or 422"]
  val -- yes --> hit{"In cache?"}
  hit -- yes --> free["Answer, no credit spent"]
  hit -- no --> cr{"Credits left?"}
  cr -- "user quota used up" --> e429["429"]
  cr -- "global budget used up" --> e503["503"]
  cr -- yes --> upstream["Reserve credits, call OpenAI"]
  upstream -- success --> ok["Store and answer"]
  upstream -- failure --> refund["Refund credits, return the error"]
```

- **Quotas.** 60 credits a day on the free plan and 300 on Pro, reset at midnight UTC. Global budgets of 5,000 a day and 100,000 a month protect the bill. All four are environment variables.
- **Caches.** Text answers stay in memory for one hour. Speech files are addressed by content on disk, up to 200 MB, oldest removed first.
- **Shared calls.** Identical requests in flight wait for the same upstream call. If the first caller runs out of credits, the others try on their own account.
- **Counters.** They live in Postgres, or in a JSON file when there is no database, so a restart does not reset them.
- **Live conversations** skip the cache, because each one needs its own key. The flat price is refunded if the key cannot be signed.
- **Plan.** The proxy asks RevenueCat for the `praktis_pro` entitlement and keeps the answer for five minutes. The RevenueCat customer id is the Clerk user id, so a subscription follows the account.

The code is in [`credits.ts`](../proxy/src/credits.ts), [`responseCache.ts`](../proxy/src/responseCache.ts), [`blobStore.ts`](../proxy/src/blobStore.ts) and [`entitlements.ts`](../proxy/src/entitlements.ts).

## Library

`GET /library` is public, costs nothing and supports `ETag`. Its audio is generated ahead of time and pinned in the speech cache.

- **With Postgres**, the library is edited through `/admin/library`, protected by a token of at least 32 characters. Each write runs in a transaction, is checked against the whole catalogue, and creates a revision that can be undone. New texts can stay in draft.
- **Without Postgres**, the proxy serves the JSON files in [`proxy/content/library`](../proxy/content/library). An invalid file stops the start-up.

The [MCP server](../mcp/README.md) only forwards edits. The rules are enforced by the proxy.

## Security model

| Risk                              | What is done                                                                                                                           |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| OpenAI key extracted from the app | The key exists only on the proxy. The app receives at most a key that expires after two minutes                                        |
| Calls without an account          | With Clerk configured, each paid route needs a valid session token. In production the proxy refuses to start without Clerk             |
| One user draining the budget      | Daily quota per user, global daily and monthly budgets, hourly limit on word alignment                                                 |
| Throwaway test accounts           | Clerk test addresses cannot spend credits unless they are on an allow list ([`testAccounts.ts`](../proxy/src/testAccounts.ts))         |
| Oversized or malformed input      | 64 KB limit on AI routes, 256 KB on admin routes, `zod` schemas on every body                                                          |
| Slow third parties                | OpenAI calls stop after 45 seconds with one retry. RevenueCat calls stop after 3 seconds and fall back to the last known plan, or free |
| Private content in logs           | Logs hold the route, the duration and the error code                                                                                   |

Known gaps: the proxy cannot cut a live conversation that goes past its limit, and it does not check that a request really comes from the published app.

What is sent to whom, and for how long it is kept, is described in the [privacy policy](PRIVACY.md) (in French, as shown in the app).

## Offline behaviour

| Feature                                  | Without network                                                                          |
| ---------------------------------------- | ---------------------------------------------------------------------------------------- |
| Exercises, sessions, recordings, history | Work. The data is local                                                                  |
| Listening to a text                      | Works if it was played before on this device                                             |
| Reminders                                | Work. They are local notifications                                                       |
| Library                                  | Shows the last synchronised copy                                                         |
| Account                                  | After six seconds without Clerk, the app opens with the last session known on the device |
| AI text, new speech, live conversation   | Unavailable, with an error message and a way to retry                                    |

HTTP calls time out after 20 seconds. The client retries once after a network or server error, and once with a fresh token after a `401`. It does not retry after a timeout, because the first request may still be running.

## Operations

- Migrations run at start-up on both sides: SQLite in the app, Postgres in the proxy. CI fails if a schema changes without a migration.
- `/health` says the process is up. `/ready` also checks the database.
- On `SIGTERM`, the proxy gives current requests 15 seconds, then writes its counters.
- The speech cache lives on one disk, so the proxy runs as a single instance.
