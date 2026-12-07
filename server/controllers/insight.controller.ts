import type { Request, Response } from "express";
import type { z } from "zod";
import { authUser, tenantId } from "../middlewares/auth.middleware";
import { query } from "../middlewares/validate.middleware";
import { claimReports, dashboardSummary } from "../services/insight.service";
import { runSlaEscalation } from "../services/sla.service";
import { ok } from "../utils/response";
import type { dashboardQuery, reportsQuery } from "../validations/insight.validation";

export async function dashboard(req: Request, res: Response) {
  return ok(res, await dashboardSummary(authUser(req), query<z.infer<typeof dashboardQuery>>(req)));
}

export async function reports(req: Request, res: Response) {
  return ok(res, await claimReports(authUser(req), query<z.infer<typeof reportsQuery>>(req)));
}

/** Manual trigger for the SLA monitor (it also runs on an interval) — handy for demos. */
export async function runSla(req: Request, res: Response) {
  return ok(res, await runSlaEscalation(new Date(), String(tenantId(req))), "SLA scan complete");
}
