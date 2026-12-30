# Praktis

Praktis is an iOS app for rehearsing real conversations out loud: you describe a situation, the AI writes what you want to say, reads it to you, and you repeat it until it comes naturally.

<p>
  <img src="docs/screenshots/01-home.webp" width="19%" alt="Home screen: today's session, total repetitions, list of exercises">
  <img src="docs/screenshots/02-library.webp" width="19%" alt="Library of everyday situations, filtered by level">
  <img src="docs/screenshots/03-situation.webp" width="19%" alt="A situation: English text, key expression, translation and audio player">
  <img src="docs/screenshots/04-exercise.webp" width="19%" alt="Exercise detail: self-reported ease over time and past sessions">
  <img src="docs/screenshots/05-practice.webp" width="19%" alt="Practice session: listen, repeat, rate">
</p>

The interface is in French, because the app is aimed at French speakers who practise English. Code comments are in French too. The documentation is in English.

## What it does

- **Create an exercise.** Dictate or type a situation (an interview, a pitch, a call to the bank). The AI cleans up the notes, writes a short text to say, and changes it on request. Earlier versions stay available.
- **Practise.** Listen with word-by-word highlighting, record yourself, listen back, then rate how it felt on a five-step scale. The text can be hidden to work from memory.
- **Talk live.** Hold a spoken conversation with an AI partner who plays the other person, up to four minutes, with feedback at the end.
- **Come back.** Daily reminders at the times you pick, history, and a chart of how each exercise felt.
- **Library.** Ready-made everyday situations with audio and translation. They cost no AI credit.

## How it works

```mermaid
flowchart TB
  subgraph phone["Phone (Expo / React Native)"]
    ui["Screens"]
    db[("SQLite + audio files")]
    ui <--> db
  end
  subgraph server["Proxy (Hono / Node)"]
    api["Identity, cache, credits"]
    pg[("Postgres")]
    api <--> pg
  end
  subgraph third["Third parties"]
    openai["OpenAI"]
    clerk["Clerk"]
    rc["RevenueCat"]
  end
  mcp["MCP server"]

  ui -->|"session token"| api
  api -->|"text, speech"| openai
  api -->|"verify token"| clerk
  api -->|"read plan"| rc
  ui <-.->|"live audio"| openai
  mcp -->|"edit library"| api
```

The repository has three packages:

| Folder             | Role                                                                | Stack                                 |
| ------------------ | ------------------------------------------------------------------- | ------------------------------------- |
| `app/`, `src/`     | Mobile app                                                          | Expo SDK 57, React Native, TypeScript |
| [`proxy/`](proxy/) | Holds the OpenAI key, checks identity, counts credits, serves audio | Hono, Drizzle, Postgres               |
| [`mcp/`](mcp/)     | Lets an AI assistant edit the library through the proxy             | Model Context Protocol (stdio)        |

[docs/architecture.md](docs/architecture.md) covers the data flows, the security model, credits and offline behaviour.

## Engineering decisions worth a look

- **No secret on the phone.** The app reaches OpenAI through the proxy, which holds the key. For live conversations the proxy signs a key that is valid for two minutes, then audio flows directly between the phone and OpenAI. See [`proxy/src/realtime.ts`](proxy/src/realtime.ts).
- **Cache, reserve, call, refund.** A cached answer is free, identical requests in flight share one upstream call, and credits come back if the call fails. See [`proxy/src/app.ts`](proxy/src/app.ts) and [`proxy/src/credits.ts`](proxy/src/credits.ts).
- **State machines without React.** A practice session and a live conversation are pure functions, tested without rendering anything. See [`sessionMachine.ts`](src/features/practice/sessionMachine.ts) and [`talkMachine.ts`](src/features/talk/talkMachine.ts).
- **One interface, two transports.** Live conversations use WebRTC in a native build and WebSocket in Expo Go. See [`transport.ts`](src/features/talk/transport.ts).
- **Highlighting that follows the voice.** Word timings come from Whisper and are aligned with the text. When they are missing, the app falls back to an estimate. See [`proxy/src/align.ts`](proxy/src/align.ts) and [`src/audio/text.ts`](src/audio/text.ts).
- **Reminders are reconciled, not accumulated.** The app computes the notifications that should exist and fixes the difference. See [`plan.ts`](src/notifications/plan.ts).
- **Library edits are transactions.** Each edit is validated against the whole catalogue, saved as a revision, and can be undone. See [`proxy/src/db/library.ts`](proxy/src/db/library.ts).

## Run it locally

You need Node 22. For the iOS app you also need a Mac with Xcode 26.

### Demo mode, no account and no key

```bash
npm ci
npm run ios
```

Leave the environment variables empty. AI answers are then simulated, playback is silent, the library holds three sample situations and live conversation is off. Creating an exercise, practising, recording, history and reminders do not need the network.

### With the real AI

```bash
cd proxy
npm ci
cp .env.example .env    # set OPENAI_API_KEY
npm run dev             # http://localhost:8787
```

Then copy `.env.example` to `.env` at the root and set `EXPO_PUBLIC_AI_PROXY_URL` to the proxy address. On a physical phone, use your computer's local IP address.

Clerk (accounts), RevenueCat (subscriptions) and Postgres are optional in development. [`.env.example`](.env.example) and [`proxy/.env.example`](proxy/.env.example) describe each variable. `eas.json` holds no key: cloud builds read them from EAS environment variables.

## Tests

| Package | Command                         | Tests |
| ------- | ------------------------------- | ----- |
| App     | `npm run check`                 | 219   |
| Proxy   | `npm run typecheck && npm test` | 99    |
| MCP     | `npm run typecheck && npm test` | 5     |

App tests run on an in-memory SQLite database with native modules mocked. Proxy tests run on PGlite, an in-process Postgres, with the real migrations. No test calls OpenAI, Clerk or RevenueCat.

[CI](.github/workflows/ci.yml) runs all of them, checks that migrations match the schemas, and builds the iOS JavaScript bundle. An XCUITest journey for the simulator lives in [`e2e/ios`](e2e/ios); it is run by hand.

## Current limits

- The interface exists only in French, and the library covers only English. This repository ships five sample texts.
- Progress is based on how the user says it felt. There is no pronunciation scoring.
- The "repetitions per session" setting feeds reminders and time estimates, but a session still records one take.
- Exercises and recordings stay on the device. There is no sync between devices.
- The four-minute limit on a live conversation is enforced by the app, not by the server.
- The proxy runs as a single process, because its audio cache lives on one disk.
- iOS comes first. The Android configuration exists but has not been validated.
- No crash reporter is connected. The hook is ready in [`src/lib/log.ts`](src/lib/log.ts).
- `npm audit` still reports advisories in transitive dependencies of Expo, `jest-expo` and `drizzle-kit`. Fixing them needs a major upgrade.

## Licence

All rights reserved. The code is published to be read and evaluated. See [LICENSE](LICENSE).

The onboarding illustrations were generated with AI. The Plus Jakarta Sans font (OFL) and Phosphor icons (MIT) are installed from npm and keep their own licences.
