import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from "lucide-react";
import * as Y from "yjs";
import type {
  Block,
  DatabasePropertyDefinition,
  DatabasePropertyType,
} from "@/types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { motionConfirm } from "@/components/ui/modal";
import {
  AGGREGATION_LABELS,
  cellValue,
  databaseProperties,
  OPTION_COLORS,
  PROPERTY_LABELS,
} from "@/lib/database-model";
import {
  changePropertyType,
  createRelationProperty,
  deleteDatabaseProperty,
  deleteDatabaseOption,
  duplicateDatabaseProperty,
  readDatabaseState,
  setDatabaseSchema,
} from "@/lib/database-engine";
import { useBlockStore } from "@/stores/block-store";
import { ActionsEditor } from "./RuleEditors";
import { FormulaEditor } from "./FormulaEditor";
import {
  DatabaseField,
  DatabaseSelect,
  DatabaseTextField,
  DatabaseToggle,
} from "./controls";
export function PropertyEditor({
  databaseId,
  root,
  propertyId,
  sources,
  onClose,
  onSelect,
}: {
  databaseId: string;
  root: Y.Map<unknown>;
  propertyId: string | null;
  sources: Block[];
  onClose: () => void;
  onSelect: (id: string) => void;
}) {
  const blocks = useBlockStore((state) => state.blocks);
  const state = readDatabaseState(databaseId, root),
    property = state.properties.schema.find((item) => item.id === propertyId);
  const patch = async (changes: Partial<DatabasePropertyDefinition>) => {
    if (!propertyId) return;
    const current = readDatabaseState(databaseId, root).properties.schema;
    await setDatabaseSchema(
      databaseId,
      root,
      current.map((item) =>
        item.id === propertyId ? { ...item, ...changes } : item,
      ),
    );
  };
  if (!property) return null;
  const related = state.properties.schema.find(
    (item) => item.id === property.rollup?.relationPropertyId,
  );
  const targetDatabase = related?.relation
    ? blocks.get(related.relation.databaseId)
    : undefined;
  const targetSchema = targetDatabase
    ? databaseProperties(targetDatabase).schema
    : [];
  let formulaIsNumeric = false;
  if (property.type === "formula" && state.rows[0])
    try {
      formulaIsNumeric =
        typeof cellValue(
          state.rows[0],
          property,
          state.properties.schema,
          blocks,
        ) === "number";
    } catch {
      /* The formula editor displays calculation errors. */
    }
  const sourceOptions = sources.map((source) => ({
    value: source.id,
    label: databaseProperties(source).title,
  }));
  const reorderOption = (index: number, direction: number) => {
    const next = [...(property.options ?? [])];
    [next[index], next[index + direction]] = [
      next[index + direction],
      next[index],
    ];
    void patch({ options: next, optionSort: "manual" });
  };
  const numeric =
    ["number", "rollup"].includes(property.type) ||
    (property.type === "formula" &&
      (property.formulaReturnType === "number" ||
        ((!property.formulaReturnType ||
          property.formulaReturnType === "auto") &&
          formulaIsNumeric)));
  return (
    <Dialog
      open={!!propertyId}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className="db-dialog db-property-dialog"
        onEscapeKeyDown={(event) => {
          if (
            event.target instanceof Element &&
            event.target.matches(".db-formula-input[aria-expanded=true]")
          )
            event.preventDefault();
        }}
      >
        <DialogTitle>Edit property</DialogTitle>
        <DialogDescription>
          Changes apply to every view of this data source.
        </DialogDescription>
        <div className="db-dialog-body">
          <div className="db-property-name">
            <Input
              aria-label="Property icon"
              value={property.icon ?? ""}
              placeholder="Icon"
              maxLength={8}
              onChange={(event) => void patch({ icon: event.target.value })}
            />
            <Input
              aria-label="Property name"
              value={property.name}
              onChange={(event) => void patch({ name: event.target.value })}
            />
          </div>
          <DatabaseField label="Type">
            <DatabaseSelect
              label="Property type"
              value={property.type}
              options={(
                Object.entries(PROPERTY_LABELS) as [
                  DatabasePropertyType,
                  string,
                ][]
              ).map(([value, label]) => ({ value, label }))}
              onChange={(type) =>
                void changePropertyType(
                  databaseId,
                  root,
                  property.id,
                  type as DatabasePropertyType,
                )
              }
            />
          </DatabaseField>
          <DatabaseTextField
            label="Description"
            value={property.description ?? ""}
            onChange={(event) =>
              void patch({ description: event.target.value })
            }
            placeholder="What is this property for?"
          />
          <DatabaseField
            label="Property access"
            hint="Controls editing in this workspace. Formulas and system properties are always calculated."
          >
            <DatabaseSelect
              label="Property access"
              value={property.readOnly ? "readonly" : "edit"}
              options={[
                { value: "edit", label: "Editable" },
                { value: "readonly", label: "Read only" },
              ]}
              onChange={(value) =>
                void patch({ readOnly: value === "readonly" })
              }
            />
          </DatabaseField>
          {property.options && (
            <section className="db-settings-section">
              <div className="db-section-heading">
                <h3>Options</h3>
                <button
                  type="button"
                  aria-label="Add option"
                  onClick={() =>
                    void patch({
                      options: [
                        ...(property.options ?? []),
                        {
                          id: crypto.randomUUID(),
                          name: "New option",
                          color:
                            OPTION_COLORS[
                              (property.options?.length ?? 0) %
                                OPTION_COLORS.length
                            ],
                          ...(property.type === "status"
                            ? { group: "todo" as const }
                            : {}),
                        },
                      ],
                    })
                  }
                >
                  <Plus size={16} />
                </button>
              </div>
              <DatabaseSelect
                label="Option sort"
                value={property.optionSort ?? "manual"}
                options={[
                  { value: "manual", label: "Manual order" },
                  { value: "ascending", label: "Alphabetical A–Z" },
                  { value: "descending", label: "Alphabetical Z–A" },
                ]}
                onChange={(value) =>
                  void patch({
                    optionSort:
                      value as DatabasePropertyDefinition["optionSort"],
                  })
                }
              />
              {property.options.map((option, index) => (
                <div
                  className="db-option-editor"
                  key={option.id}
                  draggable
                  onDragStart={(event) =>
                    event.dataTransfer.setData("text/motion-option", option.id)
                  }
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    const moved = property.options!.find(
                      (item) =>
                        item.id ===
                        event.dataTransfer.getData("text/motion-option"),
                    );
                    if (!moved) return;
                    const options = property.options!.filter(
                      (item) => item.id !== moved.id,
                    );
                    options.splice(index, 0, moved);
                    void patch({ options, optionSort: "manual" });
                  }}
                >
                  <DatabaseSelect
                    label={`Color for ${option.name}`}
                    value={option.color}
                    options={OPTION_COLORS.map((color, index) => ({
                      value: color,
                      label: [
                        "Gray",
                        "Cyan",
                        "Blue",
                        "Purple",
                        "Pink",
                        "Red",
                        "Orange",
                        "Yellow",
                        "Green",
                      ][index],
                      color,
                    }))}
                    onChange={(color) =>
                      void patch({
                        options: property.options!.map((item) =>
                          item.id === option.id ? { ...item, color } : item,
                        ),
                      })
                    }
                  />
                  <Input
                    aria-label={`Option name ${index + 1}`}
                    value={option.name}
                    onChange={(event) =>
                      void patch({
                        options: property.options!.map((item) =>
                          item.id === option.id
                            ? { ...item, name: event.target.value }
                            : item,
                        ),
                      })
                    }
                  />
                  <button
                    type="button"
                    aria-label={`Move ${option.name} up`}
                    disabled={index === 0}
                    onClick={() => reorderOption(index, -1)}
                  >
                    <ArrowUp size={12} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${option.name} down`}
                    disabled={index === property.options!.length - 1}
                    onClick={() => reorderOption(index, 1)}
                  >
                    <ArrowDown size={12} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete option ${option.name}`}
                    onClick={async () => {
                      await deleteDatabaseOption(
                        databaseId,
                        root,
                        property.id,
                        option.id,
                      );
                    }}
                  >
                    <Trash2 size={12} />
                  </button>
                  {property.type === "status" && (
                    <DatabaseSelect
                      label={`Status group for ${option.name}`}
                      value={option.group ?? "todo"}
                      options={[
                        { value: "todo", label: "To do" },
                        { value: "in_progress", label: "In progress" },
                        { value: "complete", label: "Complete" },
                      ]}
                      onChange={(group) =>
                        void patch({
                          options: property.options!.map((item) =>
                            item.id === option.id
                              ? {
                                  ...item,
                                  group: group as
                                    "todo" | "in_progress" | "complete",
                                }
                              : item,
                          ),
                        })
                      }
                    />
                  )}
                </div>
              ))}
            </section>
          )}
          {property.type === "relation" && (
            <section className="db-settings-section">
              <DatabaseField label="Related data source">
                <DatabaseSelect
                  label="Related data source"
                  value={property.relation?.databaseId ?? ""}
                  options={[
                    { value: "", label: "Choose data source" },
                    ...sourceOptions,
                  ]}
                  onChange={async (target) => {
                    if (!target || target === property.relation?.databaseId)
                      return;
                    const id = await createRelationProperty(
                      databaseId,
                      root,
                      target,
                    );
                    const next = readDatabaseState(databaseId, root).properties
                      .schema;
                    await setDatabaseSchema(
                      databaseId,
                      root,
                      next.map((item) =>
                        item.id === id
                          ? { ...item, name: property.name }
                          : item,
                      ),
                    );
                    await deleteDatabaseProperty(databaseId, root, property.id);
                    onSelect(id);
                  }}
                />
              </DatabaseField>
              <DatabaseSelect
                label="Relation limit"
                value={String(property.relation?.limit ?? 0)}
                options={[
                  { value: "0", label: "No limit" },
                  { value: "1", label: "One linked row" },
                ]}
                onChange={(value) =>
                  property.relation &&
                  void patch({
                    relation: { ...property.relation, limit: Number(value) },
                  })
                }
              />
              <p className="db-hint">
                Relations create a reciprocal property in the other data source.
              </p>
            </section>
          )}
          {property.type === "rollup" && (
            <section className="db-settings-section">
              <DatabaseField label="Relation">
                <DatabaseSelect
                  label="Rollup relation"
                  value={property.rollup?.relationPropertyId ?? ""}
                  options={[
                    { value: "", label: "Choose relation" },
                    ...state.properties.schema
                      .filter((item) => item.relation)
                      .map((item) => ({ value: item.id, label: item.name })),
                  ]}
                  onChange={(relationPropertyId) =>
                    void patch({
                      rollup: {
                        relationPropertyId,
                        aggregation: property.rollup?.aggregation ?? "count",
                      },
                    })
                  }
                />
              </DatabaseField>
              <DatabaseField label="Property">
                <DatabaseSelect
                  label="Rollup property"
                  value={property.rollup?.targetPropertyId ?? ""}
                  options={[
                    { value: "", label: "Rows (count)" },
                    { value: "name", label: "Name" },
                    ...targetSchema.map((item) => ({
                      value: item.id,
                      label: item.name,
                    })),
                  ]}
                  onChange={(targetPropertyId) =>
                    void patch({
                      rollup: {
                        relationPropertyId:
                          property.rollup?.relationPropertyId ?? "",
                        aggregation: property.rollup?.aggregation ?? "count",
                        targetPropertyId,
                      },
                    })
                  }
                />
              </DatabaseField>
              <DatabaseField label="Calculate">
                <DatabaseSelect
                  label="Rollup calculation"
                  value={property.rollup?.aggregation ?? "count"}
                  options={Object.entries(AGGREGATION_LABELS).map(
                    ([value, label]) => ({ value, label }),
                  )}
                  onChange={(aggregation) =>
                    void patch({
                      rollup: {
                        ...property.rollup,
                        relationPropertyId:
                          property.rollup?.relationPropertyId ?? "",
                        aggregation: aggregation as NonNullable<
                          DatabasePropertyDefinition["rollup"]
                        >["aggregation"],
                      },
                    })
                  }
                />
              </DatabaseField>
            </section>
          )}
          {property.type === "formula" && (
            <FormulaEditor
              key={property.id}
              property={property}
              schema={state.properties.schema}
              rows={state.rows}
              blocks={blocks}
              onPatch={patch}
            />
          )}
          {numeric && (
            <section className="db-settings-section">
              <DatabaseField label="Number format">
                <DatabaseSelect
                  label="Number format"
                  value={property.numberFormat ?? "number"}
                  options={[
                    "number",
                    "percent",
                    "USD",
                    "EUR",
                    "GBP",
                    "BGN",
                    "JPY",
                  ].map((value) => ({
                    value,
                    label:
                      value === "number"
                        ? "Number"
                        : value === "percent"
                          ? "Percent"
                          : value,
                  }))}
                  onChange={(value) =>
                    void patch({
                      numberFormat:
                        value as DatabasePropertyDefinition["numberFormat"],
                    })
                  }
                />
              </DatabaseField>
              <DatabaseSelect
                label="Decimal places"
                value={
                  property.decimals == null ? "" : String(property.decimals)
                }
                options={[
                  { value: "", label: "Default decimal places" },
                  ...Array.from({ length: 11 }, (_, value) => ({
                    value: String(value),
                    label: `${value} decimal places`,
                  })),
                ]}
                onChange={(value) =>
                  void patch({
                    decimals: value === "" ? undefined : Number(value),
                  })
                }
              />
              <DatabaseField label="Show as">
                <div className="db-display-options">
                  {(["number", "bar", "ring"] as const).map((value) => (
                    <button
                      type="button"
                      key={value}
                      aria-pressed={(property.showAs ?? "number") === value}
                      onClick={() => void patch({ showAs: value })}
                    >
                      {value === "number" ? "42" : value === "bar" ? "━" : "◯"}
                      <span>{value[0].toUpperCase() + value.slice(1)}</span>
                    </button>
                  ))}
                </div>
              </DatabaseField>
              {property.showAs && property.showAs !== "number" && (
                <DatabaseTextField
                  label="Progress maximum"
                  type="number"
                  min={1}
                  value={property.progressMax || 100}
                  onChange={(event) =>
                    void patch({
                      progressMax: Math.max(
                        1,
                        Number(event.target.value) || 100,
                      ),
                    })
                  }
                />
              )}
            </section>
          )}
          {property.type === "id" && (
            <DatabaseTextField
              label="ID prefix"
              value={property.idPrefix ?? ""}
              onChange={(event) => void patch({ idPrefix: event.target.value })}
              placeholder="TASK"
            />
          )}
          {property.type === "button" && (
            <section className="db-settings-section">
              <DatabaseTextField
                label="Button label"
                value={property.button?.label ?? "Run"}
                onChange={(event) =>
                  void patch({
                    button: {
                      ...property.button,
                      label: event.target.value,
                      actions: property.button?.actions ?? [],
                    },
                  })
                }
              />
              <DatabaseToggle
                label="Confirm before running"
                checked={property.button?.confirm ?? false}
                onChange={(confirm) =>
                  void patch({
                    button: {
                      label: property.button?.label ?? "Run",
                      actions: property.button?.actions ?? [],
                      confirm,
                    },
                  })
                }
              />
              <ActionsEditor
                actions={property.button?.actions ?? []}
                schema={state.properties.schema}
                sources={sources.map((source) => ({
                  id: source.id,
                  name: databaseProperties(source).title,
                }))}
                onChange={(actions) =>
                  void patch({
                    button: {
                      ...property.button,
                      label: property.button?.label ?? "Run",
                      actions,
                    },
                  })
                }
              />
            </section>
          )}
          <section className="db-settings-section">
            <DatabaseToggle
              label="Wrap content"
              checked={property.wrap !== false}
              onChange={(wrap) => void patch({ wrap })}
            />
            <button
              type="button"
              className="db-menu-row"
              onClick={async () => {
                const id = await duplicateDatabaseProperty(
                  databaseId,
                  root,
                  property.id,
                );
                if (id) onSelect(id);
              }}
            >
              <Copy size={14} />
              Duplicate property
            </button>
            <button
              type="button"
              className="db-menu-row db-danger"
              onClick={async () => {
                if (
                  await motionConfirm(
                    `Delete “${property.name}” and its values from all views?`,
                    "Delete property",
                    { confirmLabel: "Delete", destructive: true },
                  )
                ) {
                  await deleteDatabaseProperty(databaseId, root, property.id);
                  onClose();
                }
              }}
            >
              <Trash2 size={14} />
              Delete property
            </button>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
