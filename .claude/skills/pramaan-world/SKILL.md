---
name: pramaan-world
description: Reusable Pramaan behavior and evidence for designing complaint workflow evals.
---

# Pramaan evaluation context

- The Next.js and standalone Node entry points share `server/api.mjs`. Exercise its Request/Response handlers for web and webhook contracts. `server/triage.mjs` runs the LangGraph that classifies and routes complaints against the Kanpur locality registry.
- Web and Telegram use the same complaint store. Inspect `pramaan_sessions` for drafts, `pramaan_replies` for request replay, and `pramaan_complaints` for actual filing. Confirm a status request leaves complaint rows untouched. Verify one row per consented report, including retries.
- Sarvam review is read-only. Filing requires consent and an interaction ID. The numeric voice receipt maps to a stored complaint. Web tracking accepts its PIN in a masked input, while Telegram directs the resident to the website. Check that lookup replies and persisted web sessions omit the PIN.
- Replay Telegram updates and fake the download and transcription responses. A spoken confirmation in Telegram needs a separate typed or button confirmation. Track whether the previous draft survives a provider failure.
- Start evals with a fresh local PGlite database and synthetic fixture data. Grade persisted rows and tool responses separately. Local callbacks and simulated providers exercise our code. Live Sarvam conversation quality and Neon deployment require separate checks.
