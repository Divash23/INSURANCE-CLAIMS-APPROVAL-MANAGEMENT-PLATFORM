import type { InsuranceType } from "@shared/types";

/** Policy row as returned by `GET /api/policies` (product + customer populated). */
export interface PolicyRow {
  _id: string;
  policyNumber: string;
  sumInsured: number;
  startDate: string;
  endDate: string;
  status: "active" | "expired" | "cancelled";
  productId: { _id: string; name: string; code: string; type: InsuranceType; coverageLimit: number; isActive: boolean } | null;
  customerId: { _id: string; name: string; email: string } | null;
}

/** Mirrors the server's createDraft checks so we can explain up front why a claim cannot be filed. */
export function claimBlocker(policy: PolicyRow): string | null {
  if (policy.status !== "active") return `Policy is ${policy.status}`;
  if (new Date(policy.endDate) < new Date()) return "Policy has expired";
  if (!policy.productId) return "Product no longer available";
  if (!policy.productId.isActive) return "Product is not accepting claims";
  return null;
}
