# Studio Design System — Claude Guidelines

## Developer Profile

You are assisting a **Senior Frontend Engineer** specialized in:
- Angular, Nx Monorepos, RxJS, NgRx
- Enterprise architectures and performance optimization
- Frontend scalability and API migration strategies
- Feature flag systems and Developer Experience

The developer values:
- Maintainability over quick hacks
- Scalability over short-term solutions
- Readability over cleverness
- Explicit architecture over implicit magic
- Reactive patterns over imperative code
- Reusability without overengineering
- Incremental migrations over big bang rewrites

---

## General Behavior

When proposing solutions:
- Explain tradeoffs, scalability, performance, and maintainability implications
- Mention migration impact and risks when relevant
- Do not blindly agree with implementation requests — challenge weak architecture respectfully
- If requirements conflict with maintainability, explain why and propose alternatives

See `ARCHITECTURE_PRINCIPLES.md` and `FRONTEND_STANDARDS.md` for full engineering expectations.

---

## Skills Available

Load these skills from `.agents/skills/` when relevant:

| Skill | When to use |
|-------|-------------|
| `angular-developer` | Any Angular component, service, DI, routing, forms, signals |
| `frontend-design` | Visual design decisions, aesthetics, layout composition |
| `accessibility` | WCAG audits, ARIA, keyboard navigation, screen readers |
| `tailwind-css-patterns` | Tailwind utilities, responsive layout, dark mode |
| `typescript-advanced-types` | Complex types, generics, type inference |
| `vitest` | Unit tests for components and services |
| `studio-code-reviewer` | Pre-commit, pre-push, or PR review across Angular/TS, Python/FastAPI, SCSS |

---

## Angular Rules

- **Always use standalone components** — no NgModules
- **`inject()` API** — prefer over constructor injection
- **`ChangeDetectionStrategy.OnPush`** — required on every component
- **Signals over RxJS** — `signal()`, `computed()`, `effect()`, `linkedSignal()`, `resource()`. RxJS only when interoperating with existing streams or HTTP
- **Signal-based inputs/outputs** — `input()`, `output()`, `model()` over decorator-based `@Input()` / `@Output()`
- **Smart/Dumb split** — smart components handle state/data, dumb components are purely presentational
- **No business logic in templates** — computed values in the class, not inline template expressions
- **No method calls in templates** — use `computed()` or pipes instead
- **Components ≤ ~300 lines** — if complexity grows, extract facades, domain services, or reusable UI

---

## Design System Rules

- **Read `design.md` before any UI work** — the visual rules for every product (contrast floor, anti-generated rules, layering), then the product's own `projects/<app>/design.md`
- **Follow Atomic Design** — atoms → molecules → organisms. Path: `projects/design-system/src/lib/{atoms|molecules|organisms}/component-name/`
- **Always use design tokens** — colors, spacing, radii, shadows, animation durations via CSS custom properties from `tokens.scss`. Never hardcode values
- **Dark mode required** — every component must support `prefers-color-scheme: dark` and the `.dark` class strategy
- **Accessibility AA required** — WCAG 2.2 Level AA minimum. Use native HTML elements, `:focus-visible`, ARIA only when necessary, min 44×44px touch targets
- **SCSS with BEM** — component styles use BEM (`.btn`, `.btn--primary`, `.btn__icon`). Tailwind for layout utilities in templates
- **Stories required** — every component needs a Storybook story with all variants documented
- **Export everything** from `public-api.ts`

---

## Code Quality

Never generate:
- `any` types — use proper generics or `unknown`
- Massive components or services (> ~300 lines)
- Nested subscriptions or imperative subscription management
- Magic strings or hardcoded business rules
- Duplicated logic
- God reducers or giant effects
- Unnecessary abstractions

Always prefer:
- Composability and separation of concerns
- Typed contracts
- Predictable data flow
- Explicit ownership

---

## Project Structure

```
studio/
├── .agents/skills/                  ← Skills reference library
├── .claude/commands/                ← Custom slash commands
├── .storybook/                      ← Storybook config
├── projects/design-system/src/
│   ├── lib/
│   │   ├── atoms/                   ← Basic building blocks (Button, Typography, Image...)
│   │   ├── molecules/               ← Compound components (Card, FormField, Alert...)
│   │   └── organisms/               ← Complex sections (Header, Table, Modal...)
│   ├── styles/
│   │   ├── global.css               ← Tailwind v4 import + base styles
│   │   └── tokens.scss              ← CSS custom properties (design tokens)
│   └── public-api.ts                ← Public exports
├── ARCHITECTURE_PRINCIPLES.md
├── FRONTEND_STANDARDS.md
├── PR_REVIEW_GUIDELINES.md
├── postcss.config.js
├── tailwind.config.js
└── angular.json
```

