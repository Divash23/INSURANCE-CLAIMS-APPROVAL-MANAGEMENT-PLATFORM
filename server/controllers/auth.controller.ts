import bcrypt from "bcryptjs";
import type { Request, Response } from "express";
import type { z } from "zod";
import { env } from "../config/env";
import { AUTH_COOKIE, authUser, signToken } from "../middlewares/auth.middleware";
import { Organization } from "../models/organization.model";
import { User } from "../models/user.model";
import { recordAudit } from "../services/audit.service";
import type { Role } from "../../shared/types";
import { conflict, notFound, unauthorized } from "../utils/http-error";
import { permissionsFor } from "../utils/permissions";
import { created, ok } from "../utils/response";
import type { loginBody, registerBody } from "../validations/auth.validation";

async function profile(userId: string) {
  const user = await User.findById(userId).lean();
  if (!user) throw unauthorized();
  const org = user.organizationId ? await Organization.findById(user.organizationId).select("name slug currency").lean() : null;
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    title: user.title,
    organization: org ? { id: String(org._id), name: org.name, slug: org.slug, currency: org.currency } : null,
    permissions: permissionsFor(user.role as Role),
  };
}

export async function login(req: Request, res: Response) {
  const { email, password } = req.body as z.infer<typeof loginBody>;
  const user = await User.findOne({ email }).select("+passwordHash");
  // Same message for unknown email and wrong password — no account enumeration.
  if (!user || !user.isActive || !(await bcrypt.compare(password, user.passwordHash))) {
    throw unauthorized("Invalid email or password");
  }
  if (user.organizationId) {
    const org = await Organization.findById(user.organizationId).select("isActive").lean();
    if (!org?.isActive) throw unauthorized("Your organization is inactive");
  }
  user.lastLoginAt = new Date();
  await user.save();

  const token = startSession(res, String(user._id));
  return ok(res, { token, user: await profile(String(user._id)) }, "Signed in");
}

function startSession(res: Response, userId: string): string {
  const token = signToken(userId);
  res.cookie(AUTH_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: env.cookieSecure, maxAge: 8 * 60 * 60 * 1000 });
  return token;
}

/** Insurers a customer can sign up with (public: only id and name). */
export async function registrationOrganizations(_req: Request, res: Response) {
  const orgs = await Organization.find({ isActive: true }).select("name").sort({ name: 1 }).lean();
  return ok(res, orgs.map((o) => ({ id: String(o._id), name: o.name })));
}

/**
 * Customer self sign-up. Staff accounts are only created by an organization admin,
 * so the role is always "customer" and the organization must be active.
 */
export async function register(req: Request, res: Response) {
  const body = req.body as z.infer<typeof registerBody>;
  const org = await Organization.findOne({ _id: body.organizationId, isActive: true }).select("_id").lean();
  if (!org) throw notFound("Organization");
  if (await User.exists({ email: body.email })) throw conflict("An account with this email already exists");

  const user = await User.create({
    organizationId: org._id,
    name: body.name,
    email: body.email,
    passwordHash: await bcrypt.hash(body.password, 10),
    role: "customer",
    lastLoginAt: new Date(),
  });
  const actor = { id: String(user._id), name: user.name, email: user.email, role: "customer" as const, organizationId: String(org._id) };
  await recordAudit({ organizationId: org._id, actor, entityType: "user", entityId: user._id, action: "user.registered", summary: `Customer ${user.email} signed up` });

  const token = startSession(res, String(user._id));
  return created(res, { token, user: await profile(String(user._id)) }, "Account created");
}

export function logout(_req: Request, res: Response) {
  res.clearCookie(AUTH_COOKIE);
  return ok(res, null, "Signed out");
}

export async function me(req: Request, res: Response) {
  return ok(res, await profile(authUser(req).id));
}

