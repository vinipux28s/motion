import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluateFormula } from "../../src/lib/database-formula.ts";
import {
  aggregate,
  cellValue,
  createView,
  databaseProperties,
  matchesFilter,
  visibleRows,
} from "../../src/lib/database-model.ts";
const base = {
  workspace_id: "studio",
  created_at: "2026-01-01T12:00:00Z",
  updated_at: "2026-01-02T12:00:00Z",
  position: 0,
};
const row = (id, cells, text = id, parent_id = "tasks") => ({
  ...base,
  id,
  parent_id,
  type: "page",
  properties: JSON.stringify({ text, databaseRow: true, cells }),
});
const database = (id, schema) => ({
  ...base,
  id,
  type: "database",
  parent_id: "page",
  properties: JSON.stringify({ title: id, schema }),
});

test("formulas preserve precedence, lazy branches, strings, lists and dates", () => {
  const prop = (name) =>
    ({ Estimate: 3, Name: "Task", Tags: ["Home", "Work"] })[name] ?? null;
  assert.equal(evaluateFormula('prop("Estimate") * (2 + 4) ^ 2', prop), 108);
  assert.equal(
    evaluateFormula('if(empty(prop("Missing")), "Empty", 1 / 0)', prop),
    "Empty",
  );
  assert.equal(evaluateFormula("false and (1 / 0 > 0)", prop), false);
  assert.equal(evaluateFormula("ifs(false, 1, true, 2, 3)", prop), 2);
  assert.deepEqual(
    evaluateFormula("[3, 1, 3, 2].unique().sort()", prop),
    [1, 2, 3],
  );
  assert.equal(
    evaluateFormula('prop("Tags").join(" / ")', prop),
    "Home / Work",
  );
  assert.equal(
    evaluateFormula(
      'dateBetween(parseDate("2026-02-03"), parseDate("2026-02-01"), "days")',
      prop,
    ),
    2,
  );
  assert.equal(
    evaluateFormula(
      'formatDate(dateAdd("2026-01-01", 2, "months"), "YYYY-MM-DD")',
      prop,
    ),
    "2026-03-01",
  );
});

test("formula interpreter rejects scripts, cyclic expressions, invalid arithmetic and oversized input", () => {
  for (const expression of [
    "window.alert(1)",
    'eval("1")',
    'constructor("x")',
    "1/0",
    "sqrt(-1)",
    "[sqrt(-1)]",
    '"x".replaceAll("x", "x" + "x")' +
      '.replaceAll("x", "xxxxxxxxxxxxxxxx")'.repeat(10),
    "2 ** 9999",
    'prop("x"); alert(1)',
    "(".repeat(110) + "1" + ")".repeat(110),
  ])
    assert.throws(() => evaluateFormula(expression, () => null));
  assert.throws(() => evaluateFormula("1".repeat(8001), () => null), /long/);
  const schema = [
    { id: "a", name: "A", type: "formula", formula: 'prop("B")' },
    { id: "b", name: "B", type: "formula", formula: 'prop("A")' },
  ];
  assert.throws(
    () => cellValue(row("r", {}), schema[0], schema, new Map()),
    /Circular/,
  );
});

test("rollups aggregate target formulas, deduplicate relations, and exclude another workspace", () => {
  const targetSchema = [
    { id: "hours", name: "Hours", type: "number" },
    {
      id: "double",
      name: "Double",
      type: "formula",
      formula: 'prop("Hours") * 2',
    },
  ];
  const relation = {
    id: "links",
    name: "Projects",
    type: "relation",
    relation: { databaseId: "projects", reciprocalPropertyId: "back" },
  };
  const rollup = {
    id: "total",
    name: "Total",
    type: "rollup",
    rollup: {
      relationPropertyId: "links",
      targetPropertyId: "double",
      aggregation: "sum",
    },
  };
  const source = row("s", {
    links: ["p1", "p1", "p2", "foreign", "unrelated"],
  });
  const blocks = new Map(
    [
      database("projects", targetSchema),
      row("p1", { hours: 3 }, "Alpha", "projects"),
      row("p2", { hours: 5 }, "Beta", "projects"),
      {
        ...row("foreign", { hours: 100 }, "Foreign", "projects"),
        workspace_id: "other",
      },
      row("unrelated", { hours: 100 }),
    ].map((block) => [block.id, block]),
  );
  assert.equal(cellValue(source, rollup, [relation, rollup], blocks), 16);
  assert.equal(
    cellValue(
      source,
      { ...rollup, rollup: { ...rollup.rollup, aggregation: "count" } },
      [relation],
      blocks,
    ),
    2,
  );
  assert.deepEqual(aggregate([["a", "b"], ["b"], null], "show_unique"), [
    "a",
    "b",
  ]);
  assert.equal(aggregate([4, null, 1, 9, 2], "median"), 3);
  assert.equal(aggregate([true, false, null, true], "percent_checked"), 0.5);
  assert.equal(
    aggregate(["2026-01-01", "invalid", "2026-02-01"], "latest_date"),
    "2026-02-01",
  );
});

