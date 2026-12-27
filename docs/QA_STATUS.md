# HamTerm — QA Status

Date: 2026-12-27

## Release snapshot
- Frontend: GitHub Pages, static HTML/CSS/JS PWA, cache v25.
- Backend functions: hamterm-agent v14 and hamterm-university v2, both deployed with verify_jwt=true.
- Supabase: project meumpgygyrwojcmupxec.
- Current PR series is merged to main through Phase 7.

## Automated CI
The repository validation workflow checks:
- JavaScript syntax for app.js, cloud-client.js, companion.js, workspace.js, phase1.js, product-v2.js and sw.js.
- Agent intent parser and deterministic tool registry tests.
- Deno type-check for hamterm-agent and hamterm-university.
- HTML structure, required local assets, DOM IDs and cache versions.
- Product assertions for focus timer, goals, ICS import, social room, live voice, multi-agent orchestration, reminder queue, Moodle connector, study streak, private ideas and agent settings.
- Browser preview artifact assembly.

Latest validated release state: CI passed for the merged feature branches; GitHub Pages deployment completed for Product V2 cache v25.

## Database / security smoke tests
Executed against the connected Supabase project:
- Reminder queue: due job → notification row → completed status, using a rollback-only transaction.
- Owner cancellation: authenticated user cancels own queued job; RLS and trigger guard permit only this transition.
- Vault token lifecycle: store/update/read/delete with generated random test values in a rollback-only transaction.
- Function privileges: authenticated cannot execute Moodle token read/store/delete; service_role can.
- Student ideas: owner read/update succeeds under authenticated role.
- Cron: hamterm-process-agent-jobs is active and successful runs appear in cron.job_run_details.
- Supabase security advisor no longer reports the Moodle Vault mutation functions as authenticated-executable SECURITY DEFINER functions.

## Not verified end-to-end
- Installing the unpacked Chrome companion in the user's browser, granting a real site's optional permission and executing an approved form-fill draft on a live site.
- Real Moodle login/token and course/assignment/calendar sync; requires a valid Web Service Token and admin-enabled Moodle REST service.
- Behesan API access.
- Browser microphone, Persian recognition quality and TTS voice on physical devices.
- Two independent student accounts exchanging room presence, messages, friend requests and feed interactions in a real browser session.
- PWA installation/offline behavior on iOS/Android.
- Web Push delivery while the PWA is closed.
- Browser/Chrome automation, external form completion, shopping and email sending.
- Full browser E2E or accessibility audit.

## Known product boundaries
- Live voice is browser Web Speech API half-duplex, not a realtime audio model.
- Multi-agent mode runs three specialist prompts plus synthesis and is limited to 3 runs/user/hour.
- Background queue currently handles reminder/check-in/follow-up notification jobs only; it is not a general-purpose background AI executor.
- Notifications due while closed are stored in the database and shown on the next visit; push delivery is not configured.
- Moodle tokens are stored in Vault; the connector is only operational if the university enables Web Services and issues a token.
