import { z } from "zod";
import { objectId } from "./common.validation";

export const loginBody = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(200),
});

/** Self sign-up is for customers only; the role is never read from the request. */
export const registerBody = z.object({
  organizationId: objectId,
  name: z.string().trim().min(2, "Enter your full name").max(100),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8, "Use at least 8 characters").max(100),
});
