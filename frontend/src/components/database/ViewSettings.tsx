import { useState } from "react";
import * as Y from "yjs";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronRight,
  Copy,
  Database,
  Filter,
  Grid2X2,
  Layers,
  Link2,
  LockKeyhole,
  Palette,
  Plus,
  SlidersHorizontal,
  Trash2,
  UnlockKeyhole,
  Zap,
} from "lucide-react";
import type {
  Block,
  DatabaseAutomation,
  DatabaseBlockProperties,
  DatabaseView,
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
  databaseProperties,
  OPTION_COLORS,
  PROPERTY_LABELS,
  VIEW_LABELS,
} from "@/lib/database-model";
import {
  createDataSource,
  databaseLink,
  deleteView,
  linkDataSource,
  rememberView,
  setDatabaseSettings,
} from "@/lib/database-engine";
import { useBlockStore } from "@/stores/block-store";
import {
  ActionsEditor,
  FilterRuleEditor,
  FilterGroupEditor,
} from "./RuleEditors";
import {
  DatabaseField,
  DatabaseSearch,
  DatabaseSelect,
  DatabaseTextField,
  DatabaseToggle,
} from "./controls";
export type SettingsPanel =
  | "menu"
  | "layout"
  | "properties"
  | "filter"
  | "sort"
  | "group"
  | "colors"
  | "source"
  | "edit_properties"
  | "automations"
  | "turn_into"
  | "more"
  | "sources";
