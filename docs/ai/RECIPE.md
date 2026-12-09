# Add live bilingual captions to a web room

Use the Web app in this repository to create a voice room, transcribe speech, and show the original text alongside a translation. A second device can follow the same captions in a browser.

[Try the hosted demo](https://stt-demo-global.agora.io/)

## Run the app

Install Bun and use an Agora project with RTC and Real-Time Speech-to-Text enabled. Enable Signaling (RTM) for room membership, channel metadata, and locks. The RTC and STT sessions share an App ID. RTM can use that same project or a separately configured one.

From the repository root, run:

```sh
bun install --frozen-lockfile
cp env.example .env
```

In the root `.env`:

- Set `VITE_AGORA_RTC_APP_ID` and `VITE_AGORA_RTM_APP_ID`. For projects using token authentication, set the corresponding `AGORA_RTC_APP_CERTIFICATE` and `AGORA_RTM_APP_CERTIFICATE` on the server.
- Set `AGORA_STT_REST_BASE_URL` to the endpoint for your project. The Global example uses `https://api.agora.io/api/speech-to-text/v1`.
- Generate separate random values for `AUTH_SESSION_SECRET` and `MOBILE_VIEWER_TOKEN_SECRET`. Keep these and project certificates on the server. Leave the SSO settings empty for local guest access.

Start the app with `bun run dev:web` and open <http://localhost:3000/app>.

## Try one conversation

1. Choose **Create**, enter a nickname, and note the room number. Keep the App ID preset **Off** for the default project.
2. Choose **Single language**, select the language you will speak, then select a different target language. Choose **Source + translation**.
3. For a microphone-only test, clear **Include computer audio**, unmute the microphone, and click **Start**. Speak a full sentence and check both lines of the caption.
4. To add another speaker, open the app in a second browser and join with the same room number. For a read-only audience, open the mobile viewer from the room's QR code. Phones need a URL reachable from their own network.
5. As the controller, hang up and confirm. The controller returns to the setup screen and the mobile viewer reports that the room has ended.

## How the pieces fit

- The [room route](../../apps/web/src/routes/app.tsx) joins RTC and RTM, starts the first transcription task, and reuses the active task for later participants.
- The [STT REST client](../../apps/web/src/lib/stt-group/server/stt-rest.ts) calls the service with server-side credentials. The [RTC client](../../apps/web/src/lib/stt-group/client/rtc-client.ts) receives the caption stream and passes decoded messages to the UI.
- The [mobile viewer](../../apps/web/src/routes/mobile.tsx) opens a room-specific viewing session. The [desktop viewer](../../apps/caption-viewer-desktop/README.md) pairs over a local WebSocket for a separate caption window.

## Check your integration

Run `bun run check:web` and `bun run build:web`. In a live smoke test, confirm that captions continue to arrive after startup, the second device receives the translation, and the controller can end the room. If a task immediately stops, check its status and the upstream error for that agent ID.

See the [README](../../README.md) for authentication, storage, and optional Global project settings.
