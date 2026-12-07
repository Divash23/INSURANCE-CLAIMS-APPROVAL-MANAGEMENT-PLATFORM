import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";
import { badRequest } from "../utils/http-error";

interface Schemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

declare module "express-serve-static-core" {
  interface Request {
    /** Parsed + coerced query (Express 5 makes req.query read-only). */
    validQuery?: unknown;
  }
}

/**
 * Validates and coerces request input. Unknown keys are stripped by the zod object schemas,
 * so controllers only ever see the declared shape and never re-validate it.
 */
export function validate(schemas: Schemas) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const errors: Record<string, string> = {};
    for (const part of ["params", "query", "body"] as const) {
      const schema = schemas[part];
      if (!schema) continue;
      const result = schema.safeParse(req[part] ?? {});
      if (!result.success) {
        for (const issue of result.error.issues) {
          const path = [part, ...issue.path.map(String)].join(".");
          if (!errors[path]) errors[path] = issue.message;
        }
        continue;
      }
      if (part === "query") req.validQuery = result.data;
      else if (part === "params") req.params = result.data as Request["params"];
      else req.body = result.data;
    }
    if (Object.keys(errors).length) throw badRequest("Validation failed", errors);
    next();
  };
}

export function query<T>(req: Request): T {
  return req.validQuery as T;
}
