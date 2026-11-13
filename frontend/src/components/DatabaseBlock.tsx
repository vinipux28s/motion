import { useCallback, useEffect, useMemo, useState } from 'react';
import * as Y from 'yjs';
import { Check, Columns3, Plus, Table2 } from 'lucide-react';
import type {
  Block,
  DatabaseCellValue,
  DatabasePropertyDefinition,
  DatabasePropertyType,
} from '@/types';
import { useBlockStore } from '@/stores/block-store';
import { useUIStore } from '@/stores/ui-store';
import {
  createDatabaseRow,
  createRelationProperty,
  openDatabase,
  readDatabaseState,
  rowProperties,
  rollupValue,
  setDatabaseCell,
  setDatabaseRowTitle,
  setDatabaseRelation,
  setDatabaseSchema,
  setDatabaseTitle,
  setDatabaseView,
} from '@/lib/database-engine';
import { connectToRemote } from '@/lib/sync-engine';

const PROPERTY_LABELS: Record<DatabasePropertyType, string> = {
  text: 'Text',
  number: 'Number',
  select: 'Select',
  date: 'Date',
  checkbox: 'Checkbox',
  relation: 'Relation',
  rollup: 'Rollup',
};

const BASIC_PROPERTY_TYPES: DatabasePropertyType[] = ['text', 'number', 'select', 'date', 'checkbox'];
const DEFAULT_OPTIONS = [
  { id: 'not-started', name: 'Not started', color: '#A6B2C2' },
  { id: 'in-progress', name: 'In progress', color: '#67D4E4' },
  { id: 'done', name: 'Done', color: '#22C55E' },
];

function valueFor(row: Block, propertyId: string): DatabaseCellValue {
  return rowProperties(row).cells[propertyId] ?? null;
}

