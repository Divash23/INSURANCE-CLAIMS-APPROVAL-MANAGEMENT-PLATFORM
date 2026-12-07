import { Types, type PipelineStage } from "mongoose";
import type { AuthUser } from "../middlewares/auth.middleware";
import { Claim } from "../models/claim.model";
import { OPEN_CLAIM_STATUSES, type ClaimStatus } from "../../shared/types";

export interface InsightFilters {
  from?: string;
  to?: string;
  insuranceType?: string;
  status?: ClaimStatus[];
  organizationId?: string;
}

/**
 * Builds the $match for dashboards/reports. Tenant users are pinned to their own organization;
 * only the super admin may look across organizations (or pick one).
 */
export function insightMatch(user: AuthUser, f: InsightFilters): Record<string, unknown> {
  const match: Record<string, unknown> = { status: { $ne: "draft" } };
  if (user.role === "super_admin") {
    if (f.organizationId) match.organizationId = new Types.ObjectId(f.organizationId);
  } else {
    match.organizationId = new Types.ObjectId(user.organizationId!);
  }
  if (f.insuranceType) match["product.type"] = f.insuranceType;
  if (f.status?.length) match.status = { $in: f.status.filter((s) => s !== "draft") };
  if (f.from || f.to) {
    match.submittedAt = { ...(f.from ? { $gte: new Date(f.from) } : {}), ...(f.to ? { $lte: new Date(`${f.to}T23:59:59.999Z`) } : {}) };
  }
  return match;
}

export async function dashboardSummary(user: AuthUser, f: InsightFilters) {
  const match = insightMatch(user, f);
  const now = new Date();
  const soon = new Date(now.getTime() + 48 * 3600 * 1000);

  const [result] = await Claim.aggregate([
    { $match: match },
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              pending: { $sum: { $cond: [{ $in: ["$status", OPEN_CLAIM_STATUSES] }, 1, 0] } },
              approved: { $sum: { $cond: [{ $eq: ["$status", "approved"] }, 1, 0] } },
              rejected: { $sum: { $cond: [{ $eq: ["$status", "rejected"] }, 1, 0] } },
              withdrawn: { $sum: { $cond: [{ $eq: ["$status", "withdrawn"] }, 1, 0] } },
              requestedAmount: { $sum: "$amountRequested" },
              approvedAmount: { $sum: { $ifNull: ["$amountApproved", 0] } },
              avgProcessingHours: { $avg: "$processingHours" },
            },
          },
        ],
        byStatus: [{ $group: { _id: "$status", count: { $sum: 1 } } }, { $sort: { count: -1 } }],
        byType: [
          { $group: { _id: "$product.type", count: { $sum: 1 }, requested: { $sum: "$amountRequested" }, approved: { $sum: { $ifNull: ["$amountApproved", 0] } } } },
          { $sort: { count: -1 } },
        ],
        trend: [
          { $match: { submittedAt: { $gte: new Date(now.getTime() - 30 * 86400000) } } },
          { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$submittedAt" } }, submitted: { $sum: 1 }, approved: { $sum: { $cond: [{ $eq: ["$status", "approved"] }, 1, 0] } } } },
          { $sort: { _id: 1 } },
        ],
        deadlines: [
          { $match: { status: { $in: ["under_review", "pending_approval"] }, "currentStage.dueAt": { $lte: soon } } },
          { $sort: { "currentStage.dueAt": 1 } },
          { $limit: 10 },
          { $project: { claimNumber: 1, customerName: 1, amountRequested: 1, currency: 1, status: 1, priority: 1, "product.name": 1, "currentStage.name": 1, "currentStage.assigneeRole": 1, "currentStage.dueAt": 1, "currentStage.escalated": 1 } },
        ],
        deadlineCounts: [
          { $match: { status: { $in: ["under_review", "pending_approval"] } } },
          {
            $group: {
              _id: null,
              overdue: { $sum: { $cond: [{ $lt: ["$currentStage.dueAt", now] }, 1, 0] } },
              dueSoon: { $sum: { $cond: [{ $and: [{ $gte: ["$currentStage.dueAt", now] }, { $lte: ["$currentStage.dueAt", soon] }] }, 1, 0] } },
            },
          },
        ],
      },
    },
  ]);

  const totals = result.totals[0] ?? { total: 0, pending: 0, approved: 0, rejected: 0, withdrawn: 0, requestedAmount: 0, approvedAmount: 0, avgProcessingHours: null };
  delete totals._id;
  return {
    totals: { ...totals, avgProcessingHours: totals.avgProcessingHours ? Math.round(totals.avgProcessingHours * 10) / 10 : null },
    byStatus: result.byStatus.map((r: { _id: string; count: number }) => ({ status: r._id, count: r.count })),
    byType: result.byType.map((r: { _id: string; count: number; requested: number; approved: number }) => ({ type: r._id, count: r.count, requested: r.requested, approved: r.approved })),
    trend: result.trend.map((r: { _id: string; submitted: number; approved: number }) => ({ date: r._id, submitted: r.submitted, approved: r.approved })),
    deadlines: result.deadlines,
    deadlineCounts: result.deadlineCounts[0] ? { overdue: result.deadlineCounts[0].overdue, dueSoon: result.deadlineCounts[0].dueSoon } : { overdue: 0, dueSoon: 0 },
  };
}

