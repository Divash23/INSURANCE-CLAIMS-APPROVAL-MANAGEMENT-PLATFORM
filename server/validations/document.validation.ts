import { z } from "zod";
import { objectId } from "./common.validation";

export const claimIdParams = z.object({ id: objectId });

export const uploadDocumentBody = z.object({
  docType: z.string().trim().regex(/^[a-z][a-z0-9_]*$/).max(50).default("other"),
  fieldKey: z.string().trim().regex(/^[a-z][a-z0-9_]*$/).max(64).optional(),
});

export const verifyDocumentBody = z.object({
  status: z.enum(["verified", "rejected", "pending"]),
  comment: z.string().trim().max(1000).optional(),
});

export const documentCommentBody = z.object({ text: z.string().trim().min(1).max(1000) });
