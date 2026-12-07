import type { Pagination } from "@shared/types";

/** Error thrown by `api()` — carries field-level errors from the server's validation. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public errors?: Record<string, string> | string[],
  ) {
    super(message);
  }
}

export interface Paged<T> {
  data: T[];
  pagination: Pagination;
}

type Query = Record<string, string | number | boolean | undefined | null | string[]>;

export function toQuery(params: Query = {}): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, Array.isArray(value) ? value.join(",") : String(value));
  }
  const s = search.toString();
  return s ? `?${s}` : "";
}

async function request<T>(method: string, path: string, body?: unknown, raw = false): Promise<T> {
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  const res = await fetch(`/api${path}`, {
    method,
    credentials: "same-origin",
    headers: body && !isForm ? { "Content-Type": "application/json" } : undefined,
    body: body ? (isForm ? (body as FormData) : JSON.stringify(body)) : undefined,
  });
  const json = await res.json().catch(() => ({ success: false, message: "Unexpected server response" }));
  if (!res.ok || json.success === false) {
    if (res.status === 401 && typeof window !== "undefined" && !path.startsWith("/auth/")) {
      window.location.href = "/login";
    }
    throw new ApiError(res.status, json.message ?? "Request failed", json.errors);
  }
  return (raw ? json : json.data) as T;
}

export const api = {
  get: <T>(path: string, query?: Query) => request<T>("GET", `${path}${toQuery(query)}`),
  /** For paginated endpoints: returns `{ data, pagination }`. */
  page: <T>(path: string, query?: Query) => request<Paged<T>>("GET", `${path}${toQuery(query)}`, undefined, true),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body ?? {}),
  patch: <T>(path: string, body?: unknown) => request<T>("PATCH", path, body ?? {}),
  delete: <T>(path: string) => request<T>("DELETE", path),
  upload: <T>(path: string, form: FormData) => request<T>("POST", path, form),
};

export function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (Array.isArray(error.errors) && error.errors.length) return `${error.message}: ${error.errors.join("; ")}`;
    return error.message;
  }
  return error instanceof Error ? error.message : "Something went wrong";
}
