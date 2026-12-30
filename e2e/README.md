# Browser and visual tests

Playwright drives the real AETHER pages in Chromium. API routes are mocked in `fixtures.js`, so these tests do not need a real account, database, provider key, or model endpoint.

## Setup

1. Start the app locally and leave it running on `http://127.0.0.1:3000`.
2. Install dependencies and Chromium:

   ```sh
   npm install
   npx playwright install chromium
   ```

   If a system library is missing, use `npx playwright install --with-deps chromium` on a supported development machine.

## Run

```sh
npm run test:e2e       # all browser and visual checks
npm run test:visual    # responsive snapshot checks only
```

The visual baselines are stored in `e2e/__screenshots__/`. Review intentional design changes, then refresh them with:

```sh
npm run test:visual:update
```

Commit the reviewed baseline images together with the related design change. Test artifacts and traces are written to ignored directories.

## Configuration

- `PLAYWRIGHT_BASE_URL` overrides the default app URL, for example `http://127.0.0.1:3001`.
- `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` selects an existing Chromium executable.
- `PLAYWRIGHT_CHROMIUM_ARGS` supplies comma- or whitespace-separated Chromium arguments.

The configured viewport is 1440×1000, with separate 390×844 mobile snapshots. Reduced motion is enabled to keep captures deterministic. The suite covers authentication, the standalone design showcase, desktop and mobile workspaces, the mobile drawer, workspace navigation, model tools, failed-chat draft retry, history-load/send races, late failure events, and background conversation refreshes. Visual tests also reject horizontal overflow.

These are local browser regression checks, not a production deployment test. Keep account credentials and provider secrets out of the fixtures.
