import type {
  Block,
  DatabaseAggregation,
  DatabaseBlockProperties,
  DatabaseCellValue,
  DatabaseFilter,
  DatabaseFilterGroup,
  DatabasePropertyDefinition,
  DatabasePropertyType,
  DatabaseRowProperties,
  DatabaseView,
  DatabaseViewType,
} from "@/types";
import {
  evaluateFormula,
  formulaText,
  formulaResultType,
  validateFormulaResult,
  FORBIDDEN_MEMBERS,
  type FormulaValue,
} from "./database-formula.ts";

export const stringValues = (value: DatabaseCellValue | undefined): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];

/** Related records expose fields lazily, so an unrelated circular formula is never evaluated. */
export function formulaPropertyResolver(
  row: Block | undefined,
  formula: DatabasePropertyDefinition,
  schema: DatabasePropertyDefinition[],
  blocks: Map<string, Block>,
  seen = new Set<string>(),
  suggestions = false,
): (name: string) => FormulaValue {
  return (name) => {
    if (name.toLowerCase() === "name")
      return row ? (rowProperties(row).text ?? "") : "";
    const boundId = formula.formulaBindings?.[name];
    const referenced = boundId
      ? schema.find((item) => item.id === boundId)
      : (schema.find((item) => item.id === name) ??
        schema.find((item) => item.name === name));
    if (!referenced) throw new Error(`Unknown property "${name}"`);
    const value = row ? cellValue(row, referenced, schema, blocks, seen) : null;
    if (referenced.type === "relation" && referenced.relation) {
      const target = blocks.get(referenced.relation.databaseId);
      if (!target || (row && target.workspace_id !== row.workspace_id))
        return [];
      const targetSchema = databaseProperties(target).schema;
      const related = [...new Set(stringValues(value))].flatMap((id) => {
        const item = blocks.get(id);
        return item &&
          item.parent_id === target.id &&
          item.workspace_id === target.workspace_id
          ? [item]
          : [];
      });
      const samples: (Block | undefined)[] =
        suggestions && !related.length ? [undefined] : related;
      return samples.map((item) => {
        const record: Record<string, FormulaValue> = {
          id: item?.id ?? "",
          name: item ? (rowProperties(item).text ?? "") : "",
        };
        const fields: Record<string, FormulaValue> = {};
        Object.defineProperty(record, "properties", { value: fields });
        Object.defineProperty(fields, "Name", {
          configurable: true,
          get: () => record.name,
        });
        Object.defineProperty(record, "Name", { get: () => record.name });
        const resolver = formulaPropertyResolver(
          item,
          { ...formula, formulaBindings: undefined },
          targetSchema,
          blocks,
          seen,
          suggestions,
        );
        for (const field of targetSchema) {
          if (FORBIDDEN_MEMBERS.has(field.name)) continue;
          Object.defineProperty(fields, field.name, {
            configurable: true,
            get: () => resolver(field.id),
          });
          if (!Object.prototype.hasOwnProperty.call(record, field.name))
            Object.defineProperty(record, field.name, {
              get: () => resolver(field.id),
            });
        }
        return record;
      });
    }
    if (referenced.type === "files")
      return stringValues(value).map((item) =>
        parseJson<FormulaValue>(item, { name: item }),
      );
    if (referenced.options)
      return Array.isArray(value)
        ? value.map(
            (id) =>
              referenced.options?.find((option) => option.id === id)?.name ??
              id,
          )
        : (referenced.options.find((option) => option.id === value)?.name ??
            value);
    if (suggestions && value == null) {
      if (
        referenced.type === "number" ||
        referenced.formulaReturnType === "number"
      )
        return 0;
      if (
        referenced.type === "checkbox" ||
        referenced.formulaReturnType === "boolean"
      )
        return false;
      if (
        ["multi_select", "person", "rollup"].includes(referenced.type) ||
        referenced.formulaReturnType === "list"
      )
        return [];
      if (referenced.formulaReturnType === "object") return {};
      if (
        ["date", "created_time", "last_edited_time"].includes(
          referenced.type,
        ) ||
        referenced.formulaReturnType === "date"
      )
        return "2000-01-01";
      return "";
    }
    return value;
  };
}