test("nested filters, option-name search, stable multi-sort and empty-last ordering", () => {
  const schema = [
    { id: "n", name: "Estimate", type: "number" },
    {
      id: "status",
      name: "Status",
      type: "select",
      options: [{ id: "done", name: "Complete", color: "#fff" }],
    },
  ];
  const rows = [
    row("a", { n: 4, status: "done" }, "Alpha"),
    row("b", { n: 2 }, "Beta"),
    row("c", { n: null }, "Gamma"),
    row("d", { n: 4 }, "Delta"),
  ];
  const group = {
    id: "all",
    conjunction: "and",
    rules: [
      { id: "n", propertyId: "n", operator: "gte", value: 3 },
      {
        id: "or",
        conjunction: "or",
        rules: [
          { id: "a", propertyId: "name", operator: "starts_with", value: "Al" },
          { id: "d", propertyId: "name", operator: "equals", value: "Delta" },
        ],
      },
    ],
  };
  assert.equal(matchesFilter(rows[0], group, schema, new Map()), true);
  assert.equal(matchesFilter(rows[1], group, schema, new Map()), false);
  const view = {
    ...createView("table"),
    filters: group,
    sorts: [
      { id: "1", propertyId: "n", direction: "descending" },
      { id: "2", propertyId: "name", direction: "descending" },
    ],
  };
  assert.deepEqual(
    visibleRows(rows, view, schema, new Map()).map((row) => row.id),
    ["d", "a"],
  );
  assert.deepEqual(
    visibleRows(
      rows,
      { ...view, filters: createView("table").filters },
      schema,
      new Map(),
      "complete",
    ).map((row) => row.id),
    ["a"],
  );
  assert.equal(
    visibleRows(
      rows,
      { ...view, filters: createView("table").filters },
      schema,
      new Map(),
    ).at(-1).id,
    "c",
  );
});

test("legacy board and new layouts retain their intended initial view", () => {
  for (const type of [
    "table",
    "kanban",
    "gallery",
    "list",
    "calendar",
    "timeline",
    "chart",
    "form",
  ]) {
    const props = databaseProperties({
      ...database("d", []),
      properties: JSON.stringify({ view: type, schema: [] }),
    });
    assert.equal(
      props.views.find((view) => view.id === props.activeViewId).type,
      type,
    );
  }
});

test("date sorts use chronology and list filters match selected values", () => {
  const schema = [
    { id: "due", name: "Due", type: "date" },
    { id: "tags", name: "Tags", type: "multi_select" },
  ];
  const rows = [
    row("later", { due: "2027-01-01", tags: ["a", "b"] }),
    row("earlier", { due: "2026-12-31", tags: ["b"] }),
  ];
  const view = {
    ...createView("table"),
    sorts: [{ id: "sort", propertyId: "due", direction: "ascending" }],
  };
  assert.deepEqual(
    visibleRows(rows, view, schema, new Map()).map((row) => row.id),
    ["earlier", "later"],
  );
  assert.equal(
    matchesFilter(
      rows[0],
      {
        id: "filter",
        propertyId: "tags",
        operator: "contains",
        value: ["a", "b"],
      },
      schema,
      new Map(),
    ),
    true,
  );
  assert.equal(
    matchesFilter(
      rows[1],
      {
        id: "filter",
        propertyId: "tags",
        operator: "contains",
        value: ["a", "b"],
      },
      schema,
      new Map(),
    ),
    false,
  );
  assert.equal(
    matchesFilter(
      rows[1],
      {
        id: "filter",
        propertyId: "tags",
        operator: "equals",
        value: ["a", "b"],
      },
      schema,
      new Map(),
    ),
    true,
  );
});
