import bcrypt from "bcryptjs";
import type { Request, Response } from "express";
import type { z } from "zod";
import { env } from "../config/env";
import { AUTH_COOKIE, authUser, signToken } from "../middlewares/auth.middleware";
import { Organization } from "../models/organization.model";
import { User } from "../models/user.model";
import type { Role } from "../../shared/types";
import { unauthorized } from "../utils/http-error";
import { permissionsFor } from "../utils/permissions";
import { ok } from "../utils/response";
import type { loginBody } from "../validations/auth.validation";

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

  const token = signToken(String(user._id));
  res.cookie(AUTH_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: env.cookieSecure, maxAge: 8 * 60 * 60 * 1000 });
  return ok(res, { token, user: await profile(String(user._id)) }, "Signed in");
}

export function logout(_req: Request, res: Response) {
  res.clearCookie(AUTH_COOKIE);
  return ok(res, null, "Signed out");
}

export async function me(req: Request, res: Response) {
  return ok(res, await profile(authUser(req).id));
}

/** Demo helper for the login screen (fake seed data only). Disabled with DEMO_MODE=false. */
export async function demoAccounts(_req: Request, res: Response) {
  if (!env.demoMode) return ok(res, []);
  const users = await User.aggregate([
    { $sort: { createdAt: 1 } },
    { $group: { _id: { org: "$organizationId", role: "$role" }, email: { $first: "$email" }, name: { $first: "$name" } } },
    { $lookup: { from: "organizations", localField: "_id.org", foreignField: "_id", as: "org" } },
    { $project: { _id: 0, role: "$_id.role", email: 1, name: 1, organization: { $ifNull: [{ $first: "$org.name" }, "Platform"] } } },
    { $sort: { organization: 1, role: 1 } },
  ]);
  return ok(res, users);
}
