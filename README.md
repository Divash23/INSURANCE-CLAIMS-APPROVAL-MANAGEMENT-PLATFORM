# ClaimFlow – Insurance Claims & Approval Management Platform

Multi-tenant platform where insurance companies configure products, claim forms, approval workflows and business rules, and process claims end to end. All data in this project is fake demo data.

Stack: Node.js, Express, TypeScript, MongoDB (Mongoose), Next.js (React), Tailwind CSS, JWT, Docker, Vitest.

## Installation

Requirements: Node.js 20+ and MongoDB 7 (or Docker).

### Local

```bash
git clone https://github.com/Divash23/INSURANCE-CLAIMS-APPROVAL-MANAGEMENT-PLATFORM.git claimflow
cd claimflow
cp .env.example .env
npm install
npm run seed
npm run dev
```

The app (UI and API) runs on http://localhost:3000. Change `PORT` in `.env` if 3000 is busy.

### Docker

```bash
docker compose up -d --build
docker compose exec app npm run seed
```

Open http://localhost:3000. If port 3000 or 27017 is already used on your machine:

```bash
APP_PORT=4100 MONGO_PORT=27018 docker compose up -d --build
```

### Environment variables

All variables are listed in `.env.example`. No real credentials are committed.

| Variable | Description |
| --- | --- |
| `PORT` | Port for the app (default 3000) |
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET` | Secret used to sign login tokens, any long random string (`openssl rand -hex 32`) |
| `JWT_EXPIRES_IN` | Token lifetime (default `8h`) |
| `COOKIE_SECURE` | `true` only when the app is served over HTTPS |
| `UPLOAD_DIR`, `MAX_UPLOAD_MB` | Where uploaded documents are stored and the size limit |
| `SLA_SCAN_INTERVAL_MS` | How often overdue claim stages are checked for escalation |

## Database setup

- **Local:** install MongoDB Community Server and start it. The default `MONGO_URI=mongodb://127.0.0.1:27017/claimflow` works without changes.
- **MongoDB Atlas:** create a free cluster, add a database user, allow your IP, then copy the connection string from *Connect → Drivers* into `MONGO_URI`.
- **Docker:** `docker compose` starts MongoDB for you; nothing to configure.

Collections and indexes are created by Mongoose on first start.

## Seeder

```bash
npm run seed
```

The seeder clears the database and creates 3 organizations, 28 users across all five roles, 7 insurance products, 10 forms, 7 workflows, 14 business rules, policies, and 120 claims in every status with documents, audit logs and notifications. The Motor form and workflow of Aarohan have two published versions, with claims pinned to each.

## Running tests

```bash
npm test
npm run typecheck
```

The tests use an in-memory MongoDB, so no database needs to be running. They cover organization data isolation, role permissions, conditional form logic, backend validation, workflow transitions, version management and unauthorized approval attempts (`tests/` folder).

## Demo login credentials

Password for every account: `Password@123`

| Role | Email |
| --- | --- |
| Super Admin | `superadmin@claimflow.test` |
| Organization Admin | `admin1@aarohan.test` |
| Claims Officer | `officer1@aarohan.test` |
| Reviewer | `reviewer1@aarohan.test` (second reviewer: `reviewer2@aarohan.test`) |
| Customer | `customer1@aarohan.test` |

The other organizations follow the same pattern: `admin1@kestrel.test`, `officer1@meridian.test`, `customer1@kestrel.test` and so on.

New customers can also register with **Create an account** on the sign-in page. Staff accounts are created by an Organization Admin under **Users**. A customer files claims against a policy, which the Organization Admin issues under **Policies**.

## Architecture overview

```
Browser ──▶ Express (one port)
              ├── /api/*  ──▶ authenticate ─▶ permission check ─▶ validation ─▶ controller ─▶ service ─▶ MongoDB
              └── other   ──▶ Next.js (React pages)

shared/  (used by both the API and the React UI)
  conditions.ts       AND/OR condition evaluator
  expression.ts       formula parser for calculated fields
  form-engine.ts      form schema checks, visibility, validation
  workflow-engine.ts  stage routing and rejection rules
  rule-engine.ts      business rules
```

Folder structure:

```
server/
  routes/        all API routes
  middlewares/   auth (JWT), permissions, validation, uploads, errors
  controllers/   request and response handling
  services/      business logic (claims, versioning, dashboard, SLA, audit, notifications)
  models/        Mongoose models
  validations/   request schemas
  seed/          demo data
shared/          form, workflow and rule engines + types
src/app/         pages
src/components/  UI components (form builder, form renderer, workflow builder, dashboard)
tests/           automated tests
```

Main models: `Organization`, `User`, `Product`, `Policy`, `Form` + `FormVersion`, `Workflow` + `WorkflowVersion`, `Rule`, `Claim`, `ClaimDocument`, `AuditLog`, `Notification`, `Webhook`.

### How the main parts work

- **Organization isolation:** every tenant collection has an `organizationId`. The id is always taken from the logged-in user, never from the request body. Asking for another organization's record returns 404.
- **Roles:** permissions are checked on every API route, and the UI only shows what the role can use.
- **Forms:** form definitions are JSON schemas stored in MongoDB. The same engine renders and validates the form in the browser and validates it again on the server, recalculates calculated fields and drops answers to hidden fields.
- **Workflows:** a workflow is a list of stages, each with an assigned role, optional entry condition (for example amount or insurance type), auto-reject rule, number of required approvals and SLA with escalation.
- **Versioning:** admins edit a draft. Publishing creates a new immutable version. A claim stores the form version when the draft is created and the workflow version when it is submitted, so existing claims keep their versions and new claims use the latest.

## Decisions

### What I chose

- **One app for UI and API.** Express serves the REST API and the Next.js (React) pages on the same port, so there is no CORS setup and only one thing to run and deploy.
- **One validation engine for browser and server.** The form, workflow and rule engines in `shared/` run in both places, so they can never disagree. The server result is the one that counts.
- **Rules as data, not code.** Conditions are stored as `{ field, operator, value }` objects, and formulas go through a small parser that only allows numbers, field references, `+ - * /` and a few functions. There is no `eval`, and circular formulas are caught before publishing.
- **Immutable versions.** Publishing creates a new version document that is never updated. A claim stores the id of the form version and workflow version it uses.
- **Strict organization isolation.** The organization id always comes from the signed-in user, never from the request. Another organization's record returns 404 instead of 403, so the API does not reveal that it exists.
- **JWT in an httpOnly cookie,** so JavaScript cannot read the token. The user is reloaded on every request, so a deactivated user is locked out at once.
- **Zod for request validation,** because the same schemas also give TypeScript types.
- **Optimistic locking on claims,** so two reviewers acting at the same time cannot overwrite each other.
- **Customer-only sign-up.** Staff accounts are created by an admin, so nobody can make themselves an officer or reviewer.
- **No Redux or React Query.** Each page loads its data from the API through a small fetch helper, and the only shared state is the signed-in user (React context). A global store would add code without solving a real problem here.

### What I skipped and why

- **Sending webhooks and emails.** Third-party integrations could be simulated, so webhook payloads are signed and stored but not sent, and there is no email sending or password reset.
- **Cloud file storage.** No paid cloud services were needed, so files are kept on local disk behind a download route that checks permissions.
- **Real-time updates.** Notifications are fetched every 30 seconds instead of over WebSockets. This is simpler and enough for this volume.
- **Buying a policy online.** The task is about claims, so an Organization Admin issues policies to customers instead of building a sales and payment flow.
