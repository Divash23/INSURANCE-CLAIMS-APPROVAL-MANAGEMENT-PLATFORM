/**
 * Safe arithmetic expression engine for calculated form fields.
 *
 * Grammar (recursive descent, no eval):
 *   expr   := term (("+" | "-") term)*
 *   term   := factor (("*" | "/") factor)*
 *   factor := NUMBER | "{" path "}" | "-" factor | "(" expr ")" | IDENT "(" expr ("," expr)* ")"
 *
 * Only whitelisted functions exist: min, max, round, abs, sum, count, avg.
 * `sum({items.amount})` aggregates a column of a repeatable group.
 */

export type ExprNode =
  | { type: "num"; value: number }
  | { type: "ref"; path: string }
  | { type: "neg"; arg: ExprNode }
  | { type: "bin"; op: "+" | "-" | "*" | "/"; left: ExprNode; right: ExprNode }
  | { type: "call"; name: FunctionName; args: ExprNode[] };

const FUNCTIONS = ["min", "max", "round", "abs", "sum", "count", "avg"] as const;
type FunctionName = (typeof FUNCTIONS)[number];
const AGGREGATES: FunctionName[] = ["sum", "count", "avg"];

export const MAX_EXPRESSION_LENGTH = 500;

export class ExpressionError extends Error {}

type Token =
  | { kind: "num"; value: number }
  | { kind: "ref"; path: string }
  | { kind: "ident"; name: string }
  | { kind: "op"; value: string };

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let j = i;
      while (j < input.length && /[0-9.]/.test(input[j])) j++;
      const value = Number(input.slice(i, j));
      if (Number.isNaN(value)) throw new ExpressionError(`Invalid number "${input.slice(i, j)}"`);
      tokens.push({ kind: "num", value });
      i = j;
      continue;
    }
    if (ch === "{") {
      const end = input.indexOf("}", i);
      if (end === -1) throw new ExpressionError("Unclosed field reference — missing }");
      const path = input.slice(i + 1, end).trim();
      if (!/^[a-zA-Z_][a-zA-Z0-9_]*(\.[a-zA-Z_][a-zA-Z0-9_]*)?$/.test(path)) {
        throw new ExpressionError(`Invalid field reference {${path}}`);
      }
      tokens.push({ kind: "ref", path });
      i = end + 1;
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let j = i;
      while (j < input.length && /[a-zA-Z0-9_]/.test(input[j])) j++;
      tokens.push({ kind: "ident", name: input.slice(i, j).toLowerCase() });
      i = j;
      continue;
    }
    if ("+-*/(),".includes(ch)) {
      tokens.push({ kind: "op", value: ch });
      i++;
      continue;
    }
    throw new ExpressionError(`Unexpected character "${ch}"`);
  }
  return tokens;
}

export function parseExpression(input: string): ExprNode {
  if (input.length > MAX_EXPRESSION_LENGTH) throw new ExpressionError("Formula is too long");
  const tokens = tokenize(input);
  let pos = 0;

  const peek = (): Token | undefined => tokens[pos];
  const isOp = (value: string): boolean => {
    const t = peek();
    return t?.kind === "op" && t.value === value;
  };
  const expectOp = (value: string): void => {
    if (!isOp(value)) throw new ExpressionError(`Expected "${value}"`);
    pos++;
  };

  function parseExpr(): ExprNode {
    let node = parseTerm();
    while (isOp("+") || isOp("-")) {
      const op = (tokens[pos++] as { value: "+" | "-" }).value;
      node = { type: "bin", op, left: node, right: parseTerm() };
    }
    return node;
  }

  function parseTerm(): ExprNode {
    let node = parseFactor();
    while (isOp("*") || isOp("/")) {
      const op = (tokens[pos++] as { value: "*" | "/" }).value;
      node = { type: "bin", op, left: node, right: parseFactor() };
    }
    return node;
  }

  function parseFactor(): ExprNode {
    const token = peek();
    if (!token) throw new ExpressionError("Unexpected end of formula");
    if (token.kind === "num") {
      pos++;
      return { type: "num", value: token.value };
    }
    if (token.kind === "ref") {
      pos++;
      return { type: "ref", path: token.path };
    }
    if (token.kind === "op" && token.value === "-") {
      pos++;
      return { type: "neg", arg: parseFactor() };
    }
    if (token.kind === "op" && token.value === "(") {
      pos++;
      const inner = parseExpr();
      expectOp(")");
      return inner;
    }
    if (token.kind === "ident") {
      pos++;
      if (!(FUNCTIONS as readonly string[]).includes(token.name)) {
        throw new ExpressionError(`Unknown function "${token.name}"`);
      }
      const name = token.name as FunctionName;
      expectOp("(");
      const args: ExprNode[] = [parseExpr()];
      while (isOp(",")) {
        pos++;
        args.push(parseExpr());
      }
      expectOp(")");
      if (AGGREGATES.includes(name) && (args.length !== 1 || args[0].type !== "ref")) {
        throw new ExpressionError(`${name}() takes exactly one field reference, e.g. ${name}({items.amount})`);
      }
      return { type: "call", name, args };
    }
    throw new ExpressionError("Unexpected token in formula");
  }

  const ast = parseExpr();
  if (pos !== tokens.length) throw new ExpressionError("Unexpected trailing input in formula");
  return ast;
}

