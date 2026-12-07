import bcrypt from "bcryptjs";
import type { Request, Response } from "express";
import type { z } from "zod";
import { authUser } from "../middlewares/auth.middleware";
import { Claim } from "../models/claim.model";
import { Organization } from "../models/organization.model";
import { User } from "../models/user.model";
import { diffObjects, recordAudit } from "../services/audit.service";
import { conflict, notFound } from "../utils/http-error";
import { created, ok } from "../utils/response";
import type { createOrganizationBody, updateOrganizationBody } from "../validations/organization.validation";

export async function listOrganizations(_req: Request, res: Response) {
  const orgs = await Organization.find().sort({ name: 1 }).lean();
  const [users, claims] = await Promise.all([
    User.aggregate<{ _id: unknown; count: number }>([{ $match: { organizationId: { $ne: null } } }, { $group: { _id: "$organizationId", count: { $sum: 1 } } }]),
    Claim.aggregate<{ _id: unknown; count: number }>([{ $group: { _id: "$organizationId", count: { $sum: 1 } } }]),
  ]);
  const countOf = (rows: Array<{ _id: unknown; count: number }>, id: unknown) => rows.find((r) => String(r._id) === String(id))?.count ?? 0;
  return ok(res, orgs.map((o) => ({ ...o, userCount: countOf(users, o._id), claimCount: countOf(claims, o._id) })));
}

/** Creates an organization together with its first Organization Admin. */
export async function createOrganization(req: Request, res: Response) {
  const body = req.body as z.infer<typeof createOrganizationBody>;
  if (await Organization.exists({ slug: body.slug })) throw conflict("An organization with this slug already exists");
  if (await User.exists({ email: body.admin.email })) throw conflict("A user with the admin email already exists");

  const org = await Organization.create({ name: body.name, slug: body.slug, currency: body.currency, defaultSlaHours: body.defaultSlaHours });
  const admin = await User.create({
    organizationId: org._id,
    name: body.admin.name,
    email: body.admin.email,
    passwordHash: await bcrypt.hash(body.admin.password, 10),
    role: "org_admin",
    title: "Organization Admin",
  });
  await recordAudit({ organizationId: org._id, actor: authUser(req), entityType: "organization", entityId: org._id, action: "organization.created", summary: `Organization "${org.name}" created with admin ${admin.email}` });
  return created(res, org, "Organization created");
}

export async function updateOrganization(req: Request, res: Response) {
  const org = await Organization.findById(req.params.id);
  if (!org) throw notFound("Organization");
  const before = org.toObject();
  Object.assign(org, req.body as z.infer<typeof updateOrganizationBody>);
  await org.save();
  await recordAudit({
    organizationId: org._id,
    actor: authUser(req),
    entityType: "organization",
    entityId: org._id,
    action: "organization.updated",
    summary: `Organization "${org.name}" updated`,
    changes: diffObjects({ name: before.name, currency: before.currency, defaultSlaHours: before.defaultSlaHours, isActive: before.isActive }, { name: org.name, currency: org.currency, defaultSlaHours: org.defaultSlaHours, isActive: org.isActive }),
  });
  return ok(res, org, "Organization updated");
}
