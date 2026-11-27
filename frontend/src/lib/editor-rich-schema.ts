import { type NodeSpec, type Node as PMNode, type Schema } from '@tiptap/pm/model';
import { tableNodes } from '@tiptap/pm/tables';
import type { BlockType, BlockProperties } from '@/types';
import type { SlashCommandItem } from '@/extensions/slash-commands';

export const RICH_TYPES: BlockType[] = ['table', 'database', 'image', 'video', 'audio', 'file', 'web_bookmark', 'embed', 'callout', 'toggle', 'toggle_heading_1', 'toggle_heading_2', 'toggle_heading_3', 'columns', 'tabs', 'table_of_contents', 'equation', 'button', 'breadcrumb', 'synced_block'];
const mediaTypes = new Set(['image', 'video', 'audio', 'file', 'web_bookmark', 'embed']);
const componentTypes = new Set(['table_of_contents', 'equation', 'button', 'breadcrumb', 'synced_block']);
const id = { id: { default: null } };
const tables = tableNodes({ tableGroup: 'block', cellContent: 'block+', cellAttributes: {} });
const attributes = (values: Record<string, unknown>) => Object.fromEntries(Object.entries(values).map(([name, value]) => [name, { default: value }]));
const atom = (name: string, values: Record<string, unknown>): NodeSpec => ({
  attrs: { ...id, ...attributes(values) }, group: 'block', atom: true,
  parseDOM: [{ tag: `div[data-motion-node="${name}"]`, getAttrs: element => {
    try { return JSON.parse((element as HTMLElement).dataset.motionAttrs ?? '{}'); } catch { return {}; }
  } }],
  toDOM: node => ['div', { 'data-motion-node': name, 'data-block-id': node.attrs.id, 'data-motion-attrs': JSON.stringify(node.attrs) }, String(node.attrs.caption || node.attrs.label || node.attrs.kind)],
});

export const richNodes: Record<string, NodeSpec> = {
  ...tables,
  table: { ...tables.table, attrs: id, toDOM: node => ['table', { 'data-block-id': node.attrs.id }, ['tbody', 0]] },
  database: atom('database', { title: 'Database', view: 'table', schema: [], linked: false, sourceDatabaseId: null }),
  media: atom('media', { kind: 'image', src: '', localPath: '', name: '', caption: '' }),
  component: atom('component', { kind: 'equation', latex: 'E = mc^2', label: 'Button', url: '', action: 'url', sourcePageId: '', sourceBlockId: '' }),
  toggle: {
    attrs: { ...id, level: { default: 0 }, open: { default: true } },
    group: 'block', content: 'toggle_title block+', defining: true,
    parseDOM: [{ tag: 'div[data-motion-node="toggle"]' }],
    toDOM: node => ['div', { 'data-block-id': node.attrs.id, 'data-motion-node': 'toggle', 'data-open': String(node.attrs.open), 'data-level': node.attrs.level }, 0],
  },
  toggle_title: { content: 'inline*', defining: true, parseDOM: [{ tag: 'div[data-toggle-title]' }], toDOM: () => ['div', { 'data-toggle-title': '' }, 0] },
  callout: { attrs: { ...id, icon: { default: '💡' } }, group: 'block', content: 'block+', defining: true,
    parseDOM: [{ tag: 'aside[data-callout]' }], toDOM: node => ['aside', { 'data-block-id': node.attrs.id, 'data-callout': '' }, ['span', { contenteditable: 'false' }, node.attrs.icon], ['div', 0]] },
  columns: { attrs: { ...id, count: { default: 2 } }, group: 'block', content: 'column{2,5}', defining: true, isolating: true,
    parseDOM: [{ tag: 'div[data-columns]', getAttrs: element => ({ count: Number((element as HTMLElement).dataset.columns) || 2 }) }],
    toDOM: node => ['div', { 'data-block-id': node.attrs.id, 'data-columns': node.attrs.count, style: `grid-template-columns:repeat(${node.attrs.count},minmax(0,1fr))` }, 0] },
  column: { content: 'block+', isolating: true, parseDOM: [{ tag: 'div[data-column]' }], toDOM: () => ['div', { 'data-column': '' }, 0] },
  tabs: { attrs: { ...id, active: { default: 0 } }, group: 'block', content: 'tab_pane+', defining: true, isolating: true,
    parseDOM: [{ tag: 'div[data-tabs]' }], toDOM: node => ['div', { 'data-block-id': node.attrs.id, 'data-tabs': '', 'data-active': node.attrs.active }, 0] },
  tab_pane: { attrs: { label: { default: 'Tab' } }, content: 'block+', isolating: true,
    parseDOM: [{ tag: 'div[data-tab-pane]', getAttrs: element => ({ label: (element as HTMLElement).dataset.tabPane }) }],
    toDOM: node => ['div', { 'data-tab-pane': node.attrs.label, role: 'tabpanel' }, 0] },
};

