import { test } from "node:test";
import assert from "node:assert/strict";
import {
  evaluateFormula,
  formulaResultType,
  validateFormulaResult,
} from "../../src/lib/database-formula.ts";
import { formulaSuggestions } from "../../src/lib/database-formula-completion.ts";
import {
  cellValue,
  displayValue,
  formulaPropertyResolver,
  matchesFilter,
} from "../../src/lib/database-model.ts";

const values = {
  Name: "Write notes",
  Estimate: 3,
  Owner: {
    name: "Ada",
    "Full name": "Ada Lovelace",
    profile: { active: true },
  },
  Projects: [
    { Name: "Alpha", Budget: 10, Tasks: [{ Hours: 2 }] },
    { Name: "Beta", Budget: 0, Tasks: [] },
  ],
};
const prop = (name) => values[name] ?? null;
const suggest = (source, caret = source.length) =>
  formulaSuggestions(source, caret, Object.keys(values), prop);
const insert = (source, suggestion) =>
  source.slice(0, suggestion.start) +
  suggestion.insert +
  source.slice(suggestion.end);

test("object literals and dot/bracket access preserve nested values and computed keys", () => {
  assert.equal(evaluateFormula('prop("Owner").profile.active', prop), true);
  assert.equal(
    evaluateFormula('prop("Owner")["Full name"]', prop),
    "Ada Lovelace",
  );
  assert.equal(
    evaluateFormula('prop("Owner").prop("Full name")', prop),
    "Ada Lovelace",
  );
  assert.equal(evaluateFormula('prop("Projects")[1].Name', prop), "Beta");
  assert.equal(
    evaluateFormula(
      "{ score: 2 + 3, nested: { tags: [true, 4] } }.nested.tags[0]",
      prop,
    ),
    true,
  );
  assert.equal(evaluateFormula('{ score: 5 }["sc" + "ore"]', prop), 5);
  assert.deepEqual(evaluateFormula('prop("Owner").keys()', prop), [
    "name",
    "Full name",
    "profile",
  ]);
  assert.deepEqual(
    evaluateFormula("{ active: true, amount: 3 }.values()", prop),
    [true, 3],
  );
  assert.equal(evaluateFormula("null.missing", prop), null);
  assert.throws(
    () => evaluateFormula('prop("Owner").missing', prop),
    /Unknown property/,
  );
});

test("list expressions scope current/index and restore the outer item after nested operations", () => {
  assert.deepEqual(
    evaluateFormula(
      'prop("Projects").filter(current.Budget > 0).map(current.Name)',
      prop,
    ),
    ["Alpha"],
  );
  assert.deepEqual(
    evaluateFormula(
      'map(prop("Projects"), { name: current.Name, position: index })',
      prop,
    ),
    [
      { name: "Alpha", position: 0 },
      { name: "Beta", position: 1 },
    ],
  );
  assert.equal(
    evaluateFormula('prop("Projects").find(current.Budget == 0).Name', prop),
    "Beta",
  );
  assert.equal(
    evaluateFormula('prop("Projects").some(current.Budget > 0)', prop),
    true,
  );
  assert.equal(
    evaluateFormula('prop("Projects").every(current.Budget > 0)', prop),
    false,
  );
  assert.deepEqual(
    evaluateFormula(
      'prop("Projects").map({ hours: current.Tasks.map(current.Hours).sum(), name: current.Name })',
      prop,
    ),
    [
      { hours: 2, name: "Alpha" },
      { hours: 0, name: "Beta" },
    ],
  );
  assert.throws(() => evaluateFormula("current.Name", prop), /inside a list/);
  assert.throws(() => evaluateFormula("1.map(current)", prop), /needs a list/);
});

test("structured calculations retain validation and size/operation limits", () => {
  for (const source of [
    "{}.constructor",
    '{ "__proto__": 3 }',
    'prop("Owner")["prototype"]',
    'prop("Owner")["toString"]',
    "{ x: 1 / 0 }",
    'prop("Owner").name()',
  ]) {
    assert.throws(() => evaluateFormula(source, prop));
  }
  const circular = {};
  circular.self = circular;
  assert.throws(
    () => evaluateFormula('prop("Loop")', () => circular),
    /Circular/,
  );
  assert.throws(
    () =>
      evaluateFormula('prop("Items").map({ x: prop("Text") })', (name) =>
        name === "Items" ? Array(500).fill(0) : "x".repeat(1000),
      ),
    /too large/,
  );
  assert.throws(
    () =>
      evaluateFormula('prop("Items").map(current + 1)', () =>
        Array(5000).fill(1),
      ),
    /calculation limit/,
  );
});

