import { describeGroup, evaluateGroup } from "./conditions";
import type { BusinessRuleDefinition, Primitive, Priority } from "./types";
import type { ClaimContext } from "./workflow-engine";

/**
 * Business rule engine. Rules are JSON (condition + whitelisted actions) evaluated in `order`.
 * Actions only ever produce data (flags, document requests, priority, notes) — they cannot run code.
 * Flags set by earlier rules are visible to later rules, which lets admins chain rules.
 */

export interface RuleOutcome {
  matched: Array<{ id?: string; name: string; reason: string }>;
  flags: Record<string, Primitive>;
  priority: Priority | null;
  requestedDocuments: Array<{ key: string; label: string; ruleName: string }>;
  notes: string[];
}

export function evaluateRules(rules: BusinessRuleDefinition[], baseContext: ClaimContext): RuleOutcome {
  const outcome: RuleOutcome = { matched: [], flags: {}, priority: null, requestedDocuments: [], notes: [] };
  const context: ClaimContext = { ...baseContext, flags: { ...baseContext.flags } };

  for (const rule of [...rules].sort((a, b) => a.order - b.order)) {
    if (!evaluateGroup(rule.condition, context)) continue;
    outcome.matched.push({ id: rule.id, name: rule.name, reason: describeGroup(rule.condition) });

    for (const action of rule.actions) {
      switch (action.type) {
        case "require_senior_approval":
          outcome.flags.requiresSeniorApproval = true;
          break;
        case "set_flag":
          outcome.flags[action.flag] = action.value;
          break;
        case "set_priority":
          outcome.priority = action.priority;
          context.priority = action.priority;
          break;
        case "request_documents":
          for (const doc of action.documents) {
            if (!outcome.requestedDocuments.some((d) => d.key === doc.key)) {
              outcome.requestedDocuments.push({ ...doc, ruleName: rule.name });
            }
          }
          break;
        case "add_note":
          outcome.notes.push(action.message);
          break;
        default:
          break;
      }
    }
    Object.assign(context.flags, outcome.flags);
    if (rule.stopProcessing) break;
  }
  return outcome;
}
