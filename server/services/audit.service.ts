import type { Types } from "mongoose";
import type { AuthUser } from "../middlewares/auth.middleware";
import { AuditLog } from "../models/audit-log.model";

export interface FieldChange {
  field: string;
  from: unknown;
  to: unknown;
}

interface AuditEntry {
  organizationId: Types.ObjectId | string | null;
  actor: AuthUser | null;
  entityType: "claim" | "form" | "workflow" | "product" | "policy" | "rule" | "user" | "document" | "organization" | "webhook";
  entityId: Types.ObjectId | string;
  claimId?: Types.ObjectId | string | null;
  action: string;
  summary: string;
  changes?: FieldChange[];
  meta?: Record<string, unknown>;
}

/** Append-only audit trail. Never throws into the request — losing the business action would be worse. */
export async function recordAudit(entry: AuditEntry): Promise<void> {
  try {
    await AuditLog.create({
      organizationId: entry.organizationId,
      entityType: entry.entityType,
      entityId: entry.entityId,
      claimId: entry.claimId ?? null,
      action: entry.action,
      summary: entry.summary,
      actorId: entry.actor?.id ?? null,
      actorName: entry.actor?.name ?? "System",
      actorRole: entry.actor?.role ?? "system",
      changes: entry.changes ?? [],
      meta: entry.meta ?? {},
    });
  } catch (error) {
    console.error("[Audit] [Record] Error:", error);
  }
}

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/** Shallow diff of two plain objects — used for claim field changes and config edits. */
export function diffObjects(before: Record<string, unknown> = {}, after: Record<string, unknown> = {}): FieldChange[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  const changes: FieldChange[] = [];
  for (const key of keys) {
    if (!same(before[key], after[key])) changes.push({ field: key, from: before[key] ?? null, to: after[key] ?? null });
  }
  return changes;
}
