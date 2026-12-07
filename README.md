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

## Technical decisions

- **One app for UI and API.** Express serves the API and the Next.js pages on the same port, so there is no CORS setup and only one thing to run and deploy.
- **Shared validation engine.** The browser and the server use the same code to validate a form, so the two can never disagree. The server result is the one that counts.
- **No code execution in rules.** Conditions are stored as `{ field, operator, value }` objects and formulas go through a small parser that only allows numbers, field references, `+ - * /` and a few functions. There is no `eval`. Because references are known, circular dependencies between calculated fields can be detected before publishing.
- **Immutable versions.** Published form and workflow versions are separate documents that are never updated. Claims point to the version id instead of copying the definition.
- **404 for other organizations' data** instead of 403, so the API does not reveal that a record exists.
- **Sign-up is for customers only.** Anyone can register as a customer of an active insurer, but the role is never taken from the request, so nobody can make themselves an officer or reviewer.
- **JWT in an httpOnly cookie,** so the token is not readable from JavaScript. The user is reloaded on each request, so a deactivated user is locked out immediately.
- **Zod for request validation,** because the same schemas give TypeScript types.
- **Optimistic concurrency on claims,** so two reviewers acting at the same time cannot overwrite each other.
- **Parallel approvals** need a set number of different users with the stage's role.
- **SLA escalation** runs as a background job that moves overdue stages to the configured role and raises priority.
- **Simplifications:**
  - Webhooks are simulated: payloads are signed and stored, but not sent.
  - Files are stored on local disk behind an authorized download route.
  - Notifications are polled every 30 seconds.
  - There is no password reset or email sending.