const PERIOD_FORMAT = { day: "%Y-%m-%d", week: "%G-W%V", month: "%Y-%m" } as const;

export async function claimReports(user: AuthUser, f: InsightFilters & { groupBy: "day" | "week" | "month" }) {
  const match = insightMatch(user, f);
  const decided = { $in: ["$status", ["approved", "rejected"]] };
  const pipeline: PipelineStage[] = [
    { $match: match },
    {
      $facet: {
        volume: [
          { $match: { submittedAt: { $ne: null } } },
          {
            $group: {
              _id: { $dateToString: { format: PERIOD_FORMAT[f.groupBy], date: "$submittedAt" } },
              submitted: { $sum: 1 },
              approved: { $sum: { $cond: [{ $eq: ["$status", "approved"] }, 1, 0] } },
              rejected: { $sum: { $cond: [{ $eq: ["$status", "rejected"] }, 1, 0] } },
              requested: { $sum: "$amountRequested" },
              paid: { $sum: { $ifNull: ["$amountApproved", 0] } },
            },
          },
          { $sort: { _id: 1 } },
        ],
        byProduct: [
          {
            $group: {
              _id: { id: "$productId", name: "$product.name", type: "$product.type" },
              total: { $sum: 1 },
              approved: { $sum: { $cond: [{ $eq: ["$status", "approved"] }, 1, 0] } },
              rejected: { $sum: { $cond: [{ $eq: ["$status", "rejected"] }, 1, 0] } },
              decided: { $sum: { $cond: [decided, 1, 0] } },
              requested: { $sum: "$amountRequested" },
              approvedAmount: { $sum: { $ifNull: ["$amountApproved", 0] } },
              avgRequested: { $avg: "$amountRequested" },
              avgProcessingHours: { $avg: "$processingHours" },
            },
          },
          { $sort: { total: -1 } },
        ],
        processingBuckets: [
          { $match: { processingHours: { $ne: null } } },
          {
            $bucket: {
              groupBy: "$processingHours",
              boundaries: [0, 24, 72, 168, 336, 1e9],
              default: "other",
              output: { count: { $sum: 1 } },
            },
          },
        ],
      },
    },
  ];
  const [result] = await Claim.aggregate(pipeline);
  const bucketLabel: Record<string, string> = { "0": "< 1 day", "24": "1–3 days", "72": "3–7 days", "168": "1–2 weeks", "336": "> 2 weeks" };
  return {
    volume: result.volume.map((r: Record<string, unknown>) => ({ period: r._id, ...r, _id: undefined })),
    byProduct: result.byProduct.map((r: { _id: { id: unknown; name: string; type: string }; decided: number; approved: number; avgProcessingHours: number | null } & Record<string, unknown>) => ({
      productId: r._id.id,
      name: r._id.name,
      type: r._id.type,
      total: r.total,
      approved: r.approved,
      rejected: r.rejected,
      approvalRate: r.decided ? Math.round((r.approved / r.decided) * 1000) / 10 : null,
      requested: r.requested,
      approvedAmount: r.approvedAmount,
      avgRequested: Math.round(Number(r.avgRequested ?? 0)),
      avgProcessingHours: r.avgProcessingHours ? Math.round(r.avgProcessingHours * 10) / 10 : null,
    })),
    processingTime: result.processingBuckets.map((b: { _id: number | string; count: number }) => ({ bucket: bucketLabel[String(b._id)] ?? String(b._id), count: b.count })),
  };
}
