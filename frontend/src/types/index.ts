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
  | 'text' | 'number' | 'select' | 'multi_select' | 'status' | 'date'
  | 'person' | 'files' | 'checkbox' | 'url' | 'email' | 'phone'
  | 'formula' | 'relation' | 'rollup' | 'created_time' | 'created_by'
  | 'last_edited_time' | 'last_edited_by' | 'button' | 'place' | 'id';
export type DatabaseViewType = 'table' | 'kanban' | 'gallery' | 'list' | 'calendar' | 'timeline' | 'chart' | 'form';
export type DatabaseCellValue = string | number | boolean | null | DatabaseCellValue[] | { [key: string]: DatabaseCellValue };
export type DatabaseFormulaReturnType = 'auto' | 'number' | 'text' | 'boolean' | 'date' | 'list' | 'object';
export type DatabaseAggregation = 'count' | 'count_values' | 'count_empty' | 'count_unique' | 'sum' | 'average' | 'min' | 'max' | 'median' | 'percent_checked' | 'show_original' | 'show_unique' | 'earliest_date' | 'latest_date';

export interface DatabaseSelectOption {
  id: string;
  name: string;
  color: string;
  group?: 'todo' | 'in_progress' | 'complete';
}
export interface DatabaseAction {
  id: string;
  type: 'set' | 'increment' | 'add_row' | 'open_row';
  propertyId?: string;
  value?: DatabaseCellValue;
  databaseId?: string;
  title?: string;
}
export interface DatabasePropertyDefinition {
  id: string;
  name: string;
  type: DatabasePropertyType;
  description?: string;
  icon?: string;
  options?: DatabaseSelectOption[];
  optionSort?: 'manual' | 'ascending' | 'descending';
  wrap?: boolean;
  readOnly?: boolean;
  formula?: string;
  formulaReturnType?: DatabaseFormulaReturnType;
  formulaBindings?: Record<string, string>;
  numberFormat?: 'number' | 'percent' | 'USD' | 'EUR' | 'GBP' | 'BGN' | 'JPY';
  decimals?: number;
  showAs?: 'number' | 'bar' | 'ring';
  progressMax?: number;
  idPrefix?: string;
  button?: { label: string; confirm?: boolean; actions: DatabaseAction[] };
  relation?: { databaseId: string; reciprocalPropertyId: string; limit?: number };
  rollup?: { relationPropertyId: string; targetPropertyId?: string; aggregation: DatabaseAggregation };
}
export type DatabaseFilterOperator = 'equals' | 'not_equals' | 'contains' | 'not_contains' | 'starts_with' | 'ends_with' | 'is_empty' | 'is_not_empty' | 'gt' | 'gte' | 'lt' | 'lte' | 'before' | 'after' | 'on_or_before' | 'on_or_after' | 'is_checked' | 'is_not_checked';
export interface DatabaseFilter {
  id: string;
  propertyId: string;
  operator: DatabaseFilterOperator;
  value: DatabaseCellValue;
}
export interface DatabaseFilterGroup {
  id: string;
  conjunction: 'and' | 'or';
  rules: (DatabaseFilter | DatabaseFilterGroup)[];
}
export interface DatabaseSort { id: string; propertyId: string; direction: 'ascending' | 'descending' }
export interface DatabaseColorRule { id: string; filter: DatabaseFilter; color: string; target: 'background' | 'text' }
export interface DatabaseView {
  id: string;
  name: string;
  type: DatabaseViewType;
  position: number;
  filters: DatabaseFilterGroup;
  sorts: DatabaseSort[];
  hiddenProperties: string[];
  propertyOrder?: string[];
  groupBy?: string;
  groupDirection?: 'ascending' | 'descending';
  hideEmptyGroups?: boolean;
  collapsedGroups?: string[];
  colorRules: DatabaseColorRule[];
  datePropertyId?: string;
  endDatePropertyId?: string;
  cardSize?: 'small' | 'medium' | 'large';
  cardPreview?: string;
  chartType?: 'bar' | 'line' | 'donut';
  chartPropertyId?: string;
  chartAggregation?: 'count' | 'sum' | 'average';
  wrap?: boolean;
  showTitle?: boolean;
  rowLimit?: number;
  formDescription?: string;
  formSuccessMessage?: string;
  requiredProperties?: string[];
  calculations?: Record<string, DatabaseAggregation>;
}
export interface DatabaseAutomation {
  id: string;
  name: string;
  enabled: boolean;
  trigger: 'row_added' | 'property_changed';
  propertyId?: string;
  filter?: DatabaseFilter;
  actions: DatabaseAction[];
}
export interface DatabaseBlockProperties extends BlockProperties {
  title: string;
  view: DatabaseViewType;
  schema: DatabasePropertyDefinition[];
  views?: DatabaseView[];
  activeViewId?: string;
  sourceDatabaseId?: string;
  viewsLocked?: boolean;
  automations?: DatabaseAutomation[];
  description?: string;
  fullWidth?: boolean;
  nextRowNumber?: number;
}
export interface DatabaseRowProperties extends BlockProperties {
  databaseRow: true;
  cells: Record<string, DatabaseCellValue>;
  rowNumber?: number;
  createdBy?: string;
  lastEditedBy?: string;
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
