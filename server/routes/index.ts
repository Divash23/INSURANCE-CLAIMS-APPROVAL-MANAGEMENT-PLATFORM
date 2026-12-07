import { Router } from "express";
import rateLimit from "express-rate-limit";
import * as auditCtrl from "../controllers/audit.controller";
import * as auth from "../controllers/auth.controller";
import * as claims from "../controllers/claim.controller";
import * as docs from "../controllers/document.controller";
import * as forms from "../controllers/form.controller";
import * as insight from "../controllers/insight.controller";
import * as notifications from "../controllers/notification.controller";
import * as orgs from "../controllers/organization.controller";
import * as policies from "../controllers/policy.controller";
import * as products from "../controllers/product.controller";
import * as rules from "../controllers/rule.controller";
import * as users from "../controllers/user.controller";
import * as webhooks from "../controllers/webhook.controller";
import * as workflows from "../controllers/workflow.controller";
import { env } from "../config/env";
import { authenticate, requirePermission as can } from "../middlewares/auth.middleware";
import { documentUpload } from "../middlewares/upload.middleware";
import { validate } from "../middlewares/validate.middleware";
import { loginBody, registerBody } from "../validations/auth.validation";
import * as cv from "../validations/claim.validation";
import { idParams } from "../validations/common.validation";
import * as dv from "../validations/document.validation";
import * as fv from "../validations/form.validation";
import * as iv from "../validations/insight.validation";
import * as ov from "../validations/organization.validation";
import { issuePolicyBody, pageQuerySchema } from "../validations/policy.validation";
import * as pv from "../validations/product.validation";
import * as rv from "../validations/rule.validation";
import * as uv from "../validations/user.validation";
import * as wv from "../validations/workflow.validation";

/**
 * Every route follows: authenticate → permission → validate → controller.
 * Record-level checks (tenant, ownership, workflow stage) happen in the services.
 */
export const apiRouter = Router();

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: env.isTest ? 1000 : 30, standardHeaders: true, legacyHeaders: false });

apiRouter.get("/health", (_req, res) => {
  res.json({ success: true, data: { status: "ok", time: new Date().toISOString() } });
});

// ---- Auth ----
apiRouter.post("/auth/login", loginLimiter, validate({ body: loginBody }), auth.login);
apiRouter.get("/auth/organizations", auth.registrationOrganizations);
apiRouter.post("/auth/register", loginLimiter, validate({ body: registerBody }), auth.register);
apiRouter.post("/auth/logout", auth.logout);
apiRouter.get("/auth/me", authenticate, auth.me);

// Everything below requires a signed-in user
apiRouter.use(authenticate);

// ---- Platform (super admin) ----
apiRouter.get("/organizations", can("organizations:manage"), orgs.listOrganizations);
apiRouter.post("/organizations", can("organizations:manage"), validate({ body: ov.createOrganizationBody }), orgs.createOrganization);
apiRouter.patch("/organizations/:id", can("organizations:manage"), validate({ params: idParams, body: ov.updateOrganizationBody }), orgs.updateOrganization);

// ---- Users ----
apiRouter.get("/users", can("users:read"), validate({ query: uv.listUsersQuery }), users.listUsers);
apiRouter.post("/users", can("users:manage"), validate({ body: uv.createUserBody }), users.createUser);
apiRouter.patch("/users/:id", can("users:manage"), validate({ params: idParams, body: uv.updateUserBody }), users.updateUser);

// ---- Insurance products ----
apiRouter.get("/products", can("products:read"), validate({ query: pv.listProductsQuery }), products.listProducts);
apiRouter.get("/products/options", can("products:manage"), products.productOptions);
apiRouter.get("/products/:id", can("products:read"), validate({ params: idParams }), products.getProduct);
apiRouter.post("/products", can("products:manage"), validate({ body: pv.createProductBody }), products.createProduct);
apiRouter.patch("/products/:id", can("products:manage"), validate({ params: idParams, body: pv.updateProductBody }), products.updateProduct);

apiRouter.get("/policies", can("policies:read"), validate({ query: pageQuerySchema }), policies.listPolicies);
apiRouter.post("/policies", can("policies:manage"), validate({ body: issuePolicyBody }), policies.issuePolicy);

// ---- Dynamic forms (draft + immutable versions) ----
apiRouter.get("/forms", can("forms:read"), validate({ query: fv.listFormsQuery }), forms.listForms);
apiRouter.post("/forms", can("forms:manage"), validate({ body: fv.createFormBody }), forms.createForm);
apiRouter.get("/forms/:id", can("forms:read"), validate({ params: idParams }), forms.getForm);
apiRouter.patch("/forms/:id", can("forms:manage"), validate({ params: idParams, body: fv.updateFormBody }), forms.updateForm);
apiRouter.post("/forms/:id/publish", can("forms:manage"), validate({ params: idParams, body: fv.publishBody }), forms.publish);
apiRouter.post("/forms/:id/preview", can("forms:read"), validate({ params: idParams, body: fv.previewSubmissionBody }), forms.previewSubmission);
apiRouter.get("/forms/:id/versions", can("forms:read"), validate({ params: idParams }), forms.listVersions);
apiRouter.get("/forms/:id/versions/:version", can("forms:read"), validate({ params: fv.versionParams }), forms.getVersion);