export const PROPERTY_LABELS: Record<DatabasePropertyType, string> = {
  text: "Text",
  number: "Number",
  select: "Select",
  multi_select: "Multi-select",
  status: "Status",
  date: "Date",
  person: "Person",
  files: "Files & media",
  checkbox: "Checkbox",
  url: "URL",
  email: "Email",
  phone: "Phone",
  formula: "Formula",
  relation: "Relation",
  rollup: "Rollup",
  created_time: "Created time",
  created_by: "Created by",
  last_edited_time: "Last edited time",
  last_edited_by: "Last edited by",
  button: "Button",
  place: "Place",
  id: "ID",
};
export const VIEW_LABELS: Record<DatabaseViewType, string> = {
  table: "Table",
  kanban: "Board",
  gallery: "Gallery",
  list: "List",
  calendar: "Calendar",
  timeline: "Timeline",
  chart: "Chart",
  form: "Form",
};
export const OPTION_COLORS = [
  "#A6B2C2",
  "#67D4E4",
  "#528BD2",
  "#A780CE",
  "#CB7AA5",
  "#CC746E",
  "#D39853",
  "#BFAD58",
  "#64A882",
];
export const DEFAULT_OPTIONS = [
  {
    id: "not-started",
    name: "Not started",
    color: "#A6B2C2",
    group: "todo" as const,
  },
  {
    id: "in-progress",
    name: "In progress",
    color: "#67D4E4",
    group: "in_progress" as const,
  },
  { id: "done", name: "Done", color: "#64A882", group: "complete" as const },
];
export const COMPUTED_TYPES = new Set<DatabasePropertyType>([
  "formula",
  "rollup",
  "created_time",
  "created_by",
  "last_edited_time",
  "last_edited_by",
  "id",
]);
export const AGGREGATION_LABELS: Record<DatabaseAggregation, string> = {
  count: "Count all",
  count_values: "Count values",
  count_empty: "Count empty",
  count_unique: "Count unique",
  sum: "Sum",
  average: "Average",
  min: "Minimum",
  max: "Maximum",
  median: "Median",
  percent_checked: "Percent checked",
  show_original: "Show original",
  show_unique: "Show unique",
  earliest_date: "Earliest date",
  latest_date: "Latest date",
};
export const FILTER_LABELS = {
  equals: "Is",
  not_equals: "Is not",
  contains: "Contains",
  not_contains: "Does not contain",
  starts_with: "Starts with",
  ends_with: "Ends with",
  is_empty: "Is empty",
  is_not_empty: "Is not empty",
  gt: "Greater than",
  gte: "At least",
  lt: "Less than",
  lte: "At most",
  before: "Before",
  after: "After",
  on_or_before: "On or before",
  on_or_after: "On or after",
  is_checked: "Is checked",
  is_not_checked: "Is not checked",
};
export const NO_VALUE_OPERATORS = new Set([
  "is_empty",
  "is_not_empty",
  "is_checked",
  "is_not_checked",
]);
export function parseJson<T>(json: string, fallback: T): T {
  try {
    return JSON.parse(json) as T;
  } catch {
    return fallback;
  }
}
export function rowProperties(block: Block): DatabaseRowProperties {
  const value = parseJson<Partial<DatabaseRowProperties>>(block.properties, {});
  return {
    ...value,
    text: typeof value.text === "string" ? value.text : "Untitled",
    databaseRow: true,
    cells: value.cells && typeof value.cells === "object" ? value.cells : {},
  };
}
export function createView(
  type: DatabaseViewType,
  name = VIEW_LABELS[type],
  id: string = crypto.randomUUID(),
): DatabaseView {
  return {
    id,
    name,
    type,
    position: 0,
    filters: { id: `${id}-filters`, conjunction: "and", rules: [] },
    sorts: [],
    hiddenProperties: [],
    colorRules: [],
    cardSize: "medium",
    showTitle: true,
  };
}
export function databaseProperties(block: Block): DatabaseBlockProperties {
  const value = parseJson<Partial<DatabaseBlockProperties>>(
    block.properties,
    {},
  );
  const type = value.view && value.view in VIEW_LABELS ? value.view : "table";
  const views =
    Array.isArray(value.views) && value.views.length
      ? value.views.map((view) => ({
          ...createView(
            view.type in VIEW_LABELS ? view.type : "table",
            view.name,
            view.id,
          ),
          ...view,
        }))
      : [
          createView("table", "Table", "table"),
          createView("kanban", "Board", "kanban"),
          ...(!["table", "kanban"].includes(type)
            ? [createView(type, VIEW_LABELS[type], type)]
            : []),
        ];
  return {
    ...value,
    title: typeof value.title === "string" ? value.title : "Database",
    view: type,
    schema: Array.isArray(value.schema) ? value.schema : [],
    views,
    activeViewId:
      value.activeViewId ??
      views.find((view) => view.type === type)?.id ??
      views[0].id,
    automations: value.automations ?? [],
  };
}
export function makeProperty(
  type: DatabasePropertyType,
): DatabasePropertyDefinition {
  return {
    id: crypto.randomUUID(),
    name: PROPERTY_LABELS[type],
    type,
    wrap: true,
    ...(["select", "multi_select", "status"].includes(type)
      ? { options: DEFAULT_OPTIONS.map((option) => ({ ...option })) }
      : {}),
    ...(type === "formula" ? { formula: "" } : {}),
    ...(type === "button" ? { button: { label: "Run", actions: [] } } : {}),
  };
}
export function optionsFor(property: DatabasePropertyDefinition) {
  const options = [...(property.options ?? [])];
  if (property.optionSort === "ascending")
    options.sort((a, b) => a.name.localeCompare(b.name));
  if (property.optionSort === "descending")
    options.sort((a, b) => b.name.localeCompare(a.name));
  return options;
}
export function isEmpty(value: unknown) {
  return (
    value == null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0)
  );
}
export function aggregate(
  values: DatabaseCellValue[],
  aggregation: DatabaseAggregation,
): DatabaseCellValue {
  const present = values.filter((value) => !isEmpty(value));
  const flat = present.flatMap((value) =>
    Array.isArray(value) ? value : [value],
  );
  const numbers = flat.filter(
    (value) => typeof value === "number" && Number.isFinite(value),
  ) as number[];
  switch (aggregation) {
    case "count":
      return values.length;
    case "count_values":
      return present.length;
    case "count_empty":
      return values.length - present.length;
    case "count_unique":
      return new Set(flat.map((value) => JSON.stringify(value))).size;
    case "sum":
      return numbers.reduce((sum, number) => sum + number, 0);
    case "average":
      return numbers.length
        ? numbers.reduce((sum, number) => sum + number, 0) / numbers.length
        : null;
    case "min":
      return numbers.length ? Math.min(...numbers) : null;
    case "max":
      return numbers.length ? Math.max(...numbers) : null;
    case "median": {
      const sorted = [...numbers].sort((a, b) => a - b);
      return sorted.length
        ? sorted.length % 2
          ? sorted[(sorted.length - 1) / 2]
          : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
        : null;
    }
    case "percent_checked":
      return values.length
        ? values.filter((value) => value === true).length / values.length
        : 0;
    case "show_original":
      return flat.map(formulaText);
    case "show_unique":
      return [...new Set(flat.map(formulaText))];
    case "earliest_date":
    case "latest_date": {
      const dates = flat
        .filter(
          (value) =>
            typeof value === "string" && Number.isFinite(Date.parse(value)),
        )
        .map(String)
        .sort((a, b) => Date.parse(a) - Date.parse(b));
      return dates.length
        ? dates[aggregation === "earliest_date" ? 0 : dates.length - 1]
        : null;
    }
  }
}
export function cellValue(
  row: Block,
  property: DatabasePropertyDefinition,
  schema: DatabasePropertyDefinition[],
  blocks: Map<string, Block>,
  seen = new Set<string>(),
): DatabaseCellValue {
  const key = `${row.id}:${property.id}`;
  if (seen.has(key) || seen.size > 50)
    throw new Error("Circular property reference");
  const path = new Set(seen).add(key);
  const props = rowProperties(row);
  switch (property.type) {
    case "created_time":
      return row.created_at || null;
    case "last_edited_time":
      return row.updated_at || null;
    case "created_by":
      return props.createdBy ?? "Unknown";
    case "last_edited_by":
      return props.lastEditedBy ?? props.createdBy ?? "Unknown";
    case "id":
      return `${property.idPrefix ? `${property.idPrefix}-` : ""}${row.id}`;
    case "formula": {
      return validateFormulaResult(
        evaluateFormula(
          property.formula ?? "",
          formulaPropertyResolver(row, property, schema, blocks, path),
        ),
        property.formulaReturnType,
      );
    }
    case "rollup": {
      const config = property.rollup;
      if (!config) return null;
      const relation = schema.find(
        (item) => item.id === config.relationPropertyId,
      );
      if (!relation?.relation) return null;
      const linked = props.cells[relation.id];
      const ids = [...new Set(stringValues(linked))];
      const rows = ids.flatMap((id) => {
        const target = blocks.get(id);
        return target &&
          target.parent_id === relation.relation?.databaseId &&
          target.workspace_id === row.workspace_id
          ? [target]
          : [];
      });
      if (config.aggregation === "count") return rows.length;
      const target = blocks.get(relation.relation.databaseId);
      const targetSchema = target ? databaseProperties(target).schema : [];
      const targetProperty = targetSchema.find(
        (item) => item.id === config.targetPropertyId,
      );
      const values = rows.map((related) =>
        config.targetPropertyId === "name"
          ? (rowProperties(related).text ?? "")
          : targetProperty
            ? cellValue(related, targetProperty, targetSchema, blocks, path)
            : null,
      );
      if (
        targetProperty &&
        ["show_original", "show_unique"].includes(config.aggregation)
      ) {
        return aggregate(
          values.flatMap((value) =>
            Array.isArray(value)
              ? value.map((item) =>
                  displayValue([item], targetProperty, blocks),
                )
              : displayValue(value, targetProperty, blocks),
          ),
          config.aggregation,
        );
      }
      return aggregate(values, config.aggregation);
    }
    default:
      return props.cells[property.id] ?? null;
  }
}
export function getValue(
  row: Block,
  propertyId: string,
  schema: DatabasePropertyDefinition[],
  blocks: Map<string, Block>,
): DatabaseCellValue {
  if (propertyId === "name") return rowProperties(row).text ?? "";
  const property = schema.find((item) => item.id === propertyId);
  return property ? cellValue(row, property, schema, blocks) : null;
}
export function safeValue(
  row: Block,
  propertyId: string,
  schema: DatabasePropertyDefinition[],
  blocks: Map<string, Block>,
): DatabaseCellValue {
  try {
    return getValue(row, propertyId, schema, blocks);
  } catch {
    return null;
  }
}
export function displayValue(
  value: DatabaseCellValue,
  property?: DatabasePropertyDefinition,
  blocks?: Map<string, Block>,
): string {
  if (value == null || isEmpty(value)) return "";
  if (property?.options)
    return (Array.isArray(value) ? value : [String(value)])
      .map(
        (id) =>
          property.options?.find((option) => option.id === id)?.name ?? id,
      )
      .join(", ");
  if (property?.type === "relation")
    return stringValues(value)
      .map((id) => {
        const row = blocks?.get(id);
        return row ? rowProperties(row).text : "Unavailable row";
      })
      .join(", ");
  if (property?.type === "files" && Array.isArray(value))
    return value
      .map(
        (item) =>
          parseJson<{ name: string }>(String(item), { name: String(item) })
            .name,
      )
      .join(", ");
  if (Array.isArray(value))
    return value
      .map((item) => displayValue(item, undefined, blocks))
      .join(", ");
  if (typeof value === "object") return formulaText(value);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") {
    const format = property?.numberFormat ?? "number";
    return new Intl.NumberFormat(undefined, {
      ...(format === "percent"
        ? { style: "percent" as const }
        : format !== "number"
          ? { style: "currency" as const, currency: format }
          : {}),
      ...(property?.decimals != null
        ? {
            minimumFractionDigits: property.decimals,
            maximumFractionDigits: property.decimals,
          }
        : { maximumFractionDigits: 4 }),
    }).format(value);
  }
  if (
    property &&
    (["date", "created_time", "last_edited_time"].includes(property.type) ||
      (property.type === "formula" &&
        (property.formulaReturnType === "date" ||
          ((!property.formulaReturnType ||
            property.formulaReturnType === "auto") &&
            formulaResultType(value) === "date")))) &&
    Number.isFinite(Date.parse(value))
  ) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value))
      return new Date(`${value}T12:00:00`).toLocaleDateString();
    return new Date(value).toLocaleString();
  }
  return String(value);
}
export function matchesFilter(
  row: Block,
  filter: DatabaseFilter | DatabaseFilterGroup,
  schema: DatabasePropertyDefinition[],
  blocks: Map<string, Block>,
): boolean {
  if ("rules" in filter)
    return filter.conjunction === "or"
      ? filter.rules.length === 0 ||
          filter.rules.some((rule) => matchesFilter(row, rule, schema, blocks))
      : filter.rules.every((rule) => matchesFilter(row, rule, schema, blocks));
  const value = safeValue(row, filter.propertyId, schema, blocks),
    expected = filter.value;
  const raw = formulaText(value).toLocaleLowerCase();
  const input = formulaText(expected ?? null).toLocaleLowerCase();
  const inputs = (Array.isArray(expected) ? expected : [expected]).map((item) =>
    formulaText(item ?? null).toLocaleLowerCase(),
  );
  const equal = Array.isArray(value)
    ? value.some((item) =>
        inputs.includes(formulaText(item).toLocaleLowerCase()),
      )
    : typeof value === "number"
      ? value === Number(expected)
      : raw === input;
  const numericCompare = Number(value) - Number(expected);
  switch (filter.operator) {
    case "equals":
      return equal;
    case "not_equals":
      return !equal;
    case "contains":
      return Array.isArray(expected)
        ? inputs.every((input) =>
            Array.isArray(value)
              ? value.some(
                  (item) => formulaText(item).toLocaleLowerCase() === input,
                )
              : raw.includes(input),
          )
        : raw.includes(input);
    case "not_contains":
      return Array.isArray(expected)
        ? !inputs.every((input) =>
            Array.isArray(value)
              ? value.some(
                  (item) => formulaText(item).toLocaleLowerCase() === input,
                )
              : raw.includes(input),
          )
        : !raw.includes(input);
    case "starts_with":
      return raw.startsWith(input);
    case "ends_with":
      return raw.endsWith(input);
    case "is_empty":
      return isEmpty(value);
    case "is_not_empty":
      return !isEmpty(value);
    case "is_checked":
      return value === true;
    case "is_not_checked":
      return value !== true;
    case "gt":
      return !isEmpty(value) && numericCompare > 0;
    case "gte":
      return !isEmpty(value) && numericCompare >= 0;
    case "lt":
      return !isEmpty(value) && numericCompare < 0;
    case "lte":
      return !isEmpty(value) && numericCompare <= 0;
    case "before":
      return (
        !isEmpty(value) &&
        Date.parse(String(value)) < Date.parse(String(expected))
      );
    case "after":
      return (
        !isEmpty(value) &&
        Date.parse(String(value)) > Date.parse(String(expected))
      );
    case "on_or_before":
      return (
        !isEmpty(value) &&
        Date.parse(String(value)) <= Date.parse(String(expected))
      );
    case "on_or_after":
      return (
        !isEmpty(value) &&
        Date.parse(String(value)) >= Date.parse(String(expected))
      );
  }
}
export function visibleRows(
  rows: Block[],
  view: DatabaseView,
  schema: DatabasePropertyDefinition[],
  blocks: Map<string, Block>,
  search = "",
): Block[] {
  const term = search.trim().toLocaleLowerCase();
  return rows
    .filter(
      (row) =>
        matchesFilter(row, view.filters, schema, blocks) &&
        (!term ||
          [
            rowProperties(row).text,
            ...schema.map((property) =>
              displayValue(
                safeValue(row, property.id, schema, blocks),
                property,
                blocks,
              ),
            ),
          ]
            .join(" ")
            .toLocaleLowerCase()
            .includes(term)),
    )
    .sort((a, b) => {
      for (const sort of view.sorts) {
        const x = safeValue(a, sort.propertyId, schema, blocks),
          y = safeValue(b, sort.propertyId, schema, blocks);
        const definition = schema.find(
          (property) => property.id === sort.propertyId,
        );
        const difference = isEmpty(x)
          ? isEmpty(y)
            ? 0
            : 1
          : isEmpty(y)
            ? -1
            : definition &&
                (["date", "created_time", "last_edited_time"].includes(
                  definition.type,
                ) ||
                  (definition.type === "formula" &&
                    definition.formulaReturnType !== "text" &&
                    formulaResultType(x) === "date" &&
                    formulaResultType(y) === "date")) &&
                typeof x === "string" &&
                typeof y === "string" &&
                Number.isFinite(Date.parse(x)) &&
                Number.isFinite(Date.parse(y))
              ? Date.parse(x) - Date.parse(y)
              : typeof x === "number" && typeof y === "number"
                ? x - y
                : typeof x === "boolean" && typeof y === "boolean"
                  ? Number(x) - Number(y)
                  : displayValue(x, definition, blocks).localeCompare(
                      displayValue(y, definition, blocks),
                      undefined,
                      { numeric: true },
                    );
        if (difference)
          return (
            (isEmpty(x) || isEmpty(y)
              ? 1
              : sort.direction === "ascending"
                ? 1
                : -1) * difference
          );
      }
      return a.position - b.position || a.id.localeCompare(b.id);
    });
}
export function orderedProperties(
  schema: DatabasePropertyDefinition[],
  view: DatabaseView,
): DatabasePropertyDefinition[] {
  return schema
    .filter((property) => !view.hiddenProperties.includes(property.id))
    .sort((a, b) => {
      const order = view.propertyOrder ?? schema.map((property) => property.id);
      const x = order.indexOf(a.id),
        y = order.indexOf(b.id);
      return (x < 0 ? order.length : x) - (y < 0 ? order.length : y);
    });
}
export function rowColor(
  row: Block,
  view: DatabaseView,
  schema: DatabasePropertyDefinition[],
  blocks: Map<string, Block>,
) {
  const rule = view.colorRules.find((rule) =>
    matchesFilter(row, rule.filter, schema, blocks),
  );
  return rule
    ? rule.target === "text"
      ? { color: rule.color }
      : {
          backgroundColor: `color-mix(in srgb, ${rule.color} 18%, var(--color-bg))`,
        }
    : undefined;
}
