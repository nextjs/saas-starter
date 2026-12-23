# Plan: bring the codebase into compliance with `.claude/rules/common/security.md`

## Context
`common/security.md` has an 8-item pre-commit checklist, a secret-management section and a response protocol. `.claude/skills/security-review/SKILL.md` gives the verification steps. This plan lists audit findings and the work to close them. (The Effect migration is finished and committed; this replaces that plan.)

## Audit result (per checklist item)
1. **No hardcoded secrets — PASS.** Only placeholders (`playwright.config.mjs`, local docker URL in `lib/db/setup.ts`). `.env` is gitignored and was never committed (`git log --diff-filter=A -- .env` is empty). Open: the live-looking Neon/Stripe values in the local `.env` were read by a tool earlier; rotation is the user's call.
2. **Inputs validated — MOSTLY PASS.** Zod on all form actions. Gaps: `signUpSchema.inviteId` and `redirect` are unbounded `z.string().optional()`; `checkout` GET reads `session_id` without a format check; webhook casts `stripe-signature` without a null check.
3. **SQL injection — PASS.** Drizzle only; no raw `sql` with user input.
4. **XSS — PASS on code, FAIL on headers.** No `dangerouslySetInnerHTML`. `next.config.ts` sets headers only for `/complete-sign-up`: no CSP, `X-Frame-Options`, `X-Content-Type-Options`, HSTS or `Referrer-Policy` site-wide.
5. **CSRF — PASS with one gap.** Server Actions get Next's Origin check, and the cookie is `httpOnly`, `secure`, `SameSite=Lax`. Gap: `GET /api/stripe/checkout` changes state (writes team billing, sets a session), which the skill forbids.
6. **Authn/authz — PASS.** `getUser`/`getTeamForUser` resolve from the DB; Leader-only paths lock rows. Gaps: `AUTH_SECRET` and `STRIPE_SECRET_KEY`/`STRIPE_WEBHOOK_SECRET` are not validated at startup (`session.ts` signs with an empty key if unset; `!` assertions elsewhere). Violates "validate secrets at startup".
7. **Rate limiting on all endpoints — FAIL.** None exists. Only a per-address one-minute signup cooldown. No limit on sign-in (brute force), sign-up email sends, password change, account delete, or the API routes. Already a known gap in `AGENTS.md`.
8. **Error messages don't leak — PASS.** Actions return translated strings; checkout redirects to `/error`. Server `console.error` logs the raw error object (can include Stripe/DB details; no tokens seen). The webhook returns a fixed message.
9. **Dependencies (skill §10) — FAIL.** `pnpm audit --prod`: 55 advisories (2 critical, 38 high). Relevant direct ones: `next` 15.6.0-canary.59 (high; fix only on 16.x), `drizzle-orm` ^0.43 (high, fixed in 0.45.2), `zod` 3 (high, fixed only in 4.x), `sharp`, `postcss`, `nanoid`. Many are transitive/build-time (`tar`, `shell-quote`). No `dependabot.yml`.
10. **Rule file itself:** `common/security.md:12` demands rate limiting on *all* endpoints, which is unrealistic for this app. Decide wording first.

## Steps
1. Decide wording of the rate-limit rule (user edits `common/security.md`; I do not touch it unless asked).
2. Startup validation: add `lib/env.ts` (or per-layer checks) that throws a clear error for missing `AUTH_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `BASE_URL`. Touch `lib/auth/session.ts:5`, `lib/payments/stripe.ts:15`, `app/api/stripe/webhook/route.ts:5`. Keep test env working (tests set the vars).
3. Security headers: extend `next.config.ts` `headers()` with a site-wide block (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, HSTS in production, a starter CSP in report-only first). Keep the existing `/complete-sign-up` entry. Check next-intl, Tailwind and Stripe redirects still work.
4. Rate limiting: add a small limiter (Postgres-backed table via a hand-written additive migration, since there is no Redis; or Upstash if the user prefers) keyed by IP+email for sign-in, sign-up, password change and account delete, and by IP for `/api/*` and the webhook-adjacent checkout GET. Implement as an Effect service `RateLimiter` in `lib/effect/` with a `RateLimitedError`, used by the action wrappers in `lib/auth/middleware.ts`. Return a translated error (add keys to `messages/en|pt|es.json`).
5. Tighten validation: bound `inviteId` and `redirect`, validate `session_id` with a regex (`^cs_`), reject a missing `stripe-signature` with 400 before `constructEvent`.
6. Checkout GET: keep for the Stripe redirect but make the state change idempotent and verified (already checks `client_reference_id`); document it, and consider moving the write to the webhook only. Needs user decision.
7. Dependencies: add `.github/dependabot.yml`; run `pnpm update` for patched transitive versions (`sharp`, `postcss`, `nanoid`, `tar` via overrides); upgrade `drizzle-orm` to >=0.45.2 and test; flag `next` canary and `zod` 4 as separate migrations.
8. Logging: replace `console.error(..., error)` in checkout and webhook with a helper that logs only `error.message`/type.
9. Add tests: startup-env validation, rate-limit behavior, webhook missing-signature, header presence (e2e `request.get('/')`).
10. Update `AGENTS.md` ("Known pending work") as gaps close.

## Verification
1. `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm test` (with `TEST_DATABASE_URL`), `pnpm build`.
2. `pnpm test:e2e` against the temp Postgres + Mailpit (never the Neon DB).
3. `curl -I` on a built server to confirm headers; sign-in brute-force test hits the limit.
4. `pnpm audit --prod` before/after.

## Open decisions for the user
- Rate-limit store: Postgres table vs Upstash/Redis.
- Reword the "all endpoints" rule, or keep it as a target.
- Rotate the `.env` Neon/Stripe secrets.
- Upgrade `next` (16) and `zod` (4) now or track separately.