function DatabaseCell({ databaseId, root, row, property }: {
  databaseId: string;
  root: Y.Map<unknown>;
  row: Block;
  property: DatabasePropertyDefinition;
}) {
  const blocks = useBlockStore((state) => state.blocks);
  const value = valueFor(row, property.id);
  const update = (next: DatabaseCellValue) => void setDatabaseCell(databaseId, root, row.id, property.id, next);
  if (property.type === 'checkbox') {
    return <input aria-label={`${property.name} for ${rowProperties(row).text}`} type="checkbox" checked={Boolean(value)} onChange={(event) => update(event.target.checked)} />;
  }
  if (property.type === 'select') {
    return (
      <select aria-label={`${property.name} for ${rowProperties(row).text}`} value={String(value ?? '')} onChange={(event) => update(event.target.value || null)}>
        <option value="">No selection</option>
        {(property.options ?? []).map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
      </select>
    );
  }
  if (property.type === 'relation' && property.relation) {
    const selected = new Set(Array.isArray(value) ? value : []);
    const targets = Array.from(blocks.values())
      .filter((block) => block.type === 'page' && block.parent_id === property.relation?.databaseId)
      .sort((a, b) => a.position - b.position);
    return <details className="motion-relation-cell"><summary>{selected.size ? `${selected.size} linked` : 'Add relation'}</summary><div>
      {targets.map((target) => <label key={target.id}><input type="checkbox" checked={selected.has(target.id)} onChange={(event) => {
        const next = new Set(selected);
        if (event.target.checked) next.add(target.id); else next.delete(target.id);
        void setDatabaseRelation(databaseId, root, row.id, property, Array.from(next));
      }} />{rowProperties(target).text}</label>)}
      {targets.length === 0 && <span>No rows in linked database</span>}
    </div></details>;
  }
  return (
    <input
      aria-label={`${property.name} for ${rowProperties(row).text}`}
      type={property.type === 'number' ? 'number' : property.type === 'date' ? 'date' : 'text'}
      value={value == null ? '' : String(value)}
      onChange={(event) => update(property.type === 'number' ? (event.target.value === '' ? null : Number(event.target.value)) : event.target.value || null)}
    />
  );
}

function TableView({ databaseId, root, rows, schema, onSchema }: {
  databaseId: string;
  root: Y.Map<unknown>;
  rows: Block[];
  schema: DatabasePropertyDefinition[];
  onSchema: (schema: DatabasePropertyDefinition[]) => void;
}) {
  const blocks = useBlockStore((state) => state.blocks);
  return (
    <div className="motion-database-table-wrap">
      <table className="motion-database-table" aria-label="Database rows">
        <thead><tr>
          <th scope="col">Name</th>
          {schema.map((property) => (
            <th scope="col" key={property.id}>
              <input aria-label={`Rename ${property.name} column`} value={property.name} onChange={(event) => onSchema(schema.map((item) => item.id === property.id ? { ...item, name: event.target.value } : item))} />
              <span>{PROPERTY_LABELS[property.type]}</span>
            </th>
          ))}
        </tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <th scope="row"><input aria-label="Row name" value={String(rowProperties(row).text ?? '')} onChange={(event) => void setDatabaseRowTitle(root, row.id, event.target.value)} /></th>
              {schema.map((property) => <td key={property.id}>{property.type === 'rollup'
                ? <output aria-label={`${property.name} for ${rowProperties(row).text}`}>{rollupValue(row, property, schema, blocks)}</output>
                : <DatabaseCell databaseId={databaseId} root={root} row={row} property={property} />}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p className="motion-database-empty">No rows yet. Add one to start tracking work.</p>}
    </div>
  );
}

function KanbanView({ databaseId, root, rows, property }: {
  databaseId: string;
  root: Y.Map<unknown>;
  rows: Block[];
  property?: DatabasePropertyDefinition;
}) {
  if (!property) return <p className="motion-database-empty">Add a Select property to group this board.</p>;
  const options = [{ id: '', name: 'No selection', color: '#A6B2C2' }, ...(property.options ?? [])];
  return <div className="motion-kanban" aria-label={`Board grouped by ${property.name}`}>
    {options.map((option) => {
      const cards = rows.filter((row) => String(valueFor(row, property.id) ?? '') === option.id);
      return <section key={option.id || 'empty'} className="motion-kanban-column" onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
        event.preventDefault();
        const rowId = event.dataTransfer.getData('text/motion-row');
        if (rowId) void setDatabaseCell(databaseId, root, rowId, property.id, option.id || null);
      }}>
        <header><span style={{ backgroundColor: option.color }} />{option.name}<small>{cards.length}</small></header>
        <div className="motion-kanban-cards">
          {cards.map((row) => <article key={row.id} className="motion-kanban-card" draggable onDragStart={(event) => {
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('text/motion-row', row.id);
          }}>
            <input aria-label="Card name" value={String(rowProperties(row).text ?? '')} onChange={(event) => void setDatabaseRowTitle(root, row.id, event.target.value)} />
            <select aria-label={`Move ${rowProperties(row).text} to`} value={option.id} onChange={(event) => void setDatabaseCell(databaseId, root, row.id, property.id, event.target.value || null)}>
              {options.map((destination) => <option key={destination.id || 'empty'} value={destination.id}>{destination.name}</option>)}
            </select>
          </article>)}
          {cards.length === 0 && <span className="motion-kanban-empty">Drop a card here</span>}
        </div>
      </section>;
    })}
  </div>;
}