export function richBlockType(node: PMNode): BlockType | null {
  if (node.type.name === 'media' && mediaTypes.has(node.attrs.kind)) return node.attrs.kind;
  if (node.type.name === 'component' && componentTypes.has(node.attrs.kind)) return node.attrs.kind;
  if (node.type.name === 'toggle') return node.attrs.level ? `toggle_heading_${node.attrs.level}` as BlockType : 'toggle';
  return ['table', 'database', 'columns', 'tabs', 'callout'].includes(node.type.name) ? node.type.name as BlockType : null;
}

export function createRichNode(schema: Schema, type: BlockType, blockId: string | null, props: BlockProperties = {}, text = ''): PMNode {
  const paragraph = (value = '') => schema.nodes.paragraph.create(null, value ? schema.text(value) : undefined);
  if (mediaTypes.has(type)) return schema.nodes.media.create({ id: blockId, kind: type, ...props, src: props.src ?? props.url ?? '', caption: props.caption ?? '' });
  if (componentTypes.has(type)) return schema.nodes.component.create({ id: blockId, kind: type, ...props });
  if (type === 'database') return schema.nodes.database.create({ id: blockId, title: props.title ?? 'Database', view: props.view ?? 'table', schema: props.schema ?? [], linked: props.linked ?? false, sourceDatabaseId: props.sourceDatabaseId ?? null });
  if (type === 'table') {
    return schema.nodes.table.create({ id: blockId }, Array.from({ length: 3 }, (_, row) => schema.nodes.table_row.create(null,
      Array.from({ length: 3 }, (_, col) => schema.nodes[row === 0 ? 'table_header' : 'table_cell'].create(null, paragraph(row === 0 ? `Column ${col + 1}` : row === 1 && col === 0 ? text : ''))))));
  }
  if (type === 'columns') {
    const count = Math.max(2, Math.min(5, Number(props.count) || 2));
    return schema.nodes.columns.create({ id: blockId, count }, Array.from({ length: count }, (_, index) => schema.nodes.column.create(null, paragraph(index === 0 ? text : ''))));
  }
  if (type === 'tabs') return schema.nodes.tabs.create({ id: blockId, active: 0 }, [schema.nodes.tab_pane.create({ label: 'Tab 1' }, paragraph(text)), schema.nodes.tab_pane.create({ label: 'Tab 2' }, paragraph())]);
  if (type === 'callout') return schema.nodes.callout.create({ id: blockId, icon: props.icon ?? '💡' }, paragraph(text));
  return schema.nodes.toggle.create({ id: blockId, level: type.startsWith('toggle_heading_') ? Number(type.slice(-1)) : 0, open: true }, [schema.nodes.toggle_title.create(null, schema.text(text || 'Toggle')), paragraph()]);
}

