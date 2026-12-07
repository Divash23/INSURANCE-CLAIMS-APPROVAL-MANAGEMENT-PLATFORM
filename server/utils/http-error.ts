/** Throw from anywhere in a request; the error middleware turns it into the standard error envelope. */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly errors?: Record<string, string> | string[],
  ) {
    super(message);
  }
}

export const badRequest = (message: string, errors?: Record<string, string> | string[]) => new HttpError(400, message, errors);
export const unauthorized = (message = "Authentication required") => new HttpError(401, message);
export const forbidden = (message = "You do not have permission to perform this action") => new HttpError(403, message);
/** Used for cross-tenant access too: we never reveal that another organization's record exists. */
export const notFound = (entity = "Resource") => new HttpError(404, `${entity} not found`);
export const conflict = (message: string) => new HttpError(409, message);
export const unprocessable = (message: string, errors?: Record<string, string> | string[]) => new HttpError(422, message, errors);
