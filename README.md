# ClaimFlow — Insurance Claims & Approval Management Platform

A multi-tenant platform where insurance companies configure products, build claim forms with a drag-and-drop builder, design approval workflows and business rules, and process claims end to end — **without changing application code**.

**Stack:** Node.js · Express 5 · TypeScript · MongoDB (Mongoose) · Next.js 15 (React 19) · Tailwind CSS 4 · Zod · Vitest

> All organizations, people, policies and claims are **fake demo data**.

---

## Quick start

### Option A — Docker (recommended)

```bash
git clone https://github.com/Divash23/INSURANCE-CLAIMS-APPROVAL-MANAGEMENT-PLATFORM.git claimflow
cd claimflow
docker compose up -d --build          # MongoDB + app on http://localhost:3000
docker compose exec app npm run seed  # demo data
```

Ports 3000 or 27017 already in use? Run `APP_PORT=4100 MONGO_PORT=27018 docker compose up -d --build` and open http://localhost:4100.

### Option B — Local Node (needs Node 20+ and a MongoDB on localhost:27017)

```bash
git clone https://github.com/Divash23/INSURANCE-CLAIMS-APPROVAL-MANAGEMENT-PLATFORM.git claimflow
cd claimflow
cp .env.example .env
npm install
npm run seed
npm run dev                           # http://localhost:3000 (change PORT in .env if busy)
```

### Tests

```bash
npm test          # 52 tests, spins up an in-memory MongoDB automatically
npm run typecheck
```

---

## Test logins

Password for **every** account: `Password@123`. The sign-in page also lists them as one-click buttons.

A step-by-step demo path through every requirement (about 8 minutes) is in [docs/DEMO-WALKTHROUGH.md](docs/DEMO-WALKTHROUGH.md).

| Role | Aarohan General Insurance | Meridian Cover Ltd | Kestrel Mutual |
|---|---|---|---|
| Super Admin (platform) | `superadmin@claimflow.test` | | |
| Organization Admin | `admin1@aarohan.test` | `admin1@meridian.test` | `admin1@kestrel.test` |
| Claims Officer | `officer1@aarohan.test`, `officer2@…` | `officer1@meridian.test` | `officer1@kestrel.test` |
| Reviewer | `reviewer1@aarohan.test`, `reviewer2@…` | `reviewer1@meridian.test` | `reviewer1@kestrel.test` |
| Customer | `customer1@aarohan.test` … `customer4@…` | `customer1@meridian.test` … | `customer1@kestrel.test` … |

**Suggested demo path:** `customer1@aarohan.test` files a claim → `officer1@aarohan.test` forwards it from **My queue** → `reviewer1@aarohan.test` verifies documents and approves → `admin1@aarohan.test` edits the Motor form/workflow, publishes v3 and sees old claims stay on their version.

Seed contents: 3 organizations, 28 users (all 5 roles), 7 products, 10 forms (incl. reusable templates), 7 workflows, 14 business rules, 28 policies, 120 claims in every status, ~245 documents, audit trail and notifications. Aarohan's Motor form **and** workflow have **v1 and v2** with claims pinned to each.

---

## Feature status

