# HamTerm — Product UI Design System

This is the project-specific source of truth. It is derived from the supplied **UI/UX Pro Max v2.15.0** package, including its `ui-ux-pro-max` search output, design-system token architecture and UX guidelines, then adapted to HamTerm's Persian-first student companion use case.

## Product and audience

HamTerm is a Persian-first student companion for university life. Its interface must feel reassuring, capable, warm and clear—not childish, noisy or like a generic admin panel. The assistant is a first-class product presence, not a decorative chatbot icon.

## Selected design direction

The UI/UX Pro Max design-system search returned:
- **Style:** Glassmorphism, suitable for modern SaaS and dashboards, with light/dark support and conditional accessibility requirements.
- **Palette:** trust blue primary (`#2563EB`), blue secondary (`#3B82F6`), orange accent (`#EA580C`), slate surfaces and borders.
- **Typography suggestion:** Plus Jakarta Sans, friendly and modern.
- **Motion:** standard, contextual staggered entry (300–450ms) while skipping non-essential motion under reduced-motion.
- **Anti-patterns:** excessive animation and dark-by-default.

**Product adaptation:** the app retains Vazirmatn as its primary UI font because most content is Persian. Plus Jakarta Sans is a Latin fallback only. Glassmorphism is limited to the floating mobile navigation and companion entry point; content cards, forms and academic data remain opaque and readable. The previous mint/teal character identity stays as a small companion accent, while buttons and navigation use the generated trust-blue palette. The generated Hero + Features + CTA page pattern is not used as the signed-in product is an operational dashboard, not a marketing landing page.

The character is original and must not imitate Muse's artwork, brand or exact interface.

## Three-layer token architecture

Source file: `tokens.css`, mirrored in this folder's design system documentation.

1. **Primitive tokens:** raw colors, spacing, radii, font stack, shadows and motion durations.
2. **Semantic tokens:** background, surface, foreground, muted text, primary, accent, border, danger and chat surfaces.
3. **Component tokens:** navigation states, button colors/shadow, touch-control size, card radius and glass dock surface.

All new navigation, companion and voice controls use these tokens. When changing light/dark themes, update semantic and component tokens independently.

## Color tokens

| Role | Token | Value |
|---|---|---|
| Background | `--ht-bg` | `#F8FAFC` |
| Surface | `--ht-surface` | `#FFFFFF` |
| Main text | `--ht-ink` | `#1E293B` |
| Secondary text | `--ht-muted` | `#475569` |
| Primary | `--ht-primary` | `#2563EB` |
| Secondary | `--ht-secondary` | `#3B82F6` |
| Accent | `--ht-accent` | `#EA580C` |
| Border | `--ht-border` | `#E2E8F0` |
| Danger | `--ht-danger` | `#DC2626` |
| Companion accent | primitive `--ht-color-teal-500` | `#43AAA1` |

Normal text and functional controls must meet WCAG contrast targets in both themes. Orange is not used as small white-on-orange body text; a darker orange variant is used for the task-count badge.

## Typography

- Persian and Arabic-script UI: **Vazirmatn**.
- Latin fallback: Plus Jakarta Sans, then Tahoma.
- Use a clear scale: 12 / 14 / 16 / 18 / 22 / 28 / 32px.
- Mobile body text is at least 15px where space allows; chat messages are 14px.
- Use tabular numerals for counts and dates where helpful.
- Respect RTL direction, Persian punctuation and natural line wrapping.

## Shape, spacing and depth

- Main content max width: 1440px.
- Page gutters: 16px mobile, 24–32px tablet, 32px desktop.
- Spacing rhythm: 4 / 8 / 12 / 16 / 24 / 32 / 48px.
- Cards: 18–22px radius; inputs/buttons: 12–16px radius; chips: pill only when semantically appropriate.
- Use a consistent two-layer soft shadow for elevated surfaces; avoid thick borders everywhere.
- One clear primary action per view.
- Use blur only on fixed navigation, companion dock and overlays, not on core text/card surfaces.

## Navigation architecture

- Desktop (≥ 681px): one persistent right sidebar for primary navigation.
- Mobile (≤ 680px): one fixed four-item bottom navigation for **امروز، درس‌ها، تمرین‌ها، هم‌ترم**. Each item has a consistent outline SVG icon and visible Persian label.
- Each mobile item is 52px high minimum with 8px spacing; the bar respects `env(safe-area-inset-bottom)`.
- Settings stays secondary and is reached from the existing profile/menu controls.
- Keep URL hashes and browser back/forward navigation in sync with the active tab.
- Focus the active view's heading after user-triggered navigation; retain keyboard-visible focus on controls.

## Companion character

Create an original lightweight 3D-styled character using layered CSS geometry and gradients—no external 3D runtime or model download in this MVP. The character is a real UI component with meaningful states:
- idle: slow, low-amplitude floating/breathing;
- listening: attentive eyes and slight lean during microphone capture;
- thinking: focused eyes and subtle antenna/arm movement;
- working: purposeful lean/short pulse;
- speaking: mouth movement while browser speech synthesis plays a response;
- success: smile and one short celebration/wave;
- error: concerned expression, never alarmist;
- curious/pressed: gaze follows pointer subtly and responds to tap.

Use the same character system in the Today hero, chat identity and persistent companion entry point. The persistent companion opens the Assistant view. The mascot must never block reading or keyboard use.

Motion is functional feedback, not constant spectacle. Keep auto-blink and gaze tracking subtle and interruptible. Under `prefers-reduced-motion: reduce` or the user's motion setting, stop floating, gaze tracking and auto-blink and show a stable friendly pose.

## Interaction and accessibility

- Interactive targets: at least 44×44 CSS px for voice and response controls; the mobile bottom nav items are 52px high. Keep at least 8px between adjacent touch targets.
- Use semantic buttons/links, keyboard-visible focus, meaningful labels, selected/current state and live status announcements.
- No emoji or Unicode symbols as structural navigation icons; use inline SVG from one consistent outline family.
- Hover is enhancement only; every key interaction works with tap and keyboard.
- Avoid horizontal scrolling at 320–375px. Target responsive checks at 375, 768, 1024 and 1440px.
- Keep focus visible above fixed UI. Preserve native zoom.
- Loading/error/success states explain what happened and how to recover.
- Honor `prefers-reduced-motion` and the in-app motion toggle.

## Voice interaction scope

- Existing microphone control uses browser speech recognition where supported and leaves recognized text in the composer for review before submission.
- Each assistant message offers an explicit "read aloud" control via browser Speech Synthesis. While reading, the mascot enters the speaking state and animates its mouth.
- Voice recognition and browser speech synthesis are local browser capabilities, not a real-time audio agent, continuous listening service or cloned voice. No microphone permission is requested until the user presses the microphone control.

## Performance

- Keep the mascot CSS-only in this release to avoid a WebGL dependency and large model download.
- Animate transform and opacity, not layout dimensions.
- Do not use frequent scroll listeners or unthrottled pointer handlers.
- Reserve character dimensions to prevent layout shift.
- Stop speech playback when leaving the Assistant view; pause blinking when the page is hidden.
- Keep existing PWA/offline behavior and bump the service-worker cache when assets change.

## Avoid

- Generic neon AI orb as the only assistant identity.
- Childish typography or candy colors across every surface.
- Emoji icons, tiny mobile labels, hover-only controls, continuous bouncing, excessive glass, and cards nested inside cards.
- Replacing readable product workflows with ornamental motion.
- Claiming real-time voice chat, autonomous behavior or emotion understanding that the backend does not provide.
