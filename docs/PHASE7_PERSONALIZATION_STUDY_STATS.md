# HamTerm Phase 7 — Personalization & Study Analytics

Date: 2026-12-27

## Delivered
- Added a current study streak metric based on completed focus sessions, counting today or yesterday as the active streak anchor.
- Added a seven-day study rhythm chart and total minutes.
- Added a private student idea notebook with title, description and saved/working/done status.
- Added agent display name, response tone and speech playback settings in More.
- The existing student_preferences fields are now wired to the Edge Function system prompt; allowed tones are friendly, formal, direct and calm in Persian.
- Live Mode respects the speech_enabled preference before reading assistant responses aloud.
- PWA cache v25.
- New student_ideas table has owner-only RLS and bounded content.

## Data handling
- Focus sessions and goals continue syncing to Supabase while retaining local fallback.
- Student ideas are private to the owner and are not part of the public social feed.
- Agent name is sanitized and tone is selected from a fixed allowlist before being added to the prompt.
- No destructive database changes.
