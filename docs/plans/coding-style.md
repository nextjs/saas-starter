# Apply coding-style rules across the codebase

**Status:** Done (2026-12-23). Branch `ref/coding-style`, steps 1–9 complete.

## Context

`.claude/rules/common/coding-style.md` sets: files under 800 lines (soft), functions under 50 lines, nesting under 5 levels, no magic numbers, no mutation, no debug logging, explicit error handling. A read-only survey of the 72 source files shows the code is mostly compliant. Gaps are listed below. Scope chosen: core fixes, long functions, and lint enforcement. Branch: `ref/coding-style`.

## Survey findings

| Rule | Finding |
|---|---|
| File < 800 lines | Only `lib/db/schema.ts` (1215 lines, 64 exports). `app/(login)/actions.ts` is 711 and near the ceiling. |
| Function < 50 lines | `actions.ts`: `signUp` (~100), `createAccountFromVerification` (~94), `completeSignUp` (~50), `signIn` (~70), `deleteAccount` (~58). `team/page.tsx`: `TeamMembers` (~90), `InviteTeamMember` (~65). `lib/payments/stripe.ts`: `portalSessionEffect` (~70). `lib/db/setup.ts`: `checkStripeCLI` (~55), `setupLocalPostgres` (~52). `components/dashboard-welcome-carousel.tsx`: one 245-line component. |
| Magic numbers | One-day expiry `24 * 60 * 60 * 1000` duplicated in `lib/auth/session.ts:46` and `proxy.ts:21`. One-hour token expiry in `actions.ts:205`. `.limit(10)` in `lib/db/queries.ts:153`. |
| No debug logging | `console.log` in `app/api/stripe/webhook/route.ts:30`. Others are CLI scripts (`lib/db/seed.ts`, `lib/db/setup.ts`), which are legitimate. |
| Types | `[key: string]: any` in `lib/auth/middleware.ts:14`. |
| Mutation / `let` | No real mutation patterns. A few `let` in `actions.ts`, `webhook/route.ts`, `stripe.ts`, `proxy.ts`; `prefer-const` is only a warning. |
| Tooling | `eslint.config.mjs` has no `max-lines`, `max-lines-per-function`, `max-depth`, or `no-console`. No formatter config. |

## Steps (behavior-preserving; each step ends green)

1. **Baseline** — run `pnpm test`, `pnpm lint`, `pnpm build`; record results. Every later step must match.
2. **Named constants** — add `lib/auth/session-duration.ts` (or extend `session.ts`) exporting the one-day session lifetime; reuse in `session.ts` and `proxy.ts`. Add a signup-token TTL constant near `hashSignupToken` in `actions.ts`, and a named activity-page limit in `queries.ts`.
3. **Small fixes** — replace the `any` index signature in `lib/auth/middleware.ts` with `unknown`/a typed shape; drop or gate the webhook `console.log`; resolve `prefer-const` warnings (`pnpm lint`).
4. **Split `lib/db/schema.ts`** — move into `lib/db/schema/` by domain (SaaS: people/roles/teams/invitations/activity; vehicle/quote/order; views/relations) with an `index.ts` re-exporting everything so `@/lib/db/schema` imports and `drizzle.config` keep working. Verify `pnpm db:generate` reports no diff.
5. **Split `app/(login)/actions.ts`** — keep Server Actions exported from `actions.ts` (public API unchanged); extract helpers (`logActivity`, `hashSignupToken`, `createAccountFromVerification`, `hasLeaderRole`, signup/verification helpers) into `app/(login)/` sibling modules, and break `signUp`, `signIn`, `completeSignUp`, `deleteAccount` into focused Effect steps (<50 lines). Reuse the existing `run`, `validatedAction*`, and `Db.transaction` patterns from `lib/auth/middleware.ts` and `lib/effect`. `redirect()`/`setSession`/`cookies()` stay outside Effects.
6. **Split long components/functions** — `team/page.tsx` (extract member row and invite form), `dashboard-welcome-carousel.tsx` (extract slide content), `stripe.ts` portal effect (extract product/price lookup), `setup.ts` (extract CLI-check subroutines).
7. **Enforce in ESLint** — in `eslint.config.mjs` add `max-lines` (800, skipping blanks/comments), `max-lines-per-function` (50), `max-depth` (4), `no-console` (warn; override off for `lib/db/seed.ts` and `lib/db/setup.ts`), and apply them as `warn` first so existing leftovers do not block. Tighten to `error` once the count is zero.
8. **Docs** — update `AGENTS.md` only if architecture notes change (e.g. schema folder); do not touch `todo.md` or `schema.md`.
9. **Review** — self-review `git diff main...HEAD` against the checklist in `.claude/rules/common/code-review.md`. No agents are used (user instruction).

Commit per step using `refactor:` / `chore:` messages.

## Verification

- `pnpm test` unchanged from baseline (existing `tests/account-actions.test.mjs`, `auth-middleware.test.mjs`, `session.test.mjs` cover the touched code).
- `pnpm build` passes (type check).
- `pnpm lint` shows no new warnings and no `max-lines`/`max-lines-per-function` warnings, except justified exceptions.
- `pnpm db:generate` produces no new migration.
- With `TEST_DATABASE_URL` set: DB integration tests and `pnpm test:e2e` (sign up, sign in, team invite flows) pass.
- Check no import of `@/lib/db/schema` or actions broke (`git grep "db/schema"`).

## Risks

- Schema split: circular imports between table files; keep relations/views in a file that imports tables.
- Splitting `actions.ts`: files marked `'use server'` may only export async functions, so helper modules must not carry that directive or export non-async values from it.

## Not covered

- No visual check of the UI changes in a browser. They were verified by `tsc`, `pnpm build`, unit tests and the 16 e2e tests, which passed against a local PostgreSQL.
- `pgView` builders in `lib/db/schema/quotes-orders.ts` stay over 50 lines (52 and 53). They are declarative SQL views, so `max-lines-per-function` is off for that file.
- 9 pre-existing lint warnings remain: `no-explicit-any` in `lib/auth/middleware.ts` and 5 unused `error` catch variables in `lib/db/setup.ts`.
- Immutability was not audited beyond the `prefer-const` fixes.
- `tests/**` is exempt from the size rules.
