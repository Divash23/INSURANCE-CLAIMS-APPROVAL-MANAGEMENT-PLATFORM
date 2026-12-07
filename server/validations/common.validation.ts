import { Types } from "mongoose";
import { z } from "zod";

export const objectId = z.string().refine((v) => Types.ObjectId.isValid(v) && /^[a-f0-9]{24}$/i.test(v), "Invalid id");

export const idParams = z.object({ id: objectId });

export const pageQuery = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.string().max(50).optional(),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
  search: z.string().trim().max(100).optional(),
};

export const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

/** Query strings arrive as "a,b,c" or repeated keys — normalise to a string array. */
export const csvList = <T extends z.ZodType>(item: T) =>
  z.preprocess((v) => (typeof v === "string" ? v.split(",").filter(Boolean) : v), z.array(item)).optional();

export const booleanQuery = z.preprocess((v) => (v === "true" ? true : v === "false" ? false : v), z.boolean()).optional();
