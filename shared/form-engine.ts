import { collectConditionFields, conditionDepth, evaluateGroup, isEmptyValue, MAX_CONDITION_DEPTH } from "./conditions";
import { collectExpressionRefs, ExpressionError, parseExpression, safeCompute } from "./expression";
import type { ConditionGroup, FormField, FormSchema } from "./types";

/**
 * Form engine — the single implementation used by:
 *   - the builder (schema checks: unknown references, circular dependencies)
 *   - the renderer (visibility, required state, calculated values)
 *   - the API (authoritative submission validation; never trust the browser)
 */

// ---------------------------------------------------------------------------
// Schema analysis
// ---------------------------------------------------------------------------

export interface SchemaIssue {
  path: string;
  message: string;
}

interface FieldMeta {
  field: FormField;
  sectionIndex: number;
  sectionVisibleWhen?: ConditionGroup;
  /** Parent group key when the field lives inside a repeatable group. */
  groupKey?: string;
}

export function indexFields(schema: FormSchema): Map<string, FieldMeta> {
  const map = new Map<string, FieldMeta>();
  schema.sections.forEach((section, sectionIndex) => {
    for (const field of section.fields) {
      map.set(field.key, { field, sectionIndex, sectionVisibleWhen: section.visibleWhen });
      if (field.type === "group") {
        for (const child of field.fields ?? []) {
          map.set(child.key, { field: child, sectionIndex, sectionVisibleWhen: section.visibleWhen, groupKey: field.key });
        }
      }
    }
  });
  return map;
}

/** Flat list of top-level fields (group children stay nested inside their group). */
export function topLevelFields(schema: FormSchema): FormField[] {
  return schema.sections.flatMap((s) => s.fields);
}

/** Dependencies of one field: condition fields + formula references (group column refs collapse to the group). */
function fieldDependencies(meta: FieldMeta): string[] {
  const deps = new Set<string>();
  collectConditionFields(meta.field.visibleWhen, deps);
  collectConditionFields(meta.field.requiredWhen, deps);
  collectConditionFields(meta.sectionVisibleWhen, deps);
  if (meta.field.type === "calculated" && meta.field.formula) {
    try {
      for (const ref of collectExpressionRefs(parseExpression(meta.field.formula))) {
        deps.add(ref.includes(".") ? ref.split(".")[0] : ref);
      }
    } catch {
      /* reported separately as a formula error */
    }
  }
  return [...deps];
}

/** Finds a dependency cycle using DFS; returns the cycle path or null. */
function findCycle(graph: Map<string, string[]>): string[] | null {
  const state = new Map<string, "visiting" | "done">();
  const stack: string[] = [];

  const visit = (node: string): string[] | null => {
    state.set(node, "visiting");
    stack.push(node);
    for (const dep of graph.get(node) ?? []) {
      if (!graph.has(dep)) continue;
      if (state.get(dep) === "visiting") return [...stack.slice(stack.indexOf(dep)), dep];
      if (!state.has(dep)) {
        const cycle = visit(dep);
        if (cycle) return cycle;
      }
    }
    stack.pop();
    state.set(node, "done");
    return null;
  };

  for (const node of graph.keys()) {
    if (!state.has(node)) {
      const cycle = visit(node);
      if (cycle) return cycle;
    }
  }
  return null;
}

/**
 * Structural + semantic validation of a form definition. Publishing is blocked when this
 * returns issues, so an invalid / circular form can never reach customers.
 */