| Requirement | Status | Where |
|---|---|---|
| Auth + 5 roles, API-level permissions | ✅ | `server/utils/permissions.ts`, `server/middlewares/auth.middleware.ts` |
| Complete data isolation between organizations | ✅ | `tenantId()` + scoped queries in every service; 404 on cross-tenant ids |
| Dashboard (totals, amounts, avg processing time, approaching deadlines, filters) | ✅ | `server/services/insight.service.ts`, `src/app/(app)/dashboard` |
| Insurance products (eligibility rules, coverage, required docs, linked form/workflow) | ✅ | `server/controllers/product.controller.ts`, `src/app/(app)/products` |
| Drag-and-drop form builder (text, number, date, dropdown, checkbox, radio, file, repeatable groups) | ✅ | `src/components/form-builder` |
| Conditional logic: visibility, conditional required, validation, section branching, calculated fields, circular-dependency prevention | ✅ | `shared/form-engine.ts`, `shared/expression.ts` |
| Form rendering from JSON, validation on frontend **and** backend (same engine) | ✅ | `src/components/form-renderer.tsx`, `shared/form-engine.ts` |
| Workflow builder: multi-stage, roles, approval conditions, rejection rules, escalation, conditional routing | ✅ | `shared/workflow-engine.ts`, `src/app/(app)/workflows` |
| Claim management (draft, documents, submit, status, request info, forward) | ✅ | `server/services/claim/*` |
| Rule engine (no code execution) | ✅ | `shared/rule-engine.ts`, `shared/conditions.ts` |
| Version management for forms + workflows, claims pinned to versions | ✅ | `server/services/versioning.service.ts` |
| Documents: validation, authorized access, reviewer comments, verification status | ✅ | `server/controllers/document.controller.ts` |
| Audit logs (actions, field changes, decisions, transitions) + notifications | ✅ | `server/services/audit.service.ts`, `notification.service.ts` |
| Search & reporting (server-side pagination/sort/search/filter, 4 report types) | ✅ | `server/controllers/claim.controller.ts`, `insight.service.ts` |
| Seeder (≥3 orgs, 20 users, 5 products, 5 forms, 5 workflows, 100 claims) | ✅ | `server/seed` |
| Automated tests (all 7 required areas) | ✅ | `tests/` |
| **Bonus:** visual workflow editor | ✅ | React Flow canvas in the workflow builder |
| **Bonus:** parallel approval stages | ✅ | `requiredApprovals > 1` (distinct approvers) |
| **Bonus:** configurable SLA + automatic escalation | ✅ | per-stage `slaHours` / `escalateToRole`, `server/services/sla.service.ts` |
| **Bonus:** webhooks | ✅ simulated | HMAC-signed payloads recorded per delivery |
| **Bonus:** reusable form templates | ✅ | `isTemplate` forms, "create from template" |
| **Bonus:** PDF claim export | ✅ | `GET /api/claims/:id/export.pdf` |
| **Bonus:** CI/CD | ✅ CI | `.github/workflows/ci.yml` (typecheck, tests, build, docker build) |
| Responsive UI, light + dark theme, accessible charts, custom date picker and dropdowns, skeleton loading | ✅ | design tokens in `src/app/globals.css`, shared kit in `src/components/ui`, app shell in `src/components/app-shell.tsx` |

---

## Architecture

```
                         ┌──────────────────────────── one Node process / one port ───────────────────────────┐
 Browser ──HTTP──▶  Express 5  ── /api/* ──▶ authenticate → requirePermission → validate(zod) → controller → service ──▶ MongoDB
                         │                                                                       │
                         └── everything else ──▶ Next.js request handler (React UI)               └─▶ audit log · notifications · webhooks
                                                       │
                                     shared/  ◀────────┴──────── imported by BOTH the UI and the API
                                     ├─ conditions.ts      declarative AND/OR condition evaluator
                                     ├─ expression.ts      safe formula parser (calculated fields)
                                     ├─ form-engine.ts     schema analysis, visibility, validation
                                     ├─ workflow-engine.ts stage routing, auto-reject, previews
                                     └─ rule-engine.ts     business rules → flags / docs / priority
```

**Why this shape**

- **One engine, two runtimes.** The form renderer in the browser and the API call the *same* `validateSubmission()`. The browser gives instant feedback; the server's result is authoritative (it recomputes calculated fields, strips hidden answers and unknown keys). There is no way for the two to drift.
- **Configuration is data.** Forms, workflows, eligibility and rules are JSON documents. Conditions are `{ field, operator, value }` trees and formulas go through a whitelisted recursive-descent parser — **no `eval`, `new Function` or sandboxed JS** anywhere.
- **Pure engines, thin services.** `shared/*` has no I/O and is unit-tested directly. Services (`server/services/claim/*`) load data, call an engine, persist, then audit + notify.

### Request pipeline & tenant isolation

Every route is `authenticate → requirePermission(<perm>) → validate(zod) → controller` (`server/routes/index.ts`).

- `authenticate` verifies the JWT (httpOnly cookie or Bearer) and **reloads the user** each request, so deactivation/role changes apply immediately.
- The organization id **always** comes from the authenticated user (`tenantId(req)`), never from the request. Zod strips unknown keys, so a client-sent `organizationId` is ignored.
- Record-level checks live in services: `loadClaimForUser()` scopes by organization and, for customers, by ownership. Cross-tenant ids return **404**, so the API never confirms another tenant's record exists.
- Super admins manage the platform (organizations, users, cross-org dashboards/reports/audit) but are deliberately blocked from tenant claim data.

### Versioning (the engineering scenario)

