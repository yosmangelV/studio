# 0007: Baby Guide, installable PWA first, native features behind adapters

- **Status:** accepted
- **Recorded:** 2026-12-28

## Context

Baby Guide is a contraction counter that shows an alert when a configurable criterion is met. It has no backend, no accounts and no network: everything runs and is stored on the device. It has to be usable on a phone soon, and the native features it needs are few: install it, vibrate when the alert shows, and keep the screen on while it is open.

The spec first assumed Capacitor builds (a hand-installed Android APK and an iOS build with a personal signing identity). The owner decided (P-01 in the private repo) to ship the web version first.

## Decision

Ship Baby Guide as an **installable PWA**: an Angular 21 app with a web manifest and `@angular/service-worker`, so it works offline once loaded and can be added to the home screen. No Capacitor and no native builds for now.

- **Native features go through interfaces in `core/`.** `Haptics` (vibrate) and `KeepAwake` (request and release a screen lock) are plain TypeScript interfaces with one web adapter each: the Vibration API and the Screen Wake Lock API. Features depend on the interface through an `InjectionToken`, never on `navigator` directly.
- **Every web adapter degrades silently.** Where an API is missing (no vibration on iOS Safari, no wake lock on older browsers) the adapter does nothing and reports that it is unsupported; the full-screen alert card is the primary signal and never depends on them.
- **Persistence follows the same shape.** `SessionStore` is an interface with a versioned `localStorage` adapter.

## Alternatives

**Capacitor from the start** (as in [0004](0004-boxing-gym-mobile-capacitor.md)). Gives reliable vibration and keep-awake on iOS, but needs native toolchains, and the free iOS signing expires after 7 days. Kept open: because the features sit behind interfaces, moving to Capacitor means adding adapters and a build, not changing features.

**A plain website without a service worker.** Simpler, but it would not open without coverage and could not be added to the home screen as an app.

## Consequences

- **No background execution.** Browsers throttle or freeze timers in hidden tabs and with the screen locked. The criterion is only evaluated while the app is visible; when it becomes visible again the app catches up on the missed interval, so a missed alert shows on return, not while hidden. This is checked on a real phone before use (T-12).
- **The wake lock is lost on every hide.** The adapter requests it again on `visibilitychange`. It needs HTTPS, which also rules out testing it over a plain LAN address.
- **Browser storage can be cleared** by the user, by private mode, or by Safari's storage eviction for sites not added to the home screen.
- **Hosting is still to be decided.** A static host with HTTPS is enough; the choice belongs to the `devops-advisor` and the owner.
