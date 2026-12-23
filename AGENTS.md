# System Architecture, Decisions, and Feature Status

This document describes the current implementation in the repository, the product and architecture decisions that led to it, and known gaps. “Implemented” means the behavior exists in the code; a database table or placeholder page alone does not mean a user-facing feature is complete.

## Architecture at a glance

- **Web application:** Next.js App Router with server-rendered pages, client components where interaction is needed, and Server Actions for most form mutations.
- **Database:** PostgreSQL accessed through Drizzle ORM. `lib/db/schema/` (re-exported from `index.ts`) is the canonical schema; changes should be made through additive migrations.
- **Authentication and authorization:** Signed JWT session cookie, with the current account and team resolved from PostgreSQL. Zod schemas and shared action wrappers validate form submissions and require an authenticated user or team where appropriate.
- **UI and preferences:** Tailwind/shadcn-style components, `next-intl` translations, cookie-selected locale and font scale, and persisted light/dark/system theme.
- **External services:** Resend for production email, Mailpit for local/test SMTP capture, and Stripe for subscriptions and the billing portal.
- **Testing:** Vitest unit tests, optional PostgreSQL integration tests, and Playwright browser tests using an isolated schema and Mailpit.

## Decisions that shape the current system

### Identity and tenants

- The account identity is stored in `tb_people`; an account is active for login through an active role-1 record in `tb_people_roles`. The session identifies that person-role record, rather than a legacy `users` row.
- The application’s SaaS tenant boundary is a **team**. Team membership connects a person-role to a team. Earlier company tables and company-based associations were removed; a company-scoped tenant or permission model is not currently present.
- Role 1 is the account/member role. Role 4 is **Leader**, a system-level role rather than a role attached to an individual team.
- New team creators receive both role 1 and Leader role 4. Invitees receive role 1 only. A Leader may manage team members and invitations for a team they belong to; team scoping and database transactions protect those operations.
- These fixed roles are not a general-purpose role/permission editor.

### Signup and verification

- Signup is an **email-verification-first, password-based** flow. Submitting an email creates a pending signup-verification record, not an account.
- Verification uses a random 256-bit token; only its SHA-256 hash is stored. The link expires after one hour and can only be used once. Reading/opening the link does not create an account; submitting the password form consumes the token.
- A new password is selected after opening the link. Successful completion atomically creates the person, account role, team membership, activity records, and either a new team or membership in the invited team. It then creates a session and redirects to the dashboard.
- A new signup request for the same address is limited to one per minute. A later request replaces the previous pending token. The success response is intentionally generic for an existing account.
- Signup email subject/body use the locale selected at request time (English, Portuguese, or Spanish; Portuguese is the default).
- The chosen email sender is `signin@contact.prollersolution.online`. Production uses Resend; `EMAIL_TRANSPORT=mailpit` routes local/test mail to Mailpit and is rejected in production.

### Passwords and sessions

- New signup and password-change passwords must be 15–128 Unicode code points after NFC normalization. Spaces, Unicode, and password managers are allowed; no upper/lowercase/digit/symbol mixture is required.
- The server checks a local common-password dictionary plus predictable patterns and values derived from the account email. The list is finite and is not a live check against every breach corpus.
- New password hashes use Argon2id. Existing bcrypt hashes remain verifiable for compatibility until changed.
- The browser shows an on-device zxcvbn-ts strength estimate. It is advisory and does not decide server acceptance; no password or password-derived data is sent to the estimator service.
- Sessions are HS256-signed JWTs in HTTP-only, secure, SameSite=Lax cookies, with a one-day expiration that is refreshed on eligible GET requests.

### Billing and interface

- Stripe subscriptions belong to a team. Checkout, the customer portal, and subscription webhooks synchronize local billing fields on the team.
- Locale selection is stored in a cookie, not encoded into the URL. Text scale (`normal`, `large`, `extra-large`) is also cookie-backed. Every interface key is maintained in `messages/en.json`, `messages/pt.json`, and `messages/es.json`.
- The auth/signup header is shared: it contains the logo, language selector, and font-scale selector. Password and confirmation fields use independent eye-icon visibility toggles.

## Features available now

