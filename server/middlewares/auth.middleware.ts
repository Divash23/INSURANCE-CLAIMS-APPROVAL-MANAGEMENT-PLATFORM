import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { Types } from "mongoose";
import { env } from "../config/env";
import { User } from "../models/user.model";
import type { Role } from "../../shared/types";
import { forbidden, unauthorized } from "../utils/http-error";
import { hasPermission, type Permission } from "../utils/permissions";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  organizationId: string | null;
}

declare module "express-serve-static-core" {
  interface Request {
    auth?: AuthUser;
  }
}

export const AUTH_COOKIE = "cf_token";

interface TokenPayload {
  sub: string;
}

export function signToken(userId: string): string {
  return jwt.sign({ sub: userId } satisfies TokenPayload, env.jwtSecret, { expiresIn: env.jwtExpiresIn as jwt.SignOptions["expiresIn"] });
}

function extractToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) return header.slice(7);
  const cookie = (req.cookies as Record<string, string> | undefined)?.[AUTH_COOKIE];
  return cookie ?? null;
}

/**
 * Verifies the JWT and loads the user fresh from the DB on every request, so a deactivated user
 * or a changed role takes effect immediately (the token only carries the user id).
 */
export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const token = extractToken(req);
  if (!token) throw unauthorized();

  let payload: TokenPayload;
  try {
    payload = jwt.verify(token, env.jwtSecret) as TokenPayload;
  } catch {
    throw unauthorized("Session expired — please sign in again");
  }
  if (!Types.ObjectId.isValid(payload.sub)) throw unauthorized();

  const user = await User.findById(payload.sub).lean();
  if (!user || !user.isActive) throw unauthorized("Account is inactive");

  req.auth = {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role as Role,
    organizationId: user.organizationId ? String(user.organizationId) : null,
  };
  next();
}

export function requireRoles(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) throw unauthorized();
    if (!roles.includes(req.auth.role)) throw forbidden();
    next();
  };
}

export function requirePermission(permission: Permission) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) throw unauthorized();
    if (!hasPermission(req.auth.role, permission)) throw forbidden();
    next();
  };
}

/** Returns the authenticated user — controllers run after `authenticate`, so this never fails in practice. */
export function authUser(req: Request): AuthUser {
  if (!req.auth) throw unauthorized();
  return req.auth;
}

/**
 * The tenant boundary. Organization id ALWAYS comes from the authenticated user, never from the
 * request body/query. Super admins have no tenant and are rejected from tenant-scoped endpoints.
 */
export function tenantId(req: Request): Types.ObjectId {
  const user = authUser(req);
  if (!user.organizationId) throw forbidden("This action requires an organization account");
  return new Types.ObjectId(user.organizationId);
}
