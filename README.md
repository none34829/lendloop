# LendLoop

**Borrow what you need. Lend what you don't.**

LendLoop is a tool library for a neighborhood. People list the things sitting in their sheds, neighbors ask to borrow them for a few days, and the paperwork (request emails, approvals, overdue reminders) is handled by n8n workflows that talk to the app over signed HTTP.

Built with Next.js 16 (App Router), Clerk, Convex, n8n and TypeScript.

**Live:** https://lendloop-blue.vercel.app

Try it as one of the demo neighbors. On the sign-in page, enter any address below and the password **`LendLoop-demo-2026`**. If Clerk asks for a verification code, it's **424242**.

| Account                        | Who they are                          |
| ------------------------------ | ------------------------------------- |
| `maya+clerk_test@example.com`  | Trusted lender with a request waiting |
| `priya+clerk_test@example.com` | Borrower with something overdue       |
| `sam+clerk_test@example.com`   | Lends camping gear and a ladder       |
| `avery+clerk_test@example.com` | Admin                                 |

![The board](docs/screenshots/board.png)

---

- [What's here](#whats-here)
- [Running it locally](#running-it-locally)
- [Environment variables](#environment-variables)
- [Architecture](#architecture)
- [Roles and access control](#roles-and-access-control)
- [Automation with n8n](#automation-with-n8n)
- [Security and data minimization](#security-and-data-minimization)
- [Testing](#testing)
- [Project layout](#project-layout)
- [Running this in production](#running-this-in-production)

## What's here

| The brief asked for                                                                                       | Where it lives                                                                                                           |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Public page with the name, a tagline, available tools (name and category only) and a Clerk sign-in button | `app/page.tsx`. The list comes from `tools.listPublic`, whose return validator only allows `_id`, `name` and `category`. |
| List a tool with name, category, condition and description                                                | The "List a tool" dialog (`components/tools/tool-form-dialog.tsx`), backed by `tools.create`                             |
| Request a tool for a date range                                                                           | The calendar on each tool page (`components/tools/request-panel.tsx`), backed by `loans.request`                         |
| Approve or decline requests on your own tools, and mark loans returned                                    | Incoming (`app/(app)/incoming`), backed by `loans.approve`, `loans.decline` and `loans.markReturned`                     |
| All tools with availability, filterable by category                                                       | Board (`app/(app)/tools`)                                                                                                |
| My listings, My requests, Incoming requests                                                               | `/listings`, `/requests`, `/incoming`                                                                                    |
| Admin: remove any listing, view all loans, mark Trusted Lenders                                           | `/admin`, backed by `convex/admin.ts`                                                                                    |
| RBAC enforced in Convex, not just the UI                                                                  | `convex/lib/functions.ts`, plus a lint rule that bans the raw builders                                                   |
| n8n request notifications                                                                                 | `n8n/workflows/loan-event-notifications.json`                                                                            |
| n8n daily overdue reminders with write-back                                                               | `n8n/workflows/overdue-reminders.json`                                                                                   |
| HMAC in both directions, secrets out of code, idempotent write-backs, retries and an error workflow       | [Automation with n8n](#automation-with-n8n)                                                                              |
| Bonus: automation activity on each loan                                                                   | Every loan card shows lines like _Overdue reminder sent to you · 2 days ago_                                             |
| docker compose, README, production notes                                                                  | `docker-compose.yml`, this file                                                                                          |

A few things beyond the brief, because the app felt wrong without them:

- **Overlapping bookings are impossible.** Approving a request declines any other pending request for the same days and tells those borrowers why. The calendar won't let you pick booked days.
- Borrowers can **withdraw** a request, or cancel a booking that hasn't started yet.
- Taking a listing down, by its owner or an admin, **closes its open requests** and tells each borrower why.
- The admin console has an **automation health** view: delivery counts, failed workflow runs with links to the n8n execution, one-click retries, and a warning if the daily sweep hasn't run.

|                                                                                    |                                                                                  |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| ![A tool page with its booking calendar](docs/screenshots/tool-detail.png)         | ![Incoming requests](docs/screenshots/incoming.png)                              |
| ![A borrower with an overdue loan and its reminder](docs/screenshots/requests.png) | ![Automation health in the admin console](docs/screenshots/admin-automation.png) |

## Running it locally

You need Node 22+, pnpm and Docker.

```bash
pnpm install
cp .env.example .env.local
```

**1. Clerk.** Create an application at [dashboard.clerk.com](https://dashboard.clerk.com) and put its publishable and secret keys in `.env.local`. Then add a JWT template named **`convex`**. The quickest way is **Integrations → Convex → Activate**; LendLoop only needs the `aud`, `name`, `given_name`, `email`, `email_verified` and `picture` claims.

**2. Convex.** In a second terminal, start the backend and leave it running:

```bash
pnpm dev:backend
```

No Convex account is needed: choose **Start without an account (run Convex locally)**. If you're logged in, pick a **local** deployment. The first push then stops with "CLERK_JWT_ISSUER_DOMAIN … was not set". That's expected: the next step sets it, and the push carries on by itself.

**3. Secrets and n8n config.** This generates the two HMAC secrets and an n8n login, writes `n8n/.env` and `n8n/.env.bootstrap`, and sets the matching Convex environment variables:

```bash
pnpm setup:local
```

**4. n8n and a mail catcher:**

```bash
docker compose up -d
```

A one-shot `n8n-bootstrap` container loads the credentials, imports the three workflows and publishes them before n8n starts. Then:

- n8n is at http://localhost:5678. The login is printed by `pnpm setup:local`.
- Every email the workflows send lands in Mailpit at http://localhost:8025.

**5. Demo data and the app:**

```bash
pnpm seed   # five Clerk test accounts, twelve tools, a few loans
pnpm dev    # http://localhost:3000
```

**Making yourself an admin.** Roles can't be changed from the app on purpose. Sign in once, then:

```bash
npx convex run admin:setRole '{"email":"you@example.com","role":"admin"}'
```

Running Convex locally means the Convex backend and the n8n container can reach each other directly: n8n uses `host.docker.internal:3211`. If you use a cloud dev deployment instead, set `LENDLOOP_CONVEX_SITE_URL` in `n8n/.env.bootstrap` to your `.convex.site` URL. You'll also need to expose n8n's webhook with a tunnel and set `N8N_LOAN_EVENTS_URL` in Convex.

## Environment variables

**Next.js (`.env.local`, Vercel)**

| Variable                                                                    |                                                                        |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `NEXT_PUBLIC_CONVEX_URL`                                                    | Written by `convex dev`, or by `convex deploy` during the Vercel build |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`                     | Clerk API keys                                                         |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL`, `…_SIGN_UP_URL`, `…_FALLBACK_REDIRECT_URL` | `/sign-in`, `/sign-up`, `/tools`                                       |
| `NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS`                                            | `true` shows the demo-account hint on the sign-in page                 |
| `CONVEX_DEPLOY_KEY`                                                         | Vercel only. Lets the build deploy Convex functions.                   |

**Convex (`npx convex env set`)**

| Variable                  |                                                                                                          |
| ------------------------- | -------------------------------------------------------------------------------------------------------- |
| `CLERK_JWT_ISSUER_DOMAIN` | Your Clerk Frontend API URL                                                                              |
| `APP_URL`                 | Base URL used for links in emails                                                                        |
| `N8N_LOAN_EVENTS_URL`     | The loan-events webhook. Leave it unset and notifications are recorded as _skipped_ rather than failing. |
| `CONVEX_TO_N8N_SECRET`    | Signs loan events sent to n8n (at least 32 characters)                                                   |
| `N8N_TO_CONVEX_SECRET`    | Verifies requests from n8n (at least 32 characters)                                                      |

**n8n (`n8n/.env` and `n8n/.env.bootstrap`, both generated)**

`n8n/.env` is the n8n server's own config: encryption key, owner login and timezone. `n8n/.env.bootstrap` is read only by the one-shot import container. It holds the two HMAC secrets, SMTP settings and three non-secret values that get written into each workflow's Config node: `LENDLOOP_CONVEX_SITE_URL`, `LENDLOOP_FROM_EMAIL` and `LENDLOOP_OPS_EMAIL`. Both files have `.example` templates next to them.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    app[Next.js app]
  end
  app -- session --> clerk[Clerk]
  app -- "queries & mutations (Clerk JWT)" --> convex[("Convex<br/>functions + database")]
  convex -- "loan events (HMAC)" --> events["n8n · Loan event notifications"]
  reminders["n8n · Overdue reminders<br/>daily, 09:00"] -- "fetch overdue / report results (HMAC)" --> convex
  errors["n8n · Error handler"] -- "failure reports (HMAC)" --> convex
  events --> mail[SMTP]
  reminders --> mail
  errors -- "ops alert" --> mail
```

**Convex is the source of truth.** It holds every rule: who can do what, which dates are free, what counts as overdue, and which reminders have already gone out. n8n is the messenger. It never decides who gets an email; it receives a fully resolved event and delivers it. Swapping email for SMS or Slack is a workflow change, with no change to the app.

**Data model** (`convex/schema.ts`):

- `users`: Clerk identity, first name, verified email, role, and trusted-lender stamp
- `tools`: owner, name, category, condition, description, and `listed`/`removed` (soft delete keeps loan history intact)
- `loans`: tool, owner, borrower, inclusive date range, note, and a `pending → approved → returned` status (or `declined` / `cancelled`)
- `notifications`: the outbox of loan events for n8n, with delivery status and attempts. It stores references only, never copies of emails.
- `reminders`: overdue reminders reported by n8n, unique on `reminderKey`
- `workflowFailures`: failed n8n runs reported by the error workflow, unique on execution id
- `heartbeats`: last time the daily sweep checked in

Loan dates are whole calendar days (`YYYY-MM-DD`), so they compare as strings and index cleanly. A loan is overdue when it's approved and its end date is before today, evaluated in UTC. `by_status_end` makes "approved and ended before today" a single index range.

## Roles and access control

Every public Convex function is built from one of five wrappers in `convex/lib/functions.ts`:

| Wrapper                        | Who can call it                                          |
| ------------------------------ | -------------------------------------------------------- |
| `publicQuery`                  | Anyone. Only `tools.listPublic` and `users.me` use it.   |
| `identityMutation`             | Signed in with Clerk; used once, to create your user row |
| `userQuery` / `userMutation`   | Signed-in members. The handler receives `ctx.viewer`.    |
| `adminQuery` / `adminMutation` | Members whose `role` is `admin`                          |

An ESLint rule bans importing the raw `query`/`mutation` builders anywhere else in `convex/`, so a function without an explicit access level doesn't pass lint. On top of the wrapper, each handler checks ownership: only a tool's owner can edit it, approve or decline its requests, or mark its loans returned, and only the borrower can cancel their request. Every rule has a test in `tests/convex/`.

A few deliberate decisions:

- **Roles live in Convex, not in the Clerk token.** `users.sync` copies profile fields from the JWT but never the role, so a forged or misconfigured claim can't grant admin (there's a test for this). Admins are granted out-of-band with an internal mutation that only the Convex CLI or dashboard can run.
- **The UI gate is just a convenience.** Next.js protects the app routes with `auth.protect()` in `app/(app)/layout.tsx`. The real enforcement is in Convex: calling an admin function as a member returns `FORBIDDEN` no matter how the request gets there.
- **Neighbors only see first names.** Signed-in members see a lender's first name and Trusted Lender badge, never their surname, email or photo. Only admins see contact details, because moderating needs them.

## Automation with n8n

Three workflows live in `n8n/workflows/`, exported from n8n and committed as-is.

**Loan event notifications.** Each state change happens in one Convex mutation that also inserts a `notifications` row and schedules a delivery action. That's a transactional outbox: if the mutation rolls back, no event exists, and if it commits, the event will be delivered or visibly fail. The action posts a signed payload to n8n. n8n verifies the signature against the raw body, checks the timestamp is under five minutes old, composes the email and sends it.

```mermaid
sequenceDiagram
  participant U as Neighbor
  participant C as Convex
  participant N as n8n
  participant M as Mail
  U->>C: loans.request / approve / decline / cancel / markReturned
  C->>C: update loan + insert notification + schedule delivery (one transaction)
  C->>N: POST /webhook/lendloop/loan-events (signed)
  N->>N: verify HMAC over raw body, reject stale timestamps
  N->>M: email the one person it's about (3 tries)
  N-->>C: 200, or 5xx after the email retries are exhausted
  C->>C: delivered, or retry with backoff (30s, 2m, 10m, 1h), then failed
```

![The loan event notifications workflow in n8n](docs/screenshots/n8n-loan-events.png)

**Overdue reminders.** This runs every morning at 09:00, or on demand with its _Run now_ trigger.

```mermaid
sequenceDiagram
  participant N as n8n
  participant C as Convex
  participant M as Mail
  N->>C: GET /automation/overdue-loans (signed)
  C-->>N: overdue loans, each with a reminderKey, and records a heartbeat
  loop each loan
    N->>M: reminder to the borrower (3 tries)
    N->>C: POST /automation/reminders {reminderKey, sent|failed} (signed, 5 tries)
  end
  N->>N: if any send failed, Stop and Error, which runs the error workflow
```

![The overdue reminders workflow in n8n](docs/screenshots/n8n-overdue-reminders.png)

**Error handler.** It's set as the error workflow on the other two. It reports each failed run to Convex, where it appears on the admin dashboard with a link to the execution, and emails an ops address. The two branches are independent, so the email still goes out when Convex is the thing that's down.

### How the integration is secured

- **Signing.** Every request in either direction carries `X-LendLoop-Timestamp` and `X-LendLoop-Signature = hex(HMAC-SHA256(secret, timestamp + "." + rawBody))`.
  - Convex verifies with Web Crypto's constant-time `verify`.
  - n8n computes the expected HMAC with its Crypto node and compares in constant time.
  - Both reject timestamps more than five minutes off.
  - Each direction has its own secret, so a message signed for one side can't be replayed at the other.
  - A unit test checks that Convex's signature matches Node's `createHmac`, which is what n8n's Crypto node runs.
- **Secrets stay out of code and out of the workflow JSON.**
  - Convex reads its secrets from environment variables.
  - n8n keeps them in its encrypted credential store: two _Crypto_ credentials and one _SMTP_ credential, referenced from the workflows by id only.
  - The secrets reach n8n through a one-shot bootstrap container. The long-running n8n server never has them in its environment, and `N8N_BLOCK_ENV_ACCESS_IN_NODE` stays on.
  - The same JSON imports into n8n Cloud, which has no environment variables at all.
  - A test fails if any workflow file contains a long token, a `$env` reference, a password field or a hardcoded URL outside its Config node.
- **Payloads are validated.** Convex checks every inbound payload against a schema at the HTTP boundary and caps body size.

### Reliability

- **Idempotent write-backs.**
  - A reminder's key is `overdue:<loanId>:<date>`, so there's one per loan per day. Convex upserts on it.
  - A retried or replayed report never creates a second record.
  - A late `failed` can't overwrite a `sent`.
  - Loans already reminded today aren't returned again, so re-running the workflow doesn't double-email anyone.
  - Workflow failures are keyed by execution id.
- **Retries on both sides.**
  - Convex retries deliveries with jittered exponential backoff, on 404, 408, 429 and 5xx only. A 401 is a configuration problem and fails fast.
  - In n8n, every HTTP and email node has _Retry on fail_.
  - The reminder email node uses an error output, so one bad address doesn't stop the rest of the batch.
- **Failures can't go unnoticed.**
  - Failed deliveries, failed reminders and failed workflow runs all show up in the admin console and on the affected loan.
  - The daily sweep records a heartbeat, and the admin console flags it if it hasn't run for 26 hours. That catches the failure mode no error workflow can report: the job not running at all.

I tested all of this against the real stack:

- a valid event sends an email;
- a tampered or stale one gets a 401;
- stopping Mailpit mid-run produces a `failed` write-back, an escalation and a failure record in Convex;
- restarting Mailpit and re-running retries only the failed reminder.

## Security and data minimization

- **The public page gets the least.** `tools.listPublic` has a return validator that only allows `{ _id, name, category }`. An owner's id can't leak through it even by accident, and tools that are currently out on loan aren't listed.
- **n8n gets only what one email needs.** The recipient's first name and email, the other person's first name, the tool name and the dates. It never sees descriptions, borrower notes, surnames, phone numbers or user ids.
- **No copies of personal data.** Payloads are assembled at send time from references, so the outbox stores no copies of emails.
- **n8n doesn't keep successful runs**, because they contain email addresses. Failed runs are kept for debugging and pruned after 7 days.
- **Only verified emails are stored.** An unverified address in the token is ignored. Members without one see a banner, and their notifications are skipped and logged rather than failing.
- **The Clerk JWT template is minimal**: no phone number, username or metadata.
- **Free text is bounded.** Every text field has length limits on the server, not just in the form. The HTML emails escape all interpolated values.
- **Requests are capped.** A borrower can have at most 10 open requests, which limits how much email one person can cause.
- **Standard security headers** (`nosniff`, frame denial, referrer policy, HSTS) are set in `next.config.ts`.

## Testing

```bash
pnpm test        # 54 tests: Convex functions, HTTP endpoints, signing, workflow hygiene
pnpm exec playwright install chromium   # once
pnpm test:e2e    # 15 Playwright flows, against the full local stack
```

- **`tests/convex`** uses `convex-test` to run the real functions against an in-memory backend: the RBAC matrix, the loan lifecycle and its edge cases, signed endpoints (unsigned, tampered, wrong key, stale), idempotent write-backs, and the outbox's retry and give-up behavior with a mocked n8n.
- **`tests/unit`** checks that the signing matches what n8n computes, and that the exported workflows contain no secrets, retry their network calls and report to the error handler.
- **`tests/e2e`** drives a browser through the whole story. Sam lists a tool, Maya requests it, Sam approves and later marks it returned, and each step's email is checked in Mailpit. It also checks that signed-out visitors never see an owner's name, that members can't use the admin console, and that admins can moderate. `flows.spec.ts` covers every other path by role: a new member's first visit, form validation and editing, search and filters, competing requests (approving one auto-declines the other), declining, cancelling a booking, taking a listing down (blocked while it's out, closes open requests otherwise), admin filters and failure handling, and the mobile tab bar. Run `pnpm test:e2e --project=screenshots` to regenerate the images in `docs/screenshots`.

## Project layout

```
app/                    Next.js routes. (app)/ is the signed-in area.
components/             UI, grouped by feature; ui/ holds the primitives
convex/
  lib/                  access wrappers, signing, validators, dates, errors
  model/                shared domain logic: availability, loans, people, activity
  automation/           outbox delivery, reminders, failure reports, config
  tools.ts, loans.ts, admin.ts, users.ts, http.ts, schema.ts
n8n/
  workflows/            exported workflow JSON (the deliverable)
  bootstrap/            renders config into the workflows and imports them
scripts/                local setup and demo seed
tests/                  convex/, unit/, e2e/
docs/screenshots/       generated by the screenshots project
```

## Running this in production

The live demo runs on Vercel, Convex Cloud and a Clerk development instance, with n8n on n8n Cloud. Every push to `main` builds on Vercel, and that build deploys the Convex functions too (`pnpm build:vercel`). Before real neighbors used it, I'd change the following.

- **Clerk.** Move to a production instance on a real domain, and make phone and username optional at sign-up. Real neighbors shouldn't need four fields. Drop the demo accounts and the sign-in hint (`NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS`).
- **Email.** Use a transactional provider with a verified sending domain (Postmark, SES or Resend) rather than Gmail SMTP. Pass the event `id` as the provider's idempotency key. That closes the one remaining duplicate window: n8n sends the email but the response never reaches Convex.
- **Rate limiting.** Add per-user rate limits on mutations (the Convex rate-limiter component), on top of the open-request cap.
- **Time zones.** Store a timezone per neighborhood and evaluate "today" and the 09:00 sweep in it, instead of UTC everywhere.
- **Retention.** Prune or archive delivered notifications and old reminders on a schedule, and replace the admin console's counts with the Convex aggregate component so they don't scan whole tables.
- **Pagination.** Paginate the board and the admin tables. They cap at 200 rows today, which is fine for one street but not a city.
- **Secret rotation.** Sign with a key id (`v1=`) so secrets can be rotated without downtime. Both sides would accept the old and new key during a rotation window. Keep the secrets in a secret manager rather than `.env` files.
- **n8n.** Self-host it in queue mode with Postgres (or stay on n8n Cloud), put the webhook behind a WAF or IP allowlist that only admits Convex, and alert from the error workflow to an on-call channel, not an inbox.
- **Observability.** Add structured logs and traces around delivery actions, error tracking on the frontend, and an uptime check on the n8n webhook.
- **Abuse.** Let people report listings, add an audit log of admin actions, and log moderation reasons to the history of the listing itself.
- **CSP.** Add a nonce-based Content Security Policy through Clerk's middleware helper.
