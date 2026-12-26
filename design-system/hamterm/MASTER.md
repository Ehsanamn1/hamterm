# HamTerm — Product UI Design System

This document is the project-specific source of truth for visual and interaction decisions. It was authored after applying the supplied UI/UX Pro Max v2.15.0 guidance and reviewing the current HamTerm interface.

## Product and audience

HamTerm is a Persian-first student companion for university life. Its interface must feel reassuring, capable, warm and clear—not childish, noisy or like a generic admin panel. The assistant is a first-class product presence, not a decorative chatbot icon.

## Visual direction

**Restrained claymorphism + calm academic SaaS.** Use soft 3D depth for the mascot, important actions and a small number of surfaces. Keep information cards, tables, forms and course content clean and legible. Rounded geometry and dimensional shading should create warmth without turning every component into a toy.

Do not copy another assistant's character, artwork or exact interface. HamTerm uses an original, recognizable companion with its own face and motion language.

## Color tokens

| Role | Token | Value |
|---|---|---|
| App background | `--ht-bg` | `#F3F8FA` |
| Surface | `--ht-surface` | `#FFFFFF` |
| Raised surface | `--ht-surface-raised` | `#FBFEFF` |
| Main text | `--ht-ink` | `#183247` |
| Secondary text | `--ht-muted` | `#637B8A` |
| Primary | `--ht-primary` | `#2D7D89` |
| Deep primary | `--ht-primary-deep` | `#1D5265` |
| Soft primary | `--ht-primary-soft` | `#E8F7F6` |
| Secondary accent | `--ht-violet` | `#7777BE` |
| Warm accent | `--ht-warm` | `#D99A57` |
| Border | `--ht-border` | `#E2ECEF` |
| Error | `--ht-danger` | `#B75A5A` |

Keep the existing dark theme, but map every surface/text/border token independently. Do not rely on opacity alone for dark-mode readability. Normal text must maintain at least 4.5:1 contrast.

## Typography

- Persian and Arabic-script UI: **Vazirmatn** (retain the existing font; it has better Persian fit than playful Latin display fonts).
- Use a clear scale: 12 / 14 / 16 / 18 / 22 / 28 / 32px.
- Mobile body text is at least 15–16px where space allows; do not shrink labels to fit a layout.
- Use tabular numerals for counts and dates where helpful.
- Respect RTL direction, Persian punctuation and natural line wrapping.

## Shape, spacing and depth

- Main content max width: 1440px.
- Page gutters: 16px mobile, 24–32px tablet, 32px desktop.
- Spacing rhythm: 4 / 8 / 12 / 16 / 24 / 32 / 48px.
- Cards: 18–22px radius; inputs/buttons: 12–16px radius; chips: pill only when semantically appropriate.
- Use a consistent two-layer soft shadow for elevated surfaces; avoid thick borders everywhere.
- One clear primary action per view.
- Avoid excessive glass/blur. Use blur only for overlays and surfaces that need separation.

## Navigation architecture

- Desktop (≥ 681px): one persistent right sidebar for primary navigation.
- Mobile (≤ 680px): one fixed four-item bottom navigation for **امروز، درس‌ها، تمرین‌ها، دستیار**. Each item has an SVG icon and visible Persian label. Do not add a competing mobile primary tab bar.
- Settings stays secondary and is reached from the top bar/profile or secondary drawer.
- Bottom navigation respects `env(safe-area-inset-bottom)`; scrolling content reserves enough bottom space.
- Keep URL hashes and browser back/forward navigation in sync with the active tab.

## Companion character

Create an original lightweight 3D-styled character using layered CSS geometry and gradients—no external 3D runtime or model download in this MVP. The character is a real UI component with meaningful states:
- idle: slow, low-amplitude floating/breathing;
- listening: attentive eyes and slight lean;
- thinking: focused eyes and subtle antenna/arm movement;
- working: purposeful lean/short pulse;
- success: smile and one short celebration/wave;
- error: concerned expression, never alarmist;
- curious/pressed: gaze follows pointer subtly and responds to tap.

Use the same character system in the Today hero, chat identity and persistent companion entry point. The persistent companion opens the Assistant view. The mascot must never block reading or keyboard use.

Motion is functional feedback, not constant spectacle. Limit continuous motion to the mascot and one other element at most per view. Make transitions interruptible. Under `prefers-reduced-motion: reduce` or the user's motion setting, stop floating, gaze tracking and auto-blink, and show a stable friendly pose.

## Interaction and accessibility

- Interactive targets: at least 44×44 CSS px; prefer 48px for the mobile bottom nav. Keep at least 8px between adjacent touch targets.
- Use semantic buttons/links, keyboard-visible focus, meaningful labels, selected/current state and live status announcements.
- No emoji or Unicode symbols as structural navigation icons; use inline SVG from one consistent outline family.
- Hover is enhancement only; every key interaction works with tap and keyboard.
- Avoid horizontal scrolling at 320–375px. Test 375, 768, 1024 and 1440px.
- Keep focus visible above fixed UI. Preserve native zoom.
- Loading/error/success states explain what happened and how to recover.
- Honor `prefers-reduced-motion` and the in-app motion toggle.

## Performance

- Keep the mascot CSS-only in this release to avoid a WebGL dependency and large model download.
- Animate transform and opacity, not layout dimensions.
- Do not use frequent scroll listeners or unthrottled pointer handlers.
- Reserve media/character dimensions to prevent layout shift.
- Keep existing PWA/offline behavior and bump the service-worker cache when assets change.

## Avoid

- Generic neon AI orb as the only assistant identity.
- Childish typography or candy colors across every surface.
- Emoji icons, tiny mobile labels, hover-only controls, continuous bouncing, excessive glass, and cards nested inside cards.
- Replacing readable product workflows with ornamental motion.
- Claiming voice, autonomous action or real-time behavior that the backend does not actually provide.
