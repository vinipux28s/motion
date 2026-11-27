import * as Y from "yjs";
import type {
  Block,
  DatabaseAction,
  DatabaseAutomation,
  DatabaseBlockProperties,
  DatabaseCellValue,
  DatabaseFilterGroup,
  DatabasePropertyDefinition,
  DatabasePropertyType,
  DatabaseRowProperties,
  DatabaseView,
  DatabaseViewType,
} from "@/types";
import { useBlockStore } from "@/stores/block-store";
import { useAuthStore } from "@/stores/auth-store";
import { getOrCreateDoc } from "./sync-engine";
import * as bridge from "./tauri-bridge";
import {
  COMPUTED_TYPES,
  cellValue,
  createView,
  databaseProperties,
  makeProperty,
  matchesFilter,
  parseJson,
  rowProperties,
  stringValues,
} from "./database-model";
export { databaseProperties, rowProperties } from "./database-model";
const LOCAL_ORIGIN = "database-engine";
const materializingRows = new Set<string>();
const pendingRowCreates = new Map<string, Promise<void>>();
export interface DatabaseState {
  properties: DatabaseBlockProperties;
  rows: Block[];
}
function actor(): string {
  try {
    const token = useAuthStore.getState().token;
    if (!token) return "Local user";
    const claims = JSON.parse(
      new TextDecoder().decode(
        Uint8Array.from(
          atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
          (char) => char.charCodeAt(0),
        ),
      ),
    );
    return String(claims.name ?? claims.email ?? claims.sub ?? "Local user");
  } catch {
    return "Local user";
  }
}
function toMap(value: Record<string, unknown>): Y.Map<unknown> {
  const map = new Y.Map<unknown>();
  Object.entries(value).forEach(([key, item]) => {
    if (item !== undefined) map.set(key, item);
  });
  return map;
}
function schemaToY(schema: DatabasePropertyDefinition[]) {
  const map = new Y.Map<Y.Map<unknown>>();
  schema.forEach((property) => map.set(property.id, toMap({ ...property })));
  return map;
}
function rowToY(row: Block): Y.Map<unknown> {
  const props = rowProperties(row),
    map = toMap({
      id: row.id,
      position: row.position,
      title: props.text ?? "Untitled",
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      createdBy: props.createdBy ?? actor(),
      lastEditedBy: props.lastEditedBy ?? props.createdBy ?? actor(),
    });
  const cells = new Y.Map<DatabaseCellValue>();
  Object.entries(props.cells).forEach(([key, value]) => cells.set(key, value));
  map.set("cells", cells);
  return map;
}
function readSchema(root: Y.Map<unknown>): DatabasePropertyDefinition[] {
  const schema = root.get("schema");
  return schema instanceof Y.Map
    ? Array.from(schema.values()).flatMap((value) =>
        value instanceof Y.Map
          ? [value.toJSON() as DatabasePropertyDefinition]
          : [],
      )
    : [];
}
function readProperties(
  database: Block,
  root: Y.Map<unknown>,
): DatabaseBlockProperties {
  const meta = root.get("meta"),
    views = root.get("views");
  const properties = {
    ...databaseProperties(database),
    ...(meta instanceof Y.Map ? meta.toJSON() : {}),
    schema: readSchema(root),
  };
  if (views instanceof Y.Map)
    properties.views = Array.from(views.values())
      .flatMap((value) =>
        value instanceof Y.Map ? [value.toJSON() as DatabaseView] : [],
      )
      .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
  return properties;
}
function readRows(root: Y.Map<unknown>, database: Block): Block[] {
  const rows = root.get("rows");
  if (!(rows instanceof Y.Map)) return [];
  return Array.from(rows.values())
    .flatMap((value) => {
      if (!(value instanceof Y.Map)) return [];
      const id = value.get("id"),
        cells = value.get("cells");
      if (typeof id !== "string" || !(cells instanceof Y.Map)) return [];
      const existing = useBlockStore.getState().blocks.get(id),
        now = new Date().toISOString();
      return [
        {
          id,
          parent_id: database.id,
          type: "page" as const,
          position: Number(value.get("position")) || 0,
          workspace_id: database.workspace_id,
          created_at: String(
            value.get("createdAt") || existing?.created_at || now,
          ),
          updated_at: String(
            value.get("updatedAt") || existing?.updated_at || now,
          ),
          properties: JSON.stringify({
            ...(existing ? rowProperties(existing) : {}),
            text: String(value.get("title") ?? "Untitled"),
            databaseRow: true,
            cells: cells.toJSON(),
            createdBy: String(value.get("createdBy") ?? "Unknown"),
            lastEditedBy: String(
              value.get("lastEditedBy") ?? value.get("createdBy") ?? "Unknown",
            ),
          } satisfies DatabaseRowProperties),
        },
      ];
    })
    .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
}
async function persist(databaseId: string, root: Y.Map<unknown>) {
  const database = useBlockStore.getState().blocks.get(databaseId);
  if (!database) return;
  const properties = readProperties(database, root);
  if (JSON.stringify(properties) !== database.properties)
    await useBlockStore.getState().updateBlock(databaseId, { properties });
}
async function persistRow(
  databaseId: string,
  root: Y.Map<unknown>,
  rowId: string,
) {
  const database = useBlockStore.getState().blocks.get(databaseId);
  if (!database) return;
  const row = readRows(root, database).find((row) => row.id === rowId);
  if (!row) return;
  const existing = useBlockStore.getState().blocks.get(rowId);
  if (existing) {
    if (
      existing.properties !== row.properties ||
      existing.position !== row.position
    )
      await useBlockStore.getState().updateBlock(rowId, {
        properties: rowProperties(row),
        position: row.position,
      });
  } else
    await useBlockStore.getState().createBlock({
      id: row.id,
      parentId: databaseId,
      type: "page",
      properties: rowProperties(row),
      position: row.position,
      workspaceId: row.workspace_id,
    });
}
async function reconcile(databaseId: string, root: Y.Map<unknown>) {
  await persist(databaseId, root);
  const database = useBlockStore.getState().blocks.get(databaseId);
  if (!database) return;
  const rows = readRows(root, database),
    ids = new Set(rows.map((row) => row.id));
  for (const row of rows) await persistRow(databaseId, root, row.id);
  for (const row of useBlockStore.getState().blocks.values()) {
    if (
      row.type === "page" &&
      row.parent_id === databaseId &&
      parseJson<Partial<DatabaseRowProperties>>(row.properties, {})
        .databaseRow &&
      !ids.has(row.id)
    )
      await useBlockStore.getState().deleteBlock(row.id);
  }
}
export async function discoverDatabases(workspaceId: string): Promise<Block[]> {
  const databases = await bridge.getDatabases(workspaceId);
  useBlockStore.setState((state) => {
    const blocks = new Map(state.blocks);
    databases.forEach((block) => {
      if (!blocks.has(block.id)) blocks.set(block.id, block);
    });
    return { blocks };
  });
  return Array.from(useBlockStore.getState().blocks.values()).filter(
    (block) =>
      block.workspace_id === workspaceId &&
      block.type === "database" &&
      !databaseProperties(block).sourceDatabaseId,
  );
}
export async function ensureDatabase(databaseId: string): Promise<Block> {
  let block = useBlockStore.getState().blocks.get(databaseId);
  if (!block) {
    block = await bridge.getBlock(databaseId);
    useBlockStore.setState((state) => ({
      blocks: new Map(state.blocks).set(block!.id, block!),
    }));
  }
  if (!block || block.type !== "database")
    throw new Error("Data source not found");
  return block;
}
export async function resolveDatabase(databaseId: string): Promise<Block> {
  const visited = new Set<string>();
  let database = await ensureDatabase(databaseId);
  const workspaceId = database.workspace_id;
  while (databaseProperties(database).sourceDatabaseId) {
    if (visited.has(database.id) || visited.size > 20)
      throw new Error("Circular data source link");
    visited.add(database.id);
    database = await ensureDatabase(
      databaseProperties(database).sourceDatabaseId!,
    );
    if (database.workspace_id !== workspaceId)
      throw new Error("Data sources must belong to this workspace");
  }
  return database;
}
export async function openDatabase(
  databaseId: string,
): Promise<{ doc: Y.Doc; root: Y.Map<unknown>; destroy: () => void }> {
  const database = await ensureDatabase(databaseId);
  const stored = await bridge.getBlocks(database.workspace_id, database.id);
  // Loading a second linked view must not replace edits awaiting their disk write.
  useBlockStore.setState((state) => {
    const blocks = new Map(state.blocks);
    stored.forEach((row) => {
      if (!blocks.has(row.id)) blocks.set(row.id, row);
    });
    return { blocks };
  });
  const rows = [...useBlockStore.getState().blocks.values()].filter(
    (row) => row.parent_id === databaseId,
  );
  const doc = await getOrCreateDoc(database.id),
    root = doc.getMap("database");
  doc.transact(() => {
    const properties = databaseProperties(database);
    if (!root.has("schema")) {
      root.set("schema", schemaToY(properties.schema));
      const yRows = new Y.Map<Y.Map<unknown>>();
      rows
        .filter((row) => row.type === "page")
        .forEach((row) => yRows.set(row.id, rowToY(row)));
      root.set("rows", yRows);
    }
    if (!root.has("meta"))
      root.set(
        "meta",
        toMap({
          title: properties.title,
          description: properties.description ?? "",
          automations: properties.automations ?? [],
          viewsLocked: properties.viewsLocked ?? false,
          fullWidth: properties.fullWidth ?? false,
        }),
      );
    if (!root.has("views")) {
      const views = new Y.Map<Y.Map<unknown>>();
      properties.views!.forEach((view, position) =>
        views.set(view.id, toMap({ ...view, position })),
      );
      root.set("views", views);
    }
  }, LOCAL_ORIGIN);
  let disposed = false,
    pending = Promise.resolve();
  const observer = (
    _events: Y.YEvent<Y.AbstractType<unknown>>[],
    transaction: Y.Transaction,
  ) => {
    if (transaction.origin === LOCAL_ORIGIN || disposed) return;
    pending = pending
      .then(() => (disposed ? undefined : reconcile(databaseId, root)))
      .catch((error) => console.error("Database sync failed", error));
  };
  root.observeDeep(observer);
  const unsubscribe = useBlockStore.subscribe((state, previous) => {
    if (state.blocks === previous.blocks || disposed) return;
    const yRows = root.get("rows");
    if (!(yRows instanceof Y.Map)) return;
    for (const [id, value] of yRows.entries()) {
      const row = state.blocks.get(id),
        old = previous.blocks.get(id);
      if (
        row &&
        !materializingRows.has(id) &&
        row !== old &&
        value instanceof Y.Map &&
        rowProperties(row).text !== value.get("title")
      ) {
        doc.transact(() => {
          value.set("title", rowProperties(row).text);
          value.set("updatedAt", row.updated_at);
          value.set("lastEditedBy", actor());
        }, LOCAL_ORIGIN);
      }
    }
  });
  await reconcile(databaseId, root);
  return {
    doc,
    root,
    destroy: () => {
      disposed = true;
      root.unobserveDeep(observer);
      unsubscribe();
    },
  };
}
export function readDatabaseState(
  databaseId: string,
  root: Y.Map<unknown>,
): DatabaseState {
  const database = useBlockStore.getState().blocks.get(databaseId);
  if (!database) throw new Error("Database block not found");
  return {
    properties: readProperties(database, root),
    rows: readRows(root, database),
  };
}
export async function setDatabaseSettings(
  databaseId: string,
  root: Y.Map<unknown>,
  changes: Partial<DatabaseBlockProperties>,
) {
  const meta = root.get("meta") as Y.Map<unknown>;
  root.doc?.transact(
    () =>
      Object.entries(changes).forEach(([key, value]) => {
        if (value !== undefined) meta.set(key, value);
      }),
    LOCAL_ORIGIN,
  );
  await persist(databaseId, root);
}
export async function setDatabaseTitle(databaseId: string, title: string) {
  const connection = await openDatabase(databaseId);
  try {
    await setDatabaseSettings(databaseId, connection.root, { title });
  } finally {
    connection.destroy();
  }
}
export async function setDatabaseSchema(
  databaseId: string,
  root: Y.Map<unknown>,
  schema: DatabasePropertyDefinition[],
) {
  const previous = readSchema(root);
  schema = schema.map((property) => {
    if (property.type !== "formula") return property;
    const old = previous.find((item) => item.id === property.id);
    const changed = !old || old.formula !== property.formula;
    return {
      ...property,
      formulaBindings: changed
        ? Object.fromEntries(schema.map((item) => [item.name, item.id]))
        : (property.formulaBindings ??
          Object.fromEntries(previous.map((item) => [item.name, item.id]))),
    };
  });
  const removed = new Set(
    previous
      .filter((property) => !schema.some((item) => item.id === property.id))
      .map((property) => property.id),
  );
  const prune = (group: DatabaseFilterGroup): DatabaseFilterGroup => ({
    ...group,
    rules: group.rules
      .filter((rule) => "rules" in rule || !removed.has(rule.propertyId))
      .map((rule) => ("rules" in rule ? prune(rule) : rule))
      .filter((rule) => !("rules" in rule) || rule.rules.length > 0),
  });
  const ySchema = root.get("schema") as Y.Map<Y.Map<unknown>>;
  root.doc?.transact(() => {
    const ids = new Set(schema.map((property) => property.id));
    Array.from(ySchema.keys()).forEach((id) => {
      if (!ids.has(id)) ySchema.delete(id);
    });
    schema.forEach((property) => {
      let map = ySchema.get(property.id);
      if (!map) {
        ySchema.set(property.id, toMap({ ...property }));
        return;
      }
      Object.keys(map.toJSON()).forEach((key) => {
        if (!(key in property)) map!.delete(key);
      });
      Object.entries(property).forEach(([key, value]) => {
        if (value === undefined) map!.delete(key);
        else if (JSON.stringify(map!.get(key)) !== JSON.stringify(value))
          map!.set(key, value);
      });
    });
    if (removed.size) {
      const views = root.get("views") as Y.Map<Y.Map<unknown>>;
      views?.forEach((map) => {
        const view = map.toJSON() as DatabaseView;
        map.set("filters", prune(view.filters));
        map.set(
          "sorts",
          view.sorts.filter((sort) => !removed.has(sort.propertyId)),
        );
        map.set(
          "colorRules",
          view.colorRules.filter(
            (rule) => !removed.has(rule.filter.propertyId),
          ),
        );
        for (const key of [
          "hiddenProperties",
          "propertyOrder",
          "requiredProperties",
        ] as const)
          if (view[key])
            map.set(
              key,
              view[key]!.filter((id) => !removed.has(id)),
            );
        for (const key of [
          "groupBy",
          "datePropertyId",
          "endDatePropertyId",
          "chartPropertyId",
          "cardPreview",
        ] as const)
          if (removed.has(view[key] ?? "")) map.delete(key);
      });
      const meta = root.get("meta") as Y.Map<unknown>;
      const automations =
        (meta.get("automations") as DatabaseAutomation[]) ?? [];
      meta.set(
        "automations",
        automations.map((automation) =>
          removed.has(automation.propertyId ?? "") ||
          removed.has(automation.filter?.propertyId ?? "")
            ? { ...automation, enabled: false }
            : automation,
        ),
      );
    }
  }, LOCAL_ORIGIN);
  await persist(databaseId, root);
}
export async function saveView(
  databaseId: string,
  root: Y.Map<unknown>,
  view: DatabaseView,
) {
  if (readDatabaseState(databaseId, root).properties.viewsLocked)
    throw new Error("Unlock views before changing their settings.");
  const views = root.get("views") as Y.Map<Y.Map<unknown>>;
  root.doc?.transact(() => {
    const map = views.get(view.id);
    if (!map) views.set(view.id, toMap({ ...view }));
    else
      Object.entries(view).forEach(([key, value]) => {
        if (value === undefined) map.delete(key);
        else if (JSON.stringify(map.get(key)) !== JSON.stringify(value))
          map.set(key, value);
      });
  }, LOCAL_ORIGIN);
  await persist(databaseId, root);
}
export async function deleteView(
  databaseId: string,
  root: Y.Map<unknown>,
  viewId: string,
) {
  const state = readDatabaseState(databaseId, root);
  if (state.properties.viewsLocked)
    throw new Error("Unlock views before deleting a view.");
  const views = root.get("views") as Y.Map<Y.Map<unknown>>;
  if (views.size <= 1)
    throw new Error("Keep at least one view of this data source.");
  root.doc?.transact(() => views.delete(viewId), LOCAL_ORIGIN);
  await persist(databaseId, root);
}
export async function setDatabaseView(
  databaseId: string,
  type: DatabaseViewType,
) {
  const connection = await openDatabase(databaseId);
  try {
    const state = readDatabaseState(databaseId, connection.root);
    const view = state.properties.views?.find((view) => view.type === type) ?? {
      ...createView(type),
      position: state.properties.views!.length,
    };
    if (!state.properties.views!.some((item) => item.id === view.id))
      await saveView(databaseId, connection.root, view);
    await useBlockStore.getState().updateBlock(databaseId, {
      properties: {
        ...readDatabaseState(databaseId, connection.root).properties,
        activeViewId: view.id,
        view: type,
      },
    });
  } finally {
    connection.destroy();
  }
}
function touch(root: Y.Map<unknown>, rowId: string) {
  const row = (root.get("rows") as Y.Map<Y.Map<unknown>>).get(rowId);
  if (row) {
    row.set("updatedAt", new Date().toISOString());
    row.set("lastEditedBy", actor());
  }
}
export async function setDatabaseRowTitle(
  root: Y.Map<unknown>,
  rowId: string,
  title: string,
) {
  const rows = root.get("rows") as Y.Map<Y.Map<unknown>>,
    row = rows.get(rowId);
  if (!row) return;
  root.doc?.transact(() => {
    row.set("title", title);
    touch(root, rowId);
  }, LOCAL_ORIGIN);
  const existing = useBlockStore.getState().blocks.get(rowId);
  if (existing?.parent_id) await persistRow(existing.parent_id, root, rowId);
}
async function writeCell(
  databaseId: string,
  root: Y.Map<unknown>,
  rowId: string,
  propertyId: string,
  value: DatabaseCellValue,
) {
  const row = (root.get("rows") as Y.Map<Y.Map<unknown>>).get(rowId),
    cells = row?.get("cells");
  if (!(cells instanceof Y.Map)) return;
  root.doc?.transact(() => {
    cells.set(propertyId, value);
    touch(root, rowId);
  }, LOCAL_ORIGIN);
  await persistRow(databaseId, root, rowId);
}
export async function setDatabaseCell(
  databaseId: string,
  root: Y.Map<unknown>,
  rowId: string,
  propertyId: string,
  value: DatabaseCellValue,
  runAutomations = true,
) {
  const state = readDatabaseState(databaseId, root),
    property = state.properties.schema.find((item) => item.id === propertyId);
  if (
    !property ||
    property.readOnly ||
    COMPUTED_TYPES.has(property.type) ||
    property.type === "button"
  )
    throw new Error("This property is read-only.");
  const row = state.rows.find((row) => row.id === rowId);
  if (!row) return;
  if (
    JSON.stringify(rowProperties(row).cells[propertyId] ?? null) ===
    JSON.stringify(value)
  )
    return;
  if (property.type === "relation")
    await setDatabaseRelation(
      databaseId,
      root,
      rowId,
      property,
      stringValues(value),
    );
  else await writeCell(databaseId, root, rowId, propertyId, value);
  if (runAutomations)
    await triggerAutomations(
      databaseId,
      root,
      rowId,
      "property_changed",
      propertyId,
    );
}
export async function createDatabaseRow(
  databaseId: string,
  root: Y.Map<unknown>,
  title = "Untitled",
  cells: Record<string, DatabaseCellValue> = {},
  runAutomations = true,
): Promise<Block> {
  const database = await ensureDatabase(databaseId),
    rows = root.get("rows") as Y.Map<Y.Map<unknown>>;
  const allowed = new Set(
    readSchema(root)
      .filter(
        (property) =>
          !COMPUTED_TYPES.has(property.type) &&
          property.type !== "button" &&
          !property.readOnly,
      )
      .map((property) => property.id),
  );
  const values = Object.fromEntries(
    Object.entries(cells).filter(([id]) => allowed.has(id)),
  );
  const relations = readSchema(root).filter(
    (property) => property.type === "relation",
  );
  const initial = Object.fromEntries(
    Object.entries(values).filter(
      ([id]) => !relations.some((property) => property.id === id),
    ),
  );
  const position =
    Math.max(
      -1,
      ...Array.from(rows.values()).map(
        (row) => Number(row.get("position")) || 0,
      ),
    ) + 1;
  const properties: DatabaseRowProperties = {
    text: title,
    databaseRow: true,
    cells: initial,
    createdBy: actor(),
    lastEditedBy: actor(),
  };
  const now = new Date().toISOString();
  const row: Block = {
    id: crypto.randomUUID(),
    parent_id: databaseId,
    type: "page",
    properties: JSON.stringify(properties),
    position,
    workspace_id: database.workspace_id,
    created_at: now,
    updated_at: now,
  };
  // The source document owns a row's identity before disk work starts. A failed
  // create stays visible and retryable, rather than submitting a second record.
  root.doc?.transact(() => rows.set(row.id, rowToY(row)), LOCAL_ORIGIN);
  useBlockStore.setState((state) => ({
    blocks: new Map(state.blocks).set(row.id, row),
  }));
  materializingRows.add(row.id);
  const materialize = (async () => {
    try {
      await useBlockStore.getState().createBlock({
        id: row.id,
        parentId: databaseId,
        type: "page",
        properties,
        position,
        workspaceId: database.workspace_id,
      });
      // Cells and names can change while native creation is pending. Restore the
      // current source values instead of the creation request's initial snapshot.
      await persistRow(databaseId, root, row.id);
    } catch {
      // local-persistence retains the failed operation under this stable row ID.
      // The database save indicator retries it without creating a second record.
    } finally {
      materializingRows.delete(row.id);
    }
  })();
  pendingRowCreates.set(row.id, materialize);
  await materialize;
  pendingRowCreates.delete(row.id);
  for (const property of relations)
    if (Array.isArray(values[property.id]))
      await setDatabaseRelation(
        databaseId,
        root,
        row.id,
        property,
        values[property.id] as string[],
      );
  if (runAutomations)
    await triggerAutomations(databaseId, root, row.id, "row_added");
  return useBlockStore.getState().blocks.get(row.id) ?? row;
}
export async function createRelationProperty(
  databaseId: string,
  root: Y.Map<unknown>,
  targetDatabaseId: string,
): Promise<string> {
  const source = await ensureDatabase(databaseId),
    target = await resolveDatabase(targetDatabaseId);
  if (source.workspace_id !== target.workspace_id)
    throw new Error("Relations must stay in the same workspace.");
  const connection =
      databaseId === target.id ? null : await openDatabase(target.id),
    targetRoot = connection?.root ?? root;
  try {
    const sourceId = crypto.randomUUID(),
      reciprocalId = crypto.randomUUID();
    const sourceProperty: DatabasePropertyDefinition = {
      ...makeProperty("relation"),
      id: sourceId,
      name: readDatabaseState(target.id, targetRoot).properties.title,
      relation: { databaseId: target.id, reciprocalPropertyId: reciprocalId },
    };
    const reciprocalProperty: DatabasePropertyDefinition = {
      ...makeProperty("relation"),
      id: reciprocalId,
      name: readDatabaseState(databaseId, root).properties.title,
      relation: { databaseId, reciprocalPropertyId: sourceId },
    };
    if (source.id === target.id)
      await setDatabaseSchema(databaseId, root, [
        ...readSchema(root),
        sourceProperty,
        reciprocalProperty,
      ]);
    else {
      await setDatabaseSchema(databaseId, root, [
        ...readSchema(root),
        sourceProperty,
      ]);
      await setDatabaseSchema(target.id, targetRoot, [
        ...readSchema(targetRoot),
        reciprocalProperty,
      ]);
    }
    return sourceId;
  } finally {
    connection?.destroy();
  }
}
export async function setDatabaseRelation(
  databaseId: string,
  root: Y.Map<unknown>,
  rowId: string,
  property: DatabasePropertyDefinition,
  targetRowIds: string[],
) {
  if (!property.relation) return;
  const row = useBlockStore.getState().blocks.get(rowId);
  if (!row) return;
  const connection =
      property.relation.databaseId === databaseId
        ? null
        : await openDatabase(property.relation.databaseId),
    targetRoot = connection?.root ?? root;
  try {
    const targets = readDatabaseState(
      property.relation.databaseId,
      targetRoot,
    ).rows;
    const valid = [...new Set(targetRowIds)].filter((id) =>
      targets.some(
        (target) =>
          target.id === id && target.workspace_id === row.workspace_id,
      ),
    );
    if (property.relation.limit && valid.length > property.relation.limit)
      throw new Error(
        `This relation allows ${property.relation.limit} linked row(s).`,
      );
    const reciprocal = readSchema(targetRoot).find(
      (item) => item.id === property.relation!.reciprocalPropertyId,
    );
    if (reciprocal?.relation?.limit)
      for (const id of valid) {
        const target = targets.find((target) => target.id === id)!;
        const linked = rowProperties(target).cells[reciprocal.id];
        if (
          Array.isArray(linked) &&
          !linked.includes(rowId) &&
          linked.length >= reciprocal.relation.limit
        )
          throw new Error("A linked row has reached its relation limit.");
      }
    const previous = rowProperties(row).cells[property.id],
      old = stringValues(previous);
    await writeCell(databaseId, root, rowId, property.id, valid);
    for (const id of new Set([...old, ...valid])) {
      const target = useBlockStore.getState().blocks.get(id);
      if (!target) continue;
      const value =
          rowProperties(target).cells[property.relation.reciprocalPropertyId],
        linked = new Set(stringValues(value));
      if (valid.includes(id)) linked.add(rowId);
      else linked.delete(rowId);
      await writeCell(
        property.relation.databaseId,
        targetRoot,
        id,
        property.relation.reciprocalPropertyId,
        [...linked],
      );
    }
  } finally {
    connection?.destroy();
  }
}
export async function deleteDatabaseRow(
  databaseId: string,
  root: Y.Map<unknown>,
  rowId: string,
) {
  await pendingRowCreates.get(rowId);
  for (const property of readSchema(root))
    if (property.relation)
      await setDatabaseRelation(databaseId, root, rowId, property, []);
  await useBlockStore.getState().deleteBlock(rowId);
  root.doc?.transact(
    () => (root.get("rows") as Y.Map<unknown>).delete(rowId),
    LOCAL_ORIGIN,
  );
}
export async function duplicateDatabaseRow(
  databaseId: string,
  root: Y.Map<unknown>,
  row: Block,
) {
  return createDatabaseRow(
    databaseId,
    root,
    `${rowProperties(row).text} (copy)`,
    { ...rowProperties(row).cells },
  );
}
export async function deleteDatabaseProperty(
  databaseId: string,
  root: Y.Map<unknown>,
  propertyId: string,
) {
  const property = readSchema(root).find(
    (property) => property.id === propertyId,
  );
  if (!property) return;
  if (property.relation) {
    for (const row of readDatabaseState(databaseId, root).rows)
      await setDatabaseRelation(databaseId, root, row.id, property, []);
    const targetId = property.relation.databaseId,
      connection =
        targetId === databaseId ? null : await openDatabase(targetId),
      targetRoot = connection?.root ?? root;
    try {
      await setDatabaseSchema(
        targetId,
        targetRoot,
        readSchema(targetRoot).filter(
          (item) => item.id !== property.relation!.reciprocalPropertyId,
        ),
      );
    } finally {
      connection?.destroy();
    }
  }
  await setDatabaseSchema(
    databaseId,
    root,
    readSchema(root).filter((item) => item.id !== propertyId),
  );
  const rows = root.get("rows") as Y.Map<Y.Map<unknown>>;
  root.doc?.transact(
    () =>
      rows.forEach((row) =>
        (row.get("cells") as Y.Map<unknown>).delete(propertyId),
      ),
    LOCAL_ORIGIN,
  );
  for (const id of rows.keys()) await persistRow(databaseId, root, id);
}
export async function deleteDatabaseOption(
  databaseId: string,
  root: Y.Map<unknown>,
  propertyId: string,
  optionId: string,
) {
  const schema = readSchema(root),
    property = schema.find((item) => item.id === propertyId);
  if (!property?.options) return;
  await setDatabaseSchema(
    databaseId,
    root,
    schema.map((item) =>
      item.id === propertyId
        ? {
            ...item,
            options: item.options!.filter((option) => option.id !== optionId),
          }
        : item,
    ),
  );
  for (const row of readDatabaseState(databaseId, root).rows) {
    const value = rowProperties(row).cells[propertyId];
    if (Array.isArray(value) && value.includes(optionId))
      await writeCell(
        databaseId,
        root,
        row.id,
        propertyId,
        value.filter((id) => id !== optionId),
      );
    else if (value === optionId)
      await writeCell(databaseId, root, row.id, propertyId, null);
  }
}
export async function changePropertyType(
  databaseId: string,
  root: Y.Map<unknown>,
  propertyId: string,
  type: DatabasePropertyType,
) {
  const state = readDatabaseState(databaseId, root),
    property = state.properties.schema.find((item) => item.id === propertyId);
  if (!property) return;
  if (property.type === type) return;
  if (property.relation)
    await deleteDatabaseProperty(databaseId, root, propertyId);
  const next = {
    ...makeProperty(type),
    id: property.id,
    name: property.name,
    description: property.description,
    wrap: property.wrap,
  };
  await setDatabaseSchema(databaseId, root, [
    ...readSchema(root).filter((item) => item.id !== propertyId),
    next,
  ]);
  for (const row of state.rows) {
    const value = rowProperties(row).cells[propertyId];
    const converted =
      type === "checkbox"
        ? value === true || value === "true"
        : type === "number"
          ? value != null && value !== "" && Number.isFinite(Number(value))
            ? Number(value)
            : null
          : ["multi_select", "person", "files", "relation"].includes(type)
            ? Array.isArray(value)
              ? value
              : value
                ? [String(value)]
                : []
            : ["select", "status"].includes(type)
              ? next.options?.some((option) => option.id === value)
                ? (value ?? null)
                : null
              : COMPUTED_TYPES.has(type) || type === "button"
                ? null
                : value == null
                  ? null
                  : Array.isArray(value)
                    ? value.join(", ")
                    : String(value);
    await writeCell(databaseId, root, row.id, propertyId, converted);
  }
}
export async function duplicateDatabaseProperty(
  databaseId: string,
  root: Y.Map<unknown>,
  propertyId: string,
) {
  const state = readDatabaseState(databaseId, root),
    property = state.properties.schema.find((item) => item.id === propertyId);
  if (!property) return;
  const id = property.relation
    ? await createRelationProperty(
        databaseId,
        root,
        property.relation.databaseId,
      )
    : crypto.randomUUID();
  const copy = {
    ...property,
    id,
    name: `${property.name} (copy)`,
    ...(property.relation
      ? { relation: readSchema(root).find((item) => item.id === id)!.relation }
      : {}),
  };
  await setDatabaseSchema(databaseId, root, [
    ...readSchema(root).filter((item) => item.id !== id),
    copy,
  ]);
  if (!COMPUTED_TYPES.has(property.type) && property.type !== "button")
    for (const row of state.rows) {
      const value = rowProperties(row).cells[property.id] ?? null;
      if (property.relation)
        await setDatabaseRelation(
          databaseId,
          root,
          row.id,
          copy,
          stringValues(value),
        );
      else await writeCell(databaseId, root, row.id, id, value);
    }
  return id;
}
export async function runRowActions(
  databaseId: string,
  root: Y.Map<unknown>,
  rowId: string,
  actions: DatabaseAction[],
) {
  if (actions.length > 30)
    throw new Error("An automation can run at most 30 actions.");
  for (const action of actions) {
    if (action.type === "open_row") {
      const row = useBlockStore.getState().blocks.get(rowId);
      if (row) await useBlockStore.getState().openPage(row.workspace_id, rowId);
    } else if (action.type === "add_row") {
      const target = await resolveDatabase(action.databaseId || databaseId);
      if (
        target.workspace_id !== (await ensureDatabase(databaseId)).workspace_id
      )
        throw new Error("Actions must stay in the same workspace.");
      const connection =
        target.id === databaseId ? null : await openDatabase(target.id);
      try {
        await createDatabaseRow(
          target.id,
          connection?.root ?? root,
          action.title || "Untitled",
          {},
          false,
        );
      } finally {
        connection?.destroy();
      }
    } else if (action.propertyId === "name")
      await setDatabaseRowTitle(
        root,
        rowId,
        action.type === "set"
          ? String(action.value ?? "")
          : (rowProperties(useBlockStore.getState().blocks.get(rowId)!).text ??
              "Untitled"),
      );
    else if (action.propertyId) {
      const state = readDatabaseState(databaseId, root),
        row = state.rows.find((row) => row.id === rowId),
        definition = state.properties.schema.find(
          (property) => property.id === action.propertyId,
        );
      if (!row || !definition) continue;
      const next =
        action.type === "increment"
          ? Number(
              cellValue(
                row,
                definition,
                state.properties.schema,
                useBlockStore.getState().blocks,
              ) || 0,
            ) + Number(action.value || 0)
          : (action.value ?? null);
      if (typeof next === "number" && !Number.isFinite(next))
        throw new Error("Action requires a finite number.");
      await setDatabaseCell(
        databaseId,
        root,
        rowId,
        action.propertyId,
        next,
        false,
      );
    }
  }
}
async function triggerAutomations(
  databaseId: string,
  root: Y.Map<unknown>,
  rowId: string,
  trigger: DatabaseAutomation["trigger"],
  propertyId?: string,
) {
  const state = readDatabaseState(databaseId, root);
  const automations = (state.properties.automations ?? []).filter(
    (rule) =>
      rule.enabled &&
      rule.trigger === trigger &&
      (!rule.propertyId || rule.propertyId === propertyId),
  );
  for (const automation of automations) {
    const current = readDatabaseState(databaseId, root),
      row = current.rows.find((row) => row.id === rowId);
    if (
      row &&
      (!automation.filter ||
        matchesFilter(
          row,
          automation.filter,
          current.properties.schema,
          useBlockStore.getState().blocks,
        ))
    )
      await runRowActions(databaseId, root, rowId, automation.actions);
  }
}
export function rollupValue(
  row: Block,
  property: DatabasePropertyDefinition,
  schema: DatabasePropertyDefinition[],
  blocks: Map<string, Block>,
): string | number {
  try {
    const value = cellValue(row, property, schema, blocks);
    return Array.isArray(value)
      ? value.join(", ")
      : typeof value === "number"
        ? value
        : String(value ?? "");
  } catch {
    return "Calculation error";
  }
}
export async function linkDataSource(blockId: string, sourceId: string) {
  const block = await ensureDatabase(blockId),
    source = await resolveDatabase(sourceId);
  if (source.id === blockId)
    throw new Error("A database cannot link to itself.");
  if (block.workspace_id !== source.workspace_id)
    throw new Error("Data sources must belong to this workspace.");
  await useBlockStore.getState().updateBlock(blockId, {
    properties: { ...databaseProperties(block), sourceDatabaseId: source.id },
  });
}
export async function createDataSource(blockId: string, title: string) {
  const block = await ensureDatabase(blockId);
  const source = await useBlockStore.getState().createBlock({
    parentId: blockId,
    type: "database",
    workspaceId: block.workspace_id,
    properties: { title, view: "table", schema: [] },
  });
  await linkDataSource(blockId, source.id);
  return source;
}
export function databaseLink(block: Block, viewId: string): string {
  const visited = new Set<string>();
  let pageId = block.parent_id ?? block.id;
  let parent = useBlockStore.getState().blocks.get(pageId);
  while (
    parent &&
    parent.type !== "page" &&
    parent.parent_id &&
    !visited.has(parent.id)
  ) {
    visited.add(parent.id);
    pageId = parent.parent_id;
    parent = useBlockStore.getState().blocks.get(pageId);
  }
  return `motion://page/${pageId}?block=${encodeURIComponent(block.id)}&database=${encodeURIComponent(block.id)}&view=${encodeURIComponent(viewId)}`;
}
export function activeViewPreference(
  blockId: string,
  fallback: string,
): string {
  try {
    return localStorage.getItem(`motion-database-view:${blockId}`) || fallback;
  } catch {
    return fallback;
  }
}
export function rememberView(blockId: string, viewId: string) {
  try {
    localStorage.setItem(`motion-database-view:${blockId}`, viewId);
  } catch {
    /* Session-only preference when storage is unavailable. */
  }
}
export function parseDatabaseFile(value: string): {
  name: string;
  url: string;
  mime?: string;
} {
  return parseJson(value, { name: value, url: value });
}