test("return type checks preserve text, booleans, dates, objects and nested typed lists", () => {
  for (const [source, type, expected] of [
    ['"Hello"', "text", "Hello"],
    ["true", "boolean", true],
    ["2 + 3", "number", 5],
    ['"2026-11-25"', "date", "2026-11-25"],
    ["{ score: 5 }", "object", { score: 5 }],
    [
      "[1, true, { score: 5 }, [null, 4]]",
      "list",
      [1, true, { score: 5 }, [null, 4]],
    ],
  ]) {
    const formula = {
      id: "result",
      name: "Result",
      type: "formula",
      formula: source,
      formulaReturnType: type,
    };
    const row = { id: "r", properties: JSON.stringify({ cells: {} }) };
    assert.deepEqual(cellValue(row, formula, [formula], new Map()), expected);
    assert.equal(formulaResultType(expected), type);
    assert.deepEqual(validateFormulaResult(expected, "auto"), expected);
  }
  assert.equal(validateFormulaResult("2026-11-25", "text"), "2026-11-25");
  assert.equal(
    displayValue("2026-11-25", { type: "formula", formulaReturnType: "text" }),
    "2026-11-25",
  );
  assert.equal(validateFormulaResult(null, "number"), null);
  assert.throws(
    () => validateFormulaResult(5, "text"),
    /Expected text, received number/,
  );
  assert.throws(
    () => validateFormulaResult("no date", "date"),
    /Expected date/,
  );
  assert.throws(() => validateFormulaResult("1", "date"), /Expected date/);
  assert.equal(displayValue({ score: 5 }), '{"score":5}');
  assert.equal(displayValue([true, 3, { score: 5 }]), 'Yes, 3, {"score":5}');
  const field = {
    id: "data",
    name: "Data",
    type: "formula",
    formula: "[null, true, { score: 5 }]",
  };
  assert.equal(
    matchesFilter(
      { id: "r", properties: '{"cells":{}}' },
      { propertyId: "data", operator: "contains", value: "score" },
      [field],
      new Map(),
    ),
    true,
  );
});

test("relation records expose schema fields lazily with cycle and workspace protection", () => {
  const formula = {
    id: "result",
    name: "Result",
    type: "formula",
    formula: 'prop("Projects").map(current.Budget * 2)',
  };
  const relation = {
    id: "projects",
    name: "Projects",
    type: "relation",
    relation: { databaseId: "db" },
  };
  const source = {
    id: "r",
    workspace_id: "studio",
    properties: JSON.stringify({
      text: "Task",
      cells: { projects: ["p", "p", "foreign", "unrelated"] },
    }),
  };
  const schema = [relation, formula];
  const targetSchema = [
    { id: "budget", name: "Budget", type: "number" },
    {
      id: "broken",
      name: "Broken",
      type: "formula",
      formula: 'prop("Broken")',
    },
  ];
  const blocks = new Map([
    [
      "db",
      {
        id: "db",
        workspace_id: "studio",
        properties: JSON.stringify({ schema: targetSchema }),
      },
    ],
    [
      "p",
      {
        id: "p",
        parent_id: "db",
        workspace_id: "studio",
        properties: '{"text":"Alpha","cells":{"budget":10}}',
      },
    ],
    [
      "foreign",
      {
        id: "foreign",
        parent_id: "db",
        workspace_id: "other",
        properties: '{"cells":{"budget":100}}',
      },
    ],
    [
      "unrelated",
      {
        id: "unrelated",
        parent_id: "elsewhere",
        workspace_id: "studio",
        properties: '{"cells":{"budget":100}}',
      },
    ],
  ]);
  assert.deepEqual(cellValue(source, formula, schema, blocks), [20]);
  assert.equal(
    cellValue(
      source,
      { ...formula, formula: 'prop("Projects").first().prop("Budget")' },
      schema,
      blocks,
    ),
    10,
  );
  assert.equal(
    cellValue(
      source,
      { ...formula, formula: 'prop("Projects")[0].properties.Budget' },
      schema,
      blocks,
    ),
    10,
  );
  assert.equal(
    cellValue(
      source,
      { ...formula, formula: 'prop("Projects").first().Name' },
      schema,
      blocks,
    ),
    "Alpha",
  );
  assert.throws(
    () =>
      cellValue(
        source,
        { ...formula, formula: 'prop("Projects")[0].Broken' },
        schema,
        blocks,
      ),
    /Circular/,
  );
  const emptySource = { ...source, properties: '{"text":"Empty","cells":{}}' };
  const resolver = formulaPropertyResolver(
    emptySource,
    formula,
    schema,
    blocks,
    new Set(),
    true,
  );
  assert.ok(
    formulaSuggestions(
      'prop("Projects").first().',
      25,
      ["Projects"],
      resolver,
    ).some((item) => item.label === "Budget"),
  );
});