export function analyzeFormSchema(schema: FormSchema): SchemaIssue[] {
  const issues: SchemaIssue[] = [];
  if (!schema.sections.length) issues.push({ path: "sections", message: "Form needs at least one section" });

  // 1. Unique keys
  const seen = new Set<string>();
  const checkKey = (field: FormField, path: string) => {
    if (!/^[a-z][a-z0-9_]*$/.test(field.key)) {
      issues.push({ path, message: `Key "${field.key}" must be snake_case (a-z, 0-9, _)` });
    }
    if (seen.has(field.key)) issues.push({ path, message: `Duplicate field key "${field.key}"` });
    seen.add(field.key);
  };
  schema.sections.forEach((section, si) => {
    if (!section.fields.length) issues.push({ path: `sections[${si}]`, message: `Section "${section.title}" has no fields` });
    section.fields.forEach((field, fi) => {
      const path = `sections[${si}].fields[${fi}]`;
      checkKey(field, path);
      if (field.type === "group") {
        if (!field.fields?.length) issues.push({ path, message: `Group "${field.label}" needs at least one child field` });
        field.fields?.forEach((child, ci) => {
          checkKey(child, `${path}.fields[${ci}]`);
          if (child.type === "group") issues.push({ path, message: "Nested repeatable groups are not supported" });
        });
      }
    });
  });

  const index = indexFields(schema);

  // 2. Per-field configuration checks
  for (const [key, meta] of index) {
    const { field } = meta;
    if ((field.type === "select" || field.type === "radio") && !field.options?.length) {
      issues.push({ path: key, message: `"${field.label}" needs at least one option` });
    }
    if (field.options) {
      const values = field.options.map((o) => o.value);
      if (new Set(values).size !== values.length) issues.push({ path: key, message: `"${field.label}" has duplicate option values` });
    }
    if (field.type === "calculated") {
      if (!field.formula?.trim()) {
        issues.push({ path: key, message: `Calculated field "${field.label}" needs a formula` });
      } else {
        try {
          const refs = collectExpressionRefs(parseExpression(field.formula));
          for (const ref of refs) {
            const [base, column] = ref.split(".");
            const target = index.get(base);
            if (!target) {
              issues.push({ path: key, message: `Formula of "${field.label}" references unknown field {${ref}}` });
              continue;
            }
            if (column) {
              const child = target.field.fields?.find((c) => c.key === column);
              if (target.field.type !== "group" || !child) {
                issues.push({ path: key, message: `{${ref}} must point to a column of a repeatable group` });
              }
            } else if (!["number", "calculated"].includes(target.field.type)) {
              issues.push({ path: key, message: `Formula of "${field.label}" uses non-numeric field {${ref}}` });
            }
          }
        } catch (err) {
          issues.push({ path: key, message: `Invalid formula for "${field.label}": ${(err as ExpressionError).message}` });
        }
      }
    }
    for (const [label, group] of [
      ["visibility", field.visibleWhen],
      ["required", field.requiredWhen],
    ] as const) {
      if (conditionDepth(group) > MAX_CONDITION_DEPTH) {
        issues.push({ path: key, message: `${label} condition of "${field.label}" is nested too deep` });
      }
      for (const dep of collectConditionFields(group)) {
        const target = index.get(dep);
        if (!target) {
          issues.push({ path: key, message: `${label} rule of "${field.label}" references unknown field "${dep}"` });
        } else if (dep === key) {
          issues.push({ path: key, message: `"${field.label}" cannot depend on itself` });
        } else if (target.groupKey && target.groupKey !== meta.groupKey) {
          issues.push({ path: key, message: `"${field.label}" cannot reference "${dep}" inside another repeatable group` });
        }
      }
    }
  }

  // 3. Branching: a section may only branch on answers from EARLIER sections.
  schema.sections.forEach((section, si) => {
    for (const dep of collectConditionFields(section.visibleWhen)) {
      const target = index.get(dep);
      if (!target) issues.push({ path: `sections[${si}]`, message: `Section "${section.title}" branches on unknown field "${dep}"` });
      else if (target.sectionIndex >= si) {
        issues.push({ path: `sections[${si}]`, message: `Section "${section.title}" can only branch on answers from previous sections` });
      }
    }
  });

  // 4. Circular dependencies across visibility, required and formula references
  const graph = new Map<string, string[]>();
  for (const [key, meta] of index) graph.set(key, fieldDependencies(meta).filter((d) => d !== key));
  const cycle = findCycle(graph);
  if (cycle) issues.push({ path: cycle[0], message: `Circular dependency: ${cycle.join(" → ")}` });

  return issues;
}

/** Topological order of the keys in `keys` so each field is processed after what it depends on. */
function topoOrder(keys: string[], index: Map<string, FieldMeta>): string[] {
  const keySet = new Set(keys);
  const order: string[] = [];
  const visited = new Set<string>();
  const visit = (key: string, guard: Set<string>) => {
    if (visited.has(key) || guard.has(key)) return; // guard keeps a malformed schema from looping forever
    guard.add(key);
    const meta = index.get(key);
    if (meta) for (const dep of fieldDependencies(meta)) if (keySet.has(dep)) visit(dep, guard);
    visited.add(key);
    order.push(key);
  };
  keys.forEach((k) => visit(k, new Set()));
  return order;
}

// ---------------------------------------------------------------------------
// Runtime evaluation (renderer + API)
// ---------------------------------------------------------------------------

export type FormData = Record<string, unknown>;

export interface FieldState {
  visible: boolean;
  required: boolean;
}

export interface EvaluatedForm {
  /** Data with hidden fields removed and calculated fields (re)computed. */
  data: FormData;
  /** State per top-level key, and per `group[i].child` path for group children. */
  fieldState: Record<string, FieldState>;
  visibleSections: string[];
}