```
Form (draft, editable) ──publish──▶ FormVersion v1 (immutable) ◀── claim A (pinned)
                       ──publish──▶ FormVersion v2 (immutable) ◀── claim B (pinned)
Workflow (draft)       ──publish──▶ WorkflowVersion v1 / v2 …  ◀── same pattern
```

- Admins only ever edit the **draft**; publishing copies it into a new immutable version document (`analyzeFormSchema` / `analyzeWorkflow` must pass first).
- A claim stores `formVersionId` when the draft is created and `workflowVersionId` when it is submitted. Rendering, validation, routing and PDF export always load **those** ids.
- Result: while claims are mid-flight, an admin can change a form and a workflow and publish; existing claims continue on their original versions, new claims get the latest. Covered end-to-end by `tests/versioning-documents.test.ts`. The version history UI shows how many claims are pinned to each version.

### Claim lifecycle

```
draft ──submit──▶ [eligibility + rules + pin workflow] ──▶ stage 1 ──▶ … ──▶ approved
  │                      │                                   │  ▲
  │                      └─ auto-reject rule ─▶ rejected      │  └─ customer responds
  └─ withdraw                                                 ├─ request info ─▶ info_requested
                                                              ├─ reject ───────▶ rejected
                                                              └─ SLA breached ─▶ escalated to another role
```

- **Conditional routing:** after a stage completes, the next stage is the first later stage whose `entryCondition` matches (`amount`, `insuranceType`, `data.<answer>`, `flags.<rule flag>`). Skipped stages are recorded in history with the reason.
- **Rejection rules:** `autoRejectWhen` on a stage rejects on entry (e.g. "flight delay < 6h not covered").
- **Parallel approval:** `requiredApprovals: N` needs N *distinct* users of the role; the same user approving twice gets 409.
- **Escalation:** each stage has `slaHours` and an optional `escalateToRole`. A background monitor (and `POST /api/sla/run`) reassigns overdue stages once, raises priority to urgent and notifies.
- **Concurrency:** claims use Mongoose optimistic concurrency; two reviewers acting simultaneously → the second gets 409 instead of a lost update.

### Rule engine

Rules = `condition` + whitelisted `actions` (`require_senior_approval`, `request_documents`, `set_flag`, `set_priority`, `add_note`), run in `order` at submission. Flags set by earlier rules are visible to later rules. Example seeded rules: theft → FIR copy + senior approval; injuries → medical report; baggage loss without PIR → request PIR. Rule-requested documents that are missing put the claim straight into `info_requested`.

### Data model (MongoDB)

`Organization`, `User`, `Product`, `Policy`, `Form` + `FormVersion`, `Workflow` + `WorkflowVersion`, `Rule`, `Claim`, `ClaimDocument`, `AuditLog`, `Notification`, `Webhook` + `WebhookDelivery`, `Counter` (atomic claim numbers). Every tenant collection has `organizationId` and compound indexes starting with it.

Claims denormalize a small product snapshot (`name/code/type`) and `customerName` so list views, search and dashboards are single-collection queries.

### Project structure

```
server/
  app.ts, index.ts         Express app (testable) and the bootstrap that mounts Next.js
  routes/                  one router, every route: auth → permission → validate → controller
  controllers/             request/response only
  services/                business logic (claim/*, versioning, insight, sla, audit, notification, pdf)
  models/                  Mongoose schemas
  validations/             zod schemas per feature
  seed/                    demo data, forms/workflows defined as JSON
shared/                    engines + types used by UI and API
src/app/                   Next.js pages ((app) group = authenticated shell)
src/components/            UI kit, form builder/renderer, workflow editor, claim/dashboard widgets
tests/                     vitest + supertest on in-memory MongoDB
```

### Main API endpoints

