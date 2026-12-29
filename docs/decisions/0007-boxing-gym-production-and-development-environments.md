# 0007: Boxing Gym, separate production and development environments

- **Status:** proposed (the owner confirms it by doing the steps in [`docs/infra/inventario.md`](../infra/inventario.md))
- **Recorded:** 2026-12-28

## Context

The admin panel is about to hold real students, minors among them, to organise January payments. Today there is one Supabase project: the local `.env` files of the API and the frontend, and the read-only connection used by `scripts/dump_schema.sh`, all point to it. Everything tested locally has been written to the database that will hold real data. Vercel builds a preview for every pull request of a public repo, probably with the same variables as production. The API runs on Render's free instance, which sleeps after 15 minutes and which Render advises against for production. The free Supabase plan has no automatic backups and pauses a project after a week of inactivity.

Under the maturity levels in `docs/infra/inventario.md`, an app with minors' data has no real users below level 2: separate environments, backed-up production database, authentication, monitoring, privacy and an API that does not sleep.

## Decision

The smallest setup that reaches level 2 this week, managed services only:

1. **The current Supabase project becomes production.** It already has the deployed schema and the auth configuration.
2. **A second free Supabase project, in its own free organisation, is development.** It gets the schema only from `migrations/`, applied in order, and never holds real data. It lives in another organisation so that moving production to Pro does not bill it as an extra project. Every new migration runs in development first.
3. **Local `.env` files point to development.** The production connection string leaves `.env` and is passed at run time from a password manager, which `dump_schema.sh` already supports. The frontend `.env` drops `SUPABASE_SERVICE_ROLE_KEY`.
4. **Vercel previews point to development.** Variables are scoped per environment (Production and Preview), previews sit behind Vercel Authentication, and fork protection stays on. Until a development API exists, previews build without data.
5. **The production API moves to Render's smallest paid instance** so it does not sleep. The development API, when added, stays on the free instance.
6. **Production backups are a manual `pg_dump` of the `public` schema plus a data-only dump of `auth.users`** before and after every bulk import and at least weekly, with a timestamped file name so two backups on the same day never overwrite each other, stored in an encrypted disk image outside the repo. The `auth.users` dump keeps account ids, so a restore keeps `students.auth_user_id` pointing at the right account; recreating accounts by hand would give them new ids. A backup with real data is never restored into development.
7. **Uptime monitoring with email alerts** on the API `/health` and the frontend. Application error tracking (Sentry) follows as a separate task.

Prices checked on 2026-12-28 on the providers' official pages are in the inventory, with links.

## Alternatives

**Keep one project and be careful.** Every local test, agent run and preview would keep reaching minors' data. Rejected.

**Supabase branching or a second project in the same Pro organisation.** Both need a paid plan for production first, and a second project in a Pro organisation is billed. More cost than needed this week.

**Upgrade production to Supabase Pro now** (daily backups for 7 days, no pausing). The best next step, deferred only to keep this week's cost at the minimum: the manual backup covers the first import. Revisit once the panel is the school's daily tool.

**A VPS with Coolify for the API.** Cheaper per month only at a scale this app does not have, and it adds patching, firewall, certificates and backups to maintain by hand, plus attack surface, with minors' data. Rejected for now.

**Keep the API on the free instance and ping it to stay awake.** It would use almost all of the workspace's 750 free hours, which `announcement-api` shares, and Render's free tier is not meant for production.

## Consequences

- **Production cost this week is the paid Render instance**; Supabase, Vercel and uptime stay on free plans.
- **Migrations are run twice by hand**, development then production, as [0001](0001-boxing-gym-one-deployment-per-school.md) already accepts per school.
- **Previews show the UI but not data** until a development API exists, and making every preview work needs a development-only CORS rule, which goes through the security-auditor.
- **Backups depend on the owner's routine** until production moves to Supabase Pro.
- **If `render.yaml` is still linked as a Blueprint**, a sync can reset the instance to free; the owner checks before upgrading.
- **Open questions recorded in the inventory, not decided here:** Vercel Hobby is limited to personal or non-commercial use, so the frontend may need Vercel Pro or another host; the GDPR items (records of processing, guardian consent, processor agreements, data regions) are with the school and the owner.
