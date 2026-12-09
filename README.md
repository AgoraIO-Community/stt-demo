# STT Demo

A locally runnable real-time transcription and translation demo. It defaults to the English product experience and keeps runtime English/Chinese switching available.

[Live demo](https://stt-demo-global.agora.io/) · [Build and test a bilingual caption room](docs/ai/RECIPE.md)

## Quick start

```bash
bun install --frozen-lockfile
cp env.example .env
# Set your RTC/STT and RTM credentials and both signing secrets in .env.
bun run dev:web
```

Open <http://localhost:3000>. Leaving all SSO provider variables empty enables guest mode. You must still configure `AUTH_SESSION_SECRET`, the RTC App ID, and the mobile viewer signing secret.

The avatar menu offers an optional RTC/STT project preset. Set all three server-side STT_VENDOR_QX variables in your .env file to use it. RTM continues to use the default messaging project.

## Optional SSO

Configure the complete provider set together when SSO is required:

```dotenv
SSO_BASE_URL="https://sso2.agora.io"
SSO_CLIENT_ID="console"
SSO_CLIENT_SECRET="your-sso-client-secret"
SSO_SCOPE="basic_info"
SSO_OPEN_API_BASE_URL="https://sso-open.agora.io"
```

## Common commands

```bash
bun run dev:web
bun run build:web
bun run check:web
```

## Configuration reference

| Variable | Purpose |
| --- | --- |
| `VITE_LOCALE` | Default product locale before the browser stores a locale cookie. |
| `AUTH_SESSION_SECRET` | Server-side signing secret for guest and SSO sessions. |
| `VITE_AGORA_RTC_APP_ID` | Agora App ID used by RTC and STT. |
| `AGORA_RTC_APP_CERTIFICATE` | RTC App Certificate; when configured, the server generates dynamic tokens. Leave it empty to use App ID mode. |
| `VITE_AGORA_RTM_APP_ID` | RTM App ID; it may use the same project as RTC. |
| `AGORA_RTM_APP_CERTIFICATE` | RTM App Certificate; when configured, the server generates dynamic tokens. Leave it empty to use App ID mode. |
| `AGORA_STT_REST_BASE_URL` | STT REST API endpoint for this edition. |
| `MOBILE_VIEWER_TOKEN_SECRET` | Server-side signing secret for mobile viewer tokens. |
| `AGORA_STT_CAPTION_*` | Optional storage for archiving VTT files in your own bucket. |

## Security

- Never commit `.env`, App Certificates, Basic Auth values, customer secrets, or storage credentials.
- Only browser-visible values use the `VITE_` prefix. Never expose server secrets through that prefix.
- Leaving a certificate empty uses static App ID mode for the corresponding RTC or RTM path.

## Contributing

Read the [contributing guide](CONTRIBUTING.md) and [code of conduct](CODE_OF_CONDUCT.md) before opening an issue or pull request.

## License

This project is licensed under the [Apache License 2.0](LICENSE).

## Export contents

- `LICENSE`
- `CODE_OF_CONDUCT.md`
- `CONTRIBUTING.md`
- `.gitignore`
- `biome.json`
- `bun.lock`
- `package.json`
- `shared/captions`
- `apps/web/bun.lock`
- `apps/web/package.json`
- `apps/web/server.mjs`
- `apps/web/tsconfig.json`
- `apps/web/vite.config.ts`
- `apps/web/public`
- `apps/web/src`
- `apps/caption-viewer-desktop/branding.cjs`
- `apps/caption-viewer-desktop/branding.d.cts`
- `apps/caption-viewer-desktop/edition.json`
- `apps/caption-viewer-desktop/electron-builder.config.cjs`
- `apps/caption-viewer-desktop/index.html`
- `apps/caption-viewer-desktop/package.json`
- `apps/caption-viewer-desktop/README.md`
- `apps/caption-viewer-desktop/tsconfig.json`
- `apps/caption-viewer-desktop/vite.main.config.ts`
- `apps/caption-viewer-desktop/vite.preload.config.ts`
- `apps/caption-viewer-desktop/vite.renderer.config.ts`
- `apps/caption-viewer-desktop/build`
- `apps/caption-viewer-desktop/src`
- `apps/caption-viewer-desktop/scripts`
- `docs/ai/RECIPE.md`
- `README.md`
- `env.example`

This source package excludes real environment files, Git metadata, tests, deployment configuration, internal documentation, dependencies, and build output.
