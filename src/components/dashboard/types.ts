import type { ClaimStatus, InsuranceType, Priority, StaffRole } from "@shared/types";

/** Filters shared by `GET /api/dashboard` and `GET /api/reports`. Empty string = "not set". */
export interface InsightFilterState {
  from: string;
  to: string;
  insuranceType: InsuranceType | "";
  status: ClaimStatus[];
  organizationId: string;
}

export const EMPTY_INSIGHT_FILTERS: InsightFilterState = { from: "", to: "", insuranceType: "", status: [], organizationId: "" };

export type ReportGroupBy = "day" | "week" | "month";

// ---------- GET /api/dashboard ----------
export interface DashboardTotals {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  withdrawn: number;
  requestedAmount: number;
  approvedAmount: number;
  avgProcessingHours: number | null;
}

export interface DeadlineRow {
  _id: string;
  claimNumber: string;
  customerName: string;
  amountRequested: number;
  currency: string;
  status: ClaimStatus;
  priority: Priority;
  product?: { name?: string };
  currentStage?: { name: string; assigneeRole: StaffRole; dueAt: string; escalated?: boolean };
}

export interface DashboardData {
  totals: DashboardTotals;
  byStatus: Array<{ status: ClaimStatus; count: number }>;
  byType: Array<{ type: InsuranceType | null; count: number; requested: number; approved: number }>;
  trend: Array<{ date: string; submitted: number; approved: number }>;
  deadlines: DeadlineRow[];
  deadlineCounts: { overdue: number; dueSoon: number };
}

// ---------- GET /api/reports ----------
export interface VolumeRow {
  period: string;
  submitted: number;
  approved: number;
  rejected: number;
  requested: number;
  paid: number;
}

export interface ProductReportRow {
  productId: string;
  name: string | null;
  type: InsuranceType | null;
  total: number;
  approved: number;
  rejected: number;
  approvalRate: number | null;
  requested: number;
  approvedAmount: number;
  avgRequested: number;
  avgProcessingHours: number | null;
}

export interface ReportsData {
  volume: VolumeRow[];
  byProduct: ProductReportRow[];
  processingTime: Array<{ bucket: string; count: number }>;
}

export interface OrganizationOption {
  _id: string;
  name: string;
  currency?: string;
}
