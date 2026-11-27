import "@/styles/database.css";
import { useEffect, useMemo, useRef, useState } from "react";
import * as Y from "yjs";
import {
  ArrowDownUp,
  ArrowDown,
  ArrowUp,
  MoreHorizontal,
  Check,
  ChevronDown,
  Columns3,
  Copy,
  Database,
  Expand,
  Filter,
  Grid2X2,
  LayoutList,
  LockKeyhole,
  Plus,
  SlidersHorizontal,
  Table2,
  X,
  Zap,
} from "lucide-react";
import type {
  DatabasePropertyType,
  DatabaseView,
  DatabaseViewType,
} from "@/types";
import { useBlockStore } from "@/stores/block-store";
import { useUIStore } from "@/stores/ui-store";
import { connectToRemote } from "@/lib/sync-engine";
import {
  activeViewPreference,
  createDatabaseRow,
  createRelationProperty,
  discoverDatabases,
  openDatabase,
  readDatabaseState,
  rememberView,
  resolveDatabase,
  saveView,
  setDatabaseSchema,
  setDatabaseSettings,
} from "@/lib/database-engine";
import {
  createView,
  databaseProperties,
  displayValue,
  makeProperty,
  PROPERTY_LABELS,
  rowProperties,
  safeValue,
  VIEW_LABELS,
  visibleRows,
} from "@/lib/database-model";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { EditorSyncStatus } from "./EditorSyncStatus";
import { PropertyEditor } from "./database/PropertyEditor";
import { ViewSettings, type SettingsPanel } from "./database/ViewSettings";
import {
  BoardView,
  CalendarTimelineView,
  ChartView,
  FormView,
  TableGalleryListView,
} from "./database/DatabaseViews";
import {
  CommitInput,
  DatabasePopover,
  DatabaseSearch,
} from "./database/controls";