// ---- Workflows ----
apiRouter.get("/workflows", can("workflows:read"), validate({ query: wv.listWorkflowsQuery }), workflows.listWorkflows);
apiRouter.post("/workflows", can("workflows:manage"), validate({ body: wv.createWorkflowBody }), workflows.createWorkflow);
apiRouter.get("/workflows/:id", can("workflows:read"), validate({ params: idParams }), workflows.getWorkflow);
apiRouter.patch("/workflows/:id", can("workflows:manage"), validate({ params: idParams, body: wv.updateWorkflowBody }), workflows.updateWorkflow);
apiRouter.post("/workflows/:id/publish", can("workflows:manage"), validate({ params: idParams, body: fv.publishBody }), workflows.publish);
apiRouter.get("/workflows/:id/versions", can("workflows:read"), validate({ params: idParams }), workflows.listVersions);
apiRouter.post("/workflows/:id/simulate", can("workflows:read"), validate({ params: idParams, body: wv.simulateWorkflowBody }), workflows.simulate);

// ---- Business rules ----
apiRouter.get("/rules", can("rules:manage"), validate({ query: rv.listRulesQuery }), rules.listRules);
apiRouter.post("/rules", can("rules:manage"), validate({ body: rv.createRuleBody }), rules.createRule);
apiRouter.post("/rules/test", can("rules:manage"), validate({ body: rv.testRulesBody }), rules.testRules);
apiRouter.patch("/rules/:id", can("rules:manage"), validate({ params: idParams, body: rv.updateRuleBody }), rules.updateRule);
apiRouter.delete("/rules/:id", can("rules:manage"), validate({ params: idParams }), rules.deleteRule);

// ---- Claims ----
apiRouter.get("/claims", can("claims:read"), validate({ query: cv.listClaimsQuery }), claims.listClaims);
apiRouter.post("/claims", can("claims:create"), validate({ body: cv.createClaimBody }), claims.createClaim);
apiRouter.get("/claims/:id", can("claims:read"), validate({ params: idParams }), claims.getClaim);
apiRouter.patch("/claims/:id", can("claims:create"), validate({ params: idParams, body: cv.updateClaimBody }), claims.updateClaim);
apiRouter.post("/claims/:id/submit", can("claims:create"), validate({ params: idParams, body: cv.submitClaimBody }), claims.submit);
apiRouter.post("/claims/:id/withdraw", can("claims:create"), validate({ params: idParams, body: cv.withdrawBody }), claims.withdraw);
apiRouter.post("/claims/:id/actions", can("claims:process"), validate({ params: idParams, body: cv.claimActionBody }), claims.act);
apiRouter.get("/claims/:id/timeline", can("claims:read"), validate({ params: idParams }), claims.claimTimeline);
apiRouter.get("/claims/:id/export.pdf", can("claims:read"), validate({ params: idParams }), claims.exportPdf);

// ---- Documents ----
apiRouter.get("/claims/:id/documents", can("claims:read"), validate({ params: idParams }), docs.listDocuments);
apiRouter.post("/claims/:id/documents", can("documents:upload"), documentUpload.single("file"), validate({ params: dv.claimIdParams, body: dv.uploadDocumentBody }), docs.uploadDocument);
apiRouter.get("/documents/:id/download", can("claims:read"), validate({ params: idParams }), docs.downloadDocument);
apiRouter.patch("/documents/:id/verify", can("documents:verify"), validate({ params: idParams, body: dv.verifyDocumentBody }), docs.verifyDocument);
apiRouter.post("/documents/:id/comments", can("claims:read"), validate({ params: idParams, body: dv.documentCommentBody }), docs.addComment);

// ---- Insights ----
apiRouter.get("/dashboard", can("dashboard:view"), validate({ query: iv.dashboardQuery }), insight.dashboard);
apiRouter.get("/reports", can("reports:view"), validate({ query: iv.reportsQuery }), insight.reports);
apiRouter.get("/audit-logs", can("audit:view"), validate({ query: iv.auditQuery }), auditCtrl.listAuditLogs);
apiRouter.post("/sla/run", can("workflows:manage"), insight.runSla);

// ---- Notifications ----
apiRouter.get("/notifications", validate({ query: iv.notificationsQuery }), notifications.listNotifications);
apiRouter.post("/notifications/read-all", notifications.markAllRead);
apiRouter.patch("/notifications/:id/read", validate({ params: idParams }), notifications.markRead);

// ---- Webhooks (simulated delivery) ----
apiRouter.get("/webhooks", can("webhooks:manage"), webhooks.listWebhooks);
apiRouter.post("/webhooks", can("webhooks:manage"), validate({ body: iv.webhookBody }), webhooks.createWebhook);
apiRouter.delete("/webhooks/:id", can("webhooks:manage"), validate({ params: idParams }), webhooks.deleteWebhook);
