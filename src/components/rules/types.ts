import type { ConditionGroup, RuleAction } from "@shared/types";

export interface RuleRow {
  _id: string;
  name: string;
  description: string;
  productIds: Array<{ _id: string; name: string; code: string }>;
  condition: ConditionGroup;
  actions: RuleAction[];
  order: number;
  stopProcessing: boolean;
  isActive: boolean;
}

export interface ProductLite {
  _id: string;
  name: string;
  code: string;
  formId?: { _id: string; name: string } | string | null;
}

export const ACTION_LABELS: Record<RuleAction["type"], string> = {
  require_senior_approval: "Require senior approval",
  request_documents: "Request documents",
  set_flag: "Set flag",
  set_priority: "Set priority",
  add_note: "Add note",
};

export function describeAction(action: RuleAction): string {
  switch (action.type) {
    case "require_senior_approval":
      return "Require senior approval";
    case "request_documents":
      return `Request ${action.documents.map((d) => d.label || d.key).join(", ")}`;
    case "set_flag":
      return `Flag ${action.flag} = ${String(action.value)}`;
    case "set_priority":
      return `Priority → ${action.priority}`;
    case "add_note":
      return `Note: “${action.message}”`;
  }
}

export function defaultAction(type: RuleAction["type"]): RuleAction {
  switch (type) {
    case "require_senior_approval":
      return { type };
    case "request_documents":
      return { type, documents: [{ key: "", label: "" }] };
    case "set_flag":
      return { type, flag: "", value: true };
    case "set_priority":
      return { type, priority: "high" };
    case "add_note":
      return { type, message: "" };
  }
}

const SNAKE = /^[a-z][a-z0-9_]*$/;
const FLAG = /^[a-zA-Z][a-zA-Z0-9_]*$/;

/** Client-side mirror of `ruleActionSchema` so errors show before hitting the API. */
export function actionError(action: RuleAction): string | null {
  switch (action.type) {
    case "request_documents":
      if (!action.documents.length) return "Add at least one document";
      if (action.documents.some((d) => !SNAKE.test(d.key))) return "Document keys must be snake_case";
      if (action.documents.some((d) => !d.label.trim())) return "Every document needs a label";
      return null;
    case "set_flag":
      return FLAG.test(action.flag) ? null : "Flag name must start with a letter (letters, numbers, _)";
    case "add_note":
      return action.message.trim() ? null : "Note text is required";
    default:
      return null;
  }
}
