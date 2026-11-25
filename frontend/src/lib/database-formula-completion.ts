import {
  evaluateFormula,
  formulaMember,
  formulaResultType,
  FORBIDDEN_MEMBERS,
  type FormulaValue,
} from "./database-formula.ts";

export interface FormulaSuggestion {
  id: string;
  label: string;
  detail: string;
  insert: string;
  start: number;
  end: number;
}
type Kind = ReturnType<typeof formulaResultType>;
const functions: {
  name: string;
  detail: string;
  accepts?: Kind[];
  noArgs?: boolean;
}[] = [
  ...["if", "ifs", "prop"].map((name) => ({
    name,
    detail:
      name === "prop" ? "Read a property" : "Choose a result conditionally",
  })),
  ...["empty", "format"].map((name) => ({
    name,
    detail: name === "empty" ? "Check for an empty value" : "Convert to text",
    accepts: [
      "number",
      "boolean",
      "text",
      "date",
      "list",
      "object",
      "empty",
    ] as Kind[],
    noArgs: true,
  })),
  ...["abs", "round", "ceil", "floor", "sqrt", "pow", "mod"].map((name) => ({
    name,
    detail: "Number calculation",
    accepts: ["number"] as Kind[],
    noArgs: ["abs", "ceil", "floor", "sqrt"].includes(name),
  })),
  ...["min", "max", "sum", "average", "mean"].map((name) => ({
    name,
    detail: "Aggregate numbers",
    accepts: ["list", "number"] as Kind[],
    noArgs: true,
  })),
  ...["contains", "includes", "slice", "concat"].map((name) => ({
    name,
    detail: "Work with text or lists",
    accepts: ["text", "date", "list"] as Kind[],
  })),
  ...[
    "startsWith",
    "endsWith",
    "lower",
    "upper",
    "trim",
    "substring",
    "replace",
    "replaceAll",
    "split",
    "toNumber",
  ].map((name) => ({
    name,
    detail: "Work with text",
    accepts: ["text", "date"] as Kind[],
    noArgs: ["lower", "upper", "trim", "toNumber"].includes(name),
  })),
  ...[
    "first",
    "last",
    "at",
    "join",
    "unique",
    "sort",
    "reverse",
    "flat",
    "map",
    "filter",
    "find",
    "some",
    "every",
  ].map((name) => ({
    name,
    detail: ["map", "filter", "find", "some", "every"].includes(name)
      ? "Use current and index for each list item"
      : "Work with a list",
    accepts: ["list"] as Kind[],
    noArgs: ["first", "last", "unique", "sort", "reverse", "flat"].includes(
      name,
    ),
  })),
  {
    name: "length",
    detail: "Count items or characters",
    accepts: ["list", "text", "date"],
    noArgs: true,
  },
  ...["now", "today", "parseDate", "fromTimestamp"].map((name) => ({
    name,
    detail: "Create a date",
    noArgs: ["now", "today"].includes(name),
  })),
  ...[
    "formatDate",
    "dateAdd",
    "dateSubtract",
    "dateBetween",
    "year",
    "month",
    "day",
    "date",
    "hour",
    "minute",
    "timestamp",
  ].map((name) => ({
    name,
    detail: "Work with a date",
    accepts: ["date"] as Kind[],
    noArgs: [
      "year",
      "month",
      "day",
      "date",
      "hour",
      "minute",
      "timestamp",
    ].includes(name),
  })),
  ...["keys", "values"].map((name) => ({
    name,
    detail: "Read object fields",
    accepts: ["object"] as Kind[],
    noArgs: true,
  })),
];

