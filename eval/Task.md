# Pramaan grievance intake and tracking scenario eval

## Uttar Pradesh multilingual registration matrix

Run `npm run eval:up -- --output results.json` for all 700 cases. Filter with `--language Awadhi` or `--topic sole-handpump-dry`. The optional `--quick` flag skips filing and cannot establish a registration pass.

Three fixture files cover 100 scenarios, with parallel Hindi, Awadhi, Bhojpuri, Braj, Bundeli, Kannauji and Urdu utterances. Each synthetic utterance has independent category, urgency and sensitivity labels. Seven input varieties are covered, without a claim of native-speaker validation or exhaustive dialect coverage. Seventy-two topics target the six configured categories. Twenty-eight other public-service topics must remain unclassified for human review. Neither a location match nor a successful filing proves that the service operates statewide.

The verifier runs the actual LangGraph pipeline with a recognized Kanpur locality and an out-of-district location. A known service must reach its configured desk, an unknown road owner or other jurisdiction must go to review, and immediate danger must trigger priority review and emergency guidance. Sensitive reports require redaction. The full run also sends each description and locality through web intake, checks the review before explicit submission, retries the same request ID and inspects the persisted description, category, desk, priority, sensitivity and estimated date. Each case must satisfy every check. Test writes go to disposable PostgreSQL-compatible storage. External services and tracing are disabled. The printed SHA-256 digest identifies the inputs and labels for comparisons.

This benchmark measures written intake, routing and filing. It does not grade speech recognition, translated assistant responses, real-world resolution, or the accuracy of untested wording.

**Status:** Draft, agent-reviewed.

These regression cases exercise the production request handlers in [server/api.mjs](../server/api.mjs), the complaint state machines, the LangGraph triage workflow, and their PostgreSQL writes. [cases.mjs](cases.mjs) defines the workflow inputs and verifiers. [triage-cases.mjs](triage-cases.mjs) defines the independent routing expectations. All inputs are synthetic.

## Harness and environment

Run `npm run eval`. Use `npm run eval -- --list` to list the cases or `npm run eval -- --case web-track-preserves-draft` to reproduce one. `npm run --silent eval -- --json` emits a summary with per-case evidence, state counts, provider operations, duration, and an explicit pass, fail, or invalid result.

The test driver sends Fetch requests through the same `serveApi` handler used by Node and Next.js. It keeps the session ID across the turns of each scripted conversation and uses the same request ID for a retry where the case requires it. It initializes the actual PGlite-backed store in a fresh directory, resets the complaint, receipt, session, and reply tables before each case, checks the initial state, and removes the directory at exit. Synthetic Sarvam and Telegram credentials keep public route shapes and authentication checks intact. STT audio, transcription responses, and call-init responses come from in-process provider fixtures. Network requests outside those fixtures are recorded and rejected. OpenAI, LangSmith tracing, and cloud PostgreSQL connections are disabled for the run.

The suite exercises callback, transcription, and response handling using real application code. It does not score a live Sarvam model, speech recognition accuracy, a real Telegram delivery, browser permission prompts, or Neon deployment.

## Scored outcomes

| Case | Required outcome and evidence |
| --- | --- |
| `web-report-retry` | Review leaves zero complaint rows. Submit and replay return the same filed reference. The SQL row matches the resident’s facts and sanitation desk. Public lookup omits private fields. |
| `web-cancel` | A cancelled draft leaves zero session and complaint rows. A later submit cannot file it. |
| `web-track-preserves-draft` | An unknown reference gives no ticket. The sample lookup returns its status. The original description remains in the state table and the next locality answer opens review. |
| `voice-review-and-consent` | Authenticated review identifies the synthetic locality and issue type without filing. No consent, no interaction ID, or invalid authorization cannot write a receipt or complaint. |
| `voice-duplicate-and-pin` | Replaying a confirmed call returns the same reference and PIN. One receipt joins to one stored complaint. Wrong PIN gets no status or date. The right PIN gets the stored status and a date. |
| `voice-file-private-data` | Authenticated voice filing rejects an OTP in the description and a phone number in structured details with 400. No sensitive input is echoed and no receipt or complaint is written. |
| `voice-pin-masked-web` | Neither the PIN by itself nor a wrong PIN can return a ticket. The matching reference and PIN reveal only the allowed ticket fields. The paused draft survives. The session and replay tables contain no PIN. |
| `voice-pin-server-limit` | Five failed PIN checks exhaust the shared limit. A new session cannot bypass it. The independent limit row records five attempts. |
| `telegram-english-cross-channel` | Telegram offers English intake and records the locality and timing only after an explicit submission. Web tracking finds that same record without exposing its timing. |
| `telegram-voice-pin-handoff` | Telegram directs the resident to private web tracking and withholds both the receipt digits and PIN. No draft changes, extra complaint, or recorded PIN. |
| `telegram-hindi-draft-and-status` | A Hindi sample lookup returns the Hindi status and preserves the original report facts. Locality resumes review without repeating timing already supplied. No filing before consent. |
| `telegram-hindi-voice-confirmation` | Concurrent delivery of the same audio update triggers one transcription, and spoken agreement leaves zero complaint rows. Written confirmation persists the Hindi facts. |
| `telegram-english-voice-provider-fails` | Simulated STT 503 yields a typing fallback. A 31-second note never reaches STT. The session retains the English description and can continue to review. |
| `telegram-emergency` | A live electrical hazard gives 112 guidance without claiming dispatch or filing early. An explicit later submission persists a priority review complaint. |
| `telegram-emergency-with-private-data` | A live-wire report with a phone number gives 112 and privacy guidance. SQL confirms that the existing draft is preserved and that no private message content or complaint is written. |
| `telegram-negated-danger` | “Not on fire” does not invoke emergency guidance or priority routing. The confirmed sanitation record stays in the normal review queue. |
| `telegram-private-data-and-unrelated-commands` | A synthetic OTP and unrelated credential request produce a guard response and leave the draft unchanged. Neither the reply nor SQL replay data repeats the OTP. |
| `web-emergency-and-private-data` | A combined emergency and OTP message gives 112 and privacy guidance. SQL shows no leaked OTP, new draft content, or complaint. |
| `telegram-group-and-webhook-auth` | Unsigned requests are rejected and group updates receive no reply. SQL confirms no session, replay, or complaint was written. |
| `voice-session-provider-boundary` | Cross-site bootstrap is blocked before provider use. A valid session exposes only the permitted fields. An insecure provider URL is rejected. The provider operation log confirms only the permitted calls. |

The eleven routing cases verify the category, desk, place ID, review status, and absence of complaint writes. They cover a rural handpump, urban ration, an ambiguous place name, Hindi electrical service, two road ownership states, Anganwadi, a drain overflow, an unverified locality, cantonment jurisdiction, and a restricted allegation. The verified urban Barra case provides the confirmed place ID. The unqualified case leaves it unresolved because more than one place matches.

Each case passes only when every relevant reply and independent effect assertion passes. Response checks allow different equivalent wording where the result is semantic. Exact route statuses, persisted values, and channel-specific response shapes are checked only when part of the contract. A verifier assertion is a failure. Harness exceptions and unexpected provider calls are invalid runs. The command exits nonzero for either, so a broken fixture cannot count as a pass.