function resolveState(field: FormField, scope: FormData, sectionVisible: boolean): FieldState {
  const visible = sectionVisible && evaluateGroup(field.visibleWhen, scope);
  const required = visible && field.type !== "calculated" && (Boolean(field.required) || (field.requiredWhen ? evaluateGroup(field.requiredWhen, scope) : false));
  return { visible, required };
}

function evaluateGroupItems(group: FormField, items: unknown, parentScope: FormData, index: Map<string, FieldMeta>, fieldState: Record<string, FieldState>) {
  if (!Array.isArray(items)) return [];
  const children = group.fields ?? [];
  const childOrder = topoOrder(children.map((c) => c.key), index);
  return items.map((rawItem, i) => {
    const item: FormData = { ...(rawItem && typeof rawItem === "object" ? (rawItem as FormData) : {}) };
    for (const key of childOrder) {
      const child = children.find((c) => c.key === key)!;
      const scope = { ...parentScope, ...item };
      const state = resolveState(child, scope, true);
      fieldState[`${group.key}[${i}].${child.key}`] = state;
      if (!state.visible) delete item[key];
      else if (child.type === "calculated" && child.formula) item[key] = safeCompute(child.formula, { ...parentScope, ...item });
    }
    // Drop keys that are not part of the group definition
    for (const key of Object.keys(item)) if (!children.some((c) => c.key === key)) delete item[key];
    return item;
  });
}

/**
 * Evaluates visibility, required state and calculated values in dependency order.
 * Hidden fields are removed so stale answers from an abandoned branch are never stored.
 */
export function evaluateForm(schema: FormSchema, input: FormData): EvaluatedForm {
  const index = indexFields(schema);
  const data: FormData = {};
  const fieldState: Record<string, FieldState> = {};
  const topKeys = topLevelFields(schema).map((f) => f.key);

  for (const key of topoOrder(topKeys, index)) {
    const meta = index.get(key)!;
    const scope = { ...input, ...data };
    // Hidden earlier answers must not influence later logic
    for (const k of topKeys) if (fieldState[k] && !fieldState[k].visible) delete scope[k];
    const sectionVisible = evaluateGroup(meta.sectionVisibleWhen, scope);
    const state = resolveState(meta.field, scope, sectionVisible);
    fieldState[key] = state;
    if (!state.visible) continue;

    if (meta.field.type === "calculated" && meta.field.formula) {
      data[key] = safeCompute(meta.field.formula, scope);
    } else if (meta.field.type === "group") {
      data[key] = evaluateGroupItems(meta.field, input[key], scope, index, fieldState);
    } else if (input[key] !== undefined) {
      data[key] = input[key];
    }
  }

  const visibleSections = schema.sections
    .filter((s) => evaluateGroup(s.visibleWhen, data) && s.fields.some((f) => fieldState[f.key]?.visible))
    .map((s) => s.id);

  return { data, fieldState, visibleSections };
}

// ---------------------------------------------------------------------------
// Value validation
// ---------------------------------------------------------------------------

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function resolveDateToken(token: string): string {
  return token === "today" ? todayIso() : token;
}

