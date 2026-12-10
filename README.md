# Pramaan

Built for the **InMobi AI Kaushal Hackathon** by **BRX Devs** — [Shivam Singh Mer](https://github.com/Shivamsinghmer) and [Anshika Sengar](https://github.com/sengaranshika94-wq).

Pramaan helps Kanpur Nagar residents report a civic problem, follow its progress and confirm whether the repair worked. It is a hackathon prototype with its own officer and district-head workspaces. Filing creates a record in Pramaan. It does not submit a report to an official government portal.

**[Watch the Hinglish demo · 4 min 35 sec](https://pramaan-helpline.vercel.app/demo/pramaan-demo.mp4)**

Follow a drinking-water complaint from a resident’s phone call through officer assignment and district approval to the resident confirming whether the water is back.

| Try Pramaan | Link or number |
| --- | --- |
| Deployed website | [pramaan-helpline.vercel.app](https://pramaan-helpline.vercel.app/) |
| Telegram bot | [@PramaanBBot](https://t.me/PramaanBBot) |
| Phone helpline | **[+91 79658 60687](tel:+917965860687)** |

Call from a keypad phone or smartphone. Choose your language, then say whether you want to register a complaint or check an existing one.

| Entry point | What you can do |
| --- | --- |
| [Resident website](https://pramaan-helpline.vercel.app) | Type a report, dictate into the composer where supported, attach a photo, or track an existing complaint. The conversation continues on the chat page. |
| [Talk to assistant](https://pramaan-helpline.vercel.app/#try-call) | Dial the telephone number shown or start a separate microphone conversation in your browser. The browser asks for microphone permission when you start it. |
| [Telegram · @PramaanBBot](https://t.me/PramaanBBot) | File by text or voice note, track a case, receive receipts and reply to follow-ups in a private chat. |
| [Staff sign-in](https://pramaan-helpline.vercel.app/staff) | Officers open their assigned queue. District heads open the district queue, approvals, alerts and workload. Choose **Demo cases** to practise with sample records. |
| [Evaluation results](https://pramaan-helpline.vercel.app/evals) | Inspect results by scenario, language variety and test mode. |

### How one complaint moves through Pramaan

1. **The resident describes the problem.** For example, “The public handpump beside the Govind Nagar market has been dry for a week.” Pramaan collects the service issue, locality, public landmark, timing and impact. The resident can correct a field, review the summary and confirm filing. Web and Telegram offer Hindi, Awadhi, Bhojpuri, Braj, Bundeli, Kannauji and Urdu, with English also available. For a Telegram voice report, the resident checks what the bot understood before submitting.
2. **Pramaan saves the complaint and issues a receipt.** Web and Telegram filings return a `PRM-…` reference. On a phone call, the agent reads an eight-digit tracking number and a separate eight-digit PIN. A resident who links their own mobile number to Telegram once can receive future eligible phone receipts in that chat automatically. The message contains the complaint number and status link. The caller keeps the PIN private.
3. **The system routes and assigns it.** Service, location, jurisdiction and safety signals determine the desk and urgency. A recognised urban water issue can go to the urban drinking-water desk. An unclear location or responsibility goes to human review. The system assigns an eligible officer in the department according to current workload and sets an estimated completion date.
4. **The officer investigates and posts updates.** Site visits and work in progress can be posted directly. A transfer, funding request or other task requiring district authorization goes to the district head with a reason. The district head reviews it and records a decision. An approved transfer changes ownership. An approved funding request records permission, without moving money.
5. **The officer submits completion evidence.** The officer selects the individual report, describes the work and uploads a photo. The case moves to **Awaiting confirmation**. Related complaints can share one queue item, but each report retains its own evidence, updates and resident response.
6. **The resident verifies the result.** A **Yes** to the completion question resolves that complaint. A **No** opens a dispute and asks what is still wrong. The district head sees an alert and the resident’s explanation. If the resident never answers the original question, five reminder attempts and a final response window can lead to **Not confirmed**. If the resident already disputed completion, silence on the request for details preserves the dispute.

### Responsibilities by role

| Role | Responsibility | Where to act |
| --- | --- | --- |
| Resident | Give an accurate description and public location, correct the summary and confirm filing. Keep the reference and any PIN. Choose how to receive updates, report new facts if urgency changes, and answer follow-ups for the specific complaint. A photo and automated-call consent are optional. | Helpline, web chat and resident inbox, or private Telegram chat |
| Assigned officer | Inspect the original report, use Hindi or English translation when helpful, verify the site, record visits and progress, and attach photographic evidence when work is complete. Request a transfer, funds or another task when district authorization is needed. Review the response if the resident reports an incomplete repair. | **My queue**, **Awaiting approval**, **Alerts**, **Activity**, **Resolved** |
| District head (district officer) | Monitor urgent, overdue, unassigned and disputed cases across departments. Review transfer, funding, task and priority requests, record the decision and its reason, and follow up with the responsible desk when the resident reports a missed visit or unfinished work. | **District queue**, **Approvals**, **Alerts**, **Activity**, **Resolved**, **Workload** |

### What runs the workflow

Next.js and Tailwind CSS serve the resident and staff interfaces. Node.js handles the intake, consent, complaint tools, authorization and notifications. Sarvam powers the phone and browser voice agent, Telegram transcription and eligible on-demand staff translations. LangGraph coordinates triage with local rules and an optional consent-gated model step. PostgreSQL (Neon in production) stores the complaint, assignment, requests, evidence, resident responses and pending phone receipts. The backend controls filing, approval and closure. The voice agent reports the receipt returned by the filing tool.

## Regional language checks

Run `npm run eval:up` for 100 grievance scenarios in seven language varieties. See [evaluation scope and scoring](eval/Task.md) for coverage and reproduction. Run `npm run eval` separately for the original workflow and routing cases.

## Optional resident photos

Choose **Attach photo** in the web composer before describing a complaint or during intake. In private Telegram chat, send a photo without a caption at review. Send `/removephoto` to remove it. One JPEG, PNG or WebP up to 2 MB and 25 megapixels can accompany a complaint. A photo never counts as filing consent.

After filing, residents can request a callback. Web users can add or remove an Indian mobile number on their own receipt. Voice callers can verify the tracking number and PIN in web chat to do the same. Telegram offers private contact sharing for ten minutes after submission and checks the sender ID. Web numbers are format-checked, with no OTP verification. Only the assigned officer and head can reveal the number, with restricted cases limited to the head. The server derives a separate AES-GCM key from `PRAMAAN_CALLBACK_KEY` or the existing tracking key. Preserve this secret across deployments. Telegram receipts require a linked chat. No SMS is sent.

The Node server decodes and re-encodes the image without metadata. It checks exposure and contrast and uses packaged English and Hindi Tesseract data to look for personal text. This screening can miss private details. Keep faces, documents and account information out of the picture. It does not verify the scene or decide priority. The original bytes and extracted text are not saved.

Only the processed photo is staged in PostgreSQL. Draft photos expire after 24 hours and the scheduled follow-up job purges expired files. Cancel or remove deletes the staged photo. Filing moves it to private case storage in the same transaction. Only the assigned officer and district head can request the photo. Restricted reports are visible in full only to the district head.

## Officer workspace

Use **Original**, **हिंदी** or **English** above a report to change its display language. Demo translations are built in. For eligible live reports, the assigned officer or district head can request a machine translation from Sarvam. Only the description is sent. Restricted reports and descriptions flagged for private details stay local. Check the original before acting. Translations never replace the stored report. Set the optional server variable `SARVAM_TRANSLATION_API_KEY` to use a separate model key. Otherwise the server uses `SARVAM_STT_API_KEY`.

Select **Demo cases** at sign-in or in the staff toolbar to explore fictitious reports with the same officer credentials. Live cases remain the default. The first authenticated demo load creates a separate `pramaan_demo` schema in the same PostgreSQL database. The shipped roster has 14 officers, with five examples each. Changes persist, so refreshing or switching workspaces does not reset the examples. The district head reviews requests and can simulate resident replies and missed reminders. Attachments supplied with the examples are clearly marked placeholders. Demo reports never enter the resident inbox, Telegram delivery worker or live workload calculations.

Run `npm run build`, start the Next.js server, and run `npx velox-themes@1 check http://127.0.0.1:4173/` to check the current homepage. Passing the URL avoids picking up a stale static build in `dist/`.

The loopback-only Node preview with an embedded database lists sample desk keys beside sign-in. Selecting one fills the form and switches to Demo cases. These aliases only open the demo schema. Hosted deployments disable local aliases. Set the server-only PRAMAAN_JUDGE_DEMO=1 to show a separate fictional roster on the public sign-in page. These keys work only in Demo cases. Judges can select Water officer (DEMO-03) or District head (DEMO-01) at sign-in, then switch roles directly on a sample case. Submitting completion evidence opens the first simulated resident prompt immediately. No resident is contacted. Each tab keeps a random session ID and changes expire after 24 hours. Expired snapshots are removed on the next demo visit. Set the flag to 0 and redeploy to disable public access.

On a new checkout, run `node scripts/setup-staff.mjs` once before starting the app. Open [Officer sign in](http://127.0.0.1:4173/staff). The local setup creates one separate random key per desk and one district-head key in the ignored `.pramaan-data/staff-keys.txt`. Keep this file private. Only SHA-256 digests and staff IDs go into the server-only `PRAMAAN_STAFF` roster in `.env.local`. Restart after a roster change. For a hosted deployment provision independent keys and set a JSON array of entries with unique `id`, `desk` (a key from `server/kanpur.mjs` or `head`), and `hash` in that environment. Remove an entry to revoke it. Do not share a key across people. The browser keeps the key in memory until sign-out or reload.

1. File a water complaint in Govind Nagar. Sign in with the Urban drinking water key. Cases sort by emergency, urgent, time-sensitive and routine, then oldest first. Use Refresh to see changes from another desk.
2. Request a transfer, funding in whole rupees, or another task and explain why it is needed. The district head reviews these under **Approvals** and records a decision note. Funding approval only records authorization. The original desk retains the case until an approved transfer commits. Both parties can see the decision.
3. Officers post visit and progress updates directly. Choose **Work completed**, attach a JPEG, PNG or WebP photo up to 2 MB, and submit the evidence. The server re-encodes evidence as JPEG without embedded metadata. The head and current desk can view it. Submitting completion evidence triggers resident verification. Only an affirmative resident response resolves a case.
4. The district head receives an in-app alert for each pending funding, transfer or other task request. An open, visible dashboard checks every 20 seconds and when it regains focus. Select **Review request** to see the reason and approve or reject it. Each decision clears its alert. **Alerts** also lists missed visits, unfinished work, disputes and unanswered cases. A resident who disputes completion can choose a reason or write what remains. The open district Alerts tab picks up both the dispute and the written explanation on its next check, even when the approval queue has not changed. The resident status and desk are shared across channels. Staff notes, evidence, chat identifiers and approval requests stay private.

### Assignment and priority

The officer queue groups possible duplicates filed in the past 14 days into one item. It compares department, service, locality, landmark and incident type. For an unrecognized incident, matching requires the same detailed description. Opening the item shows the original reports visible to that staff member. Selecting a report opens its own updates, evidence and resident confirmation. Searching by either tracking reference finds the group.

Add another local officer with `node scripts/add-officer.mjs city-water city-water-02`, using a fresh ID for each officer. Restart the server to load roster changes. Use `active: false` on a roster entry to remove its access and reassign open cases on the next allocation. The district head can inspect each desk under **Department workload**. Desks without eligible officers show an alert.

New or transferred cases go to the least-loaded active officer in their department. Emergency, urgent, time-sensitive and routine cases carry 4, 3, 2 and 1 points respectively. A case waiting for resident verification carries half a point and leaves the actionable queue. Ties use open case count, assignment count and staff ID. Current owners retain cases until transfer or removal. Resolved cases stop contributing to workload.

The queue sorts actionable cases by urgency, then filing time and reference. Missing the estimate raises a routine case to time-sensitive. A two-day delay or resident dispute makes it at least urgent. These are prototype scheduling choices. Repeated status checks never promote a complaint. Use **Request priority review** on the original browser or send `/priority <reference> <what changed>` in the linked private Telegram chat. The district head must approve a change. One pending request per case and a 24-hour cooldown after a decision limit duplicate requests. New danger reports receive safety guidance and bypass the cooldown.

### Estimates and follow-ups

The existing service estimates use calendar days from filing. Electricity takes 2, sanitation 4, water 5, ration and general review 7, roads 14 and Anganwadi 15. These are prototype estimates. For imported cases missing a date, the estimate starts on migration day.

After the estimate passes, Pramaan asks about the visit and progress. Completion review can start earlier. Each unanswered question gets at most five scheduled prompts at least 24 hours apart. After a final 24-hour response window the next sweep marks an unanswered progress or completion question **Not confirmed**. A resident’s explicit dispute stays open even if they never provide more detail. A failed Telegram send does not count as a reminder.

Telegram filings use the originating private chat. Voice callers can link their verified Telegram contact once for future receipts, or claim a single receipt using the website and PIN. Web filings and verified calls use the same browser’s local inbox, checked on page open, focus and every minute while visible. Clearing site storage removes that device link. In-app prompts are visible when the app opens and do not use operating-system push. Cases without a verified channel cannot receive messages. Older anonymous filings are never matched to chats by guessing.

The Node server checks every 15 minutes unless `PRAMAAN_FOLLOWUPS=off`. Vercel uses the daily 05:00 UTC schedule in `vercel.json`. Set a strong server-only `CRON_SECRET` on Vercel before deploying. The cron handler rejects unsigned requests. Each sweep processes up to 100 due cases with a 20-second budget. Monitor the returned failure count and backlog before scaling beyond the prototype.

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

Copy `.env.example` to `.env`. Set `SARVAM_API_KEY` (a Samvaad Voice Agents key), `SARVAM_ORG_ID`, `SARVAM_WORKSPACE_ID`, and `SARVAM_AGENT_ID` from your workspace and restart the server. The agent needs a committed version. On the site, select **Talk to assistant → Start browser call** and allow microphone access. The browser SDK handles audio and transcripts. The Node server requests the short-lived session URL with the server-side key. The microphone requires HTTPS or a local loopback address. [Sarvam Web SDK](https://docs.sarvam.ai/voice-agents/deploy/sdks/web).

The call button offers a local simulation when Samvaad is unconfigured. If your deployment provides public iframe URLs, you can also set `SARVAM_VOICE_EMBED_URL` as a voice fallback and `SARVAM_CHAT_EMBED_URL` to expose the optional Sarvam text-agent panel. [Sarvam deployment instructions](https://docs.sarvam.ai/voice-agents/deploy/deploy-with-code).

To give the agent access to Pramaan’s complaint store, run the server behind HTTPS and create the following Samvaad HTTPS tools. Set a shared secret in `PRAMAAN_AGENT_TOKEN` and store the matching header in the tool's secret settings. Set `Authorization: Bearer <token>` and `Content-Type: application/json` on both tools. [Sarvam HTTPS tool instructions](https://docs.sarvam.ai/voice-agents/build/tools/https-tool).

| Tool | Request body |
| --- | --- |
| `POST /api/agent/register` | `{"description":"Garbage has not been picked up","location":"Govind Nagar"}` |
| `POST /api/agent/status` | `{"reference":"PRM-DEMO"}` |

Have the agent confirm the description and location before registering a report, then read back the returned reference.

The existing **Pramaan Helpline** uses `POST /api/integrations/sarvam/review`, `/api/integrations/sarvam/file`, and `/api/integrations/sarvam/status`. In Sarvam, set the review and file tools to the bearer token from `PRAMAAN_VOICE_INTAKE_TOKEN` and the status tool to `PRAMAAN_VOICE_STATUS_TOKEN`. Set a separate, stable random `PRAMAAN_TRACKING_PIN_KEY` on the backend. Filing requires `confirmed: true` and Sarvam's `interactionId`. The callback returns an eight-digit reference and PIN and reuses them on retries. Lookup requires both values and returns only the recorded update and date.

On a hosted backend, leave `PRAMAAN_SARVAM_CALLBACK_PORT` unset to serve the callbacks on the site's HTTPS origin. Set it to a separate port for a dedicated loopback listener, and route only that listener through your HTTPS gateway. Verify the review tool with a synthetic complaint before saving a new Sarvam agent version.

### Caller ID and complaint follow-up calls

Bind the runtime **Agent phone number** to `inboundLine` in the filing tool and set `SARVAM_INBOUND_NUMBER` to the same public helpline number in international format. The backend accepts caller ID only when the dialled line matches.

On the **inbound telephone agent**, map the filing tool's optional `callerNumber` body field to Sarvam's built-in **User Identifier** from the call context. Use the platform-supplied inbound number only. Omit this mapping on browser SDK sessions with a custom user ID. Tell the caller that their incoming number is saved with the complaint for officer contact. Ask separately “May Pramaan call this number automatically to ask about progress or resolution?” Map `automatedCallConsent` to their explicit answer (boolean, default false). Filing still works when the caller ID is withheld. Valid Indian caller IDs are encrypted alongside the confirmed complaint. [Sarvam API tool variables](https://docs.sarvam.ai/voice-agents/build/tools/https-tool)

On web and Telegram receipts, residents can optionally share a callback number. Telegram verifies the resident's own shared contact and offers a separate case-specific `/callupdates` command. Use `/stopcalls <reference>` in the same linked chat to withdraw. A manually entered web number is available to the assigned team for callbacks.

For a phone filing, send `/receipt <eight-digit reference>` to the bot and tap its contact-sharing button from the account associated with the incoming number. A match links the receipt to that private chat. The bot explains that this one-time verification enables future eligible phone receipts from the same number. Use /connectphone to enable delivery independently or /unlinkphone to stop it. Linked receipts can be opened again without sharing a contact. A different contact or a claim on an already linked complaint cannot redirect the receipt. The linked resident can request a single Hindi update with `/hindicall <reference>`. That request uses one shared reminder slot and leaves the resident's recurring-call preference unchanged.

For automated calls, configure the existing follow-up scheduler, a Sarvam outbound connection, a caller number in international format, and a dedicated published agent and version using the variables in `.env.example`. Set `SARVAM_FOLLOWUP_WEBHOOK_URL` to the public HTTPS URL ending in `/api/integrations/sarvam/followup-result`. Set `PRAMAAN_PHONE_FOLLOWUPS=on` when ready to dial. [Sarvam outbound API](https://docs.sarvam.ai/voice-agents/api/instant-outbound/create)

Configure the outbound agent to use `preferred_language`, introduce itself as Pramaan and check it is speaking to the filer before discussing the complaint. It receives the case reference, current question and allowed answers. Ask one question at a time. Read back an ambiguous answer. Set the boolean `resident_confirmed` only after the filer identifies themselves. Set `followup_answer` to an allowed value only on an explicit reply. For a disputed completion ask what remains wrong and put the short answer in `followup_detail`. Honor a request to stop calls with boolean `stop_calls`. Leave these outputs empty on voicemail, silence or uncertainty. Do not collect a PIN or other identifying details on outbound calls.

A dial shares the five-attempt limit for the current unanswered question. With Telegram linked, calls normally use the second and fourth slots. A phone-only resident can receive one call per reminder interval. Busy or unanswered calls use one slot. An explicit rejection before Sarvam accepts the dial returns the slot. An uncertain network result reserves the slot to prevent double dialing. Only an explicit resolution answer closes a complaint.

## Telephone helpline and browser demo

Dial **+91 79658 60687** to reach Pramaan over the telephone network. The [call screen](https://pramaan-helpline.vercel.app/#try-call) also displays the number and offers the browser call. Tapping the number opens a compatible dialler. Starting the browser call requires a separate action and microphone permission.

The optional Vapi endpoint `POST /api/integrations/vapi/inbound` returns an immediate SIP transfer for an authenticated inbound assistant request. Leave it disabled until Sarvam approves the carrier IPs and the incoming number is assigned to Pramaan. Set `VAPI_PHONE_NUMBER_ID` to the Vapi number UUID, `VAPI_INBOUND_SECRET` to a dedicated random bearer secret of at least 32 characters, and `SARVAM_INBOUND_SIP_URI` to the approved destination in the form `sip:+<digits>@15.206.201.21:5060`. Check the destination against the current Sarvam connection before enabling. The handler rejects other hosts and ignores caller-supplied routing instructions.

After checking Vapi credits, set the number's Server URL to the HTTPS endpoint with bearer authentication and clear its assistant and squad assignments. Keep a record of the previous route for rollback. Verify an authorized test call in both logs before advertising the number. A forwarding response alone does not prove that Sarvam answered.

## Connect a messaging app

For [PramaanBBot](https://t.me/PramaanBBot), set `TELEGRAM_BOT_USERNAME=PramaanBBot` and store its BotFather token in `TELEGRAM_BOT_TOKEN` inside `.env`. Start the backend with `npm start`. Its default polling mode works from a local machine with outbound access to Telegram and requires one backend process per bot token. Open the bot, choose **Start**, and use `/report`, `/track`, or `/cancel` in a private chat. [Telegram long polling](https://core.telegram.org/bots/api#getupdates).

For a voice complaint, select **Track complaint** on the website and enter the tracking number and PIN. After Pramaan verifies both, choose **Get Telegram receipt**, open Telegram and tap **Start**. Pramaan sends the tracking number and status page to that private chat. The web verification and single-use link are valid for ten minutes. The recipient enters the PIN only on the status page. [Telegram bot links](https://core.telegram.org/bots/features#deep-linking)

Choose a language from the bot’s opening menu. Pramaan asks for the issue, locality and relevant details, then shows a draft for review. Selecting **Submit complaint** saves the report and returns its tracking reference. Use `/track PRM-DEMO` to see a sample status.

To enable Telegram voice notes, set `SARVAM_STT_API_KEY` to a Sarvam API model key and restart the backend. Send a Hindi or English recording of up to 30 seconds and 4 MB. Pramaan sends the audio to Sarvam for transcription and uses the text in the current conversation. For a new voice report, review the transcript, proposed service and urgency. Indicate immediate danger, restrict access or re-record before confirming the interpretation. A spoken yes, locality or early submit cannot clear this checkpoint. After the interview, confirm a complaint with the **Submit complaint** button or a typed reply. [Sarvam Speech-to-Text](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/rest-api).

For a hosted webhook deployment, set `TELEGRAM_MODE=webhook` and `TELEGRAM_WEBHOOK_SECRET` in `.env`. Register the server’s HTTPS `/api/telegram` URL with Telegram’s `setWebhook` method using the same `secret_token` and `allowed_updates: ["message"]`. Keep the token and secret server-side. [Telegram webhook setup](https://core.telegram.org/bots/api#setwebhook).

For an existing WhatsApp agent, set `WHATSAPP_NUMBER` to its international number. The site will open that conversation. Configure the complaint tools in the live agent separately for shared references.
