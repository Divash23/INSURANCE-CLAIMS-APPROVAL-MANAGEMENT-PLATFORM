# ClaimFlow: demo walkthrough

A guided path through every requirement, in the order a reviewer would follow it. With fresh seed data it takes about 8 minutes.

Before you start, reseed so that deadlines, SLA timers and the parallel-approval claims are fresh:

```bash
npm run seed            # or: docker compose exec app npm run seed
```

Every account uses the password **`Password@123`**. The sign-in page lists them as one-click buttons, grouped by organization.

| Who | Email |
| --- | --- |
| Organization Admin (Aarohan) | `admin1@aarohan.test` |
| Claims Officer (Aarohan) | `officer1@aarohan.test` |
| Reviewers (Aarohan) | `reviewer1@aarohan.test`, `reviewer2@aarohan.test` |
| Customer (Aarohan) | `customer1@aarohan.test` |
| Organization Admin (another insurer) | `admin1@kestrel.test` |
| Super Admin (platform) | `superadmin@claimflow.test` |

---

## 1. Organization Admin: configure the insurer (3 min)

Sign in as **`admin1@aarohan.test`**.

1. **Dashboard.** Shows totals, pending, approved and rejected claims, requested and approved amounts, average processing time, and claims that are overdue or due within 48 hours. Change the date range, insurance type or status chips and every number reloads from the server.
2. **Products → Motor Secure.** Shows the coverage limit, eligibility rules and required documents, plus the form and workflow linked to the product.
3. **Form builder → Motor Secure claim form** (drag-and-drop, conditional logic):
   - Drag a field type from the left panel onto a section, or reorder fields with the handle.
   - The chips on each field (*Conditional*, *Required when…*) are declarative rules:
     - *Police report filed?* appears only for theft or vandalism.
     - *FIR number* becomes required when a police report was filed.
     - The *Injuries* step appears only for collisions.
   - *Claim amount* step: `total_claim_amount = {repair_estimate} + {towing_cost} + {medical_total}`, where `medical_total = sum({injured_persons.hospital_bill})` comes from a repeatable group.
   - To show cycle prevention, make two calculated fields reference each other. The builder flags the circular dependency and **Publish** is refused.
   - **Preview** renders the JSON schema exactly as customers will see it. **Versions** lists the immutable published versions.
4. **Workflows → Motor Secure approval** (visual builder):
   - The route runs *Initial review* (Claims Officer, SLA 24h, escalates to Org Admin) → *Fraud check* (2 different reviewers, **only for theft**) → *Damage assessment* (Reviewer) → *Senior approval* (Org Admin, **only when the amount is above ₹2,00,000 or a rule flagged it**).
   - Blue edges are conditional; red dashed edges lead to rejection.
   - **Simulator:** enter an amount or answers and click **Run simulation** to see which stages a claim would pass through or skip.
5. **Rules.** These are business rules with no code execution: conditions combined with AND/OR, plus whitelisted actions (priority, notes, request documents, require senior approval). **Run test** evaluates every active rule against a sample claim.
6. **Reports, Users, Audit log, Webhooks.**
   - The audit log records every configuration change and every claim decision, with field-level diffs.
   - Webhooks show HMAC-signed payloads, delivered in simulation.

## 2. Customer: file a claim (2 min)

Sign out, then sign in as **`customer1@aarohan.test`**.

1. **New claim** → choose a Motor policy → **Start claim**. The draft is pinned to the current form version, and the badge shows *Form v2*.
2. Fill in the steps:
   - Pick *What happened? = Collision*. The third-party questions and the *Injuries* step appear.
   - Pick *Theft* instead. The police-report question appears, and *FIR number* appears once you answer *Yes*.
   - The total is calculated live.
   - The draft saves automatically.
3. Upload the required documents (PDF, JPG, PNG or WEBP). The server checks the real file signature, so a renamed `.exe` is rejected.
4. **Submit claim.** The same validation engine runs again on the server, so bypassing the browser still produces field-level errors. Business rules run at this point and can raise the priority or request extra documents.

## 3. Staff: review, parallel approval, decision (2 min)

1. **`officer1@aarohan.test` → My queue.**
   - Open the claim and **Verify** its documents.
   - Then **Forward**, **Request info** (the customer gets a notification and the claim waits for them), or **Reject** (a reason is required).
2. **`reviewer1@aarohan.test`.**
   - Open a theft claim at *Fraud check (parallel)* and **Approve**. The progress shows *Approvals 1 / 2*.
   - Approving the same claim again as reviewer1 is refused, because two *different* reviewers are required.
3. **`reviewer2@aarohan.test`.** Approve the same claim. It moves to the next stage automatically.
4. **`admin1@aarohan.test`.**
   - A claim above ₹2,00,000 reaches *Senior approval*. Approve it with an amount, which is capped at the maximum payable.
   - The customer is notified.
   - **Export PDF** downloads the claim summary.
   - The **Activity** tab shows the full timeline.

## 4. The engineering scenario: versioning (1 min)

As **`admin1@aarohan.test`**:

1. Edit the Motor form: add a **required** field, then **Publish**. The form is now v3.
2. Open an in-flight claim from step 3. It still shows *Form v2* and *Workflow v2*. Its answers, validation and route are unchanged.
3. Start a new claim as the customer. It is pinned to v3 and must fill in the new field.

The same applies to workflows: claims keep the workflow version they were submitted on.

## 5. Isolation and roles (30 s)

- Sign in as **`admin1@kestrel.test`** and open an Aarohan claim URL. The answer is *not found*: other tenants' data is invisible, not merely forbidden.
- **`superadmin@claimflow.test`** manages organizations and sees platform-wide reports, but cannot open tenant claims.
- Every permission is enforced by the API, not only hidden in the UI. The automated tests cover this.

## 6. Automated tests

```bash
npm test     # 52 tests in about 20 s, using an in-memory MongoDB
```

They cover organization isolation, role permissions, conditional logic and cycle detection, backend validation, workflow transitions, versioning, documents, and unauthorized or duplicate approvals.
