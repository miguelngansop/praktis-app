# iOS end-to-end tests

XCUITest scenarios that drive the real app on a simulator and record a video. They are run by hand, not in CI, because they need a development build, a running proxy and a Clerk development instance. The live conversation step uses real OpenAI credits.

## Before you start

- Xcode, [XcodeGen](https://github.com/yonaskolb/XcodeGen), and Pillow for the contact sheet.
- A development build of Praktis installed on a booted simulator (`npm run ios`).
- The proxy: `PORT=8788 npm run dev` in `proxy/`, with `EXPO_PUBLIC_AI_PROXY_URL=http://127.0.0.1:8788` in the root `.env`.
- Metro: `npx expo start --dev-client --port 8082`.
- A test account on your Clerk **development** instance.

`reset.sh` wipes the app's data and the simulator's keychain before each run.

## Run

```bash
E2E_EMAIL="you+clerk_test@example.com" E2E_CODE="<sign-in code>" e2e/ios/run.sh
```

| Suite     | What it covers                                                                                   |
| --------- | ------------------------------------------------------------------------------------------------ |
| `Journey` | Onboarding, sign-in, creation, practice, library, history, settings, live conversation, sign-out |
| `Explore` | Editing a context and a text, then back navigation and gestures. Choose it with `SUITE=Explore`  |

The video, the screenshots and the logs go to `e2e/ios/.build/out/`. `sheet.py <folder> <output.png>` assembles screenshots into one image.
