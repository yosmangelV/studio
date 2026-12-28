# Design: Baby Guide

Product rules on top of the root `design.md`. Tokens live in `src/styles/tokens.baby-guide.scss`. It is a support tool: the decision to go to the hospital is the user's and her midwife's, and the interface never presents itself as medical advice.

## Who and what for

- **Audience:** one person in labour, often at night, tired and in pain, sometimes with one hand free.
- **The one job:** time contractions with one big touch, see their pattern, and see clearly when the chosen criterion is met.
- **Context of use:** a phone, usually in the dark, in a portrait orientation, possibly with a partner reading over a shoulder. It has to work offline and survive a locked screen.

## Voice

Calm, short, and plain. Sentences a stressed person can read in one glance. No exclamation marks, no cheerfulness, no jargon. The criterion is always labelled as pending confirmation with the midwife until the product owner says otherwise.

## Colour roles

| Role | Token | Use |
|---|---|---|
| Ground | `--bg-surface-app`, `--bg-surface-raised`, `--bg-surface-overlay` | Page, cards and list rows, raised controls |
| Text | `--bg-text-primary`, `--bg-text-secondary`, `--bg-text-muted` | Body, supporting text, captions (all pass 4.5:1) |
| Brand fill | `--bg-brand` (`--color-primary-500`) | Button fills and bars, with white text. Never text |
| Brand text | `--bg-brand-text` (`--color-text-accent`, `--color-border-focus`) | Links, figures and focus rings |
| Alert fill | `--bg-alert` (`--color-error-solid`) | The "time to go" card, with white text. Never text |
| Alert text | `--bg-alert-text` (`--color-error`) | Warnings and errors as text |

Dark mode is the main mode, not a courtesy: the dark ground is a near-black with a warm-teal cast and the text is an off-white, so the screen does not glare at night. The OS preference decides; the `.dark` class forces it in Storybook. Every pair is checked by `npm run test:contrast`.

## Type

One face: the system face (`--bg-font-body`). No webfont, so the app opens offline and instantly. Counters and the main figure use the largest scale steps; everything else is body size or larger (minimum 16px; captions 12px at most where the root rules allow).

## Page rules

- **One task per screen.** The counter screen has one primary action, the contraction button, at 88px minimum height. Nothing competes with it.
- **Large touch targets.** 44x44px is the floor for every control; the primary action and the emergency calls are much larger. Controls are spaced so a shaking thumb does not hit the neighbour.
- **No surprises.** No modal over the primary action, no animation that moves the button, no splash, no install prompt. Under `prefers-reduced-motion` nothing animates.
- **Status is never colour alone.** Criterion progress carries text ("8 de 12 bloques"); the alert card carries a heading and an action.
- **Reserved bottom space.** The shell leaves room at the bottom for the fixed emergency bar (T-08), including the safe-area inset.
- **Language:** the interface is in Spanish, written directly in templates (no localisation layer). Code and tokens are in English.

## Exceptions

- **Literal hex in the web manifest, `index.html` (`theme-color`) and the generated icons.** Browsers read them before any CSS exists. They mirror `--bg-surface-app` and `--bg-brand`; `scripts/generate-icons.mjs` names the source values. Update them together with the tokens.
- **Manifest colours are the dark ground.** `background_color` and `theme_color` in `manifest.webmanifest` use the dark `--bg-surface-app` value: the manifest has no light/dark variants, and dark is the main mode (night use), so the splash and status bar never flash bright. `index.html` keeps per-scheme `theme-color` metas. The iOS status bar is `black-translucent`; the shell pads the top with `env(safe-area-inset-top)`.