const VIEW_ICONS = {
  table: Table2,
  kanban: Columns3,
  gallery: Grid2X2,
  list: LayoutList,
  calendar: Grid2X2,
  timeline: Columns3,
  chart: ArrowDownUp,
  form: LayoutList,
};
export function DatabaseBlock({
  databaseId: blockId,
  readOnly = false,
}: {
  databaseId: string;
  readOnly?: boolean;
}) {
  const blocks = useBlockStore((state) => state.blocks),
    block = blocks.get(blockId);
  const remoteEnabled = useUIStore((state) => state.remoteSyncEnabled),
    remoteUrl = useUIStore((state) => state.remoteSyncUrl);
  const [connection, setConnection] = useState<{
      id: string;
      root: Y.Map<unknown>;
    } | null>(null),
    [revision, setRevision] = useState(0),
    [retry, setRetry] = useState(0);
  const [error, setError] = useState(""),
    [fatal, setFatal] = useState(""),
    [selectedViewId, setSelectedViewId] = useState(() =>
      activeViewPreference(blockId, ""),
    );
  const [search, setSearch] = useState(""),
    [viewSearch, setViewSearch] = useState(""),
    [pickerOpen, setPickerOpen] = useState(false),
    [panel, setPanel] = useState<SettingsPanel | null>(null);
  const [propertyId, setPropertyId] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [expanded, setExpanded] = useState(false),
    [pageNumber, setPageNumber] = useState(0);
  const inFlight = useRef(false),
    initialized = useRef(false);
  const sourceHint = block
    ? (databaseProperties(block).sourceDatabaseId ?? blockId)
    : blockId;
  useEffect(() => {
    if (!block || block.type !== "database") return;
    let disposed = false;
    const cleanups: (() => void)[] = [];
    setConnection(null);
    setFatal("");
    void (async () => {
      const source = await resolveDatabase(blockId),
        database = await openDatabase(source.id);
      if (disposed) {
        database.destroy();
        return;
      }
      const refresh = () => setRevision((value) => value + 1);
      database.root.observeDeep(refresh);
      cleanups.push(() => {
        database.root.unobserveDeep(refresh);
        database.destroy();
      });
      setConnection({ id: source.id, root: database.root });
      if (
        !initialized.current &&
        databaseProperties(block).linked &&
        !databaseProperties(block).sourceDatabaseId
      )
        setPanel("sources");
      initialized.current = true;
    })().catch((reason) => {
      if (!disposed)
        setFatal(
          reason instanceof Error
            ? reason.message
            : "Unable to open this data source.",
        );
    });
    return () => {
      disposed = true;
      cleanups.forEach((close) => close());
    };
  }, [blockId, block?.type, sourceHint, retry]);
  // A sync reconnect must not tear down the local database or its open editors.
  useEffect(() => {
    if (!connection || !remoteEnabled) return;
    let disposed = false;
    let disconnect: (() => void) | undefined;
    void connectToRemote(connection.id, remoteUrl)
      .then((close) => {
        if (disposed) close();
        else disconnect = close;
      })
      .catch((reason) => {
        if (!disposed)
          setError(`Could not connect this data source: ${String(reason)}`);
      });
    return () => {
      disposed = true;
      disconnect?.();
    };
  }, [connection, remoteEnabled, remoteUrl]);
  useEffect(() => {
    let disposed = false;
    if (block)
      void discoverDatabases(block.workspace_id).catch((reason) => {
        if (!disposed)
          setError(
            `Could not load the data source list. ${reason instanceof Error ? reason.message : "Try again."}`,
          );
      });
    return () => {
      disposed = true;
    };
  }, [blockId, block?.workspace_id, retry]);
  const state = useMemo(
    () =>
      connection ? readDatabaseState(connection.id, connection.root) : null,
    [connection, blocks, revision],
  );
  const relationIds =
    state?.properties.schema
      .flatMap((property) =>
        property.relation ? [property.relation.databaseId] : [],
      )
      .sort()
      .join("|") ?? "";
  useEffect(() => {
    let disposed = false;
    const cleanups: (() => void)[] = [];
    for (const id of new Set(relationIds.split("|").filter(Boolean))) {
      if (id === connection?.id) continue;
      void openDatabase(id)
        .then(async (database) => {
          if (disposed) {
            database.destroy();
            return;
          }
          cleanups.push(database.destroy);
          if (remoteEnabled) {
            const disconnect = await connectToRemote(id, remoteUrl);
            if (disposed) disconnect();
            else cleanups.push(disconnect);
          }
        })
        .catch((reason) => {
          if (!disposed)
            setError(`Could not load a related data source: ${String(reason)}`);
        });
    }
    return () => {
      disposed = true;
      cleanups.forEach((close) => close());
    };
  }, [connection?.id, relationIds, remoteEnabled, remoteUrl]);
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (
        event as CustomEvent<{ databaseId: string; viewId: string }>
      ).detail;
      if (detail.databaseId === blockId) {
        setSelectedViewId(detail.viewId);
        rememberView(blockId, detail.viewId);
      }
    };
    window.addEventListener("motion:database-view", handler);
    return () => window.removeEventListener("motion:database-view", handler);
  }, [blockId]);
  if (!block) return null;
  if (!state || !connection)
    return (
      <div
        className="motion-database-loading"
        role={fatal ? "alert" : "status"}
      >
        {fatal ? (
          <>
            <p>Database unavailable. {fatal}</p>
            <button
              type="button"
              onClick={() => setRetry((value) => value + 1)}
            >
              Retry
            </button>
          </>
        ) : (
          "Loading database…"
        )}
      </div>
    );
  const { id: databaseId, root } = connection,
    { properties, rows } = state;
  const views = properties.views!,
    view =
      views.find((view) => view.id === selectedViewId) ??
      views.find((view) => view.id === properties.activeViewId) ??
      views[0];
  const sources = Array.from(blocks.values()).filter(
    (source) =>
      source.type === "database" &&
      source.workspace_id === block.workspace_id &&
      !databaseProperties(source).sourceDatabaseId,
  );
  const selectView = (id: string) => {
    setSelectedViewId(id);
    rememberView(blockId, id);
    setPageNumber(0);
    setPickerOpen(false);
    setViewSearch("");
  };
  const mutate = async (action: () => Promise<unknown>) => {
    if (readOnly || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "This change could not be saved. Try again.",
      );
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  const updateView = (next: DatabaseView) => {
    if (readOnly) return;
    void saveView(databaseId, root, next)
      .then(() => setPageNumber(0))
      .catch((reason) =>
        setError(reason instanceof Error ? reason.message : String(reason)),
      );
  };
  const reorderView = (id: string, targetIndex: number) => {
    const ordered = [...views],
      from = ordered.findIndex((item) => item.id === id);
    if (
      from < 0 ||
      targetIndex < 0 ||
      targetIndex >= ordered.length ||
      from === targetIndex
    )
      return;
    const [moved] = ordered.splice(from, 1);
    ordered.splice(targetIndex, 0, moved);
    void mutate(async () => {
      for (const [position, candidate] of ordered.entries())
        await saveView(databaseId, root, { ...candidate, position });
    });
  };
  const addView = (type: DatabaseViewType) => {
    let name = VIEW_LABELS[type],
      suffix = 2;
    while (views.some((view) => view.name === name))
      name = `${VIEW_LABELS[type]} ${suffix++}`;
    const next = {
      ...createView(type, name),
      position: views.length,
      ...(type === "kanban" || type === "chart"
        ? {
            groupBy:
              properties.schema.find((property) =>
                ["status", "select", "multi_select"].includes(property.type),
              )?.id ?? "",
          }
        : {}),
      ...(["calendar", "timeline"].includes(type)
        ? {
            datePropertyId:
              properties.schema.find((property) => property.type === "date")
                ?.id ?? "",
          }
        : {}),
    };
    void mutate(async () => {
      await saveView(databaseId, root, next);
      selectView(next.id);
    });
  };
  const addProperty = (type: DatabasePropertyType) =>
    void mutate(async () => {
      const property = makeProperty(type);
      await setDatabaseSchema(databaseId, root, [
        ...readDatabaseState(databaseId, root).properties.schema,
        property,
      ]);
      setPropertyId(property.id);
    });
  const filtered = visibleRows(rows, view, properties.schema, blocks, search),
    limit = view.rowLimit || 50,
    maxPage = Math.max(0, Math.ceil(filtered.length / limit) - 1),
    currentPage = Math.min(pageNumber, maxPage);
  const paged = ["table", "kanban", "gallery", "list"].includes(view.type)
    ? filtered.slice(currentPage * limit, (currentPage + 1) * limit)
    : filtered;
  const viewProps = {
    databaseId,
    root,
    rows: paged,
    schema: properties.schema,
    view,
    readOnly,
    onViewChange: updateView,
    onProperty: setPropertyId,
    onError: setError,
    onSetup: () => setPanel(view.type === "kanban" ? "group" : "layout"),
  };
  const Icon = VIEW_ICONS[view.type];
  const exportCsv = () => {
    const escaped = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const csv = [
      ["Name", ...properties.schema.map((property) => property.name)],
      ...filtered.map((row) => [
        rowProperties(row).text ?? "",
        ...properties.schema.map((property) =>
          displayValue(
            safeValue(row, property.id, properties.schema, blocks),
            property,
            blocks,
          ),
        ),
      ]),
    ]
      .map((record) => record.map(escaped).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${properties.title.replace(/[^\p{L}\p{N}_-]/gu, "_") || "database"}.csv`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const body = (
    <>
      <header className="motion-database-toolbar">
        {view.showTitle !== false ? (
          <CommitInput
            className="motion-database-title"
            aria-label="Database title"
            value={properties.title}
            readOnly={readOnly}
            onCommit={(title) =>
              void mutate(() =>
                setDatabaseSettings(databaseId, root, {
                  title: title.trim() || "Database",
                }),
              )
            }
          />
        ) : (
          <span className="db-source-caption">
            <Database size={14} />
            {properties.title}
          </span>
        )}
        <div className="db-toolbar-tools">
          <button
            type="button"
            aria-label={`Filter${view.filters.rules.length ? ` (${view.filters.rules.length})` : ""}`}
            data-active={view.filters.rules.length > 0}
            onClick={() => setPanel("filter")}
            disabled={readOnly}
          >
            <Filter size={15} />
            {view.filters.rules.length || ""}
          </button>
          <button
            type="button"
            aria-label="Sort"
            data-active={view.sorts.length > 0}
            onClick={() => setPanel("sort")}
            disabled={readOnly}
          >
            <ArrowDownUp size={15} />
            {view.sorts.length || ""}
          </button>
          <button
            type="button"
            aria-label="Automations"
            onClick={() => setPanel("automations")}
            disabled={readOnly}
          >
            <Zap size={15} />
          </button>
          <button
            type="button"
            aria-label="Expand database"
            onClick={() => setExpanded(true)}
          >
            <Expand size={15} />
          </button>
          <button
            type="button"
            aria-label="View settings"
            onClick={() => setPanel("menu")}
            disabled={readOnly}
          >
            <SlidersHorizontal size={15} />
          </button>
          {!readOnly && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className="db-primary" disabled={busy}>
                  New
                  <ChevronDown size={12} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem
                  onSelect={() =>
                    void mutate(() => createDatabaseRow(databaseId, root))
                  }
                >
                  <Plus />
                  New row
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    addView("form");
                  }}
                >
                  <LayoutList />
                  New form view
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={exportCsv}>
                  <Copy />
                  Export view as CSV
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </header>
      <div className="db-viewbar">
        <DatabasePopover
          label="Database views"
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          trigger={
            <button
              type="button"
              className="db-view-picker"
              aria-label="Switch database view"
            >
              <Icon size={15} />
              <span>{view.name}</span>
              <ChevronDown size={12} />
            </button>
          }
        >
          <DatabaseSearch
            label="Search views"
            value={viewSearch}
            onChange={setViewSearch}
            placeholder="Search for a view…"
          />
          <div className="db-choice-list">
            {views
              .filter((view) =>
                view.name
                  .toLocaleLowerCase()
                  .includes(viewSearch.toLocaleLowerCase()),
              )
              .map((candidate) => {
                const index = views.findIndex(
                  (item) => item.id === candidate.id,
                );
                const ViewIcon = VIEW_ICONS[candidate.type];
                return (
                  <div
                    className="db-view-choice"
                    key={candidate.id}
                    draggable={!readOnly && !properties.viewsLocked}
                    onDragStart={(event) =>
                      event.dataTransfer.setData(
                        "text/motion-view",
                        candidate.id,
                      )
                    }
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => {
                      event.preventDefault();
                      reorderView(
                        event.dataTransfer.getData("text/motion-view"),
                        index,
                      );
                    }}
                  >
                    <button
                      type="button"
                      className="db-menu-row"
                      aria-pressed={candidate.id === view.id}
                      onClick={() => selectView(candidate.id)}
                    >
                      <ViewIcon size={15} />
                      <span>{candidate.name}</span>
                      {candidate.id === view.id && <Check size={14} />}
                    </button>
                    {!readOnly && (
                      <>
                        <button
                          type="button"
                          aria-label={`Move ${candidate.name} view up`}
                          disabled={
                            properties.viewsLocked || index === 0 || busy
                          }
                          onClick={() => reorderView(candidate.id, index - 1)}
                        >
                          <ArrowUp size={12} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${candidate.name} view down`}
                          disabled={
                            properties.viewsLocked ||
                            index === views.length - 1 ||
                            busy
                          }
                          onClick={() => reorderView(candidate.id, index + 1)}
                        >
                          <ArrowDown size={12} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Settings for ${candidate.name} view`}
                          onClick={() => {
                            selectView(candidate.id);
                            setPanel("menu");
                          }}
                        >
                          <MoreHorizontal size={14} />
                        </button>
                      </>
                    )}
                  </div>
                );
              })}
          </div>
          {views.every(
            (view) =>
              !view.name
                .toLocaleLowerCase()
                .includes(viewSearch.toLocaleLowerCase()),
          ) && <p className="db-hint">No matching views.</p>}
          {!readOnly && !properties.viewsLocked && (
            <>
              <div className="db-settings-section">
                <p className="db-hint">New view</p>
                <div className="db-new-view-grid">
                  {Object.entries(VIEW_LABELS).map(([type, label]) => (
                    <button
                      type="button"
                      key={type}
                      onClick={() => {
                        addView(type as DatabaseViewType);
                        setPickerOpen(false);
                      }}
                    >
                      <Plus size={12} />
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                className="db-menu-row"
                onClick={() => {
                  setPickerOpen(false);
                  setPanel("sources");
                }}
              >
                <Database size={14} />
                New data source
              </button>
            </>
          )}
        </DatabasePopover>
        <div role="tablist" aria-label="Database view" className="db-view-tabs">
          {views.map((candidate) => (
            <button
              type="button"
              role="tab"
              tabIndex={candidate.id === view.id ? 0 : -1}
              aria-selected={candidate.id === view.id}
              key={candidate.id}
              onClick={() => selectView(candidate.id)}
              onKeyDown={(event) => {
                const index = views.findIndex(
                  (view) => view.id === candidate.id,
                );
                if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                  event.preventDefault();
                  const next =
                    views[
                      (index +
                        (event.key === "ArrowRight" ? 1 : views.length - 1)) %
                        views.length
                    ];
                  selectView(next.id);
                  (
                    event.currentTarget.parentElement?.querySelectorAll(
                      "button",
                    )[views.findIndex((item) => item.id === next.id)] as
                      HTMLElement | undefined
                  )?.focus();
                }
              }}
            >
              {candidate.name}
            </button>
          ))}
        </div>
        {!readOnly && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Add view"
                disabled={properties.viewsLocked || busy}
              >
                <Plus size={14} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="db-select-menu">
              {Object.entries(VIEW_LABELS).map(([type, label]) => (
                <DropdownMenuItem
                  key={type}
                  onSelect={() => addView(type as DatabaseViewType)}
                >
                  {label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {properties.viewsLocked && (
          <span className="db-locked" title="Views are locked">
            <LockKeyhole size={13} />
          </span>
        )}
        <div className="db-viewbar-search">
          <DatabaseSearch
            label={`Search ${properties.title}`}
            value={search}
            onChange={(value) => {
              setSearch(value);
              setPageNumber(0);
            }}
            placeholder="Search rows…"
          />
        </div>
        {!readOnly && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="db-property-add" disabled={busy}>
                <Plus size={14} />
                Property
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="db-select-menu" align="end">
              <DropdownMenuLabel>New property</DropdownMenuLabel>
              {(
                Object.entries(PROPERTY_LABELS) as [
                  DatabasePropertyType,
                  string,
                ][]
              ).map(([type, label]) => (
                <DropdownMenuItem key={type} onSelect={() => addProperty(type)}>
                  {label}
                </DropdownMenuItem>
              ))}
              {sources.length > 0 && <DropdownMenuSeparator />}
              {sources.map((target) => (
                <DropdownMenuItem
                  key={target.id}
                  onSelect={() =>
                    void mutate(() =>
                      createRelationProperty(databaseId, root, target.id),
                    )
                  }
                >
                  Relation to {databaseProperties(target).title}
                </DropdownMenuItem>
              ))}
              {properties.schema
                .filter((property) => property.relation)
                .map((relation) => (
                  <DropdownMenuItem
                    key={relation.id}
                    onSelect={() =>
                      void mutate(async () => {
                        const property = {
                          ...makeProperty("rollup"),
                          name: `${relation.name} count`,
                          rollup: {
                            relationPropertyId: relation.id,
                            aggregation: "count" as const,
                          },
                        };
                        await setDatabaseSchema(databaseId, root, [
                          ...readDatabaseState(databaseId, root).properties
                            .schema,
                          property,
                        ]);
                      })
                    }
                  >
                    Count {relation.name}
                  </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      {(view.filters.rules.length > 0 || view.sorts.length > 0) && (
        <div className="db-active-rules">
          {view.filters.rules.length > 0 && (
            <button type="button" onClick={() => setPanel("filter")}>
              <Filter size={12} />
              {view.filters.rules.length} filter
              {view.filters.rules.length === 1 ? "" : "s"}
            </button>
          )}
          {view.sorts.length > 0 && (
            <button type="button" onClick={() => setPanel("sort")}>
              <ArrowDownUp size={12} />
              {view.sorts.length} sort{view.sorts.length === 1 ? "" : "s"}
            </button>
          )}
          <span>
            {filtered.length} of {rows.length} rows
          </span>
        </div>
      )}
      {error && (
        <div className="db-error-banner" role="alert">
          <span>{error}</span>
          <button
            type="button"
            aria-label="Dismiss database error"
            onClick={() => setError("")}
          >
            <X size={14} />
          </button>
          <button
            type="button"
            onClick={() => {
              setError("");
              setRetry((value) => value + 1);
            }}
          >
            Retry
          </button>
        </div>
      )}
      {properties.description && (
        <p className="db-description">{properties.description}</p>
      )}
      <div className="db-view-content" role="tabpanel" aria-label={view.name}>
        {["table", "gallery", "list"].includes(view.type) ? (
          <TableGalleryListView {...viewProps} />
        ) : view.type === "kanban" ? (
          <BoardView {...viewProps} />
        ) : view.type === "calendar" || view.type === "timeline" ? (
          <CalendarTimelineView {...viewProps} />
        ) : view.type === "chart" ? (
          <ChartView {...viewProps} />
        ) : (
          <FormView {...viewProps} />
        )}
      </div>
      {filtered.length === 0 &&
        !["form", "calendar", "timeline", "chart"].includes(view.type) && (
          <div className="motion-database-empty">
            {rows.length ? (
              <>
                <p>No rows match this view.</p>
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    updateView({
                      ...view,
                      filters: { ...view.filters, rules: [] },
                    });
                  }}
                >
                  Clear filters and search
                </button>
              </>
            ) : (
              <p>No rows yet. Add one to start tracking work.</p>
            )}
          </div>
        )}
      <footer className="db-footer">
        <EditorSyncStatus
          pageId={databaseId}
          workspaceId={block.workspace_id}
          enabled={remoteEnabled}
          relatedPageIds={[
            ...(blocks.get(databaseId)?.parent_id
              ? [blocks.get(databaseId)!.parent_id!]
              : []),
            ...rows.map((row) => row.id),
          ]}
        />
        {!readOnly && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void mutate(() => createDatabaseRow(databaseId, root))
            }
          >
            <Plus size={14} />
            {busy ? "Adding…" : "New row"}
          </button>
        )}
        <span>
          {filtered.length} {filtered.length === 1 ? "row" : "rows"}
          {blockId !== databaseId ? " · Linked data source" : ""}
        </span>
        {filtered.length > limit &&
          ["table", "gallery", "list", "kanban"].includes(view.type) && (
            <div className="db-pagination">
              <button
                type="button"
                disabled={currentPage === 0}
                onClick={() => setPageNumber(currentPage - 1)}
              >
                Previous
              </button>
              <span>
                {currentPage + 1} / {maxPage + 1}
              </span>
              <button
                type="button"
                disabled={currentPage === maxPage}
                onClick={() => setPageNumber(currentPage + 1)}
              >
                Next
              </button>
            </div>
          )}
        <button type="button" onClick={exportCsv}>
          Export CSV
        </button>
      </footer>
    </>
  );
  return (
    <section
      className="motion-database"
      data-read-only={readOnly}
      data-full-width={properties.fullWidth}
    >
      {!expanded && body}
      <Dialog open={expanded} onOpenChange={setExpanded}>
        <DialogContent className="db-dialog db-expanded-dialog">
          <DialogTitle>{properties.title}</DialogTitle>
          <DialogDescription>
            All views use the same records and properties.
          </DialogDescription>
          <div className="db-expanded-body">{body}</div>
        </DialogContent>
      </Dialog>
      {!readOnly && (
        <>
          <ViewSettings
            blockId={blockId}
            databaseId={databaseId}
            root={root}
            properties={properties}
            view={view}
            sources={sources}
            panel={panel}
            onPanelChange={setPanel}
            onViewChange={updateView}
            onProperty={setPropertyId}
            onViewSelect={selectView}
            onError={setError}
            onExpand={() => setExpanded(true)}
          />
          <PropertyEditor
            databaseId={databaseId}
            root={root}
            propertyId={propertyId}
            sources={sources}
            onClose={() => setPropertyId(null)}
            onSelect={setPropertyId}
          />
        </>
      )}
    </section>
  );
}
