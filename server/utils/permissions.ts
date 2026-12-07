import type { Role } from "../../shared/types";

/**
 * Permission matrix. Routes check permissions (what), services check ownership/stage (which record).
 * Keeping this a static map makes the access model easy to read, test and explain.
 */
export const PERMISSIONS = {
  "organizations:manage": ["super_admin"],
  "users:manage": ["super_admin", "org_admin"],
  "users:read": ["super_admin", "org_admin", "claims_officer", "reviewer"],
  "products:read": ["org_admin", "claims_officer", "reviewer", "customer"],
  "products:manage": ["org_admin"],
  "forms:read": ["org_admin", "claims_officer", "reviewer"],
  "forms:manage": ["org_admin"],
  "workflows:read": ["org_admin", "claims_officer", "reviewer"],
  "workflows:manage": ["org_admin"],
  "rules:manage": ["org_admin"],
  "policies:read": ["org_admin", "claims_officer", "reviewer", "customer"],
  "policies:manage": ["org_admin"],
  "claims:create": ["customer"],
  "claims:read": ["org_admin", "claims_officer", "reviewer", "customer"],
  "claims:process": ["org_admin", "claims_officer", "reviewer"],
  "documents:upload": ["customer", "claims_officer", "org_admin"],
  "documents:verify": ["org_admin", "claims_officer", "reviewer"],
  "dashboard:view": ["super_admin", "org_admin", "claims_officer", "reviewer"],
  "reports:view": ["super_admin", "org_admin"],
  "audit:view": ["super_admin", "org_admin"],
  "webhooks:manage": ["org_admin"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function hasPermission(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

export function permissionsFor(role: Role): Permission[] {
  return (Object.keys(PERMISSIONS) as Permission[]).filter((p) => hasPermission(role, p));
}
