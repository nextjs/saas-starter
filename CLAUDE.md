# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Product decisions, feature status, and known gaps are maintained in `AGENTS.md` (imported below). Keep it accurate when behavior changes. `todo.md` and `schema.md` are user-maintained planning notes; don't rewrite them unless asked.

@AGENTS.md

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

## Commands

Use pnpm. `pnpm lint` runs ESLint (Next + react-hooks rules; pre-existing issues are warnings; file size, function length, nesting depth and `console.log` are errors, see `eslint.config.mjs`); `pnpm build` is the type check.

```bash
pnpm dev                                   # Next.js dev server (Turbopack)
pnpm build                                 # production build + type checking
pnpm test                                  # Vitest (everything except tests/e2e)
pnpm test -- tests/session.test.mjs        # one test file
pnpm test -- -t "test name"                # one test by name
pnpm db:generate && pnpm db:migrate        # after editing lib/db/schema/
pnpm db:seed                               # seeds test@test.com / admin123
```

- PostgreSQL integration tests (e.g. `tests/account-db.test.mjs`, `tests/account-migration.test.mjs`) run only when `TEST_DATABASE_URL` points at a dedicated database whose user can create/drop schemas. They migrate a uniquely named schema and drop it afterwards.
- Browser tests: install Chromium once (`pnpm exec playwright install chromium`), start Mailpit with `mailpit --listen 127.0.0.1:31180 --smtp 127.0.0.1:31125`, then `TEST_DATABASE_URL=... pnpm test:e2e [--grep "sign up"]`. `tests/e2e/run.mjs` creates a schema, applies all migrations, and starts an isolated Next server on port 3199 (`E2E_PORT` to change). Don't run `playwright` directly; the config requires the runner's `E2E_DATABASE_URL`.
- Never point test commands at production data.

## Architecture

- **Routes:** `app/(login)` holds public auth pages (sign-in, sign-up, complete-sign-up) and `app/(login)/actions.ts`, where all account/team Server Actions live (validation, authorization, activity logging, transactional writes). `app/(dashboard)` holds marketing, pricing, and `/dashboard/*` pages. `app/api/user` and `app/api/team` back SWR; the root layout supplies SWR fallbacks for those keys, so client code should read and invalidate using them.
- **Sessions:** `proxy.ts` (the Next.js middleware) redirects unauthenticated `/dashboard` requests and re-signs the `session` cookie on GET. `lib/auth/session.ts` signs/verifies JWTs; `lib/db/queries.ts` (`getUser`, `getTeamForUser`) resolves the current person-role and team from the cookie. Use these rather than re-implementing session lookup.
- **Effect:** `lib/effect` holds typed errors (`errors.ts`), services (`services.ts`: `Email`, `Db`, `SessionStore`, `StripeClient`), live layers (`layers.ts` for email, `auth-layers.ts` for DB/session; Stripe's layer lives in `lib/payments/stripe.ts`), and `runOrThrow` (`run.ts`). Business logic is written as Effects (`getUserEffect`, `sendEmailEffect`, `handleSubscriptionChangeEffect`) and the existing Promise functions (`getUser`, `sendEmail`, ...) are thin wrappers that provide layers and call `runOrThrow`, so callers and error messages are unchanged. `runOrThrow` unwraps `DbError`/`StripeError` to the original driver/SDK error. Call `redirect()` outside Effects. Test Effects by providing `Layer.succeed(Service, ...)` stubs (see `tests/effect-*.test.mjs`). Server Actions in `app/(login)/actions.ts` run their bodies as Effects (`auth-effects.ts`, `account-effects.ts`, `team-effects.ts`) through the `run` helper in `action-support.ts` (provides `DbLive`); inline callbacks passed to the wrappers must stay `async` (Next rejects non-async Server Actions); multi-statement writes use `Db.transaction`, and `setSession`/`redirect`/`cookies()` stay outside the Effect. `lib/auth/middleware.ts` builds its wrappers from `parseFormEffect`, `requireUserEffect` and `requireTeamEffect` (failing with `ValidationError`, `UnauthenticatedError`, `TeamNotFoundError`); tests that import it mock `getUserEffect`/`getTeamForUserEffect` from `@/lib/db/queries`.
- **Server Action wrappers** (`lib/auth/middleware.ts`): `validatedAction`, `validatedActionWithUser`, and `withTeam`. Zod errors are translated through the `Validation` message namespace; actions return `{ error }` / `{ success }` state for forms.
- **Passwords:** policy in `lib/auth/password-policy.ts` (server-authoritative), hashing in `lib/auth/password.ts` (Argon2id, legacy bcrypt verify), on-device zxcvbn estimate in `lib/auth/password-strength.ts`.
- **Email:** `lib/email/send.ts` uses Resend, or Mailpit SMTP when `EMAIL_TRANSPORT=mailpit` (rejected in production).
- **Billing:** Stripe server actions in `lib/payments`, checkout completion in `app/api/stripe/checkout/route.ts`, webhooks in `app/api/stripe/webhook/route.ts`; team subscription columns are the local billing state.
- **i18n/preferences:** `src/i18n` (cookie-based locale; supported locales and default in `src/i18n/routing.ts`) and `src/font-scale` (validated cookie, exposed as `data-font-scale` on the root layout). Every message key must exist in all of `messages/en.json`, `pt.json`, `es.json` — `tests/localization.test.mjs` checks this.
- **`@/*`** maps to the repository root.

## Database and migrations

- `lib/db/schema/` is canonical, split by domain: `identity.ts` (people/roles/systems/menus/addresses), `vehicles.ts`, `quotes-orders.ts`, `saas.ts` (teams/invitations/activity, relations, `ActivityType`); import everything from `@/lib/db/schema`. Many tables use `tb_*` names and there are SQL views (`vw_*`) created in hand-written migrations.
- Migrations in `lib/db/migrations` are applied in `meta/_journal.json` order. Hand-written SQL migrations must be registered in the journal, separate statements with `--> statement-breakpoint`, and qualify objects as `"public".` — the test harness (`tests/migrate-schema.mjs`) rewrites `"public".` to the isolated test schema. Keep migrations additive.
- Preserve team scoping at the query level for membership/invitation operations; Leader-only operations lock team/membership rows inside a transaction before mutating, and activity entries use the `ActivityType` enum.

## Tests

- Unit tests are ESM `.mjs` files in `tests/` using Vitest with the `@/` alias; they mock database and framework boundaries.
- E2E specs are `tests/e2e/*.spec.mjs`; use `tests/e2e/helpers.mjs` and force the `locale` cookie to `en` when asserting visible text.
