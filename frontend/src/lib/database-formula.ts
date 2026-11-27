/** A bounded expression interpreter. Formulas never execute JavaScript. */
import type {
  DatabaseCellValue,
  DatabaseFormulaReturnType,
} from "../types/index.ts";
export type FormulaValue = DatabaseCellValue;
export const FORBIDDEN_MEMBERS = new Set([
  "__proto__",
  "prototype",
  "constructor",
]);
export function formulaMember(value: FormulaValue, key: string): FormulaValue {
  if (FORBIDDEN_MEMBERS.has(key))
    throw new Error(`Property "${key}" is not available`);
  if (value == null) return null;
  if (key === "length" && (Array.isArray(value) || typeof value === "string"))
    return value.length;
  if ((Array.isArray(value) || typeof value === "string") && /^\d+$/.test(key))
    return value[Number(key)] ?? null;
  if (typeof value !== "object" || Array.isArray(value))
    throw new Error("Property access needs an object");
  if (!Object.prototype.hasOwnProperty.call(value, key))
    throw new Error(`Unknown property "${key}"`);
  return value[key];
}
export function formulaText(value: FormulaValue): string {
  return Array.isArray(value)
    ? value.map(formulaText).join(", ")
    : value !== null && typeof value === "object"
      ? JSON.stringify(value)
      : String(value ?? "");
}
export function formulaResultType(
  value: FormulaValue,
): Exclude<DatabaseFormulaReturnType, "auto"> | "empty" {
  if (value == null) return "empty";
  if (Array.isArray(value)) return "list";
  if (typeof value === "object") return "object";
  if (typeof value === "string")
    return /^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value) &&
      Number.isFinite(Date.parse(value))
      ? "date"
      : "text";
  return typeof value === "boolean" ? "boolean" : "number";
}
export function validateFormulaResult(
  value: FormulaValue,
  type: DatabaseFormulaReturnType = "auto",
): FormulaValue {
  if (value == null || type === "auto") return value;
  const matches =
    type === "text"
      ? typeof value === "string"
      : formulaResultType(value) === type;
  if (!matches)
    throw new Error(
      `Expected ${type}, received ${formulaResultType(value)}. Change the formula or return type.`,
    );
  return value;
}
type Node =
  | { kind: "value"; value: FormulaValue }
  | { kind: "call"; name: string; args: Node[]; method?: boolean }
  | { kind: "variable"; name: "current" | "index" }
  | { kind: "member"; object: Node; key: Node }
  | { kind: "object"; entries: [string, Node][] }
  | { kind: "binary"; op: string; left: Node; right: Node }
  | { kind: "unary"; op: string; value: Node }
  | { kind: "list"; values: Node[] };
const precedence: Record<string, number> = {
  or: 1,
  "||": 1,
  and: 2,
  "&&": 2,
  "==": 3,
  "!=": 3,
  ">": 4,
  "<": 4,
  ">=": 4,
  "<=": 4,
  "+": 5,
  "-": 5,
  "*": 6,
  "/": 6,
  "%": 6,
  "^": 7,
  "**": 7,
};
const list = (value: FormulaValue): FormulaValue[] =>
  Array.isArray(value) ? value : value == null ? [] : [value];
const text = formulaText;
const numeric = (value: FormulaValue): number => {
  const n = Number(value);
  if (!Number.isFinite(n)) throw new Error("Expected a finite number");
  return n;
};
const date = (value: FormulaValue): Date => {
  const d = new Date(text(value));
  if (Number.isNaN(d.getTime())) throw new Error("Invalid date");
  return d;
};
const empty = (value: FormulaValue) =>
  value == null || value === "" || (Array.isArray(value) && value.length === 0);

