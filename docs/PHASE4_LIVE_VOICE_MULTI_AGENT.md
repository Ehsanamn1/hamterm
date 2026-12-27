# HamTerm Phase 4 — Live Voice & Multi-Agent Orchestration

Date: 2026-12-27

## Live voice
- Full-screen Live Mode can be opened from the chat composer.
- Uses the browser Web Speech API (SpeechRecognition / webkitSpeechRecognition) with fa-IR.
- Automatically sends a final transcript after a short silence, calls the existing authenticated Edge Function, reads the latest assistant response with SpeechSynthesis, and resumes listening.
- Stops recognition and speech when the user ends the session or the page becomes hidden.
- Mascot switches to listening, thinking, speaking, success/error states. Speaking mouth animation is visual and timed to speech playback, not phoneme-level lip-sync.
- This is half-duplex browser speech, not a native realtime audio model. Browser/device support, microphone permission and Persian voice availability vary.

## Multi-agent
- Chat offers an explicit "سه‌همیاری" action; ordinary chat remains a single model call.
- On requests without a deterministic tool intent, three specialist prompts run: subject tutor, study planner, and critical reviewer. Their reports are synthesized into one Persian response.
- A partial result is accepted only when at least two specialists succeeded.
- Agent run records persist mode='multi_agent'; database and Edge Function enforce a maximum of three multi-agent runs per user per rolling hour.
- Deterministic tool requests continue through the existing single-agent tool path; multi-agent synthesis does not execute external actions.

## Data and deployment
- Added a non-destructive agent_runs.mode column and index.
- Edge Function still requires JWT, uses existing Token Harbor secret, and does not expose server credentials.
- PWA cache v22 includes the new UI.
- No new third-party voice provider or external agent API was introduced.

## Remaining limits
- Speech Recognition / Speech Synthesis are browser features; there is no full-duplex low-latency voice stream or real phoneme-level lip-sync.
- Browser/computer control, autonomous Chrome tasks, background execution after the tab closes, and arbitrary external site integrations still need a separately hosted worker and explicit credentials/permissions.
- Multi-agent calls use the configured Token Harbor model; provider rate limits and model availability can affect the feature.
