import * as Y from 'yjs';
import type {
  Block,
  DatabaseBlockProperties,
  DatabaseCellValue,
  DatabasePropertyDefinition,
  DatabaseRowProperties,
} from '@/types';
import { useBlockStore } from '@/stores/block-store';
import { getOrCreateDoc } from './sync-engine';

const ROOT_KEY = 'database';
const LOCAL_ORIGIN = 'database-engine';

export interface DatabaseState {
  properties: DatabaseBlockProperties;
  rows: Block[];
}

function parse<T>(json: string, fallback: T): T {
  try { return JSON.parse(json) as T; }
  catch { return fallback; }
}

export function databaseProperties(block: Block): DatabaseBlockProperties {
  const value = parse<Partial<DatabaseBlockProperties>>(block.properties, {});
  return {
    ...value,
    title: typeof value.title === 'string' ? value.title : 'Database',
    view: value.view === 'kanban' ? 'kanban' : 'table',
    schema: Array.isArray(value.schema) ? value.schema : [],
  };
}

export function rowProperties(block: Block): DatabaseRowProperties {
  const value = parse<Partial<DatabaseRowProperties>>(block.properties, {});
  return {
    ...value,
    text: typeof value.text === 'string' ? value.text : 'Untitled',
    databaseRow: true,
    cells: value.cells && typeof value.cells === 'object' ? value.cells : {},
  };
}

function schemaToY(schema: DatabasePropertyDefinition[]): Y.Map<Y.Map<unknown>> {
  const result = new Y.Map<Y.Map<unknown>>();
  schema.forEach((property) => {
    const value = new Y.Map<unknown>();
    Object.entries(property).forEach(([key, item]) => value.set(key, item));
    result.set(property.id, value);
  });
  return result;
}

function rowToY(row: Block): Y.Map<unknown> {
  const props = rowProperties(row);
  const value = new Y.Map<unknown>();
  value.set('id', row.id);
  value.set('position', row.position);
  value.set('title', props.text ?? 'Untitled');
  const cells = new Y.Map<DatabaseCellValue>();
  Object.entries(props.cells).forEach(([key, cell]) => cells.set(key, cell));
  value.set('cells', cells);
  return value;
}

function readSchema(root: Y.Map<unknown>): DatabasePropertyDefinition[] {
  const schema = root.get('schema');
  if (!(schema instanceof Y.Map)) return [];
  return Array.from(schema.values()).flatMap((value) => {
    if (!(value instanceof Y.Map)) return [];
    return [value.toJSON() as DatabasePropertyDefinition];
  });
}

function readRows(root: Y.Map<unknown>, database: Block): Block[] {
  const rows = root.get('rows');
  if (!(rows instanceof Y.Map)) return [];
  return Array.from(rows.values()).flatMap((value) => {
    if (!(value instanceof Y.Map)) return [];
    const id = value.get('id');
    const cells = value.get('cells');
    if (typeof id !== 'string' || !(cells instanceof Y.Map)) return [];
    const existing = useBlockStore.getState().blocks.get(id);
    const now = new Date().toISOString();
    return [{
      id,
      parent_id: database.id,
      type: 'page',
      position: Number(value.get('position')) || 0,
      workspace_id: database.workspace_id,
      created_at: existing?.created_at ?? now,
      updated_at: now,
      properties: JSON.stringify({
        ...(existing ? rowProperties(existing) : {}),
        text: String(value.get('title') ?? 'Untitled'),
        databaseRow: true,
        cells: cells.toJSON(),
      } satisfies DatabaseRowProperties),
    } satisfies Block];
  }).sort((a, b) => a.position - b.position);
}

async function reconcile(database: Block, root: Y.Map<unknown>): Promise<void> {
  const store = useBlockStore.getState();
  const properties = { ...databaseProperties(database), schema: readSchema(root) };
  await store.updateBlock(database.id, { properties });

  for (const row of readRows(root, database)) {
    const existing = useBlockStore.getState().blocks.get(row.id);
    if (existing) {
      await useBlockStore.getState().updateBlock(row.id, {
        properties: rowProperties(row),
        position: row.position,
      });
    } else {
      await useBlockStore.getState().createBlock({
        id: row.id,
        parentId: database.id,
        type: 'page',
        properties: rowProperties(row),
        position: row.position,
        workspaceId: database.workspace_id,
      });
    }
  }
}