export function evaluateFormula(
  expression: string,
  property: (name: string) => FormulaValue,
  scope: { current?: FormulaValue; index?: number } = {},
): FormulaValue {
  if (!expression.trim()) return null;
  if (expression.length > 8000) throw new Error("Formula is too long");
  const tokens: string[] = [];
  const lexer =
    /\s*("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[A-Za-z_][\w]*|==|!=|>=|<=|&&|\|\||\*\*|[+\-*/%^<>!(),.:{}\[\]])/y;
  let position = 0;
  while (position < expression.trimEnd().length) {
    lexer.lastIndex = position;
    const match = lexer.exec(expression);
    if (!match) throw new Error(`Unexpected character at ${position + 1}`);
    tokens.push(match[1]);
    position = lexer.lastIndex;
    if (tokens.length > 2048) throw new Error("Formula is too complex");
  }
  let cursor = 0,
    depth = 0;
  const take = (expected: string) => {
    if (tokens[cursor++] !== expected) throw new Error(`Expected ${expected}`);
  };
  function parse(min = 0): Node {
    if (++depth > 100) throw new Error("Formula is too deeply nested");
    let left: Node;
    const token = tokens[cursor++];
    if (token == null) throw new Error("Incomplete formula");
    if (token === "-" || token === "+" || token === "!" || token === "not")
      left = { kind: "unary", op: token, value: parse(8) };
    else if (token === "(") {
      left = parse();
      take(")");
    } else if (token === "[") {
      const values: Node[] = [];
      if (tokens[cursor] !== "]") {
        do {
          values.push(parse());
        } while (tokens[cursor] === "," && ++cursor);
      }
      take("]");
      left = { kind: "list", values };
    } else if (token === "{") {
      const entries: [string, Node][] = [];
      if (tokens[cursor] !== "}") {
        do {
          const keyToken = tokens[cursor++];
          if (!keyToken || !/^[A-Za-z_"']/.test(keyToken))
            throw new Error("Expected an object property name");
          const key =
            keyToken[0] === '"'
              ? (JSON.parse(keyToken) as string)
              : keyToken[0] === "'"
                ? keyToken.slice(1, -1)
                : keyToken;
          if (FORBIDDEN_MEMBERS.has(key))
            throw new Error(`Property "${key}" is not available`);
          take(":");
          entries.push([key, parse()]);
        } while (tokens[cursor] === "," && ++cursor);
      }
      take("}");
      left = { kind: "object", entries };
    } else if (/^["']/.test(token)) {
      left = {
        kind: "value",
        value:
          token[0] === '"'
            ? (JSON.parse(token) as string)
            : token
                .slice(1, -1)
                .replace(
                  /\\(['\\nrt])/g,
                  (_, c: string) => ({ n: "\n", r: "\r", t: "\t" })[c] ?? c,
                ),
      };
    } else if (/^\d/.test(token))
      left = { kind: "value", value: numeric(token) };
    else if (["true", "false", "null"].includes(token))
      left = {
        kind: "value",
        value: token === "null" ? null : token === "true",
      };
    else if (token === "current" || token === "index")
      left = { kind: "variable", name: token };
    else if (tokens[cursor] === "(") left = call(token, []);
    else throw new Error(`Unknown name ${token}. Use prop("Property name").`);
    while (tokens[cursor] === "." || tokens[cursor] === "[") {
      if (tokens[cursor++] === "[") {
        const key = parse();
        take("]");
        left = { kind: "member", object: left, key };
      } else {
        const name = tokens[cursor++];
        if (!name || !/^[A-Za-z_]\w*$/.test(name))
          throw new Error("Expected a property or method name after .");
        if (FORBIDDEN_MEMBERS.has(name))
          throw new Error(`Property "${name}" is not available`);
        left =
          tokens[cursor] === "("
            ? { ...call(name, [left]), method: true }
            : {
                kind: "member",
                object: left,
                key: { kind: "value", value: name },
              };
      }
    }
    while ((precedence[tokens[cursor]] ?? -1) >= min) {
      const op = tokens[cursor++];
      left = {
        kind: "binary",
        op,
        left,
        right: parse(precedence[op] + (op === "^" || op === "**" ? 0 : 1)),
      };
    }
    depth--;
    return left;
  }
  function call(
    name: string,
    initial: Node[],
  ): Extract<Node, { kind: "call" }> {
    take("(");
    const args = [...initial];
    if (tokens[cursor] !== ")") {
      do {
        args.push(parse());
      } while (tokens[cursor] === "," && ++cursor);
    }
    take(")");
    return { kind: "call", name, args };
  }
  const tree = parse();
  if (cursor !== tokens.length) throw new Error(`Unexpected ${tokens[cursor]}`);
  let operations = 0;
  let currentScope = scope;
  function resultSize(value: FormulaValue): number {
    let size = 0;
    const ancestors = new Set<object>();
    const check = (item: FormulaValue, depth = 0) => {
      if (depth > 100) throw new Error("Formula result is too deeply nested");
      if (typeof item === "number" && !Number.isFinite(item))
        throw new Error("Calculation did not produce a finite number");
      size += typeof item === "string" ? item.length : 1;
      if (size > 100000 || (Array.isArray(item) && item.length > 10000))
        throw new Error("Formula result is too large");
      if (item !== null && typeof item === "object") {
        if (ancestors.has(item)) throw new Error("Circular object value");
        ancestors.add(item);
        const keys = Object.keys(item);
        if (keys.length > 10000) throw new Error("Formula result is too large");
        for (const key of keys) {
          if (FORBIDDEN_MEMBERS.has(key))
            throw new Error(`Property "${key}" is not available`);
          size += key.length;
          check((item as Record<string, FormulaValue>)[key], depth + 1);
        }
        ancestors.delete(item);
      }
    };
    check(value);
    return size;
  }
  function execute(node: Node): FormulaValue {
    if (++operations > 10000)
      throw new Error("Formula exceeded its calculation limit");
    const value = calculate(node);
    resultSize(value);
    return value;
  }
  function calculate(node: Node): FormulaValue {
    if (node.kind === "value") return node.value;
    if (node.kind === "variable") {
      if (!(node.name in currentScope))
        throw new Error(
          `${node.name} is only available inside a list operation`,
        );
      return currentScope[node.name] ?? null;
    }
    if (node.kind === "member")
      return formulaMember(execute(node.object), text(execute(node.key)));
    if (node.kind === "object")
      return Object.fromEntries(
        node.entries.map(([key, value]) => [key, execute(value)]),
      );
    if (node.kind === "list") return node.values.map(execute);
    if (node.kind === "unary") {
      const v = execute(node.value);
      return node.op === "!" || node.op === "not"
        ? !v
        : node.op === "-"
          ? -numeric(v)
          : numeric(v);
    }
    if (node.kind === "binary") {
      const a = execute(node.left);
      if (node.op === "&&" || node.op === "and")
        return Boolean(a) && Boolean(execute(node.right));
      if (node.op === "||" || node.op === "or")
        return Boolean(a) || Boolean(execute(node.right));
      const b = execute(node.right);
      switch (node.op) {
        case "+":
          return Array.isArray(a) || Array.isArray(b)
            ? [...list(a), ...list(b)]
            : typeof a === "string" || typeof b === "string"
              ? text(a) + text(b)
              : numeric(a) + numeric(b);
        case "-":
          return numeric(a) - numeric(b);
        case "*":
          return numeric(a) * numeric(b);
        case "/":
          if (numeric(b) === 0) throw new Error("Cannot divide by zero");
          return numeric(a) / numeric(b);
        case "%":
          if (numeric(b) === 0) throw new Error("Cannot divide by zero");
          return numeric(a) % numeric(b);
        case "^":
        case "**":
          return numeric(a) ** numeric(b);
        case "==":
          return JSON.stringify(a) === JSON.stringify(b);
        case "!=":
          return JSON.stringify(a) !== JSON.stringify(b);
        case ">":
          return typeof a === "number" && typeof b === "number"
            ? a > b
            : text(a) > text(b);
        case "<":
          return typeof a === "number" && typeof b === "number"
            ? a < b
            : text(a) < text(b);
        case ">=":
          return typeof a === "number" && typeof b === "number"
            ? a >= b
            : text(a) >= text(b);
        case "<=":
          return typeof a === "number" && typeof b === "number"
            ? a <= b
            : text(a) <= text(b);
      }
    }
    if (node.kind !== "call") throw new Error("Invalid expression");
    const name = node.name.toLowerCase();
    if (["map", "filter", "find", "some", "every"].includes(name)) {
      if (node.args.length !== 2)
        throw new Error(
          `${node.name} needs a list and an expression using current`,
        );
      const values = execute(node.args[0]);
      if (!Array.isArray(values)) throw new Error(`${node.name} needs a list`);
      const evaluateItem = (current: FormulaValue, index: number) => {
        const outer = currentScope;
        currentScope = { current, index };
        try {
          return execute(node.args[1]);
        } finally {
          currentScope = outer;
        }
      };
      if (name === "map") {
        let size = 1;
        return values.map((item, index) => {
          const value = evaluateItem(item, index);
          size += resultSize(value) + String(index).length;
          if (size > 100000) throw new Error("Formula result is too large");
          return value;
        });
      }
      if (name === "filter")
        return values.filter((item, index) =>
          Boolean(evaluateItem(item, index)),
        );
      if (name === "find")
        return (
          values.find((item, index) => Boolean(evaluateItem(item, index))) ??
          null
        );
      if (name === "some")
        return values.some((item, index) => Boolean(evaluateItem(item, index)));
      return values.every((item, index) => Boolean(evaluateItem(item, index)));
    }
    if (name === "if") {
      if (node.args.length !== 3)
        throw new Error("if needs condition, true value, false value");
      return execute(node.args[0])
        ? execute(node.args[1])
        : execute(node.args[2]);
    }
    if (name === "ifs") {
      for (let i = 0; i + 1 < node.args.length; i += 2)
        if (execute(node.args[i])) return execute(node.args[i + 1]);
      return node.args.length % 2
        ? execute(node.args[node.args.length - 1])
        : null;
    }
    const args = node.args.map(execute),
      [a = null, b = null, c = null] = args;
    const flattened = args.flatMap(list);
    switch (name) {
      case "prop":
        return node.method
          ? formulaMember(
              a !== null &&
                typeof a === "object" &&
                !Array.isArray(a) &&
                Object.prototype.hasOwnProperty.call(a, "properties")
                ? a.properties
                : a,
              text(b),
            )
          : property(text(a));
      case "keys":
      case "values": {
        if (!a || typeof a !== "object" || Array.isArray(a))
          throw new Error(`${node.name} needs an object`);
        const keys = Object.getOwnPropertyNames(a).filter(
          (key) => !FORBIDDEN_MEMBERS.has(key),
        );
        return name === "keys"
          ? keys
          : keys.map((key) => formulaMember(a, key));
      }
      case "empty":
        return empty(a);
      case "length":
        return Array.isArray(a) ? a.length : text(a).length;
      case "format":
        return text(a);
      case "tonumber":
        return numeric(a);
      case "abs":
        return Math.abs(numeric(a));
      case "round": {
        const power = 10 ** Math.max(0, Math.min(10, Number(b) || 0));
        return Math.round(numeric(a) * power) / power;
      }
      case "ceil":
        return Math.ceil(numeric(a));
      case "floor":
        return Math.floor(numeric(a));
      case "sqrt":
        return Math.sqrt(numeric(a));
      case "pow":
        return numeric(a) ** numeric(b);
      case "mod":
        if (numeric(b) === 0) throw new Error("Cannot divide by zero");
        return numeric(a) % numeric(b);
      case "min":
        return flattened.length ? Math.min(...flattened.map(numeric)) : null;
      case "max":
        return flattened.length ? Math.max(...flattened.map(numeric)) : null;
      case "sum":
        return flattened.reduce<number>(
          (sum, value) => sum + numeric(value),
          0,
        );
      case "average":
      case "mean":
        return flattened.length
          ? flattened.reduce<number>((sum, value) => sum + numeric(value), 0) /
              flattened.length
          : null;
      case "concat":
        return args.some(Array.isArray) ? flattened : args.map(text).join("");
      case "contains":
      case "includes":
        return Array.isArray(a)
          ? a.some((value) => JSON.stringify(value) === JSON.stringify(b))
          : text(a).includes(text(b));
      case "startswith":
        return text(a).startsWith(text(b));
      case "endswith":
        return text(a).endsWith(text(b));
      case "lower":
        return text(a).toLowerCase();
      case "upper":
        return text(a).toUpperCase();
      case "trim":
        return text(a).trim();
      case "substring":
      case "slice":
        return Array.isArray(a)
          ? a.slice(Number(b) || 0, c == null ? undefined : Number(c))
          : text(a).slice(Number(b) || 0, c == null ? undefined : Number(c));
      case "replace":
        return text(a).replace(text(b), text(c));
      case "replaceall": {
        const parts = text(a).split(text(b));
        if (
          text(a).length + Math.max(0, parts.length - 1) * text(c).length >
          100000
        )
          throw new Error("Formula result is too large");
        return parts.join(text(c));
      }
      case "split":
        return text(a).split(text(b));
      case "join":
        return list(a).map(text).join(text(b));
      case "first":
        return list(a)[0] ?? null;
      case "last": {
        const values = list(a);
        return values[values.length - 1] ?? null;
      }
      case "at":
        return (
          list(a)[Number(b) < 0 ? list(a).length + Number(b) : Number(b)] ??
          null
        );
      case "unique":
        return [
          ...new Map(
            list(a).map((value) => [JSON.stringify(value), value]),
          ).values(),
        ];
      case "sort":
        return [...list(a)].sort((x, y) =>
          typeof x === "number" && typeof y === "number"
            ? x - y
            : text(x).localeCompare(text(y)),
        );
      case "reverse":
        return [...list(a)].reverse();
      case "flat":
        return list(a).flat();
      case "now":
        return new Date().toISOString();
      case "today": {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      }
      case "parsedate":
        return date(a).toISOString();
      case "timestamp":
        return date(a).getTime();
      case "fromtimestamp":
        return new Date(numeric(a)).toISOString();
      case "year":
        return date(a).getFullYear();
      case "month":
        return date(a).getMonth() + 1;
      case "day":
        return date(a).getDay() || 7;
      case "date":
        return date(a).getDate();
      case "hour":
        return date(a).getHours();
      case "minute":
        return date(a).getMinutes();
      case "dateadd":
      case "datesubtract": {
        const d = date(a),
          amount = numeric(b) * (name === "datesubtract" ? -1 : 1),
          unit = text(c).replace(/s$/, "");
        if (unit === "year") d.setFullYear(d.getFullYear() + amount);
        else if (unit === "month") d.setMonth(d.getMonth() + amount);
        else if (unit === "day" || unit === "week")
          d.setDate(d.getDate() + amount * (unit === "week" ? 7 : 1));
        else if (unit === "hour") d.setHours(d.getHours() + amount);
        else if (unit === "minute") d.setMinutes(d.getMinutes() + amount);
        else
          throw new Error("Use years, months, weeks, days, hours, or minutes");
        return d.toISOString();
      }
      case "datebetween": {
        const unit = text(c).replace(/s$/, "");
        if (unit === "month" || unit === "year") {
          const months =
            (date(a).getFullYear() - date(b).getFullYear()) * 12 +
            date(a).getMonth() -
            date(b).getMonth();
          return unit === "year" ? Math.trunc(months / 12) : months;
        }
        const scale = {
          week: 604800000,
          day: 86400000,
          hour: 3600000,
          minute: 60000,
          second: 1000,
        }[unit];
        if (!scale) throw new Error("Unknown date unit");
        return Math.trunc((date(a).getTime() - date(b).getTime()) / scale);
      }
      case "formatdate": {
        const d = date(a),
          pad = (n: number) => String(n).padStart(2, "0");
        return text(b || "YYYY-MM-DD").replace(
          /YYYY|MMMM|MMM|MM|DD|HH|mm|dddd/g,
          (token) =>
            ({
              YYYY: String(d.getFullYear()),
              MMMM: d.toLocaleDateString(undefined, { month: "long" }),
              MMM: d.toLocaleDateString(undefined, { month: "short" }),
              MM: pad(d.getMonth() + 1),
              DD: pad(d.getDate()),
              HH: pad(d.getHours()),
              mm: pad(d.getMinutes()),
              dddd: d.toLocaleDateString(undefined, { weekday: "long" }),
            })[token]!,
        );
      }
      default:
        throw new Error(`Unknown function ${node.name}`);
    }
  }
  const result = execute(tree);
  if (typeof result === "number" && !Number.isFinite(result))
    throw new Error("Calculation did not produce a finite number");
  return result;
}