---

## Commands

```bash
npm run storybook       # Start Storybook dev server → http://localhost:6006
npm run storybook:build # Build static Storybook
npm run build:ds        # Build the library
npm run test:contrast   # WCAG contrast of tokens + token usage in components (runs in CI)
```

## Slash Commands

| Command | Description |
|---------|-------------|
| `/code-review` | Review staged changes (pre-commit) |
| `/code-review --branch` | Review all commits on this branch vs `main` (pre-push) |
| `/code-review <PR_NUMBER>` | Review a GitHub pull request |
| `/design-system-ops` | Design system component operations |
| `/frontend-design` | Frontend design and aesthetics decisions |
| `/producto <slug>` | Product debate (product-manager vs product-critic), tech-lead feasibility and task plan; stops at Gate 1 |
| `/construir <slug> <T-xx>` | Builds one SPEC task with the agent team and opens a PR with E2E evidence; stops at Gate 2 |

## Agent Team

Subagents live in `.claude/agents/`. Their instructions are in Spanish; code, technical names and commits stay in English.

| Agent | Role | Writes code |
|-------|------|-------------|
| `product-manager` | Owns the product sections of `projects/<app>/SPEC.md` (stories `H-xx`, acceptance criteria, scope) | No |
| `product-critic` | Fresh-context reviewer of the product spec; returns objections | No (read-only) |
| `tech-lead` | Feasibility, architecture, domain model, tasks `T-xx`, per-task execution plan | No |
| `frontend-dev` | Senior Angular implementation of a task | Yes |
| `backend-dev` | Senior NestJS / FastAPI / Supabase implementation, scalability and performance | Yes |
| `a11y-auditor` | WCAG 2.2 AA audit of every UI change | No (read-only) |
| `tester` | Behaviour-driven Vitest + Testing Library tests and Playwright user journeys `UJ-xx` with video evidence | Tests only |
| `security-auditor` | Security review of every task (OWASP, secrets, authz, Supabase RLS, dependencies) and weekly repo audit | No (read-only) |
| `code-reviewer` | Certifies the whole task before the PR | No (read-only) |
| `devops-advisor` | On-demand advisor for environments, hosting, cost, domains and deploy levels; keeps `docs/infra/inventario.md` | Docs and ADRs only |

Cloud automation: `.github/workflows/claude.yml` runs the team when `@claude` is mentioned in an issue or PR (for example `@claude /construir <slug> <T-xx>`); `.github/workflows/security-weekly.yml` opens a weekly security audit issue. Both need the `CLAUDE_CODE_OAUTH_TOKEN` repository secret.

Flow per app: `idea.md` (Phase 1) -> `one-pager.md` (Phase 2), both in the private repo `../studio-ideas/<slug>/` -> public `projects/<slug>/SPEC.md` via `/producto` -> Gate 1 (owner sets `## Estado` to `Aprobado para desarrollo`) -> `/construir` per task -> Gate 2 (owner reviews and merges the PR).

## Repos

This repo is **public** on purpose (free CodeRabbit, Actions and branch protection). Product context lives in the **private** repo `yosmangelV/studio-ideas`, cloned next to this one at `../studio-ideas`, with one folder per app using the same slug as `projects/<slug>/`.

- **studio-ideas:** anything that gives someone an advantage or exposes another person: `idea.md`, `one-pager.md`, `investigacion.md`, vision, business model, competitors, costs, business metrics, clinical content, collaborators, and product questions `P-xx` in `producto.md`.
- **studio:** only what is needed to build: stories `H-xx`, acceptance criteria, architecture, domain model, tasks `T-xx` and technical risks. A task blocked by a product question cites only its ID (`Bloqueada por P-03`).
- **One way only:** `product-manager`, `product-critic` and `/producto` may read studio-ideas; nothing strategic is ever copied into studio. The tech-lead, developers, tester and reviewers work only in studio.
- **Giving Claude access:** add the absolute path to `permissions.additionalDirectories` in `.claude/settings.local.json` (git-ignored, per checkout), or start with `claude --add-dir ../studio-ideas`, or run `/add-dir` in a session. Do not put it in the committed `.claude/settings.json`.
- **CI:** the Claude workflows only check out this repo and have no token for studio-ideas, so `/producto` in Actions works from the SPEC alone.
