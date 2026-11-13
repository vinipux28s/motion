// ── Block Types ─────────────────────────────────────────────────

export type BlockType =
  | 'page'
  | 'heading_1'
  | 'heading_2'
  | 'heading_3'
  | 'paragraph'
  | 'todo'
  | 'bulleted_list'
  | 'numbered_list'
  | 'toggle'
  | 'quote'
  | 'divider'
  | 'image'
  | 'code'
  | 'callout'
  | 'table'
  | 'embed'
  | 'video' | 'audio' | 'file' | 'web_bookmark'
  | 'table_of_contents' | 'equation' | 'button' | 'breadcrumb'
  | 'tabs' | 'synced_block' | 'columns'
  | 'database'
  | 'toggle_heading_1' | 'toggle_heading_2' | 'toggle_heading_3';
// These blocks use the same SQLite row and CRDT node persistence as text blocks.

export interface Block {
  id: string;
  parent_id: string | null;
  type: BlockType;
  properties: string; // JSON string
  position: number;
  workspace_id: string;
  created_at: string;
  updated_at: string;
  children?: Block[];
}

export interface BlockProperties {
  text?: string;
  checked?: boolean;
  language?: string;
  url?: string;
  caption?: string;
  level?: number;
  icon?: string;
  color?: string;
  [key: string]: unknown;
}

export type DatabasePropertyType =
  | 'text'
  | 'number'
  | 'select'
  | 'date'
  | 'checkbox'
  | 'relation'
  | 'rollup';

export interface DatabaseSelectOption {
  id: string;
  name: string;
  color: string;
}

export interface DatabasePropertyDefinition {
  id: string;
  name: string;
  type: DatabasePropertyType;
  options?: DatabaseSelectOption[];
  relation?: {
    databaseId: string;
    reciprocalPropertyId: string;
  };
  rollup?: {
    relationPropertyId: string;
    targetPropertyId?: string;
    aggregation: 'count' | 'sum' | 'show_original';
  };
}

export type DatabaseCellValue = string | number | boolean | string[] | null;

export interface DatabaseBlockProperties extends BlockProperties {
  title: string;
  view: 'table' | 'kanban';
  schema: DatabasePropertyDefinition[];
}

export interface DatabaseRowProperties extends BlockProperties {
  databaseRow: true;
  cells: Record<string, DatabaseCellValue>;
}

// ── Workspace Types ─────────────────────────────────────────────

export interface Workspace {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
}

// ── Asset Types ─────────────────────────────────────────────────

export interface Asset {
  id: string;
  block_id: string | null;
  workspace_id: string;
  file_name: string;
  content_type: string;
  size_bytes: number;
  local_path: string;
  storage_key: string | null;
  uploaded: boolean;
  created_at: string;
}

// ── Sync Types ──────────────────────────────────────────────────

export interface SyncQueueItem {
  id: number;
  block_id: string;
  operation: 'create' | 'update' | 'delete';
  payload: string;
  created_at: string;
}

export interface SyncUpdate {
  blockId: string;
  yjsUpdate: number[]; // byte array
  clientId: string;
}

export interface AwarenessUpdate {
  userId: string;
  displayName: string;
  cursorData?: string;
}