test("autocomplete suggests the current object fields and methods suited to its type", () => {
  assert.ok(
    suggest('prop("Owner").').some(
      (item) => item.label === "profile" && item.detail === "object",
    ),
  );
  const spaced = suggest('prop("Owner").Full').find(
    (item) => item.label === "Full name",
  );
  assert.equal(
    insert('prop("Owner").Full', spaced),
    'prop("Owner")["Full name"]',
  );
  assert.ok(
    suggest('prop("Estimate").').some((item) => item.label === "round()"),
  );
  assert.ok(
    !suggest('prop("Estimate").').some((item) => item.label === "upper()"),
  );
  assert.ok(
    suggest('prop("Owner").name.').some((item) => item.label === "upper()"),
  );
  assert.ok(
    !suggest('prop("Owner").name.').some((item) => item.label === "sum()"),
  );
  assert.deepEqual(suggest('"ordinary text'), []);
  assert.ok(suggest('prop("Est').some((item) => item.label === "Estimate"));
});

test("autocomplete understands scoped list items, nested lists and unfinished outer expressions", () => {
  for (const source of [
    'prop("Projects").map(current.',
    'map(prop("Projects"), current.',
    'if(true, prop("Projects").filter(current.',
    "[{x: 1}].map(current.",
  ]) {
    assert.ok(
      suggest(source).some(
        (item) => item.label === (source.startsWith("[") ? "x" : "Budget"),
      ),
      source,
    );
  }
  assert.ok(
    suggest('prop("Projects").map(current.Tasks.map(current.').some(
      (item) => item.label === "Hours",
    ),
  );
  assert.ok(
    suggest('prop("Projects").map(cur').some(
      (item) => item.label === "current",
    ),
  );
  assert.ok(!suggest("cur").some((item) => item.label === "current"));
  assert.ok(
    suggest('if(true, prop("Owner").').some((item) => item.label === "profile"),
  );
  assert.ok(
    suggest('prop("Owner").prop("Fu').some(
      (item) => item.label === "Full name",
    ),
  );
});

test("autocomplete replaces complete identifiers at the caret and keeps the remaining expression", () => {
  const expression = 'prop("Owner").profile.active';
  const caret = expression.indexOf("profile") + 3;
  assert.equal(
    insert(
      expression,
      suggest(expression, caret).find((item) => item.label === "profile"),
    ),
    expression,
  );
  const quoted = 'prop("Estimate") * 2';
  const propertyCaret = quoted.indexOf("Estimate") + 3;
  assert.equal(
    insert(
      quoted,
      suggest(quoted, propertyCaret).find((item) => item.label === "Estimate"),
    ),
    quoted,
  );
  const duplicate = formulaSuggestions("Na", 2, ["Name", "Name"], prop);
  assert.equal(duplicate.filter((item) => item.label === "Name").length, 1);
  const method = 'prop("Estimate").round(2)';
  assert.equal(
    insert(
      method,
      suggest(method, method.indexOf("round") + 3).find(
        (item) => item.label === "round()",
      ),
    ),
    method,
  );
  assert.ok(
    suggest('true and prop("Owner").').some((item) => item.label === "profile"),
  );
  const unicode = 'prop("Object").Конт';
  const suggestions = formulaSuggestions(
    unicode,
    unicode.length,
    ["Object", "Контекст"],
    () => ({ Контекст: "Дом" }),
  );
  const completed = insert(
    unicode,
    suggestions.find((item) => item.label === "Контекст"),
  );
  assert.equal(completed, 'prop("Object")["Контекст"]');
  assert.equal(
    evaluateFormula(completed, () => ({ Контекст: "Дом" })),
    "Дом",
  );
  assert.ok(
    formulaSuggestions("Конт", 4, ["Контекст"], prop).some(
      (item) => item.label === "Контекст",
    ),
  );
});