| Area | Endpoints |
|---|---|
| Auth | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` |
| Platform | `GET/POST/PATCH /api/organizations`, `GET/POST/PATCH /api/users` |
| Products & policies | `GET/POST/PATCH /api/products`, `GET /api/policies` |
| Forms | `GET/POST/PATCH /api/forms`, `POST /api/forms/:id/publish`, `GET /api/forms/:id/versions`, `POST /api/forms/:id/preview` |
| Workflows | `GET/POST/PATCH /api/workflows`, `POST /:id/publish`, `GET /:id/versions`, `POST /:id/simulate` |
| Rules | `GET/POST/PATCH/DELETE /api/rules`, `POST /api/rules/test` |
| Claims | `GET/POST /api/claims`, `GET/PATCH /api/claims/:id`, `POST /:id/submit`, `POST /:id/actions`, `POST /:id/withdraw`, `GET /:id/timeline`, `GET /:id/export.pdf` |
| Documents | `POST/GET /api/claims/:id/documents`, `GET /api/documents/:id/download`, `PATCH /:id/verify`, `POST /:id/comments` |
| Insights | `GET /api/dashboard`, `GET /api/reports`, `GET /api/audit-logs`, `POST /api/sla/run` |
| Other | `GET/POST /api/notifications…`, `GET/POST/DELETE /api/webhooks` |

All responses use `{ success, data, message?, pagination? }` / `{ success: false, message, errors? }`.

---

## Testing

`npm test` runs 52 tests (vitest + supertest) against an in-memory MongoDB (`TEST_MONGO_URI` can point at a real one).

| Required area | File |
|---|---|
| Organization isolation | `tests/isolation-permissions.test.ts` |
| Role permissions | `tests/isolation-permissions.test.ts` |
| Conditional form logic | `tests/form-engine.test.ts` |
| Backend validation | `tests/form-engine.test.ts`, `tests/claim-workflow.test.ts` |
| Workflow transitions | `tests/claim-workflow.test.ts`, `tests/workflow-rule-engine.test.ts` |
| Version management | `tests/versioning-documents.test.ts` |
| Unauthorized approval attempts | `tests/claim-workflow.test.ts` |

Also covered: rule engine, SLA escalation, formula safety, cycle detection, document type/signature checks, authorized downloads, verification gates.

---

## Decisions

**What I chose and why**

- **Express serves Next.js (custom server) — one app, one port.** The brief requires an Express + TypeScript backend; running Next.js behind it removes CORS, a second deployment and duplicated config. The Express app is built by `createApiApp()` so tests hit it without booting Next.
- **Shared engines in `shared/`.** Validation logic in one place, used by both the browser and the server, is the single most important decision for "validate on both frontend and backend" without drift.
- **Declarative conditions + a tiny formula parser instead of a JS sandbox.** The brief forbids unrestricted code execution; a whitelisted grammar is safer and easier to explain than `vm`/`eval`-based sandboxes and also lets us statically analyse dependencies to detect cycles.
- **Immutable version documents.** Pinning ids is simpler and more robust than copying the definition into every claim, and lets the UI show "N claims on v1".
- **Form version pinned at draft creation, workflow version at submission.** A customer finishes the exact form they started; routing uses whatever process was live when the claim entered it.
- **Zod over Joi.** Same role as Joi in my usual stack, but its types flow into controllers and the same schemas validate admin-authored JSON definitions.
- **MongoDB documents for definitions.** Forms/workflows/rules are naturally nested JSON; claims embed their current stage and history for single-read detail pages.
- **404 for cross-tenant access** (not 403) to avoid leaking existence.
- **Polling notifications (30 s)** instead of WebSockets: simpler and good enough for the scale; sockets are the next step.

**What I skipped / simplified, and why**

- **Webhooks are simulated** — payloads are built and HMAC-signed and stored as deliveries, but no outbound HTTP (brief allows simulated integrations; avoids SSRF concerns in a demo).
- **File storage is local disk** behind an authorized download endpoint (S3/Cloudinary would be a drop-in replacement in the upload middleware). Files are renamed randomly and checked by extension, MIME and magic bytes; no antivirus scanning.
- **No refresh tokens / password reset / email delivery** — an 8-hour httpOnly JWT keeps scope focused on claims logic.
- **Super admin cannot open tenant claims** — a deliberate privacy boundary; they see cross-org dashboards, reports and audit.
- **Amounts across organizations are summed without currency conversion** in super-admin reports (all seed orgs use INR).
- **The server runs TypeScript via `tsx`** in production instead of a separate compile step; it keeps one source of truth with the Next build. A compiled build would be the next optimisation.
- **CD is not wired to a host** (no paid infrastructure). CI runs typecheck, tests, Next build and the Docker build.

---

## What's next (if this went to production)

- Real webhook delivery with retries + dead-letter queue, real object storage and virus scanning
- WebSocket notifications, email/SMS channels
- Field-level permissions (e.g. hide medical details from officers), maker-checker on publishing
- Diff view between two form/workflow versions; migrating drafts to a newer form version
- Load tests for dashboard aggregations; move reports to pre-aggregated collections at scale
