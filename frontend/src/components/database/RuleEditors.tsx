import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import type {
  DatabaseAction,
  DatabaseCellValue,
  DatabaseFilter,
  DatabaseFilterGroup,
  DatabasePropertyDefinition,
} from "@/types";
import {
  COMPUTED_TYPES,
  FILTER_LABELS,
  NO_VALUE_OPERATORS,
} from "@/lib/database-model";
import { useBlockStore } from "@/stores/block-store";
import { rowProperties } from "@/lib/database-model";
import { Input } from "@/components/ui/input";
import { DatabaseSelect } from "./controls";
export function ValueEditor({
  property,
  value,
  onChange,
  label = "Value",
  invalid,
  describedBy,
}: {
  property?: DatabasePropertyDefinition;
  value: DatabaseCellValue;
  onChange: (value: DatabaseCellValue) => void;
  label?: string;
  invalid?: boolean;
  describedBy?: string;
}) {
  const blocks = useBlockStore((state) => state.blocks);
  const valueType =
    property?.type === "formula"
      ? property.formulaReturnType === "boolean"
        ? "checkbox"
        : property.formulaReturnType
      : property?.type;
  if (property?.type === "relation") {
    const target = property.relation?.databaseId,
      source = target ? blocks.get(target) : undefined;
    const selected = new Set(Array.isArray(value) ? value : []);
    const choices = [...blocks.values()].filter(
      (row) =>
        row.type === "page" &&
        row.parent_id === target &&
        row.workspace_id === source?.workspace_id,
    );
    return (
      <div
        className="db-inline-options"
        role="group"
        aria-label={label}
        aria-invalid={invalid}
        aria-describedby={describedBy}
      >
        {choices.length ? (
          choices.map((row) => (
            <label key={row.id}>
              <input
                type="checkbox"
                checked={selected.has(row.id)}
                onChange={(event) => {
                  const next = new Set(selected);
                  if (event.target.checked) {
                    if (property.relation?.limit === 1) next.clear();
                    next.add(row.id);
                  } else next.delete(row.id);
                  onChange([...next]);
                }}
              />
              {rowProperties(row).text}
            </label>
          ))
        ) : (
          <span className="db-hint">No rows in the related data source.</span>
        )}
      </div>
    );
  }
  if (valueType === "checkbox")
    return (
      <DatabaseSelect
        label={label}
        invalid={invalid}
        describedBy={describedBy}
        value={String(value === true)}
        options={[
          { value: "true", label: "Checked" },
          { value: "false", label: "Unchecked" },
        ]}
        onChange={(value) => onChange(value === "true")}
      />
    );
  if (property?.options && property.type !== "multi_select")
    return (
      <DatabaseSelect
        label={label}
        invalid={invalid}
        describedBy={describedBy}
        value={String(value ?? "")}
        options={[
          { value: "", label: "Empty" },
          ...property.options.map((option) => ({
            value: option.id,
            label: option.name,
            color: option.color,
          })),
        ]}
        onChange={onChange}
      />
    );
  if (property?.type === "multi_select") {
    const selected = new Set(
      Array.isArray(value) ? value : value ? [String(value)] : [],
    );
    return (
      <div
        className="db-inline-options"
        role="group"
        aria-label={label}
        aria-invalid={invalid}
        aria-describedby={describedBy}
      >
        {(property.options ?? []).map((option) => (
          <label key={option.id}>
            <input
              type="checkbox"
              checked={selected.has(option.id)}
              onChange={(event) => {
                const next = new Set(selected);
                if (event.target.checked) next.add(option.id);
                else next.delete(option.id);
                onChange([...next]);
              }}
            />
            {option.name}
          </label>
        ))}
      </div>
    );
  }
  return (
    <Input
      aria-label={label}
      aria-invalid={invalid}
      aria-describedby={describedBy}
      type={
        valueType === "number"
          ? "number"
          : valueType === "date"
            ? "date"
            : "text"
      }
      step="any"
      value={Array.isArray(value) ? value.join(", ") : String(value ?? "")}
      onChange={(event) =>
        onChange(
          valueType === "number"
            ? event.target.value === ""
              ? null
              : Number(event.target.value)
            : property &&
                ["person", "relation", "files"].includes(property.type)
              ? event.target.value
                  .split(",")
                  .map((value) => value.trim())
                  .filter(Boolean)
              : event.target.value,
        )
      }
    />
  );
}
export function FilterRuleEditor({
  rule,
  schema,
  onChange,
  onRemove,
}: {
  rule: DatabaseFilter;
  schema: DatabasePropertyDefinition[];
  onChange: (rule: DatabaseFilter) => void;
  onRemove?: () => void;
}) {
  return (
    <div className="db-filter-rule">
      <DatabaseSelect
        label="Filter property"
        value={rule.propertyId}
        options={[
          { value: "name", label: "Name" },
          ...schema.map((property) => ({
            value: property.id,
            label: property.name,
          })),
        ]}
        onChange={(propertyId) =>
          onChange({ ...rule, propertyId, value: null })
        }
      />
      <DatabaseSelect
        label="Filter condition"
        value={rule.operator}
        options={Object.entries(FILTER_LABELS).map(([value, label]) => ({
          value,
          label,
        }))}
        onChange={(operator) =>
          onChange({
            ...rule,
            operator: operator as DatabaseFilter["operator"],
          })
        }
      />
      {!NO_VALUE_OPERATORS.has(rule.operator) && (
        <ValueEditor
          property={schema.find((property) => property.id === rule.propertyId)}
          value={rule.value}
          onChange={(value) => onChange({ ...rule, value })}
          label="Filter value"
        />
      )}
      {onRemove && (
        <button type="button" aria-label="Remove filter" onClick={onRemove}>
          <Trash2 size={14} />
        </button>
      )}
    </div>
  );
}
export function FilterGroupEditor({
  group,
  schema,
  onChange,
  depth = 0,
}: {
  group: DatabaseFilterGroup;
  schema: DatabasePropertyDefinition[];
  onChange: (group: DatabaseFilterGroup) => void;
  depth?: number;
}) {
  const update = (id: string, next: DatabaseFilter | DatabaseFilterGroup) =>
    onChange({
      ...group,
      rules: group.rules.map((rule) => (rule.id === id ? next : rule)),
    });
  return (
    <div className="db-filter-group">
      <div className="db-group-heading">
        <span>Match</span>
        <DatabaseSelect
          label="Filter match"
          value={group.conjunction}
          options={[
            { value: "and", label: "All conditions" },
            { value: "or", label: "Any condition" },
          ]}
          onChange={(conjunction) =>
            onChange({ ...group, conjunction: conjunction as "and" | "or" })
          }
        />
      </div>
      {group.rules.map((rule) =>
        "rules" in rule ? (
          <div key={rule.id} className="db-nested-group">
            <FilterGroupEditor
              group={rule}
              schema={schema}
              depth={depth + 1}
              onChange={(next) => update(rule.id, next)}
            />
            <button
              type="button"
              className="db-danger"
              onClick={() =>
                onChange({
                  ...group,
                  rules: group.rules.filter((item) => item.id !== rule.id),
                })
              }
            >
              Remove group
            </button>
          </div>
        ) : (
          <FilterRuleEditor
            key={rule.id}
            rule={rule}
            schema={schema}
            onChange={(next) => update(rule.id, next)}
            onRemove={() =>
              onChange({
                ...group,
                rules: group.rules.filter((item) => item.id !== rule.id),
              })
            }
          />
        ),
      )}
      <div className="db-inline-actions">
        <button
          type="button"
          onClick={() =>
            onChange({
              ...group,
              rules: [
                ...group.rules,
                {
                  id: crypto.randomUUID(),
                  propertyId: "name",
                  operator: "contains",
                  value: "",
                },
              ],
            })
          }
        >
          <Plus size={14} />
          Add filter
        </button>
        {depth < 3 && (
          <button
            type="button"
            onClick={() =>
              onChange({
                ...group,
                rules: [
                  ...group.rules,
                  { id: crypto.randomUUID(), conjunction: "or", rules: [] },
                ],
              })
            }
          >
            Add filter group
          </button>
        )}
      </div>
    </div>
  );
}
export function ActionsEditor({
  actions,
  schema,
  sources,
  onChange,
}: {
  actions: DatabaseAction[];
  schema: DatabasePropertyDefinition[];
  sources: { id: string; name: string }[];
  onChange: (actions: DatabaseAction[]) => void;
}) {
  const editable = schema.filter(
    (property) =>
      !COMPUTED_TYPES.has(property.type) &&
      !property.readOnly &&
      property.type !== "button",
  );
  const patch = (id: string, value: Partial<DatabaseAction>) =>
    onChange(
      actions.map((action) =>
        action.id === id ? { ...action, ...value } : action,
      ),
    );
  const move = (index: number, direction: number) => {
    const next = [...actions];
    [next[index], next[index + direction]] = [
      next[index + direction],
      next[index],
    ];
    onChange(next);
  };
  return (
    <div className="db-actions-editor">
      {actions.map((action, index) => (
        <div key={action.id} className="db-action-editor">
          <div className="db-inline-actions">
            <span className="db-hint">Action {index + 1}</span>
            <button
              type="button"
              aria-label="Move action up"
              disabled={index === 0}
              onClick={() => move(index, -1)}
            >
              <ArrowUp size={12} />
            </button>
            <button
              type="button"
              aria-label="Move action down"
              disabled={index === actions.length - 1}
              onClick={() => move(index, 1)}
            >
              <ArrowDown size={12} />
            </button>
            <button
              type="button"
              aria-label="Remove action"
              onClick={() =>
                onChange(actions.filter((item) => item.id !== action.id))
              }
            >
              <Trash2 size={13} />
            </button>
          </div>
          <DatabaseSelect
            label="Action type"
            value={action.type}
            options={[
              { value: "set", label: "Set property" },
              { value: "increment", label: "Increase number" },
              { value: "add_row", label: "Add row" },
              { value: "open_row", label: "Open row as page" },
            ]}
            onChange={(type) =>
              patch(action.id, {
                type: type as DatabaseAction["type"],
                propertyId:
                  type === "increment"
                    ? editable.find((property) => property.type === "number")
                        ?.id
                    : "name",
                value: type === "increment" ? 1 : "",
              })
            }
          />
          {(action.type === "set" || action.type === "increment") && (
            <>
              <DatabaseSelect
                label="Action property"
                value={action.propertyId ?? "name"}
                options={[
                  ...(action.type === "set"
                    ? [{ value: "name", label: "Name" }]
                    : []),
                  ...editable
                    .filter(
                      (property) =>
                        action.type !== "increment" ||
                        property.type === "number",
                    )
                    .map((property) => ({
                      value: property.id,
                      label: property.name,
                    })),
                ]}
                onChange={(propertyId) =>
                  patch(action.id, { propertyId, value: null })
                }
              />
              <ValueEditor
                property={editable.find(
                  (property) => property.id === action.propertyId,
                )}
                value={action.value ?? null}
                onChange={(value) => patch(action.id, { value })}
                label="Action value"
              />
            </>
          )}
          {action.type === "add_row" && (
            <>
              <DatabaseSelect
                label="Action data source"
                value={action.databaseId ?? ""}
                options={[
                  { value: "", label: "This data source" },
                  ...sources.map((source) => ({
                    value: source.id,
                    label: source.name,
                  })),
                ]}
                onChange={(databaseId) => patch(action.id, { databaseId })}
              />
              <Input
                aria-label="New row title"
                value={action.title ?? ""}
                onChange={(event) =>
                  patch(action.id, { title: event.target.value })
                }
                placeholder="Untitled"
              />
            </>
          )}
        </div>
      ))}
      <button
        type="button"
        onClick={() =>
          onChange([
            ...actions,
            {
              id: crypto.randomUUID(),
              type: "set",
              propertyId: "name",
              value: "",
            },
          ])
        }
      >
        <Plus size={14} />
        Add action
      </button>
      {actions.length > 0 && (
        <p className="db-hint">
          Actions run in order. Automated actions do not trigger other
          automations.
        </p>
      )}
    </div>
  );
}