const TITLES: Record<SettingsPanel, string> = {
  menu: "View settings",
  layout: "Layout",
  properties: "Property visibility",
  filter: "Filter",
  sort: "Sort",
  group: "Group",
  colors: "Conditional color",
  source: "Source",
  edit_properties: "Edit properties",
  automations: "Automations",
  turn_into: "Turn into",
  more: "More settings",
  sources: "Manage data sources",
};
export function ViewSettings({
  blockId,
  databaseId,
  root,
  properties,
  view,
  sources,
  panel,
  onPanelChange,
  onViewChange,
  onProperty,
  onViewSelect,
  onError,
  onExpand,
}: {
  blockId: string;
  databaseId: string;
  root: Y.Map<unknown>;
  properties: DatabaseBlockProperties;
  view: DatabaseView;
  sources: Block[];
  panel: SettingsPanel | null;
  onPanelChange: (panel: SettingsPanel | null) => void;
  onViewChange: (view: DatabaseView) => void;
  onProperty: (id: string) => void;
  onViewSelect: (id: string) => void;
  onError: (message: string) => void;
  onExpand: () => void;
}) {
  const [search, setSearch] = useState(""),
    [sourceName, setSourceName] = useState("New data source"),
    [busy, setBusy] = useState(false);
  const schema = properties.schema,
    locked = !!properties.viewsLocked;
  const propertyOptions = [
    { value: "name", label: "Name" },
    ...schema.map((property) => ({ value: property.id, label: property.name })),
  ];
  const patch = (changes: Partial<DatabaseView>) =>
    onViewChange({ ...view, ...changes });
  const setting = (changes: Partial<DatabaseBlockProperties>) =>
    void setDatabaseSettings(databaseId, root, changes);
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      onError(
        error instanceof Error ? error.message : "Unable to save this change.",
      );
    } finally {
      setBusy(false);
    }
  };
  const rows: {
    panel: SettingsPanel;
    label: string;
    value?: string;
    icon: typeof Filter;
  }[] = [
    {
      panel: "layout",
      label: "Layout",
      value: VIEW_LABELS[view.type],
      icon: Grid2X2,
    },
    {
      panel: "properties",
      label: "Property visibility",
      value: String(
        schema.filter(
          (property) => !view.hiddenProperties.includes(property.id),
        ).length,
      ),
      icon: SlidersHorizontal,
    },
    {
      panel: "filter",
      label: "Filter",
      value: view.filters.rules.length
        ? String(view.filters.rules.length)
        : undefined,
      icon: Filter,
    },
    {
      panel: "sort",
      label: "Sort",
      value: view.sorts.length ? String(view.sorts.length) : undefined,
      icon: ArrowUp,
    },
    {
      panel: "group",
      label: "Group",
      value: schema.find((property) => property.id === view.groupBy)?.name,
      icon: Layers,
    },
    {
      panel: "colors",
      label: "Conditional color",
      value: view.colorRules.length
        ? String(view.colorRules.length)
        : undefined,
      icon: Palette,
    },
  ];
  const changeSource = async (sourceId: string) => {
    await run(async () => {
      if (sourceId === blockId) {
        const block = useBlockStore.getState().blocks.get(blockId)!;
        const next = { ...databaseProperties(block) };
        delete next.sourceDatabaseId;
        await useBlockStore
          .getState()
          .updateBlock(blockId, { properties: next });
      } else await linkDataSource(blockId, sourceId);
      onPanelChange(null);
    });
  };
  const panelContent = () => {
    if (panel === "menu")
      return (
        <>
          <DatabaseTextField
            label="View name"
            value={view.name}
            onChange={(event) => patch({ name: event.target.value })}
            disabled={locked}
          />
          {rows.map((row) => (
            <button
              type="button"
              className="db-menu-row"
              key={row.panel}
              onClick={() => onPanelChange(row.panel)}
            >
              <row.icon size={15} />
              <span>{row.label}</span>
              <small>{row.value}</small>
              <ChevronRight size={13} />
            </button>
          ))}
          <button
            type="button"
            className="db-menu-row"
            onClick={() =>
              void run(async () => {
                const source = useBlockStore.getState().blocks.get(blockId)!;
                await navigator.clipboard.writeText(
                  databaseLink(source, view.id),
                );
                onPanelChange(null);
              })
            }
          >
            <Link2 size={15} />
            Copy link to view
          </button>
          <div className="db-settings-section">
            <p className="db-hint">Data source settings</p>
            <button
              type="button"
              className="db-menu-row"
              onClick={() => onPanelChange("source")}
            >
              <Database size={15} />
              <span>Source</span>
              <small>{properties.title}</small>
              <ChevronRight size={13} />
            </button>
            <button
              type="button"
              className="db-menu-row"
              onClick={() => onPanelChange("edit_properties")}
            >
              <SlidersHorizontal size={15} />
              Edit properties
              <ChevronRight size={13} />
            </button>
            <button
              type="button"
              className="db-menu-row"
              onClick={() => onPanelChange("automations")}
            >
              <Zap size={15} />
              <span>Automations</span>
              <small>{properties.automations?.length || ""}</small>
              <ChevronRight size={13} />
            </button>
            <button
              type="button"
              className="db-menu-row"
              onClick={() => onPanelChange("turn_into")}
            >
              <Grid2X2 size={15} />
              Turn into
              <ChevronRight size={13} />
            </button>
            <button
              type="button"
              className="db-menu-row"
              onClick={() => onPanelChange("more")}
            >
              <SlidersHorizontal size={15} />
              More settings
              <ChevronRight size={13} />
            </button>
          </div>
          <div className="db-settings-section">
            <button
              type="button"
              className="db-menu-row"
              onClick={() => onPanelChange("sources")}
            >
              <Database size={15} />
              Manage data sources
            </button>
            <button
              type="button"
              className="db-menu-row"
              onClick={() => setting({ viewsLocked: !locked })}
            >
              {locked ? <UnlockKeyhole size={15} /> : <LockKeyhole size={15} />}
              {locked ? "Unlock views" : "Lock views"}
            </button>
          </div>
        </>
      );
    if (panel === "layout" || panel === "turn_into")
      return (
        <>
          <div className="db-layout-choices">
            {Object.entries(VIEW_LABELS).map(([type, label]) => (
              <button
                type="button"
                key={type}
                aria-pressed={view.type === type}
                onClick={() => patch({ type: type as DatabaseView["type"] })}
              >
                <Grid2X2 size={18} />
                <span>{label}</span>
              </button>
            ))}
          </div>
          <DatabaseToggle
            label="Show data source title"
            checked={view.showTitle !== false}
            onChange={(showTitle) => patch({ showTitle })}
          />
          <DatabaseToggle
            label="Wrap all columns"
            checked={view.wrap !== false}
            onChange={(wrap) => patch({ wrap })}
          />
          {["gallery", "kanban"].includes(view.type) && (
            <>
              <DatabaseField label="Card size">
                <DatabaseSelect
                  label="Card size"
                  value={view.cardSize ?? "medium"}
                  options={["small", "medium", "large"].map((value) => ({
                    value,
                    label: value[0].toUpperCase() + value.slice(1),
                  }))}
                  onChange={(cardSize) =>
                    patch({ cardSize: cardSize as DatabaseView["cardSize"] })
                  }
                />
              </DatabaseField>
              <DatabaseField label="Card preview">
                <DatabaseSelect
                  label="Card preview"
                  value={view.cardPreview ?? ""}
                  options={[
                    { value: "", label: "None" },
                    ...schema
                      .filter((property) => property.type === "files")
                      .map((property) => ({
                        value: property.id,
                        label: property.name,
                      })),
                  ]}
                  onChange={(cardPreview) => patch({ cardPreview })}
                />
              </DatabaseField>
            </>
          )}
          {["calendar", "timeline"].includes(view.type) && (
            <>
              <DatabaseField label="Date property">
                <DatabaseSelect
                  label="Date property"
                  value={view.datePropertyId ?? ""}
                  options={[
                    { value: "", label: "Choose date property" },
                    ...schema
                      .filter(
                        (property) =>
                          (property.type === "formula" &&
                            property.formulaReturnType === "date") ||
                          ["date", "created_time", "last_edited_time"].includes(
                            property.type,
                          ),
                      )
                      .map((property) => ({
                        value: property.id,
                        label: property.name,
                      })),
                  ]}
                  onChange={(datePropertyId) => patch({ datePropertyId })}
                />
              </DatabaseField>
              {view.type === "timeline" && (
                <DatabaseField label="End date">
                  <DatabaseSelect
                    label="End date property"
                    value={view.endDatePropertyId ?? ""}
                    options={[
                      { value: "", label: "Same as start date" },
                      ...schema
                        .filter(
                          (property) =>
                            property.type === "date" ||
                            (property.type === "formula" &&
                              property.formulaReturnType === "date"),
                        )
                        .map((property) => ({
                          value: property.id,
                          label: property.name,
                        })),
                    ]}
                    onChange={(endDatePropertyId) =>
                      patch({ endDatePropertyId })
                    }
                  />
                </DatabaseField>
              )}
            </>
          )}
          {view.type === "chart" && (
            <>
              <DatabaseField label="Chart type">
                <DatabaseSelect
                  label="Chart type"
                  value={view.chartType ?? "bar"}
                  options={[
                    { value: "bar", label: "Bar" },
                    { value: "line", label: "Line" },
                    { value: "donut", label: "Donut" },
                  ]}
                  onChange={(chartType) =>
                    patch({ chartType: chartType as DatabaseView["chartType"] })
                  }
                />
              </DatabaseField>
              <DatabaseField label="Measure">
                <DatabaseSelect
                  label="Chart measure"
                  value={view.chartPropertyId ?? ""}
                  options={[
                    { value: "", label: "Row count" },
                    ...schema
                      .filter(
                        (property) =>
                          ["number", "rollup"].includes(property.type) ||
                          (property.type === "formula" &&
                            (!property.formulaReturnType ||
                              ["auto", "number"].includes(
                                property.formulaReturnType,
                              ))),
                      )
                      .map((property) => ({
                        value: property.id,
                        label: property.name,
                      })),
                  ]}
                  onChange={(chartPropertyId) => patch({ chartPropertyId })}
                />
              </DatabaseField>
              <DatabaseSelect
                label="Chart calculation"
                value={view.chartAggregation ?? "count"}
                options={[
                  { value: "count", label: "Count rows" },
                  { value: "sum", label: "Sum" },
                  { value: "average", label: "Average" },
                ]}
                onChange={(chartAggregation) =>
                  patch({
                    chartAggregation:
                      chartAggregation as DatabaseView["chartAggregation"],
                  })
                }
              />
              <p className="db-hint">
                Choose Group to set chart categories. Every value is also listed
                in the chart table.
              </p>
            </>
          )}
          {view.type === "form" && (
            <>
              <DatabaseTextField
                label="Form description"
                value={view.formDescription ?? ""}
                onChange={(event) =>
                  patch({ formDescription: event.target.value })
                }
              />
              <DatabaseTextField
                label="Success message"
                value={view.formSuccessMessage ?? ""}
                placeholder="Your response was saved."
                onChange={(event) =>
                  patch({ formSuccessMessage: event.target.value })
                }
              />
              <p className="db-hint">
                Choose required fields in Property visibility. This form saves
                responses locally into this data source.
              </p>
            </>
          )}
        </>
      );
    if (panel === "filter")
      return (
        <FilterGroupEditor
          group={view.filters}
          schema={schema}
          onChange={(filters) => patch({ filters })}
        />
      );
    if (panel === "sort")
      return (
        <>
          {view.sorts.map((sort, index) => (
            <div className="db-sort-row" key={sort.id}>
              <DatabaseSelect
                label="Sort property"
                value={sort.propertyId}
                options={propertyOptions}
                onChange={(propertyId) =>
                  patch({
                    sorts: view.sorts.map((item) =>
                      item.id === sort.id ? { ...item, propertyId } : item,
                    ),
                  })
                }
              />
              <DatabaseSelect
                label="Sort direction"
                value={sort.direction}
                options={[
                  { value: "ascending", label: "Ascending" },
                  { value: "descending", label: "Descending" },
                ]}
                onChange={(direction) =>
                  patch({
                    sorts: view.sorts.map((item) =>
                      item.id === sort.id
                        ? {
                            ...item,
                            direction: direction as "ascending" | "descending",
                          }
                        : item,
                    ),
                  })
                }
              />
              <button
                type="button"
                aria-label="Move sort up"
                disabled={index === 0}
                onClick={() => {
                  const sorts = [...view.sorts];
                  [sorts[index], sorts[index - 1]] = [
                    sorts[index - 1],
                    sorts[index],
                  ];
                  patch({ sorts });
                }}
              >
                <ArrowUp size={13} />
              </button>
              <button
                type="button"
                aria-label="Remove sort"
                onClick={() =>
                  patch({
                    sorts: view.sorts.filter((item) => item.id !== sort.id),
                  })
                }
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              patch({
                sorts: [
                  ...view.sorts,
                  {
                    id: crypto.randomUUID(),
                    propertyId: "name",
                    direction: "ascending",
                  },
                ],
              })
            }
          >
            <Plus size={14} />
            Add sort
          </button>
          <p className="db-hint">
            Sorts apply from top to bottom. Empty values stay at the end.
          </p>
        </>
      );
    if (panel === "group")
      return (
        <>
          <DatabaseField label="Group by">
            <DatabaseSelect
              label="Group by"
              value={view.groupBy ?? ""}
              options={[
                { value: "", label: "No grouping" },
                ...propertyOptions,
              ]}
              onChange={(groupBy) => patch({ groupBy, collapsedGroups: [] })}
            />
          </DatabaseField>
          <DatabaseSelect
            label="Group order"
            value={view.groupDirection ?? "ascending"}
            options={[
              { value: "ascending", label: "Ascending" },
              { value: "descending", label: "Descending" },
            ]}
            onChange={(groupDirection) =>
              patch({
                groupDirection: groupDirection as "ascending" | "descending",
              })
            }
          />
          <DatabaseToggle
            label="Hide empty groups"
            checked={!!view.hideEmptyGroups}
            onChange={(hideEmptyGroups) => patch({ hideEmptyGroups })}
          />
          <button type="button" onClick={() => patch({ collapsedGroups: [] })}>
            Expand all groups
          </button>
        </>
      );
    if (panel === "properties") {
      const order = [
        ...(view.propertyOrder ?? schema.map((property) => property.id)),
      ];
      schema.forEach((property) => {
        if (!order.includes(property.id)) order.push(property.id);
      });
      return (
        <>
          <DatabaseSearch
            label="Search properties"
            value={search}
            onChange={setSearch}
          />
          <div className="db-inline-actions">
            <button
              type="button"
              onClick={() => patch({ hiddenProperties: [] })}
            >
              Show all
            </button>
            <button
              type="button"
              onClick={() =>
                patch({
                  hiddenProperties: schema.map((property) => property.id),
                })
              }
            >
              Hide all
            </button>
          </div>
          {order
            .flatMap((id) => {
              const property = schema.find((property) => property.id === id);
              return property &&
                property.name
                  .toLocaleLowerCase()
                  .includes(search.toLocaleLowerCase())
                ? [property]
                : [];
            })
            .map((property) => {
              const index = order.indexOf(property.id),
                move = (direction: number) => {
                  [order[index], order[index + direction]] = [
                    order[index + direction],
                    order[index],
                  ];
                  patch({ propertyOrder: order });
                };
              return (
                <div className="db-property-visibility" key={property.id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={!view.hiddenProperties.includes(property.id)}
                      onChange={(event) =>
                        patch({
                          hiddenProperties: event.target.checked
                            ? view.hiddenProperties.filter(
                                (id) => id !== property.id,
                              )
                            : [...view.hiddenProperties, property.id],
                        })
                      }
                    />
                    {property.name}
                    <small>{PROPERTY_LABELS[property.type]}</small>
                  </label>
                  <button
                    type="button"
                    aria-label={`Move ${property.name} up`}
                    disabled={index === 0}
                    onClick={() => move(-1)}
                  >
                    <ArrowUp size={13} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${property.name} down`}
                    disabled={index === order.length - 1}
                    onClick={() => move(1)}
                  >
                    <ArrowDown size={13} />
                  </button>
                  {view.type === "form" && (
                    <label>
                      <input
                        type="checkbox"
                        checked={
                          view.requiredProperties?.includes(property.id) ??
                          false
                        }
                        onChange={(event) =>
                          patch({
                            requiredProperties: event.target.checked
                              ? [
                                  ...(view.requiredProperties ?? []),
                                  property.id,
                                ]
                              : (view.requiredProperties?.filter(
                                  (id) => id !== property.id,
                                ) ?? []),
                          })
                        }
                      />
                      Required
                    </label>
                  )}
                </div>
              );
            })}
        </>
      );
    }
    if (panel === "colors")
      return (
        <>
          {view.colorRules.map((rule) => (
            <div className="db-color-rule" key={rule.id}>
              <FilterRuleEditor
                rule={rule.filter}
                schema={schema}
                onChange={(filter) =>
                  patch({
                    colorRules: view.colorRules.map((item) =>
                      item.id === rule.id ? { ...item, filter } : item,
                    ),
                  })
                }
              />
              <div className="db-inline-actions">
                <DatabaseSelect
                  label="Conditional color"
                  value={rule.color}
                  options={OPTION_COLORS.map((value, index) => ({
                    value,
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
                    color: value,
                  }))}
                  onChange={(color) =>
                    patch({
                      colorRules: view.colorRules.map((item) =>
                        item.id === rule.id ? { ...item, color } : item,
                      ),
                    })
                  }
                />
                <DatabaseSelect
                  label="Color target"
                  value={rule.target}
                  options={[
                    { value: "background", label: "Background" },
                    { value: "text", label: "Text" },
                  ]}
                  onChange={(target) =>
                    patch({
                      colorRules: view.colorRules.map((item) =>
                        item.id === rule.id
                          ? { ...item, target: target as "background" | "text" }
                          : item,
                      ),
                    })
                  }
                />
                <button
                  type="button"
                  aria-label="Remove color rule"
                  onClick={() =>
                    patch({
                      colorRules: view.colorRules.filter(
                        (item) => item.id !== rule.id,
                      ),
                    })
                  }
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              patch({
                colorRules: [
                  ...view.colorRules,
                  {
                    id: crypto.randomUUID(),
                    color: OPTION_COLORS[1],
                    target: "background",
                    filter: {
                      id: crypto.randomUUID(),
                      propertyId: schema[0]?.id ?? "name",
                      operator: "is_not_empty",
                      value: null,
                    },
                  },
                ],
              })
            }
          >
            <Plus size={14} />
            Add color rule
          </button>
          <p className="db-hint">
            The first matching rule determines each row or card’s color.
          </p>
        </>
      );
    if (panel === "edit_properties")
      return (
        <>
          {schema.map((property) => (
            <button
              type="button"
              className="db-menu-row"
              key={property.id}
              onClick={() => {
                onPanelChange(null);
                onProperty(property.id);
              }}
            >
              <span>{property.icon || "◇"}</span>
              <span>{property.name}</span>
              <small>{PROPERTY_LABELS[property.type]}</small>
              <ChevronRight size={13} />
            </button>
          ))}
        </>
      );
    if (panel === "automations") {
      const automations = properties.automations ?? [];
      const update = (id: string, changes: Partial<DatabaseAutomation>) =>
        setting({
          automations: automations.map((automation) =>
            automation.id === id ? { ...automation, ...changes } : automation,
          ),
        });
      return (
        <>
          {automations.map((automation) => (
            <section className="db-automation" key={automation.id}>
              <div className="db-inline-actions">
                <Input
                  aria-label="Automation name"
                  value={automation.name}
                  onChange={(event) =>
                    update(automation.id, { name: event.target.value })
                  }
                />
                <button
                  type="button"
                  aria-label={`Delete automation ${automation.name}`}
                  onClick={() =>
                    setting({
                      automations: automations.filter(
                        (item) => item.id !== automation.id,
                      ),
                    })
                  }
                >
                  <Trash2 size={14} />
                </button>
              </div>
              <DatabaseToggle
                label="Enabled"
                checked={automation.enabled}
                onChange={(enabled) => update(automation.id, { enabled })}
              />
              <DatabaseField label="When">
                <DatabaseSelect
                  label="Automation trigger"
                  value={automation.trigger}
                  options={[
                    { value: "row_added", label: "Row is added" },
                    { value: "property_changed", label: "Property changes" },
                  ]}
                  onChange={(trigger) =>
                    update(automation.id, {
                      trigger: trigger as DatabaseAutomation["trigger"],
                    })
                  }
                />
              </DatabaseField>
              {automation.trigger === "property_changed" && (
                <DatabaseSelect
                  label="Watched property"
                  value={automation.propertyId ?? ""}
                  options={[
                    { value: "", label: "Any editable property" },
                    ...propertyOptions.filter(
                      (property) => property.value !== "name",
                    ),
                  ]}
                  onChange={(propertyId) =>
                    update(automation.id, { propertyId })
                  }
                />
              )}
              <DatabaseToggle
                label="Only when condition matches"
                checked={!!automation.filter}
                onChange={(checked) =>
                  update(automation.id, {
                    filter: checked
                      ? {
                          id: crypto.randomUUID(),
                          propertyId: "name",
                          operator: "is_not_empty",
                          value: null,
                        }
                      : undefined,
                  })
                }
              />
              {automation.filter && (
                <FilterRuleEditor
                  rule={automation.filter}
                  schema={schema}
                  onChange={(filter) => update(automation.id, { filter })}
                />
              )}
              <ActionsEditor
                actions={automation.actions}
                schema={schema}
                sources={sources.map((source) => ({
                  id: source.id,
                  name: databaseProperties(source).title,
                }))}
                onChange={(actions) => update(automation.id, { actions })}
              />
            </section>
          ))}
          <button
            type="button"
            onClick={() =>
              setting({
                automations: [
                  ...automations,
                  {
                    id: crypto.randomUUID(),
                    name: "New automation",
                    enabled: false,
                    trigger: "row_added",
                    actions: [],
                  },
                ],
              })
            }
          >
            <Zap size={14} />
            New automation
          </button>
        </>
      );
    }
    if (panel === "source" || panel === "sources")
      return (
        <>
          <p className="db-hint">
            Views share records and properties. Choosing another source
            preserves this database’s original records.
          </p>
          <DatabaseSearch
            label="Search data sources"
            value={search}
            onChange={setSearch}
          />
          {blockId !== databaseId && (
            <button
              type="button"
              className="db-menu-row"
              onClick={() => void changeSource(blockId)}
            >
              Use original data source
            </button>
          )}
          {sources
            .filter((source) =>
              databaseProperties(source)
                .title.toLocaleLowerCase()
                .includes(search.toLocaleLowerCase()),
            )
            .map((source) => (
              <div className="db-source-row" key={source.id}>
                <Database size={15} />
                <span>{databaseProperties(source).title}</span>
                <button
                  type="button"
                  disabled={source.id === databaseId}
                  onClick={() => void changeSource(source.id)}
                >
                  {source.id === databaseId ? "Current" : "Use source"}
                </button>
              </div>
            ))}
          <section className="db-settings-section">
            <DatabaseTextField
              label="New data source name"
              value={sourceName}
              onChange={(event) => setSourceName(event.target.value)}
            />
            <button
              type="button"
              disabled={busy || !sourceName.trim()}
              onClick={() =>
                void run(async () => {
                  await createDataSource(blockId, sourceName.trim());
                  onPanelChange(null);
                })
              }
            >
              <Plus size={14} />
              New data source
            </button>
          </section>
        </>
      );
    if (panel === "more")
      return (
        <>
          <DatabaseTextField
            label="Data source description"
            value={properties.description ?? ""}
            onChange={(event) => setting({ description: event.target.value })}
          />
          <DatabaseToggle
            label="Full width"
            checked={!!properties.fullWidth}
            onChange={(fullWidth) => setting({ fullWidth })}
          />
          <DatabaseTextField
            label="Rows per page"
            type="number"
            min={1}
            max={1000}
            value={view.rowLimit ?? 50}
            onChange={(event) =>
              patch({
                rowLimit: Math.max(
                  1,
                  Math.min(1000, Number(event.target.value) || 50),
                ),
              })
            }
          />
          <button
            type="button"
            className="db-menu-row"
            onClick={() => {
              onPanelChange(null);
              onExpand();
            }}
          >
            Open expanded database
          </button>
          <button
            type="button"
            className="db-menu-row"
            disabled={locked}
            onClick={() => {
              const copy = {
                ...view,
                id: crypto.randomUUID(),
                name: `${view.name} (copy)`,
                position: properties.views!.length,
              };
              onViewChange(copy);
              rememberView(blockId, copy.id);
              onViewSelect(copy.id);
            }}
          >
            <Copy size={14} />
            Duplicate view
          </button>
          <button
            type="button"
            className="db-menu-row db-danger"
            disabled={locked || properties.views!.length < 2}
            onClick={() =>
              void run(async () => {
                if (
                  await motionConfirm(
                    `Delete view “${view.name}”? Records will stay in the data source.`,
                    "Delete view",
                    { confirmLabel: "Delete", destructive: true },
                  )
                ) {
                  await deleteView(databaseId, root, view.id);
                  const id = properties.views!.find(
                    (item) => item.id !== view.id,
                  )!.id;
                  onViewSelect(id);
                  onPanelChange(null);
                }
              })
            }
          >
            <Trash2 size={14} />
            Delete view
          </button>
        </>
      );
  };
  return (
    <Dialog
      open={panel !== null}
      onOpenChange={(open) => {
        if (!open) {
          onPanelChange(null);
          setSearch("");
        }
      }}
    >
      <DialogContent className="db-dialog db-settings-dialog">
        <DialogTitle>
          {panel && panel !== "menu" && (
            <button
              type="button"
              className="db-back"
              aria-label="Back to view settings"
              onClick={() => {
                onPanelChange("menu");
                setSearch("");
              }}
            >
              <ArrowLeft size={16} />
            </button>
          )}
          {panel ? TITLES[panel] : "View settings"}
        </DialogTitle>
        <DialogDescription>
          {view.name} · {properties.title}
        </DialogDescription>
        <div className="db-dialog-body">
          {locked && panel !== "menu" && (
            <div className="db-lock-banner">
              <LockKeyhole size={14} />
              Views are locked.
              <button
                type="button"
                onClick={() => setting({ viewsLocked: false })}
              >
                Unlock
              </button>
            </div>
          )}
          <fieldset
            disabled={
              busy ||
              (locked &&
                panel !== "menu" &&
                ![
                  "source",
                  "sources",
                  "edit_properties",
                  "automations",
                ].includes(panel ?? ""))
            }
          >
            {panelContent()}
          </fieldset>
        </div>
      </DialogContent>
    </Dialog>
  );
}