/** Find the last receiver without consuming surrounding calls, operators or quoted keys. */
function receiverStart(source: string): number {
  let depth = 0;
  for (let index = source.length - 1; index >= 0; index--) {
    const char = source[index];
    if (char === '"' || char === "'") {
      const quote = char;
      while (--index >= 0) {
        if (source[index] !== quote) continue;
        let escapes = 0;
        for (let back = index - 1; back >= 0 && source[back] === "\\"; back--)
          escapes++;
        if (escapes % 2 === 0) break;
      }
      continue;
    }
    if (")]}".includes(char)) depth++;
    else if ("([{".includes(char)) {
      if (depth) depth--;
      else return index + 1;
    } else if (
      !depth &&
      (/[,+\-*/%^<>=!&|?:]/.test(char) ||
        (/\s/.test(char) &&
          /\b(?:and|or|not)\s*$/.test(source.slice(0, index + 1))))
    )
      return index + 1;
  }
  return 0;
}
function listScope(
  source: string,
  property: (name: string) => FormulaValue,
): { current?: FormulaValue; index?: number } {
  const frames: number[] = [];
  let quote = "";
  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    if (quote) {
      if (char === "\\") index++;
      else if (char === quote) quote = "";
    } else if (char === '"' || char === "'") quote = char;
    else if (char === "(") frames.push(index);
    else if (char === ")") frames.pop();
  }
  let scope: { current?: FormulaValue; index?: number } = {};
  for (const frame of frames) {
    const call = source
      .slice(0, frame)
      .match(/\b(map|filter|find|some|every)\s*$/i);
    if (!call) continue;
    const nameStart = frame - call[0].length;
    let receiver = source.slice(0, nameStart).trimEnd();
    if (receiver.endsWith(".")) receiver = receiver.slice(0, -1);
    else {
      const argumentsText = source.slice(frame + 1);
      let depth = 0,
        quote = "",
        comma = -1;
      for (let index = 0; index < argumentsText.length; index++) {
        const char = argumentsText[index];
        if (quote) {
          if (char === "\\") index++;
          else if (char === quote) quote = "";
        } else if (char === '"' || char === "'") quote = char;
        else if ("([{".includes(char)) depth++;
        else if (")]}".includes(char)) depth--;
        else if (char === "," && depth === 0) {
          comma = index;
          break;
        }
      }
      if (comma < 0) continue;
      receiver = argumentsText.slice(0, comma);
    }
    try {
      const values = evaluateFormula(
        receiver.slice(receiverStart(receiver)).trim(),
        property,
        scope,
      );
      if (Array.isArray(values))
        scope = { current: values[0] ?? null, index: 0 };
    } catch {
      /* Incomplete receivers keep their outer scope. */
    }
  }
  return scope;
}

