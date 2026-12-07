import { z } from "zod";
import { ROLES } from "../../shared/types";
import { objectId, pageQuery } from "./common.validation";

export const listUsersQuery = z.object({
  ...pageQuery,
  role: z.enum(ROLES).optional(),
  organizationId: objectId.optional(),
});

export const createUserBody = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).max(100),
  role: z.enum(["org_admin", "claims_officer", "reviewer", "customer"]),
  title: z.string().trim().max(100).optional(),
  phone: z.string().trim().max(30).optional(),
  /** Only honoured for super admins; org admins always create inside their own organization. */
  organizationId: objectId.optional(),
});

export const updateUserBody = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  role: z.enum(["org_admin", "claims_officer", "reviewer", "customer"]).optional(),
  title: z.string().trim().max(100).optional(),
  phone: z.string().trim().max(30).optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(8).max(100).optional(),
});