/** Field references a formula depends on. `items.amount` is reported as `items.amount`. */
export function collectExpressionRefs(node: ExprNode, acc: Set<string> = new Set()): Set<string> {
  switch (node.type) {
    case "ref":
      acc.add(node.path);
      break;
    case "neg":
      collectExpressionRefs(node.arg, acc);
      break;
    case "bin":
      collectExpressionRefs(node.left, acc);
      collectExpressionRefs(node.right, acc);
      break;
    case "call":
      node.args.forEach((arg) => collectExpressionRefs(arg, acc));
      break;
    default:
      break;
  }
  return acc;
}

function toNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && !Number.isNaN(Number(value))) return Number(value);
  if (typeof value === "boolean") return value ? 1 : 0;
  return 0;
}

/** Collects the values of `group.column` across all items of a repeatable group. */
function columnValues(scope: Record<string, unknown>, path: string): unknown[] {
  const [groupKey, column] = path.split(".");
  const items = scope[groupKey];
  if (!Array.isArray(items)) return [];
  return column ? items.map((item) => (item as Record<string, unknown>)?.[column]) : items;
}

/** Evaluates a parsed expression. Missing / non-numeric values count as 0; division by zero yields 0. */
export function evaluateExpression(node: ExprNode, scope: Record<string, unknown>): number {
  switch (node.type) {
    case "num":
      return node.value;
    case "ref":
      return toNumber(scope[node.path]);
    case "neg":
      return -evaluateExpression(node.arg, scope);
    case "bin": {
      const left = evaluateExpression(node.left, scope);
      const right = evaluateExpression(node.right, scope);
      if (node.op === "+") return left + right;
      if (node.op === "-") return left - right;
      if (node.op === "*") return left * right;
      return right === 0 ? 0 : left / right;
    }
    case "call": {
      if (AGGREGATES.includes(node.name)) {
        const ref = node.args[0] as { type: "ref"; path: string };
        const values = columnValues(scope, ref.path);
        if (node.name === "count") return values.length;
        const nums = values.map(toNumber);
        const total = nums.reduce((s, n) => s + n, 0);
        return node.name === "sum" ? total : nums.length ? total / nums.length : 0;
      }
      const args = node.args.map((arg) => evaluateExpression(arg, scope));
      if (node.name === "min") return Math.min(...args);
      if (node.name === "max") return Math.max(...args);
      if (node.name === "abs") return Math.abs(args[0]);
      const digits = Math.max(0, Math.min(6, Math.trunc(args[1] ?? 0)));
      const factor = 10 ** digits;
      return Math.round(args[0] * factor) / factor;
    }
    default:
      return 0;
  }
}

/** Parse + evaluate in one go; returns null when the formula is invalid. */
export function safeCompute(formula: string, scope: Record<string, unknown>): number | null {
  try {
    const value = evaluateExpression(parseExpression(formula), scope);
    return Number.isFinite(value) ? Math.round(value * 100) / 100 : null;
  } catch {
    return null;
  }
}