export function formulaSuggestions(
  expression: string,
  caret: number,
  properties: string[],
  property: (name: string) => FormulaValue,
): FormulaSuggestion[] {
  if (expression.length > 8000) return [];
  const before = expression.slice(0, caret);
  const wordEnd =
    caret +
    (expression.slice(caret).match(/^[\p{L}\p{N}_]*/u)?.[0].length ?? 0);
  const scope = listScope(before, property);
  const suggestions: FormulaSuggestion[] = [];
  const add = (
    label: string,
    detail: string,
    insert: string,
    start: number,
    end = wordEnd,
  ) => {
    const id = `${start}:${label}`;
    if (end === wordEnd && expression[end] === "(")
      insert = insert.replace(/\(\)?$/, "");
    if (!suggestions.some((item) => item.id === id))
      suggestions.push({ id, label, detail, insert, start, end });
  };
  const quoted = before.match(/\bprop\(\s*(["'])([^"']*)$/);
  if (quoted) {
    const start = caret - quoted[2].length - 1;
    let end = caret;
    while (
      end < expression.length &&
      expression[end] !== quoted[1] &&
      expression[end] !== "\n"
    )
      end++;
    if (expression[end] === quoted[1]) end++;
    if (expression[end] === ")") end++;
    let names = properties;
    const callStart = before.length - quoted[0].length;
    const receiver = before.slice(0, callStart).trimEnd();
    if (receiver.endsWith(".")) {
      try {
        const source = receiver.slice(0, -1);
        const value = evaluateFormula(
          source.slice(receiverStart(source)),
          property,
          scope,
        );
        if (value && typeof value === "object" && !Array.isArray(value))
          names = Object.getOwnPropertyNames(
            Object.prototype.hasOwnProperty.call(value, "properties")
              ? (value.properties as object)
              : value,
          );
      } catch {
        return [];
      }
    }
    for (const name of names.filter((name) =>
      name.toLocaleLowerCase().includes(quoted[2].toLocaleLowerCase()),
    ))
      add(name, "Property", `${JSON.stringify(name)})`, start, end);
    return suggestions.slice(0, 50);
  }
  const member = before.match(/\.([\p{L}_][\p{L}\p{N}_]*|)$/u);
  if (member) {
    const dot = caret - member[0].length;
    const source = before.slice(0, dot);
    let value: FormulaValue;
    try {
      value = evaluateFormula(
        source.slice(receiverStart(source)).trim(),
        property,
        scope,
      );
    } catch {
      return [];
    }
    const prefix = member[1].toLocaleLowerCase();
    if (value && typeof value === "object" && !Array.isArray(value)) {
      for (const key of Object.getOwnPropertyNames(value)
        .filter(
          (key) =>
            !FORBIDDEN_MEMBERS.has(key) &&
            key.toLocaleLowerCase().includes(prefix),
        )
        .slice(0, 50)) {
        let detail = "Object field";
        try {
          detail = formulaResultType(formulaMember(value, key));
        } catch {
          /* Fields with formula errors remain discoverable. */
        }
        add(
          key,
          detail,
          /^[A-Za-z_]\w*$/.test(key) ? key : `[${JSON.stringify(key)}]`,
          /^[A-Za-z_]\w*$/.test(key) ? dot + 1 : dot,
        );
      }
      if ("prop".startsWith(prefix))
        add("prop", "Read a field by name", "prop(", dot + 1);
    }
    const kind = formulaResultType(value);
    for (const fn of functions.filter(
      (fn) =>
        fn.accepts?.includes(kind) &&
        fn.name.toLocaleLowerCase().startsWith(prefix),
    ))
      add(
        `${fn.name}()`,
        fn.detail,
        `${fn.name}(${fn.noArgs ? ")" : ""}`,
        dot + 1,
      );
    return suggestions.slice(0, 50);
  }
  // Do not interrupt ordinary string literals with code suggestions.
  const strings =
    before.match(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|["']/g) ?? [];
  if (strings.some((token) => token === '"' || token === "'")) return [];
  const word = before.match(/[\p{L}_][\p{L}\p{N}_]*$/u)?.[0] ?? "";
  if (!word && before.trim() && !/[([,:+\-*/=<>!&|]\s*$/.test(before))
    return [];
  const start = caret - word.length;
  const prefix = word.toLocaleLowerCase();
  if ("current" in scope) {
    for (const name of ["current", "index"] as const)
      if (name.startsWith(prefix))
        add(
          name,
          name === "current"
            ? `${formulaResultType(scope.current ?? null)} · current list item`
            : "Number · current list position",
          name,
          start,
        );
  }
  for (const name of properties.filter((name) =>
    name.toLocaleLowerCase().includes(prefix),
  ))
    add(name, "Property", `prop(${JSON.stringify(name)})`, start);
  for (const fn of functions.filter((fn) =>
    fn.name.toLocaleLowerCase().startsWith(prefix),
  ))
    add(
      `${fn.name}()`,
      fn.detail,
      `${fn.name}(${fn.noArgs && !fn.accepts ? ")" : ""}`,
      start,
    );
  for (const name of ["true", "false", "null"])
    if (name.startsWith(prefix))
      add(name, name === "null" ? "Empty" : "Checkbox", name, start);
  return suggestions.slice(0, 50);
}