export async function openDatabase(databaseId: string): Promise<{
  doc: Y.Doc;
  root: Y.Map<unknown>;
  destroy: () => void;
}> {
  const store = useBlockStore.getState();
  const database = store.blocks.get(databaseId);
  if (!database || database.type !== 'database') throw new Error('Database block not found');
  const rows = await store.loadChildren(database.workspace_id, database.id);
  const doc = await getOrCreateDoc(database.id);
  const root = doc.getMap(ROOT_KEY);

  if (!root.has('schema')) {
    doc.transact(() => {
      const properties = databaseProperties(database);
      root.set('schema', schemaToY(properties.schema));
      const yRows = new Y.Map<Y.Map<unknown>>();
      rows.filter((row) => row.type === 'page').forEach((row) => yRows.set(row.id, rowToY(row)));
      root.set('rows', yRows);
    }, LOCAL_ORIGIN);
  }

  const observer = (_events: Y.YEvent<Y.AbstractType<unknown>>[], transaction: Y.Transaction) => {
    if (transaction.origin === LOCAL_ORIGIN) return;
    const current = useBlockStore.getState().blocks.get(database.id) ?? database;
    void reconcile(current, root);
  };
  root.observeDeep(observer);
  await reconcile(database, root);
  return { doc, root, destroy: () => root.unobserveDeep(observer) };
}

export function readDatabaseState(databaseId: string, root: Y.Map<unknown>): DatabaseState {
  const database = useBlockStore.getState().blocks.get(databaseId);
  if (!database) throw new Error('Database block not found');
  return {
    properties: { ...databaseProperties(database), schema: readSchema(root) },
    rows: readRows(root, database),
  };
}

export async function setDatabaseSchema(
  databaseId: string,
  root: Y.Map<unknown>,
  schema: DatabasePropertyDefinition[],
): Promise<void> {
  const database = useBlockStore.getState().blocks.get(databaseId);
  if (!database) return;
  root.doc?.transact(() => root.set('schema', schemaToY(schema)), LOCAL_ORIGIN);
  await useBlockStore.getState().updateBlock(databaseId, {
    properties: { ...databaseProperties(database), schema },
  });
}

export async function createDatabaseRow(databaseId: string, root: Y.Map<unknown>, title = 'Untitled'): Promise<Block> {
  const database = useBlockStore.getState().blocks.get(databaseId);
  if (!database) throw new Error('Database block not found');
  const rows = root.get('rows') as Y.Map<Y.Map<unknown>>;
  const row = await useBlockStore.getState().createBlock({
    parentId: databaseId,
    type: 'page',
    properties: { text: title, databaseRow: true, cells: {} } satisfies DatabaseRowProperties,
    position: rows.size,
    workspaceId: database.workspace_id,
  });
  root.doc?.transact(() => rows.set(row.id, rowToY(row)), LOCAL_ORIGIN);
  return row;
}

export async function setDatabaseView(
  databaseId: string,
  view: DatabaseBlockProperties['view'],
): Promise<void> {
  const database = useBlockStore.getState().blocks.get(databaseId);
  if (!database) return;
  await useBlockStore.getState().updateBlock(databaseId, {
    properties: { ...databaseProperties(database), view },
  });
}

export async function setDatabaseRowTitle(
  root: Y.Map<unknown>,
  rowId: string,
  title: string,
): Promise<void> {
  const rows = root.get('rows');
  if (!(rows instanceof Y.Map)) return;
  const yRow = rows.get(rowId);
  if (!(yRow instanceof Y.Map)) return;
  root.doc?.transact(() => yRow.set('title', title), LOCAL_ORIGIN);
  const row = useBlockStore.getState().blocks.get(rowId);
  if (!row) return;
  await useBlockStore.getState().updateBlock(rowId, {
    properties: { ...rowProperties(row), text: title },
  });
}

export async function setDatabaseCell(
  databaseId: string,
  root: Y.Map<unknown>,
  rowId: string,
  propertyId: string,
  value: DatabaseCellValue,
): Promise<void> {
  const rows = root.get('rows');
  if (!(rows instanceof Y.Map)) return;
  const yRow = rows.get(rowId);
  if (!(yRow instanceof Y.Map)) return;
  const cells = yRow.get('cells');
  if (!(cells instanceof Y.Map)) return;
  root.doc?.transact(() => cells.set(propertyId, value), LOCAL_ORIGIN);
  const row = useBlockStore.getState().blocks.get(rowId);
  if (!row) return;
  const props = rowProperties(row);
  await useBlockStore.getState().updateBlock(rowId, {
    properties: { ...props, cells: { ...props.cells, [propertyId]: value } },
  });
  void databaseId;
}
