import { z } from "zod";

export const createOrganizationBody = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,50}$/, "Use lowercase letters, numbers and dashes"),
  currency: z.string().trim().length(3).default("INR"),
  defaultSlaHours: z.number().int().min(1).max(720).default(72),
  admin: z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().toLowerCase().email(),
    password: z.string().min(8).max(100),
  }),
});

export const updateOrganizationBody = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  currency: z.string().trim().length(3).optional(),
  defaultSlaHours: z.number().int().min(1).max(720).optional(),
  isActive: z.boolean().optional(),
});
