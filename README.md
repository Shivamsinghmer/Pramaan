# Pramaan

Pramaan is a Kanpur Nagar civic grievance prototype built with Next.js App Router, Tailwind CSS, and Node.js. Web chat, Telegram, and the local call simulation use the same PostgreSQL complaint store and Kanpur triage logic. Live Sarvam can use the same store through the complaint tools below.

## Run locally

Use Node 22.13 or later.

```sh
npm ci
npm run build
npm start
```

Open [Pramaan](http://localhost:4173). Try “Garbage hasn’t been collected on my street,” enter “Govind Nagar,” and submit the report. Paste the returned reference into another channel to check its status. `PRM-DEMO` is a sample reference. The prototype does not send reports to government offices.

For local development with hot reload, use `npm run dev`.

Run `npm test` for regression tests and `npm run eval` for scenario evals against an isolated complaint store. The eval runner uses synthetic provider inputs and does not contact live messaging or voice services.

## Complaint database

Set `DATABASE_URL` in `.env` for a PostgreSQL server. The app creates its own `pramaan_` tables in the target schema. Without a connection string, it runs the same SQL against persistent embedded PostgreSQL via PGlite at `.pramaan-data/postgres`. Use a standalone PostgreSQL server for multiple backend processes. On first startup with an existing local SQLite file, the app imports saved complaints and preserves their references. Keep the original SQLite file as a backup.

## Deploy to Vercel with Neon

Use the Next.js framework preset. The App Router serves the API through Node.js functions, and `npm start` remains the local server entry point. Connect a Neon project and set its pooled `DATABASE_URL` in Vercel. The hosted app requires this connection and creates its schema on the first database request. Local complaint data and `.env` are excluded from the deployment upload.

Set the Sarvam Voice Agents variables and the two callback tokens and tracking PIN key in Vercel's server-side environment. Leave `PRAMAAN_SARVAM_CALLBACK_PORT` unset. Once the production hostname is serving authenticated callback requests, update the three tools in the Sarvam agent and publish the version. For Telegram, set `TELEGRAM_MODE=webhook` and register the production HTTPS webhook only after verifying the hosted endpoint. Local polling applies while the bot has no webhook.

## Connect the existing Sarvam agent

Copy `.env.example` to `.env`. Set `SARVAM_API_KEY` (a Samvaad Voice Agents key), `SARVAM_ORG_ID`, `SARVAM_WORKSPACE_ID`, and `SARVAM_AGENT_ID` from your workspace and restart the server. The agent needs a committed version. In the site, select **Try a call → Start Sarvam call** and allow microphone access. The browser SDK handles audio and transcripts. The Node server requests the short-lived session URL with the server-side key. The microphone requires HTTPS or a local loopback address. [Sarvam Web SDK](https://docs.sarvam.ai/voice-agents/deploy/sdks/web).

The call button offers a local simulation when Samvaad is unconfigured. If your deployment provides public iframe URLs, you can also set `SARVAM_VOICE_EMBED_URL` as a voice fallback and `SARVAM_CHAT_EMBED_URL` to expose the optional Sarvam text-agent panel. [Sarvam deployment instructions](https://docs.sarvam.ai/voice-agents/deploy/deploy-with-code).

To give the agent access to Pramaan’s complaint store, run the server behind HTTPS and create the following Samvaad HTTPS tools. Set a shared secret in `PRAMAAN_AGENT_TOKEN` and store the matching header in the tool's secret settings. Set `Authorization: Bearer <token>` and `Content-Type: application/json` on both tools. [Sarvam HTTPS tool instructions](https://docs.sarvam.ai/voice-agents/build/tools/https-tool).

| Tool | Request body |
| --- | --- |
| `POST /api/agent/register` | `{"description":"Garbage has not been picked up","location":"Govind Nagar"}` |
| `POST /api/agent/status` | `{"reference":"PRM-DEMO"}` |

Have the agent confirm the description and location before registering a report, then read back the returned reference.

The existing **Pramaan Helpline** uses `POST /api/integrations/sarvam/review`, `/api/integrations/sarvam/file`, and `/api/integrations/sarvam/status`. In Sarvam, set the review and file tools to the bearer token from `PRAMAAN_VOICE_INTAKE_TOKEN` and the status tool to `PRAMAAN_VOICE_STATUS_TOKEN`. Set a separate, stable random `PRAMAAN_TRACKING_PIN_KEY` on the backend. Filing requires `confirmed: true` and Sarvam's `interactionId`. The callback returns an eight-digit reference and PIN and reuses them on retries. Lookup requires both values and returns only the recorded update and date.

On a hosted backend, leave `PRAMAAN_SARVAM_CALLBACK_PORT` unset to serve the callbacks on the site's HTTPS origin. Set it to a separate port for a dedicated loopback listener, and route only that listener through your HTTPS gateway. Verify the review tool with a synthetic complaint before saving a new Sarvam agent version.

## Connect a messaging app

For [PramaanBBot](https://t.me/PramaanBBot), set `TELEGRAM_BOT_USERNAME=PramaanBBot` and store its BotFather token in `TELEGRAM_BOT_TOKEN` inside `.env`. Start the backend with `npm start`. Its default polling mode works from a local machine with outbound access to Telegram and requires one backend process per bot token. Open the bot, choose **Start**, and use `/report`, `/track`, or `/cancel` in a private chat. [Telegram long polling](https://core.telegram.org/bots/api#getupdates).

For a voice complaint, select **Track complaint** on the website and enter the tracking number and PIN. After Pramaan verifies both, choose **Get Telegram receipt**, open Telegram and tap **Start**. Pramaan sends the tracking number and status page to that private chat. The web verification and single-use link are valid for ten minutes. The recipient enters the PIN only on the status page. [Telegram bot links](https://core.telegram.org/bots/features#deep-linking)

Choose Hindi or English to continue. Pramaan asks for the issue, locality, and approximate timing, then shows a draft for review. Selecting **Submit complaint** saves the report and returns its tracking reference. Use `/track PRM-DEMO` to see a sample status.

To enable Telegram voice notes, set `SARVAM_STT_API_KEY` to a Sarvam API model key and restart the backend. Send a Hindi or English recording of up to 30 seconds and 4 MB. Pramaan sends the audio to Sarvam for transcription and uses the text in the current conversation. Confirm a complaint with the **Submit complaint** button or a typed reply. [Sarvam Speech-to-Text](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/rest-api).

For a hosted webhook deployment, set `TELEGRAM_MODE=webhook` and `TELEGRAM_WEBHOOK_SECRET` in `.env`. Register the server’s HTTPS `/api/telegram` URL with Telegram’s `setWebhook` method using the same `secret_token` and `allowed_updates: ["message"]`. Keep the token and secret server-side. [Telegram webhook setup](https://core.telegram.org/bots/api#setwebhook).

For an existing WhatsApp agent, set `WHATSAPP_NUMBER` to its international number. The site will open that conversation. Configure the complaint tools in the live agent separately for shared references.
