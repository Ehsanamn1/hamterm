# Assistant — Page Overrides

The Assistant is the core interaction surface. Favor conversation clarity over dashboard density.

- Keep the chat column as the main focus. The character is the assistant's identity, not a replacement for the message stream.
- Use the companion in the chat header and side panel; avoid displaying multiple large copies simultaneously.
- Show a clear state label for idle/listening/thinking/working/speaking/success/error.
- The composer remains reachable above the mobile bottom navigation and the on-screen keyboard.
- Keep message text readable (14px mobile with generous line height); suggestions remain reachable without page-level horizontal overflow.
- Each assistant response can be read aloud on explicit user action; the character's speaking animation is driven by the Speech Synthesis lifecycle.
- Voice input fills the composer for review; do not auto-submit potentially misrecognized speech.
- Character reactions are short, state-driven and interruptible. Never animate every message bubble.
- When the user taps the persistent companion on another page, navigate to this view and focus the message input.
- The existing ethical boundaries and explicit-approval model remain visible and unchanged.