/** Coerces + validates a single (visible) value. Returns [coercedValue, errorMessage]. */
export function validateValue(field: FormField, value: unknown, required: boolean): [unknown, string | null] {
  const v = field.validation ?? {};
  const label = field.label;

  if (field.type === "checkbox" && !field.options?.length) {
    const checked = value === true || value === "true";
    if (required && !checked) return [checked, `${label} must be checked`];
    return [checked, null];
  }

  if (isEmptyValue(value)) {
    return [undefined, required ? `${label} is required` : null];
  }

  switch (field.type) {
    case "text":
    case "textarea": {
      if (typeof value !== "string") return [value, `${label} must be text`];
      const text = value.trim();
      if (v.minLength !== undefined && text.length < v.minLength) return [text, `${label} must be at least ${v.minLength} characters`];
      if (v.maxLength !== undefined && text.length > v.maxLength) return [text, `${label} must be at most ${v.maxLength} characters`];
      if (text.length > 5000) return [text, `${label} is too long`];
      if (v.pattern) {
        try {
          if (!new RegExp(`^(?:${v.pattern})$`).test(text)) return [text, v.patternMessage || `${label} has an invalid format`];
        } catch {
          return [text, `${label} has an invalid validation pattern`];
        }
      }
      return [text, null];
    }
    case "number":
    case "calculated": {
      const num = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
      if (!Number.isFinite(num)) return [value, `${label} must be a number`];
      if (v.integer && !Number.isInteger(num)) return [num, `${label} must be a whole number`];
      if (v.min !== undefined && num < v.min) return [num, `${label} must be at least ${v.min}`];
      if (v.max !== undefined && num > v.max) return [num, `${label} must be at most ${v.max}`];
      return [num, null];
    }
    case "date": {
      if (typeof value !== "string" || !DATE_RE.test(value) || Number.isNaN(Date.parse(value))) {
        return [value, `${label} must be a valid date (YYYY-MM-DD)`];
      }
      if (v.minDate && value < resolveDateToken(v.minDate)) return [value, `${label} must be on or after ${resolveDateToken(v.minDate)}`];
      if (v.maxDate && value > resolveDateToken(v.maxDate)) {
        return [value, v.maxDate === "today" ? `${label} cannot be in the future` : `${label} must be on or before ${v.maxDate}`];
      }
      return [value, null];
    }
    case "select":
    case "radio": {
      const allowed = (field.options ?? []).map((o) => o.value);
      if (typeof value !== "string" || !allowed.includes(value)) return [value, `${label} has an invalid option`];
      return [value, null];
    }
    case "checkbox": {
      const list = Array.isArray(value) ? value : [value];
      const allowed = (field.options ?? []).map((o) => o.value);
      if (!list.every((item) => typeof item === "string" && allowed.includes(item))) return [list, `${label} has an invalid option`];
      if (v.minSelected !== undefined && list.length < v.minSelected) return [list, `Select at least ${v.minSelected} for ${label}`];
      if (v.maxSelected !== undefined && list.length > v.maxSelected) return [list, `Select at most ${v.maxSelected} for ${label}`];
      return [list, null];
    }
    case "file": {
      const list = Array.isArray(value) ? value : [value];
      if (!list.every((item) => typeof item === "string" && /^[a-f0-9]{24}$/i.test(item))) return [list, `${label} has invalid file references`];
      if (v.maxFiles !== undefined && list.length > v.maxFiles) return [list, `${label} allows at most ${v.maxFiles} files`];
      return [list, null];
    }
    default:
      return [value, null];
  }
}

export interface SubmissionResult {
  valid: boolean;
  errors: Record<string, string>;
  data: FormData;
  /** Value of the field flagged `isClaimAmount`, if any. */
  claimAmount: number | null;
  /** Every file document id referenced by the submission. */
  fileIds: string[];
}

/**
 * Full validation of a submission against a form version. Used on the client for instant feedback
 * and on the server as the source of truth. Unknown keys are dropped; hidden fields are cleared.
 */
export function validateSubmission(schema: FormSchema, input: FormData): SubmissionResult {
  const { data, fieldState } = evaluateForm(schema, input);
  const errors: Record<string, string> = {};
  const clean: FormData = {};
  const fileIds: string[] = [];
  let claimAmount: number | null = null;

  for (const field of topLevelFields(schema)) {
    const state = fieldState[field.key];
    if (!state?.visible) continue;

    if (field.type === "group") {
      const items = (data[field.key] as FormData[] | undefined) ?? [];
      if (state.required && items.length === 0) errors[field.key] = `Add at least one ${field.label} entry`;
      if (field.minItems !== undefined && items.length < field.minItems) errors[field.key] = `${field.label} needs at least ${field.minItems} entries`;
      if (field.maxItems !== undefined && items.length > field.maxItems) errors[field.key] = `${field.label} allows at most ${field.maxItems} entries`;
      clean[field.key] = items.map((item, i) => {
        const cleanItem: FormData = {};
        for (const child of field.fields ?? []) {
          const childState = fieldState[`${field.key}[${i}].${child.key}`];
          if (!childState?.visible) continue;
          const [value, error] = validateValue(child, item[child.key], childState.required);
          if (error) errors[`${field.key}[${i}].${child.key}`] = error;
          if (value !== undefined) cleanItem[child.key] = value;
          if (child.type === "file" && Array.isArray(value)) fileIds.push(...(value as string[]));
        }
        return cleanItem;
      });
      continue;
    }

    const [value, error] = validateValue(field, data[field.key], state.required);
    if (error) errors[field.key] = error;
    if (value !== undefined) clean[field.key] = value;
    if (field.type === "file" && Array.isArray(value)) fileIds.push(...(value as string[]));
    if (field.isClaimAmount && typeof value === "number") claimAmount = value;
  }

  return { valid: Object.keys(errors).length === 0, errors, data: clean, claimAmount, fileIds };
}

/** Light validation used while saving drafts: only type errors, no required checks. */
export function sanitizeDraft(schema: FormSchema, input: FormData): FormData {
  const { data } = evaluateForm(schema, input);
  return data;
}
