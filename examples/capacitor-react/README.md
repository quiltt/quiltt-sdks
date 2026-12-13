# Quiltt Capacitor React Example

This example demonstrates using `@quiltt/capacitor/react` in a Capacitor + React app for web, iOS, and Android.

## Getting Started

From the repository root:

```bash
cd examples/capacitor-react
pnpm install
pnpm run dev
```

Open <http://localhost:5173>.

## Environment

The app reads these variables (with safe defaults in `src/app.tsx`):

- `VITE_QUILTT_AUTH_TOKEN`: Session token for `QuilttProvider`
- `VITE_QUILTT_CONNECTOR_ID`: Connector ID passed to `QuilttButton` and `QuilttConnector`
- `VITE_APP_LAUNCHER_URL`: Value passed to the `appLauncherUrl` prop for mobile OAuth callbacks
- `VITE_QUILTT_E2E`: Set to `true` only for the native E2E suite, which adds a popup probe to the app

Create a `.env` file in this directory for local testing with real values:

```bash
cp .env.example .env
```

## Capacitor Native Setup

```bash
pnpm run build
pnpm run cap:add:ios
pnpm run cap:add:android
pnpm run cap:sync
```

Then open native projects:

```bash
pnpm run cap:open:ios
pnpm run cap:open:android
```

## E2E Tests

```bash
pnpm run playwright:install
pnpm run test:e2e
```

This runs the Playwright project configured in `playwright.config.ts` against the Vite dev server.

Tests run in system Google Chrome. Set `PLAYWRIGHT_CHANNEL=chromium` to use the Chromium that
`playwright:install` downloads instead, for example where Chrome cannot be installed.

With a real session token in `VITE_QUILTT_AUTH_TOKEN`, `e2e/session-token.spec.ts` checks that the
Connector skips sign-in, `e2e/sign-out.spec.ts` checks that the **Sign out** button signs it out, and
the email-based Mock bank flow is skipped. Without one, it is the other way around. Run only the
session specs with `pnpm exec playwright test --grep @session`.

Native iOS and Android flows for this app live in [`../capacitor-e2e`](../capacitor-e2e), shared with
the other Capacitor example.

## Related Docs

- [Main Repository README](../../README.md)
- [@quiltt/capacitor Documentation](../../packages/capacitor#readme)
- [Quiltt Developer Docs](https://quiltt.dev)