| Area | Current behavior | Status / limits |
|---|---|---|
| Public pages | Marketing home page, pricing page, sign-in, signup, and signup completion pages | Available |
| Sign-in | Email/password authentication against active account-role records; creates a session and logs sign-in | Available; does not require `emailVerifiedAt` |
| Signup verification | Sends a one-hour, single-use verification link; account and team are created only after the user chooses and confirms a password | Available |
| Password UX | Password requirements, confirmation matching, local strength meter, and independent show/hide eye controls on signup and password change | Available; strength estimate is guidance only |
| Password security | Server-side length/Unicode validation and local common-password checks; Argon2id for new hashes and legacy bcrypt verification | Available; no account-based login rate limiter |
| Account settings | Update name/email, change password, delete own account after password confirmation | Available; email changes happen immediately and clear the verification timestamp rather than verifying the new address first |
| Team settings | View current team plan and members; Leaders can invite and remove team members | Available with caveat: invitation rows and signup acceptance exist, but the invitation action does not send an invitation email yet |
| Roles | Role 1 account/member and system-wide role 4 Leader; new creators receive both, invitees receive role 1 | Available as fixed roles; no role-management UI |
| Activity | Records key sign-in, sign-out, signup, account/password changes, team creation, invitations, invitation acceptance, member removal; activity screen shows the current user’s latest 10 entries | Available |
| Billing | Stripe pricing, subscription checkout, customer portal, webhook processing, and team subscription state | Available when Stripe credentials/products/prices and webhook configuration are set |
| Localization | English, Portuguese, Spanish; locale can be changed from the shared auth header and dashboard | Available |
| Accessibility/preferences | Font-size selector and persisted light/dark/system theme | Available |
| Vehicle/quote/order domain | PostgreSQL schema and views exist for people/addresses, makes/models/trims/conditions, vehicles, quotes/photos, orders, and order vehicles | Data-model foundation only; current app does not expose a complete CRUD workflow or corresponding dashboard pages/API |
| Menu administration | Menu table includes system association and display/translation metadata; an Admin → Menus route is present | Placeholder only; no menu-management interface, company-scoped permissions, or menu authorization engine is implemented |

## Known pending work and limitations

### Authentication and account verification

- Require verified email for sign-in and for access through already-issued sessions. The current login and `getUser()` path do not enforce this.
- Replace immediate email changes with a verify-new-address flow that retains the current address until confirmation.
- Add account-based sign-in rate limiting and appropriate signup edge rate limiting/bot protection. The signup per-address cooldown alone cannot prevent bulk email abuse.
- Implement forgot-password/reset flow if self-service recovery is required.
- Consider recovery/session-revocation policy and multi-factor authentication if required by the product; neither is currently implemented.

### Email and invitations

- Send invitation emails with the team/inviter context and a signup URL carrying the invitation ID. The current invitation Server Action writes a pending invitation and activity record but has a TODO instead of sending.
- Add durable email delivery/retry handling (for example, an outbox/worker or suitable scheduled infrastructure). Current delivery is a direct Resend/SMTP request with no automatic retries.
- The signup request limiter is per address. Add appropriate abuse controls before relying on public signup in production.
- The code uses a fixed sender address. Confirm the sender domain and `RESEND_API_KEY` are configured in deployment; do not use production credentials in tests.

### Authorization and domain completion

- Implement the menu-management UI and a real authorization model before treating menu rows as access control. The current Admin → Menus page is just a heading.
- Decide whether teams are the final tenant boundary or whether companies are needed. The current schema/migrations removed company tables; “company permissions” cannot be configured today.
- Build the operational UI and API for the vehicle, quote, order, address, and reference-data schema if those are product requirements.
- Revisit broad role/permission administration only after defining the needed scopes and inheritance rules; current role 1/Leader behavior is deliberately simple and fixed.

### Operations and validation

- Set production environment variables for PostgreSQL, `AUTH_SECRET`, `BASE_URL`, Resend, and Stripe as applicable. Never point test commands at production data.
- Email delivery failures are shown to the user and logged without token contents, but there is no queue or retry.
- Use `pnpm lint` for ESLint (`eslint.config.mjs`; existing `any`/`prefer-const` issues are warnings; `max-lines` 800, `max-lines-per-function` 50, `max-depth` 4 and `no-console` are errors), `pnpm build` for production compilation/type-checking, `pnpm test` for Vitest, and `pnpm test:e2e` with a dedicated test database and Mailpit for browser coverage.
- `todo.md` is separate user-maintained planning material; this architecture summary does not replace or rewrite it.
