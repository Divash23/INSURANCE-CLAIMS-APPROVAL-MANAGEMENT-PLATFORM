import type { Pagination } from "../../shared/types";

export interface PageQuery {
  page: number;
  limit: number;
  sortBy?: string;
  sortOrder: "asc" | "desc";
}

export function pageParams(query: PageQuery, allowedSort: string[], defaultSort: string) {
  const sortField = query.sortBy && allowedSort.includes(query.sortBy) ? query.sortBy : defaultSort;
  return {
    skip: (query.page - 1) * query.limit,
    limit: query.limit,
    sort: { [sortField]: query.sortOrder === "asc" ? 1 : -1 } as Record<string, 1 | -1>,
  };
}

export function buildPagination(page: number, limit: number, total: number): Pagination {
  return { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

/** Escapes user search input before using it in a RegExp (prevents regex injection / ReDoS). */
export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
