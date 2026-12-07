import bcrypt from "bcryptjs";
import type { Request, Response } from "express";
import { Types } from "mongoose";
import type { z } from "zod";
import { authUser } from "../middlewares/auth.middleware";
import { query } from "../middlewares/validate.middleware";
import { Organization } from "../models/organization.model";
import { User } from "../models/user.model";
import { diffObjects, recordAudit } from "../services/audit.service";
import { badRequest, conflict, forbidden, notFound } from "../utils/http-error";
import { buildPagination, escapeRegex, pageParams } from "../utils/pagination";
import { created, ok, paginated } from "../utils/response";
import type { createUserBody, listUsersQuery, updateUserBody } from "../validations/user.validation";

/** Org admins/staff see only their organization; super admins may look at any (or all). */
function userScope(req: Request, requestedOrg?: string): Record<string, unknown> {
  const user = authUser(req);
  if (user.role === "super_admin") return requestedOrg ? { organizationId: new Types.ObjectId(requestedOrg) } : {};
  return { organizationId: new Types.ObjectId(user.organizationId!) };
}

export async function listUsers(req: Request, res: Response) {
  const q = query<z.infer<typeof listUsersQuery>>(req);
  const filter: Record<string, unknown> = { ...userScope(req, q.organizationId) };
  if (q.role) filter.role = q.role;
  if (q.search) {
    const re = new RegExp(escapeRegex(q.search), "i");
    filter.$or = [{ name: re }, { email: re }];
  }
  const { skip, limit, sort } = pageParams(q, ["name", "email", "role", "createdAt", "lastLoginAt"], "createdAt");
  const [rows, total] = await Promise.all([
    User.find(filter).sort(sort).skip(skip).limit(limit).populate("organizationId", "name").lean(),
    User.countDocuments(filter),
  ]);
  return paginated(res, rows, buildPagination(q.page, q.limit, total));
}

export async function createUser(req: Request, res: Response) {
  const actor = authUser(req);
  const body = req.body as z.infer<typeof createUserBody>;
  const organizationId = actor.role === "super_admin" ? body.organizationId : actor.organizationId;
  if (!organizationId) throw badRequest("organizationId is required");
  if (!(await Organization.exists({ _id: organizationId }))) throw notFound("Organization");
  if (await User.exists({ email: body.email })) throw conflict("A user with this email already exists");

  const user = await User.create({
    organizationId,
    name: body.name,
    email: body.email,
    passwordHash: await bcrypt.hash(body.password, 10),
    role: body.role,
    title: body.title ?? "",
    phone: body.phone ?? "",
  });
  await recordAudit({ organizationId, actor, entityType: "user", entityId: user._id, action: "user.created", summary: `User ${user.email} created as ${user.role}` });
  const { passwordHash: _omit, ...safe } = user.toObject();
  return created(res, safe, "User created");
}

export async function updateUser(req: Request, res: Response) {
  const actor = authUser(req);
  const body = req.body as z.infer<typeof updateUserBody>;
  const user = await User.findOne({ _id: req.params.id, ...userScope(req) });
  if (!user) throw notFound("User");
  if (user.role === "super_admin") throw forbidden("Super admin accounts cannot be edited here");
  if (String(user._id) === actor.id && (body.isActive === false || (body.role && body.role !== user.role))) {
    throw forbidden("You cannot deactivate yourself or change your own role");
  }

  const before = { name: user.name, role: user.role, title: user.title, phone: user.phone, isActive: user.isActive };
  if (body.password) user.passwordHash = await bcrypt.hash(body.password, 10);
  const { password: _pw, ...rest } = body;
  Object.assign(user, rest);
  await user.save();

  const changes = diffObjects(before, { name: user.name, role: user.role, title: user.title, phone: user.phone, isActive: user.isActive });
  if (body.password) changes.push({ field: "password", from: "***", to: "***" });
  await recordAudit({ organizationId: user.organizationId ?? null, actor, entityType: "user", entityId: user._id, action: "user.updated", summary: `User ${user.email} updated`, changes });
  const { passwordHash: _omit, ...safe } = user.toObject();
  return ok(res, safe, "User updated");
}