type RichSlashItem = Omit<SlashCommandItem, 'command'> & { blockType: BlockType; attrs?: BlockProperties };
export const RICH_SLASH_ITEMS: RichSlashItem[] = [
  { title: 'Table', description: 'Editable rows and columns', icon: 'table', group: 'Basic', blockType: 'table' },
  { title: 'Table database', description: 'Relational rows in a table view', icon: 'table', group: 'Database', keywords: ['table-db'], blockType: 'database', attrs: {
    title: 'Database', view: 'table', schema: [{ id: 'status', name: 'Status', type: 'select', options: [
      { id: 'not-started', name: 'Not started', color: '#A6B2C2' },
      { id: 'in-progress', name: 'In progress', color: '#67D4E4' },
      { id: 'done', name: 'Done', color: '#22C55E' },
    ] }],
  } },
  { title: 'Board database', description: 'Relational rows grouped on a board', icon: 'columns3', group: 'Database', keywords: ['board-db'], blockType: 'database', attrs: {
    title: 'Database', view: 'kanban', schema: [{ id: 'status', name: 'Status', type: 'select', options: [
      { id: 'not-started', name: 'Not started', color: '#A6B2C2' },
      { id: 'in-progress', name: 'In progress', color: '#67D4E4' },
      { id: 'done', name: 'Done', color: '#22C55E' },
    ] }],
  } },
  ...(['gallery', 'list', 'calendar', 'timeline', 'chart', 'form'] as const).map(view => ({
    title: `${view[0].toUpperCase() + view.slice(1)} database`, description: `Shared records in a ${view} view`, icon: 'table', group: 'Database', blockType: 'database' as BlockType,
    attrs: { title: 'Database', view, schema: ['calendar', 'timeline'].includes(view) ? [{ id: 'date', name: 'Date', type: 'date' }] : [] },
  })),
  { title: 'Linked database', description: 'Add a view of an existing data source', icon: 'link', group: 'Database', keywords: ['linked', 'source'], blockType: 'database', attrs: { title: 'Linked database', view: 'table', schema: [], linked: true } },
  { title: 'Callout', description: 'Highlight information', icon: 'megaphone', group: 'Basic', blockType: 'callout' },
  { title: 'Toggle List', description: 'Collapsible content', icon: 'chevronRight', group: 'Basic', blockType: 'toggle' },
  { title: 'Image', description: 'Upload or embed an image', icon: 'image', group: 'Media', blockType: 'image' },
  { title: 'Video', description: 'Upload video or embed YouTube and Vimeo', icon: 'video', group: 'Media', blockType: 'video' },
  { title: 'Audio', description: 'Upload or play an audio file', icon: 'music', group: 'Media', blockType: 'audio' },
  { title: 'Code', description: 'Write a code snippet', icon: 'codeXml', group: 'Media', blockType: 'code' },
  { title: 'File', description: 'Attach a downloadable file', icon: 'file', group: 'Media', blockType: 'file' },
  { title: 'Web bookmark', description: 'A link card for a website', icon: 'bookmark', group: 'Media', blockType: 'web_bookmark' },
  { title: 'Website embed', description: 'Embed a website or widget', icon: 'globe', group: 'Media', blockType: 'embed' },
  { title: 'Table of contents', description: 'Navigate page headings', icon: 'list', group: 'Components', blockType: 'table_of_contents' },
  { title: 'Block equation', description: 'Render a LaTeX equation', icon: 'sigma', group: 'Components', blockType: 'equation' },
  { title: 'Button', description: 'Open a link or insert text', icon: 'square', group: 'Components', blockType: 'button' },
  { title: 'Breadcrumb', description: 'Link to ancestor pages', icon: 'file', group: 'Components', blockType: 'breadcrumb' },
  { title: 'Tabs', description: 'Organize editable content in tabs', icon: 'columns2', group: 'Components', blockType: 'tabs' },
  { title: 'Synced block', description: 'Mirror a block from another page', icon: 'link', group: 'Components', blockType: 'synced_block' },
  ...[1, 2, 3].map(level => ({ title: `Toggle heading ${level}`, description: 'Collapsible heading and content', icon: `heading${level}`, group: 'Components', blockType: `toggle_heading_${level}` as BlockType })),
  ...[2, 3, 4, 5].map(count => ({ title: `${count} columns`, description: 'Write in side-by-side columns', icon: count === 2 ? 'columns2' : 'columns3', group: 'Layout', blockType: 'columns' as BlockType, attrs: { count } })),
];

export function safeWebUrl(value: string): string {
  const input = value.trim();
  if (!input) return '';
  const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(input) ? input : `https://${input}`);
  if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Use a web URL beginning with https:// or http://.');
  return url.href;
}

export function videoEmbedUrl(src: string): string | null {
  const url = new URL(src);
  const id = url.hostname === 'youtu.be' ? url.pathname.slice(1) : ['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname) ? url.searchParams.get('v') ?? url.pathname.split('/').pop() : null;
  if (id && /^[a-zA-Z0-9_-]+$/.test(id)) return `https://www.youtube-nocookie.com/embed/${id}`;
  if (['vimeo.com', 'www.vimeo.com'].includes(url.hostname) && /^\/\d+$/.test(url.pathname)) return `https://player.vimeo.com/video${url.pathname}`;
  return null;
}