export function DatabaseBlock({ databaseId, readOnly = false }: { databaseId: string; readOnly?: boolean }) {
  const blocks = useBlockStore((state) => state.blocks);
  const block = blocks.get(databaseId);
  const remoteEnabled = useUIStore((state) => state.remoteSyncEnabled);
  const remoteUrl = useUIStore((state) => state.remoteSyncUrl);
  const [root, setRoot] = useState<Y.Map<unknown> | null>(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!block || block.type !== 'database') return;
    let disposed = false;
    let close: (() => void) | undefined;
    let disconnect: (() => void) | undefined;
    setError('');
    void openDatabase(databaseId).then(async (database) => {
      if (disposed) { database.destroy(); return; }
      const refresh = () => setRevision((value) => value + 1);
      database.root.observeDeep(refresh);
      setRoot(database.root);
      close = () => { database.root.unobserveDeep(refresh); database.destroy(); };
      if (remoteEnabled) disconnect = await connectToRemote(databaseId, remoteUrl);
    }).catch((reason) => { if (!disposed) setError(String(reason)); });
    return () => { disposed = true; close?.(); disconnect?.(); };
  }, [block?.type, databaseId, remoteEnabled, remoteUrl]);

  const state = useMemo(() => root ? readDatabaseState(databaseId, root) : null, [block, databaseId, revision, root]);
  const updateSchema = useCallback((schema: DatabasePropertyDefinition[]) => {
    if (root) void setDatabaseSchema(databaseId, root, schema);
  }, [databaseId, root]);
  if (error) return <div role="alert" className="motion-database-error">Database unavailable. {error}</div>;
  if (!state || !root) return <div className="motion-database-loading" role="status">Loading database…</div>;

  const addProperty = (type: DatabasePropertyType) => {
    const property: DatabasePropertyDefinition = {
      id: crypto.randomUUID(),
      name: PROPERTY_LABELS[type],
      type,
      ...(type === 'select' ? { options: DEFAULT_OPTIONS } : {}),
    };
    updateSchema([...state.properties.schema, property]);
  };
  const groupProperty = state.properties.schema.find((property) => property.type === 'select');
  const databases = Array.from(blocks.values()).filter((candidate) => candidate.type === 'database' && candidate.id !== databaseId);
  const relations = state.properties.schema.filter((property) => property.type === 'relation');

  return <section className="motion-database" data-read-only={readOnly}>
    <header className="motion-database-toolbar">
      <input className="motion-database-title" aria-label="Database title" value={state.properties.title} readOnly={readOnly} onChange={(event) => void setDatabaseTitle(databaseId, event.target.value)} />
      <div role="tablist" aria-label="Database view">
        <button type="button" role="tab" aria-selected={state.properties.view === 'table'} onClick={() => void setDatabaseView(databaseId, 'table')}><Table2 size={14} />Table</button>
        <button type="button" role="tab" aria-selected={state.properties.view === 'kanban'} onClick={() => void setDatabaseView(databaseId, 'kanban')}><Columns3 size={14} />Board</button>
      </div>
      {!readOnly && <div className="motion-database-actions">
        <details><summary><Plus size={14} />Property</summary><div role="menu" aria-label="Property type">
          {BASIC_PROPERTY_TYPES.map((type) => <button role="menuitem" type="button" key={type} onClick={(event) => { addProperty(type); (event.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open'); }}><Check size={12} />{PROPERTY_LABELS[type]}</button>)}
          {databases.map((target) => <button role="menuitem" type="button" key={target.id} onClick={(event) => {
            void createRelationProperty(databaseId, root, target.id);
            (event.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open');
          }}><Check size={12} />Relation to {String(JSON.parse(target.properties).title ?? 'Database')}</button>)}
          {relations.map((relation) => <button role="menuitem" type="button" key={`rollup-${relation.id}`} onClick={(event) => {
            updateSchema([...state.properties.schema, {
              id: crypto.randomUUID(),
              name: `${relation.name} count`,
              type: 'rollup',
              rollup: { relationPropertyId: relation.id, aggregation: 'count' },
            }]);
            (event.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open');
          }}><Check size={12} />Count {relation.name}</button>)}
        </div></details>
        <button type="button" onClick={() => void createDatabaseRow(databaseId, root)}><Plus size={14} />New row</button>
      </div>}
    </header>
    {state.properties.view === 'table'
      ? <TableView databaseId={databaseId} root={root} rows={state.rows} schema={state.properties.schema} onSchema={updateSchema} />
      : <KanbanView databaseId={databaseId} root={root} rows={state.rows} property={groupProperty} />}
  </section>;
}
