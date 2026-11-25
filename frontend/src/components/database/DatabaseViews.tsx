import { useEffect, useRef, useState } from "react";
import * as Y from "yjs";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  MoreHorizontal,
  Plus,
  Trash2,
} from "lucide-react";
import type {
  Block,
  DatabaseAggregation,
  DatabaseCellValue,
  DatabasePropertyDefinition,
  DatabaseView,
} from "@/types";
import { useBlockStore } from "@/stores/block-store";
import {
  aggregate,
  AGGREGATION_LABELS,
  COMPUTED_TYPES,
  displayValue,
  isEmpty,
  orderedProperties,
  rowColor,
  rowProperties,
  safeValue,
} from "@/lib/database-model";
import {
  createDatabaseRow,
  deleteDatabaseRow,
  duplicateDatabaseRow,
  parseDatabaseFile,
  setDatabaseCell,
  setDatabaseRowTitle,
} from "@/lib/database-engine";
import { motionConfirm } from "@/components/ui/modal";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DatabaseCell, safeFileUrl } from "./DatabaseCell";
import { CommitInput, DatabaseSelect } from "./controls";
import { ValueEditor } from "./RuleEditors";
import { convertFileSrc, isTauri } from "@tauri-apps/api/core";
import { saveAsset } from "@/lib/tauri-bridge";
export interface ViewProps {
  databaseId: string;
  root: Y.Map<unknown>;
  rows: Block[];
  schema: DatabasePropertyDefinition[];
  view: DatabaseView;
  readOnly: boolean;
  onViewChange: (view: DatabaseView) => void;
  onProperty: (id: string) => void;
  onError: (message: string) => void;
  onSetup: () => void;
}
interface RowGroup {
  key: string;
  name: string;
  value: DatabaseCellValue;
  rows: Block[];
  color?: string;
}
export function groupedRows(
  rows: Block[],
  schema: DatabasePropertyDefinition[],
  view: DatabaseView,
  blocks: Map<string, Block>,
  fallback = false,
): RowGroup[] {
  const property =
    schema.find((property) => property.id === view.groupBy) ??
    (fallback
      ? schema.find((property) =>
          ["select", "status", "multi_select"].includes(property.type),
        )
      : undefined);
  if (!property && view.groupBy !== "name")
    return [{ key: "all", name: "All rows", value: null, rows }];
  const groups = new Map<string, RowGroup>();
  const add = (value: DatabaseCellValue) => {
    const key = JSON.stringify(value);
    if (!groups.has(key))
      groups.set(key, {
        key,
        value,
        name: isEmpty(value)
          ? "No " + (property?.name ?? "name")
          : displayValue(value, property, blocks),
        rows: [],
        color: property?.options?.find((option) => option.id === value)?.color,
      });
    return groups.get(key)!;
  };
  if (!view.hideEmptyGroups) {
    add(null);
    property?.options?.forEach((option) => add(option.id));
  }
  rows.forEach((row) => {
    const value = safeValue(row, property?.id ?? "name", schema, blocks);
    const values = Array.isArray(value) && value.length ? value : [value];
    values.forEach((value) =>
      add(isEmpty(value) ? null : value).rows.push(row),
    );
  });
  return Array.from(groups.values())
    .filter((group) => !view.hideEmptyGroups || group.rows.length)
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, undefined, { numeric: true }) *
        (view.groupDirection === "descending" ? -1 : 1),
    );
}
function openRow(row: Block) {
  void useBlockStore.getState().openPage(row.workspace_id, row.id);
}
function RowMenu({ row, ...props }: ViewProps & { row: Block }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Actions for ${rowProperties(row).text}`}
        >
          <MoreHorizontal size={14} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem onSelect={() => openRow(row)}>
          <ExternalLink />
          Open as page
        </DropdownMenuItem>
        {!props.readOnly && (
          <>
            <DropdownMenuItem
              onSelect={() =>
                void duplicateDatabaseRow(
                  props.databaseId,
                  props.root,
                  row,
                ).catch((error) => props.onError(String(error)))
              }
            >
              <Copy />
              Duplicate row
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() =>
                void (async () => {
                  if (
                    await motionConfirm(
                      `Delete “${rowProperties(row).text}” and its relations?`,
                      "Delete row",
                      { confirmLabel: "Delete", destructive: true },
                    )
                  )
                    await deleteDatabaseRow(
                      props.databaseId,
                      props.root,
                      row.id,
                    );
                })().catch((error) => props.onError(String(error)))
              }
            >
              <Trash2 />
              Delete row
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
function GroupHeading({
  group,
  view,
  onViewChange,
}: {
  group: RowGroup;
  view: DatabaseView;
  onViewChange: ViewProps["onViewChange"];
}) {
  const collapsed = view.collapsedGroups?.includes(group.key) ?? false;
  return (
    <button
      type="button"
      className="db-group-title"
      aria-expanded={!collapsed}
      onClick={() =>
        onViewChange({
          ...view,
          collapsedGroups: collapsed
            ? view.collapsedGroups?.filter((key) => key !== group.key)
            : [...(view.collapsedGroups ?? []), group.key],
        })
      }
    >
      {collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
      {group.color && (
        <span
          className="db-color-dot"
          style={{ backgroundColor: group.color }}
        />
      )}
      <span>{group.name}</span>
      <small>{group.rows.length}</small>
    </button>
  );
}
function TableRows(props: ViewProps) {
  const blocks = useBlockStore((state) => state.blocks),
    [selected, setSelected] = useState<Set<string>>(new Set());
  const properties = orderedProperties(props.schema, props.view);
  const selectedRows = props.rows.filter((row) => selected.has(row.id));
  return (
    <>
      {selectedRows.length > 0 && !props.readOnly && (
        <div className="db-bulk-actions">
          <span>{selectedRows.length} selected</span>
          <button
            type="button"
            onClick={() =>
              void Promise.all(
                selectedRows.map((row) =>
                  duplicateDatabaseRow(props.databaseId, props.root, row),
                ),
              ).catch((error) => props.onError(String(error)))
            }
          >
            <Copy size={13} />
            Duplicate
          </button>
          <button
            type="button"
            className="db-danger"
            onClick={() =>
              void (async () => {
                if (
                  await motionConfirm(
                    `Delete ${selectedRows.length} selected rows and their relations?`,
                    "Delete rows",
                    { confirmLabel: "Delete", destructive: true },
                  )
                ) {
                  for (const row of selectedRows)
                    await deleteDatabaseRow(
                      props.databaseId,
                      props.root,
                      row.id,
                    );
                  setSelected(new Set());
                }
              })().catch((error) => props.onError(String(error)))
            }
          >
            <Trash2 size={13} />
            Delete
          </button>
          <button type="button" onClick={() => setSelected(new Set())}>
            Clear selection
          </button>
        </div>
      )}
      <div className="motion-database-table-wrap">
        <table className="motion-database-table" aria-label="Database rows">
          <thead>
            <tr>
              <th
                scope="col"
                className="db-name-header"
                aria-sort={
                  props.view.sorts.find((sort) => sort.propertyId === "name")
                    ?.direction
                }
              >
                <input
                  type="checkbox"
                  aria-label="Select all visible rows"
                  checked={
                    props.rows.length > 0 &&
                    selectedRows.length === props.rows.length
                  }
                  onChange={(event) =>
                    setSelected(
                      event.target.checked
                        ? new Set(props.rows.map((row) => row.id))
                        : new Set(),
                    )
                  }
                />
                Name
              </th>
              {properties.map((property) => (
                <th
                  scope="col"
                  key={property.id}
                  aria-sort={
                    props.view.sorts.find(
                      (sort) => sort.propertyId === property.id,
                    )?.direction
                  }
                >
                  <button
                    type="button"
                    className="db-column-button"
                    aria-label={`Edit ${property.name}`}
                    disabled={props.readOnly}
                    onClick={() => props.onProperty(property.id)}
                  >
                    <span>{property.icon || "◇"}</span>
                    {property.name}
                  </button>
                  <span className="db-property-type">
                    {property.type === "multi_select"
                      ? "Multi-select"
                      : property.type === "created_time"
                        ? "Created time"
                        : property.type[0].toUpperCase() +
                          property.type.slice(1).replace(/_/g, " ")}
                  </span>
                </th>
              ))}
              <th scope="col">
                <span className="sr-only">Row actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {props.rows.map((row) => (
              <tr
                key={row.id}
                style={rowColor(row, props.view, props.schema, blocks)}
              >
                <th scope="row">
                  <div className="db-row-name">
                    <input
                      type="checkbox"
                      aria-label={`Select ${rowProperties(row).text}`}
                      checked={selected.has(row.id)}
                      onChange={(event) =>
                        setSelected((previous) => {
                          const next = new Set(previous);
                          if (event.target.checked) next.add(row.id);
                          else next.delete(row.id);
                          return next;
                        })
                      }
                    />
                    <CommitInput
                      aria-label="Row name"
                      value={rowProperties(row).text ?? ""}
                      readOnly={props.readOnly}
                      onCommit={(title) =>
                        void setDatabaseRowTitle(
                          props.root,
                          row.id,
                          title,
                        ).catch((error) => props.onError(String(error)))
                      }
                    />
                    <button
                      type="button"
                      aria-label={`Open ${rowProperties(row).text}`}
                      onClick={() => openRow(row)}
                    >
                      <ExternalLink size={12} />
                    </button>
                  </div>
                </th>
                {properties.map((property) => (
                  <td
                    key={property.id}
                    data-wrap={
                      props.view.wrap !== false && property.wrap !== false
                    }
                  >
                    <DatabaseCell
                      databaseId={props.databaseId}
                      root={props.root}
                      row={row}
                      property={property}
                      schema={props.schema}
                      readOnly={props.readOnly}
                      onConfigure={() => props.onProperty(property.id)}
                    />
                  </td>
                ))}
                <td>
                  <RowMenu {...props} row={row} />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>
                {props.rows.length} {props.rows.length === 1 ? "row" : "rows"}
              </td>
              {properties.map((property) => (
                <td key={property.id}>
                  <DatabaseSelect
                    label={`Calculate ${property.name}`}
                    value={props.view.calculations?.[property.id] ?? ""}
                    options={[
                      { value: "", label: "Calculate" },
                      ...Object.entries(AGGREGATION_LABELS).map(
                        ([value, label]) => ({ value, label }),
                      ),
                    ]}
                    disabled={props.readOnly}
                    onChange={(value) =>
                      props.onViewChange({
                        ...props.view,
                        calculations: {
                          ...props.view.calculations,
                          [property.id]: value as DatabaseAggregation,
                        },
                      })
                    }
                  />
                  {props.view.calculations?.[property.id] && (
                    <output aria-label={`${property.name} calculation`}>
                      {displayValue(
                        aggregate(
                          props.rows.map((row) =>
                            safeValue(row, property.id, props.schema, blocks),
                          ),
                          props.view.calculations[property.id],
                        ),
                        property,
                        blocks,
                      )}
                    </output>
                  )}
                </td>
              ))}
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}
function Card({ row, ...props }: ViewProps & { row: Block }) {
  const blocks = useBlockStore((state) => state.blocks),
    properties = orderedProperties(props.schema, props.view);
  const preview = props.view.cardPreview
    ? safeValue(row, props.view.cardPreview, props.schema, blocks)
    : null;
  const file =
    Array.isArray(preview) && typeof preview[0] === "string" ? parseDatabaseFile(preview[0]) : null;
  const src =
    file && "localPath" in file && typeof file.localPath === "string"
      ? convertFileSrc(file.localPath)
      : file
        ? safeFileUrl(file.url)
        : "";
  return (
    <article
      className="motion-kanban-card db-card"
      data-card-size={props.view.cardSize ?? "medium"}
      style={rowColor(row, props.view, props.schema, blocks)}
    >
      {src && file?.mime?.startsWith("image/") && (
        <img
          className="db-card-cover"
          src={src}
          alt={file.name}
          loading="lazy"
        />
      )}
      <div className="db-card-heading">
        <CommitInput
          aria-label="Card name"
          value={rowProperties(row).text ?? ""}
          readOnly={props.readOnly}
          onCommit={(title) =>
            void setDatabaseRowTitle(props.root, row.id, title).catch((error) =>
              props.onError(String(error)),
            )
          }
        />
        <button
          type="button"
          aria-label={`Open ${rowProperties(row).text}`}
          onClick={() => openRow(row)}
        >
          <ExternalLink size={13} />
        </button>
        <RowMenu {...props} row={row} />
      </div>
      <div className="db-card-fields">
        {properties.map((property) => (
          <div className="db-card-field" key={property.id}>
            <span className="db-card-label">{property.name}</span>
            <DatabaseCell
              databaseId={props.databaseId}
              root={props.root}
              row={row}
              property={property}
              schema={props.schema}
              readOnly={props.readOnly}
              onConfigure={() => props.onProperty(property.id)}
            />
          </div>
        ))}
      </div>
    </article>
  );
}
export function TableGalleryListView(props: ViewProps) {
  const blocks = useBlockStore((state) => state.blocks);
  const groups = groupedRows(props.rows, props.schema, props.view, blocks);
  return (
    <div
      className={`db-layout db-layout-${props.view.type}`}
      data-card-size={props.view.cardSize ?? "medium"}
    >
      {groups.map((group) => (
        <section className="db-row-group" key={group.key}>
          {props.view.groupBy && (
            <GroupHeading
              group={group}
              view={props.view}
              onViewChange={props.onViewChange}
            />
          )}
          {!props.view.collapsedGroups?.includes(group.key) &&
            (props.view.type === "table" ? (
              <TableRows {...props} rows={group.rows} />
            ) : (
              <div
                className={
                  props.view.type === "gallery" ? "db-gallery" : "db-list"
                }
              >
                {group.rows.map((row) => (
                  <Card {...props} row={row} key={row.id} />
                ))}
              </div>
            ))}
        </section>
      ))}
    </div>
  );
}
export function BoardView(props: ViewProps) {
  const blocks = useBlockStore((state) => state.blocks),
    property =
      props.schema.find((property) => property.id === props.view.groupBy) ??
      props.schema.find((property) =>
        ["select", "status", "multi_select"].includes(property.type),
      );
  if (!property)
    return (
      <div className="db-layout-setup">
        <p>Choose a property to group this board.</p>
        <button type="button" onClick={props.onSetup}>
          Set up board
        </button>
      </div>
    );
  const groups = groupedRows(
      props.rows,
      props.schema,
      props.view,
      blocks,
      true,
    ),
    move = async (
      rowId: string,
      value: DatabaseCellValue,
      from?: DatabaseCellValue,
    ) => {
      const row = props.rows.find((row) => row.id === rowId);
      if (
        !row ||
        props.readOnly ||
        property.readOnly ||
        COMPUTED_TYPES.has(property.type)
      )
        return;
      const previous = safeValue(row, property.id, props.schema, blocks);
      const next = ["multi_select", "person", "relation"].includes(
        property.type,
      )
        ? [
            ...new Set([
              ...(Array.isArray(previous)
                ? previous.filter((item) => item !== from)
                : []),
              ...(value == null ? [] : [String(value)]),
            ]),
          ]
        : value;
      await setDatabaseCell(
        props.databaseId,
        props.root,
        rowId,
        property.id,
        next,
      );
    };
  return (
    <div
      className="motion-kanban db-board"
      aria-label={`Board grouped by ${property.name}`}
    >
      {groups.map((group) => (
        <section
          className="motion-kanban-column"
          key={group.key}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            try {
              const payload = JSON.parse(
                event.dataTransfer.getData("text/motion-row"),
              );
              void move(payload.id, group.value, payload.from).catch((error) =>
                props.onError(String(error)),
              );
            } catch {
              /* Ignore unrelated drags. */
            }
          }}
        >
          <GroupHeading
            group={group}
            view={props.view}
            onViewChange={props.onViewChange}
          />
          {!props.view.collapsedGroups?.includes(group.key) && (
            <div className="motion-kanban-cards">
              {group.rows.map((row) => (
                <div
                  key={row.id}
                  draggable={
                    !props.readOnly &&
                    !property.readOnly &&
                    !COMPUTED_TYPES.has(property.type)
                  }
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData(
                      "text/motion-row",
                      JSON.stringify({ id: row.id, from: group.value }),
                    );
                  }}
                >
                  <Card {...props} row={row} />
                  <DatabaseSelect
                    label={`Move ${rowProperties(row).text} to`}
                    value={group.key}
                    options={groups.map((group) => ({
                      value: group.key,
                      label: group.name,
                    }))}
                    disabled={
                      props.readOnly ||
                      property.readOnly ||
                      COMPUTED_TYPES.has(property.type)
                    }
                    onChange={(key) =>
                      void move(
                        row.id,
                        groups.find((group) => group.key === key)?.value ??
                          null,
                        group.value,
                      ).catch((error) => props.onError(String(error)))
                    }
                  />
                </div>
              ))}
              {group.rows.length === 0 && (
                <span className="motion-kanban-empty">No rows</span>
              )}
              {!props.readOnly &&
                !property.readOnly &&
                !COMPUTED_TYPES.has(property.type) && (
                  <button
                    type="button"
                    onClick={() =>
                      void createDatabaseRow(
                        props.databaseId,
                        props.root,
                        "Untitled",
                        {
                          [property.id]: [
                            "multi_select",
                            "person",
                            "relation",
                          ].includes(property.type)
                            ? group.value == null
                              ? []
                              : [String(group.value)]
                            : group.value,
                        },
                      ).catch((error) => props.onError(String(error)))
                    }
                  >
                    <Plus size={13} />
                    New row
                  </button>
                )}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
const dayKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const parseDate = (value: DatabaseCellValue): Date | null => {
  if (typeof value !== "string" || !value) return null;
  const date = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value,
  );
  return Number.isNaN(date.getTime()) ? null : date;
};
export function CalendarTimelineView(props: ViewProps) {
  const [anchor, setAnchor] = useState(() => new Date()),
    blocks = useBlockStore((state) => state.blocks);
  const property =
    props.schema.find(
      (property) => property.id === props.view.datePropertyId,
    ) ?? props.schema.find((property) => property.type === "date");
  if (!property)
    return (
      <div className="db-layout-setup">
        <p>Add a Date property, then choose it for this {props.view.type}.</p>
        <button type="button" onClick={props.onSetup}>
          Choose date property
        </button>
      </div>
    );
  const month = new Date(anchor.getFullYear(), anchor.getMonth(), 1, 12),
    start = new Date(month);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const days = Array.from({ length: 42 }, (_, i) => {
    const date = new Date(start);
    date.setDate(date.getDate() + i);
    return date;
  });
  const getDate = (row: Block) =>
    parseDate(safeValue(row, property.id, props.schema, blocks));
  const dated = props.rows.filter((row) => getDate(row)),
    undated = props.rows.filter((row) => !getDate(row));
  const title = anchor.toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });
  const controls = (
    <header className="db-date-toolbar">
      <strong>{title}</strong>
      <button
        type="button"
        aria-label="Previous month"
        onClick={() =>
          setAnchor(
            new Date(anchor.getFullYear(), anchor.getMonth() - 1, 1, 12),
          )
        }
      >
        <ArrowLeft size={15} />
      </button>
      <button type="button" onClick={() => setAnchor(new Date())}>
        Today
      </button>
      <button
        type="button"
        aria-label="Next month"
        onClick={() =>
          setAnchor(
            new Date(anchor.getFullYear(), anchor.getMonth() + 1, 1, 12),
          )
        }
      >
        <ArrowRight size={15} />
      </button>
    </header>
  );
  const editable =
    !props.readOnly && !property.readOnly && !COMPUTED_TYPES.has(property.type);
  const shift = (event: React.DragEvent, date: Date) => {
    event.preventDefault();
    const id = event.dataTransfer.getData("text/motion-calendar-row");
    if (editable && dated.some((row) => row.id === id))
      void setDatabaseCell(
        props.databaseId,
        props.root,
        id,
        property.id,
        dayKey(date),
      ).catch((error) => props.onError(String(error)));
  };
  return (
    <div className={`db-${props.view.type}`}>
      {controls}
      {props.view.type === "calendar" ? (
        <>
          <div className="db-calendar-weekdays">
            {days.slice(0, 7).map((date) => (
              <span key={dayKey(date)}>
                {date.toLocaleDateString(undefined, { weekday: "short" })}
              </span>
            ))}
          </div>
          <div className="db-calendar-grid">
            {days.map((date) => (
              <section
                key={dayKey(date)}
                className="db-calendar-day"
                data-outside={date.getMonth() !== anchor.getMonth()}
                data-today={dayKey(date) === dayKey(new Date())}
                aria-label={date.toLocaleDateString(undefined, {
                  dateStyle: "long",
                })}
                onDragOver={(event) => editable && event.preventDefault()}
                onDrop={(event) => shift(event, date)}
              >
                <header>
                  <span>{date.getDate()}</span>
                  {editable && (
                    <button
                      type="button"
                      aria-label={`Add row on ${dayKey(date)}`}
                      onClick={() =>
                        void createDatabaseRow(
                          props.databaseId,
                          props.root,
                          "Untitled",
                          { [property.id]: dayKey(date) },
                        ).catch((error) => props.onError(String(error)))
                      }
                    >
                      <Plus size={12} />
                    </button>
                  )}
                </header>
                {dated
                  .filter((row) => dayKey(getDate(row)!) === dayKey(date))
                  .map((row) => (
                    <button
                      type="button"
                      className="db-calendar-event"
                      key={row.id}
                      style={rowColor(row, props.view, props.schema, blocks)}
                      draggable={editable}
                      onDragStart={(event) =>
                        event.dataTransfer.setData(
                          "text/motion-calendar-row",
                          row.id,
                        )
                      }
                      onClick={() => openRow(row)}
                    >
                      {rowProperties(row).text}
                    </button>
                  ))}
              </section>
            ))}
          </div>
        </>
      ) : (
        <div className="db-timeline-scroll">
          <div className="db-timeline-grid">
            <div className="db-timeline-axis">
              <span>Row</span>
              <div>
                {days.map((date) => (
                  <span key={dayKey(date)}>{date.getDate()}</span>
                ))}
              </div>
            </div>
            {dated.map((row) => {
              const date = getDate(row)!,
                end = props.view.endDatePropertyId
                  ? parseDate(
                      safeValue(
                        row,
                        props.view.endDatePropertyId,
                        props.schema,
                        blocks,
                      ),
                    )
                  : date;
              const day = (date.getTime() - start.getTime()) / 86400000,
                duration = Math.max(
                  1,
                  ((end ?? date).getTime() - date.getTime()) / 86400000 + 1,
                ),
                left = Math.max(0, day),
                right = Math.min(42, day + duration);
              return (
                <div className="db-timeline-row" key={row.id}>
                  <button type="button" onClick={() => openRow(row)}>
                    {rowProperties(row).text}
                  </button>
                  <div className="db-timeline-track">
                    {right > left && (
                      <button
                        type="button"
                        className="db-timeline-bar"
                        aria-label={`${rowProperties(row).text}: ${date.toLocaleDateString()} to ${(end ?? date).toLocaleDateString()}`}
                        style={{
                          left: `${(left / 42) * 100}%`,
                          width: `${((right - left) / 42) * 100}%`,
                          ...rowColor(row, props.view, props.schema, blocks),
                        }}
                        onClick={() => openRow(row)}
                      >
                        {rowProperties(row).text}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {undated.length > 0 && (
        <section className="db-unscheduled">
          <h3>
            {undated.length} unscheduled {undated.length === 1 ? "row" : "rows"}
          </h3>
          {undated.map((row) => (
            <div className="db-unscheduled-row" key={row.id}>
              <button type="button" onClick={() => openRow(row)}>
                {rowProperties(row).text}
              </button>
              <DatabaseCell {...props} row={row} property={property} />
            </div>
          ))}
        </section>
      )}
      {props.view.type === "calendar" && editable && (
        <p className="db-hint db-layout-hint">
          Drag a row to reschedule it, or edit its date in a table view.
        </p>
      )}
    </div>
  );
}
export function ChartView(props: ViewProps) {
  const blocks = useBlockStore((state) => state.blocks),
    groups = props.view.groupBy
      ? groupedRows(props.rows, props.schema, props.view, blocks)
      : props.rows.map((row) => ({
          key: row.id,
          name: rowProperties(row).text || "Untitled",
          value: null,
          rows: [row],
        }));
  const data = groups.map((group) => ({
    ...group,
    total:
      props.view.chartAggregation === "sum" ||
      props.view.chartAggregation === "average"
        ? Number(
            aggregate(
              group.rows.map((row) =>
                safeValue(
                  row,
                  props.view.chartPropertyId ?? "",
                  props.schema,
                  blocks,
                ),
              ),
              props.view.chartAggregation,
            ) ?? 0,
          )
        : group.rows.length,
  }));
  const values = data.map((item) => item.total),
    min = Math.min(0, ...values),
    max = Math.max(1, ...values),
    scale = (value: number) => 190 - ((value - min) / (max - min)) * 170;
  const total = data.reduce((sum, item) => sum + Math.max(0, item.total), 0),
    type = props.view.chartType ?? "bar";
  let offset = 0;
  return (
    <div className="db-chart">
      <h3>{props.view.name}</h3>
      {data.length ? (
        <svg
          viewBox="0 0 640 240"
          role="img"
          aria-label={`${type} chart, ${data.length} categories. Exact values follow in the table.`}
        >
          {type === "donut" ? (
            values.some((value) => value < 0) ? (
              <text x="320" y="100" textAnchor="middle" fill="currentColor">
                Choose a bar or line chart to display negative values.
              </text>
            ) : (
              <>
                <circle
                  cx="320"
                  cy="110"
                  r="75"
                  fill="none"
                  stroke="var(--color-border)"
                  strokeWidth="30"
                />
                {data.map((item, index) => {
                  const length = total ? (item.total / total) * 471.24 : 0,
                    start = offset;
                  offset += length;
                  return (
                    <circle
                      key={item.key}
                      cx="320"
                      cy="110"
                      r="75"
                      fill="none"
                      stroke={
                        ["#67D4E4", "#A780CE", "#64A882", "#D39853", "#CB7AA5"][
                          index % 5
                        ]
                      }
                      strokeWidth="30"
                      strokeDasharray={`${length} ${471.24 - length}`}
                      strokeDashoffset={-start}
                      transform="rotate(-90 320 110)"
                    >
                      <title>
                        {item.name}: {item.total}
                      </title>
                    </circle>
                  );
                })}
                <text x="320" y="115" textAnchor="middle" fill="currentColor">
                  {total.toLocaleString()}
                </text>
              </>
            )
          ) : (
            <>
              <line
                x1="30"
                x2="620"
                y1={scale(0)}
                y2={scale(0)}
                stroke="var(--color-border)"
              />
              {type === "line" && (
                <polyline
                  fill="none"
                  stroke="var(--color-accent)"
                  strokeWidth="2"
                  points={data
                    .map(
                      (item, index) =>
                        `${40 + (index / Math.max(1, data.length - 1)) * 560},${scale(item.total)}`,
                    )
                    .join(" ")}
                />
              )}
              {data.map((item, index) => {
                const width = 560 / data.length,
                  x =
                    40 +
                    (type === "line"
                      ? (index / Math.max(1, data.length - 1)) * 560
                      : index * width);
                return (
                  <g key={item.key}>
                    <title>
                      {item.name}: {item.total}
                    </title>
                    {type === "line" ? (
                      <circle
                        cx={x}
                        cy={scale(item.total)}
                        r="4"
                        fill="var(--color-accent)"
                      />
                    ) : (
                      <rect
                        x={x}
                        y={Math.min(scale(0), scale(item.total))}
                        width={Math.max(1, width - 8)}
                        height={Math.max(
                          1,
                          Math.abs(scale(item.total) - scale(0)),
                        )}
                        rx="3"
                        fill="var(--color-accent)"
                      />
                    )}
                    <text
                      x={x + (type === "line" ? 0 : width / 2)}
                      y="218"
                      textAnchor="middle"
                      fontSize="10"
                      fill="currentColor"
                    >
                      {item.name.length > 13
                        ? item.name.slice(0, 12) + "…"
                        : item.name}
                    </text>
                  </g>
                );
              })}
            </>
          )}
        </svg>
      ) : (
        <p className="motion-database-empty">No rows match this chart.</p>
      )}
      <table className="db-chart-values">
        <caption>Chart values</caption>
        <thead>
          <tr>
            <th scope="col">Category</th>
            <th scope="col">Value</th>
          </tr>
        </thead>
        <tbody>
          {data.map((item) => (
            <tr key={item.key}>
              <th scope="row">{item.name}</th>
              <td>{item.total.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
const formDrafts = new Map<
  string,
  { title: string; cells: Record<string, DatabaseCellValue> }
>();
export function FormView(props: ViewProps) {
  const draftKey = `${props.databaseId}:${props.view.id}`;
  return <RecordForm key={draftKey} {...props} draftKey={draftKey} />;
}
function RecordForm(props: ViewProps & { draftKey: string }) {
  const [title, setTitle] = useState(
      () => formDrafts.get(props.draftKey)?.title ?? "",
    ),
    [cells, setCells] = useState<Record<string, DatabaseCellValue>>(
      () => formDrafts.get(props.draftKey)?.cells ?? {},
    ),
    [errors, setErrors] = useState<Record<string, string>>({}),
    [busy, setBusy] = useState(false),
    [saved, setSaved] = useState(false),
    [fileBusy, setFileBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null),
    inFlight = useRef(false);
  useEffect(() => {
    if (saved) formDrafts.delete(props.draftKey);
    else formDrafts.set(props.draftKey, { title, cells });
  }, [title, cells, saved, props.draftKey]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!saved && (title.trim() || Object.keys(cells).length)) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [title, cells, saved]);
  const schema = orderedProperties(props.schema, props.view).filter(
    (property) =>
      !COMPUTED_TYPES.has(property.type) &&
      !property.readOnly &&
      property.type !== "button",
  );
  if (saved)
    return (
      <section className="db-form-success" role="status">
        <h3>{props.view.formSuccessMessage || "Your response was added."}</h3>
        <button
          type="button"
          onClick={() => {
            setSaved(false);
            setTitle("");
            setCells({});
          }}
        >
          Submit another response
        </button>
      </section>
    );
  return (
    <form
      ref={formRef}
      className="db-record-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (inFlight.current || props.readOnly || fileBusy) return;
        const next: Record<string, string> = {};
        if (!title.trim()) next.name = "Enter a name.";
        for (const property of schema) {
          const value = cells[property.id];
          if (
            props.view.requiredProperties?.includes(property.id) &&
            (isEmpty(value) || (property.type === "checkbox" && value !== true))
          )
            next[property.id] = `${property.name} is required.`;
          if (
            property.type === "email" &&
            typeof value === "string" &&
            value &&
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
          )
            next[property.id] = "Enter a valid email address.";
          if (property.type === "url" && typeof value === "string" && value)
            try {
              if (!["http:", "https:"].includes(new URL(value).protocol))
                next[property.id] = "Enter an http or https URL.";
            } catch {
              next[property.id] =
                "Enter a complete URL, starting with https://.";
            }
        }
        setErrors(next);
        const first = Object.keys(next)[0];
        if (first) {
          formRef.current
            ?.querySelector<HTMLElement>(
              `[data-field="${CSS.escape(first)}"] input, [data-field="${CSS.escape(first)}"] button`,
            )
            ?.focus();
          return;
        }
        inFlight.current = true;
        setBusy(true);
        void createDatabaseRow(
          props.databaseId,
          props.root,
          title.trim(),
          cells,
        )
          .then(() => setSaved(true))
          .catch((error) =>
            setErrors({
              form:
                error instanceof Error
                  ? error.message
                  : "Unable to save your response. Try again.",
            }),
          )
          .finally(() => {
            inFlight.current = false;
            setBusy(false);
          });
      }}
    >
      <h3>{props.view.name}</h3>
      {props.view.formDescription && <p>{props.view.formDescription}</p>}
      <fieldset disabled={props.readOnly || busy || fileBusy}>
        <div className="db-form-field" data-field="name">
          <label htmlFor={`form-name-${props.databaseId}`}>
            Name <span aria-hidden="true">*</span>
          </label>
          <input
            id={`form-name-${props.databaseId}`}
            aria-invalid={!!errors.name}
            aria-describedby={
              errors.name ? `form-name-error-${props.databaseId}` : undefined
            }
            required
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              setErrors({});
            }}
          />
          {errors.name && (
            <p id={`form-name-error-${props.databaseId}`} role="alert">
              {errors.name}
            </p>
          )}
        </div>
        {schema.map((property) => (
          <div
            className="db-form-field"
            key={property.id}
            data-field={property.id}
          >
            <span>
              {property.name}
              {props.view.requiredProperties?.includes(property.id) ? " *" : ""}
            </span>
            {property.description && (
              <p className="db-hint">{property.description}</p>
            )}
            {property.type === "files" ? (
              <input
                aria-label={property.name}
                aria-invalid={!!errors[property.id]}
                aria-describedby={
                  errors[property.id]
                    ? `form-error-${props.databaseId}-${property.id}`
                    : undefined
                }
                type="file"
                multiple
                onChange={async (event) => {
                  const files = Array.from(event.target.files ?? []);
                  setFileBusy(true);
                  const workspaceId = useBlockStore
                    .getState()
                    .blocks.get(props.databaseId)!.workspace_id;
                  try {
                    const values: string[] = [];
                    for (const file of files) {
                      if (file.size > 20 * 1024 * 1024)
                        throw new Error("Choose files smaller than 20 MB.");
                      if (isTauri()) {
                        const asset = await saveAsset({
                          workspaceId,
                          fileName: file.name,
                          contentType: file.type || "application/octet-stream",
                          data: Array.from(
                            new Uint8Array(await file.arrayBuffer()),
                          ),
                        });
                        values.push(
                          JSON.stringify({
                            name: file.name,
                            mime: file.type,
                            localPath: asset.local_path,
                            url: "",
                          }),
                        );
                      } else {
                        const url = await new Promise<string>(
                          (resolve, reject) => {
                            const reader = new FileReader();
                            reader.onload = () =>
                              resolve(String(reader.result));
                            reader.onerror = reject;
                            reader.readAsDataURL(file);
                          },
                        );
                        values.push(
                          JSON.stringify({
                            name: file.name,
                            mime: file.type,
                            url,
                          }),
                        );
                      }
                    }
                    setCells((previous) => ({
                      ...previous,
                      [property.id]: values,
                    }));
                  } catch (error) {
                    setErrors((previous) => ({
                      ...previous,
                      [property.id]: String(error),
                    }));
                  } finally {
                    setFileBusy(false);
                  }
                }}
              />
            ) : (
              <ValueEditor
                property={property}
                label={property.name}
                invalid={!!errors[property.id]}
                describedBy={
                  errors[property.id]
                    ? `form-error-${props.databaseId}-${property.id}`
                    : undefined
                }
                value={cells[property.id] ?? null}
                onChange={(value) => {
                  setCells((previous) => ({
                    ...previous,
                    [property.id]: value,
                  }));
                  setErrors({});
                }}
              />
            )}
            {errors[property.id] && (
              <p
                id={`form-error-${props.databaseId}-${property.id}`}
                role="alert"
              >
                {errors[property.id]}
              </p>
            )}
          </div>
        ))}
        {errors.form && <p role="alert">{errors.form}</p>}
        <button
          type="submit"
          className="db-primary"
          disabled={props.readOnly || busy || fileBusy}
          aria-busy={busy}
        >
          {busy ? "Saving…" : fileBusy ? "Saving files…" : "Submit response"}
        </button>
      </fieldset>
    </form>
  );
}
