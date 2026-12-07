import type { Condition, ConditionGroup, Primitive } from "./types";

/**
 * Declarative condition evaluator. Conditions are plain JSON (field / operator / value),
 * so admins can configure logic without us ever executing user-supplied code (no eval / new Function).
 */

export type Scope = Record<string, unknown>;

export const MAX_CONDITION_DEPTH = 5;

export function isConditionGroup(node: Condition | ConditionGroup): node is ConditionGroup {
  return (node as ConditionGroup).combinator !== undefined;
}

/** Reads `a.b.c` from an object without throwing. */
export function getPath(scope: Scope, path: string): unknown {
  if (path in scope) return scope[path];
  let current: unknown = scope;
  for (const part of path.split(".")) {
    if (current === null || current === undefined || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

export function isEmptyValue(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === "string" && value.trim() === "") ||
    (Array.isArray(value) && value.length === 0)
  );
}

function toComparable(value: unknown): number | string | undefined {
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed !== "" && !Number.isNaN(Number(trimmed))) return Number(trimmed);
    // ISO dates compare correctly as strings, but convert to timestamps to be safe
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
      const ts = Date.parse(trimmed);
      if (!Number.isNaN(ts)) return ts;
    }
    return trimmed.toLowerCase();
  }
  if (value instanceof Date) return value.getTime();
  return undefined;
}

function looselyEqual(a: unknown, b: unknown): boolean {
  if (Array.isArray(a)) return a.some((item) => looselyEqual(item, b));
  const ca = toComparable(a);
  const cb = toComparable(b);
  return ca !== undefined && ca === cb;
}

function compare(a: unknown, b: unknown): number | null {
  const ca = toComparable(a);
  const cb = toComparable(b);
  if (ca === undefined || cb === undefined) return null;
  if (typeof ca !== typeof cb) return null;
  if (ca < cb) return -1;
  if (ca > cb) return 1;
  return 0;
}

function asList(value: Primitive | Primitive[] | undefined): Primitive[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

export function evaluateCondition(condition: Condition, scope: Scope): boolean {
  const actual = getPath(scope, condition.field);
  const expected = condition.value;

  switch (condition.operator) {
    case "eq":
      return looselyEqual(actual, expected);
    case "neq":
      return !looselyEqual(actual, expected);
    case "gt": {
      const c = compare(actual, expected);
      return c !== null && c > 0;
    }
    case "gte": {
      const c = compare(actual, expected);
      return c !== null && c >= 0;
    }
    case "lt": {
      const c = compare(actual, expected);
      return c !== null && c < 0;
    }
    case "lte": {
      const c = compare(actual, expected);
      return c !== null && c <= 0;
    }
    case "in":
      return asList(expected).some((option) => looselyEqual(actual, option));
    case "not_in":
      return !asList(expected).some((option) => looselyEqual(actual, option));
    case "contains":
      if (Array.isArray(actual)) return actual.some((item) => looselyEqual(item, expected));
      return typeof actual === "string" && typeof expected === "string"
        ? actual.toLowerCase().includes(expected.toLowerCase())
        : false;
    case "is_empty":
      return isEmptyValue(actual);
    case "is_not_empty":
      return !isEmptyValue(actual);
    case "is_true":
      return actual === true || actual === "true";
    case "is_false":
      return !(actual === true || actual === "true");
    default:
      return false;
  }
}

/** Evaluates a nested AND/OR group. An empty group is treated as "always true". */
export function evaluateGroup(group: ConditionGroup | undefined, scope: Scope, depth = 0): boolean {
  if (!group || group.conditions.length === 0) return true;
  if (depth > MAX_CONDITION_DEPTH) return false;

  const results = group.conditions.map((node) =>
    isConditionGroup(node) ? evaluateGroup(node, scope, depth + 1) : evaluateCondition(node, scope),
  );
  return group.combinator === "and" ? results.every(Boolean) : results.some(Boolean);
}

/** Lists every field path a condition group reads — used for dependency/cycle analysis. */
export function collectConditionFields(group: ConditionGroup | undefined, acc: Set<string> = new Set()): Set<string> {
  if (!group) return acc;
  for (const node of group.conditions) {
    if (isConditionGroup(node)) collectConditionFields(node, acc);
    else acc.add(node.field);
  }
  return acc;
}

export function conditionDepth(group: ConditionGroup | undefined): number {
  if (!group) return 0;
  let max = 0;
  for (const node of group.conditions) {
    if (isConditionGroup(node)) max = Math.max(max, conditionDepth(node));
  }
  return max + 1;
}

const OPERATOR_LABELS: Record<string, string> = {
  eq: "=",
  neq: "≠",
  gt: ">",
  gte: "≥",
  lt: "<",
  lte: "≤",
  in: "in",
  not_in: "not in",
  contains: "contains",
  is_empty: "is empty",
  is_not_empty: "is not empty",
  is_true: "is true",
  is_false: "is false",
};

/** Human-readable text for a condition group, used in the UI and audit logs. */
export function describeGroup(group: ConditionGroup | undefined): string {
  if (!group || group.conditions.length === 0) return "always";
  const parts = group.conditions.map((node) => {
    if (isConditionGroup(node)) return `(${describeGroup(node)})`;
    const value = node.value === undefined ? "" : ` ${Array.isArray(node.value) ? node.value.join(", ") : String(node.value)}`;
    return `${node.field} ${OPERATOR_LABELS[node.operator] ?? node.operator}${value}`;
  });
  return parts.join(group.combinator === "and" ? " AND " : " OR ");
}
