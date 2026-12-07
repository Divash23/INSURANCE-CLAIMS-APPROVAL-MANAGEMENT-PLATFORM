import { z } from "zod";
import { dateString, objectId, pageQuery } from "./common.validation";

export const pageQuerySchema = z.object({ ...pageQuery });

export const issuePolicyBody = z
  .object({
    customerId: objectId,
    productId: objectId,
    sumInsured: z.number().positive("Sum insured must be more than 0").max(1e10),
    startDate: dateString,
    endDate: dateString,
  })
  .refine((b) => b.endDate > b.startDate, { message: "End date must be after the start date", path: ["endDate"] });
