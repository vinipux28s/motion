import { useEffect, useRef, useState } from 'react';
import * as Menu from '@radix-ui/react-dropdown-menu';
import { ArrowDown, ArrowUp, ChevronRight, Copy, Link2, Palette, Trash2, Type, Table2, Rows3, Columns3 } from 'lucide-react';
import { Fragment, type Node as PMNode } from '@tiptap/pm/model';
import { Selection, type Command, type Transaction } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { addRowBefore, addRowAfter, addColumnBefore, addColumnAfter, deleteRow, deleteColumn, toggleHeaderRow, toggleHeaderColumn } from '@tiptap/pm/tables';
import type { BlockMenuRequest } from '@/lib/editor-block-menu';
import { richBlockType } from '@/lib/editor-rich-schema';
import { COLORS, type TextBlockType } from './EditorFormatToolbar';
import { toast } from './ui/toaster';

const TYPES: { type: TextBlockType; label: string }[] = [
  { type: 'paragraph', label: 'Text' }, { type: 'heading_1', label: 'Heading 1' },
  { type: 'heading_2', label: 'Heading 2' }, { type: 'heading_3', label: 'Heading 3' },
  { type: 'bulleted_list', label: 'Bulleted list' }, { type: 'numbered_list', label: 'Numbered list' },
  { type: 'todo', label: 'To-do' }, { type: 'quote', label: 'Quote' }, { type: 'code', label: 'Code' },
];
const TABLE_ACTIONS: { label: string; command: Command; Icon: typeof Rows3 }[] = [
  { label: 'Insert row above', command: addRowBefore, Icon: Rows3 },
  { label: 'Insert row below', command: addRowAfter, Icon: Rows3 },
  { label: 'Insert column left', command: addColumnBefore, Icon: Columns3 },
  { label: 'Insert column right', command: addColumnAfter, Icon: Columns3 },
  { label: 'Delete row', command: deleteRow, Icon: Trash2 },
  { label: 'Delete column', command: deleteColumn, Icon: Trash2 },
  { label: 'Toggle header row', command: toggleHeaderRow, Icon: Table2 },
  { label: 'Toggle header column', command: toggleHeaderColumn, Icon: Table2 },
];

function duplicateNode(node: PMNode): PMNode {
  if (node.isText) return node;
  const children: PMNode[] = [];
  node.forEach(child => children.push(duplicateNode(child)));
  const attrs = node.attrs.id ? { ...node.attrs, id: crypto.randomUUID() } : node.attrs;
  return node.type.create(attrs, Fragment.from(children), node.marks);
}

export function BlockContextMenu({ view, request, pageId, updatedAt, onClose, onTransaction, onTurnInto }: {
  view: EditorView; request: BlockMenuRequest; pageId: string; updatedAt?: string;
  onClose: () => void;
  onTransaction: (view: EditorView, transaction: Transaction) => void;
  onTurnInto: (type: TextBlockType) => void;
}) {
  const [query, setQuery] = useState('');
  const search = useRef<HTMLInputElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const typesMenu = useRef<HTMLDivElement>(null);
  const colorsMenu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => search.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [request]);
  const node = view.state.doc.nodeAt(request.pos);
  if (!node) return null;
  const mutable = view.editable;
  const isTable = node.type.name === 'table';
  const convertible = node.isTextblock || ['bullet_list', 'ordered_list'].includes(node.type.name);
  const blockType = richBlockType(node) ?? (node.type.name === 'heading' ? `heading_${node.attrs.level}` : node.type.name === 'code_block' ? 'code' : node.type.name);
  const title = TYPES.find(item => item.type === blockType)?.label ?? String(blockType).replace(/_/g, ' ').replace(/^./, char => char.toUpperCase());
  const matches = (label: string) => label.toLowerCase().includes(query.trim().toLowerCase());
  const words = (node.textContent || node.attrs.caption || node.attrs.name || node.attrs.latex || '').trim();
  const wordCount = words ? words.split(/\s+/).length : 0;
  const edited = updatedAt ? new Date(updatedAt) : null;
  const selection = Selection.fromJSON(view.state.doc, request.selection);
  const tableState = view.state.apply(view.state.tr.setSelection(selection));
  const resolved = view.state.doc.resolve(request.pos);
  const siblings = resolved.parent;
  const index = resolved.index();
  const commit = (tr: Transaction) => { if (view.editable) onTransaction(view, tr); };
  const move = (direction: -1 | 1) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= siblings.childCount) return;
    const target = direction < 0 ? request.pos - siblings.child(nextIndex).nodeSize : request.pos + node.nodeSize + siblings.child(nextIndex).nodeSize;
    const tr = view.state.tr.delete(request.pos, request.pos + node.nodeSize);
    const insertPos = tr.mapping.map(target);
    tr.insert(insertPos, node);
    commit(tr.setSelection(Selection.near(tr.doc.resolve(insertPos + 1))));
  };

  return (
    <Menu.Root open modal={false} onOpenChange={open => { if (!open) onClose(); }}>
      <Menu.Trigger asChild>
        <button className="motion-block-menu-anchor" style={{ left: request.x, top: request.y }} aria-hidden="true" tabIndex={-1} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content ref={content} className="motion-block-context-menu" aria-label="Block actions" side="right" align="start" sideOffset={0} collisionPadding={10}
          onCloseAutoFocus={event => { event.preventDefault(); if (!view.isDestroyed) view.focus(); }}>
          <input ref={search} className="motion-block-menu-search" aria-label="Search block actions" placeholder="Search actions..." value={query}
            onChange={event => setQuery(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault(); event.stopPropagation();
                const items = content.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([data-disabled])');
                (event.key === 'ArrowUp' ? items?.[items.length - 1] : items?.[0])?.focus();
              } else if (event.key !== 'Escape' && event.key !== 'Tab') event.stopPropagation();
            }} />
          <Menu.Label className="motion-block-menu-label">{title}</Menu.Label>
          <div className="motion-block-menu-items">
            {convertible && (matches('Turn into') || TYPES.some(item => matches(item.label))) && <Menu.Sub>
              <Menu.SubTrigger className="motion-block-menu-item" disabled={!mutable} onPointerLeave={event => { if (typesMenu.current?.contains(event.relatedTarget as Node)) event.preventDefault(); }}><Type size={18} />Turn into<ChevronRight size={15} className="motion-block-menu-chevron" /></Menu.SubTrigger>
              <Menu.Portal><Menu.SubContent ref={typesMenu} className="motion-block-context-submenu" collisionPadding={10} aria-label="Turn into">
                {TYPES.map(item => <Menu.Item key={item.type} className="motion-block-menu-item" onSelect={() => {
                  const start = request.pos + (node.type.name.endsWith('_list') ? 3 : 1);
                  view.dispatch(view.state.tr.setSelection(Selection.near(view.state.doc.resolve(start))));
                  onTurnInto(item.type);
                }}>{item.label}</Menu.Item>)}
              </Menu.SubContent></Menu.Portal>
            </Menu.Sub>}
            {(matches('Color') || COLORS.some(color => matches(color.name))) && <Menu.Sub>
              <Menu.SubTrigger className="motion-block-menu-item" disabled={!mutable} onPointerLeave={event => { if (colorsMenu.current?.contains(event.relatedTarget as Node)) event.preventDefault(); }}><Palette size={18} />Color<ChevronRight size={15} className="motion-block-menu-chevron" /></Menu.SubTrigger>
              <Menu.Portal><Menu.SubContent ref={colorsMenu} className="motion-block-context-submenu motion-block-color-menu" collisionPadding={10} aria-label="Block colors">
                {(['blockColor', 'blockBackground'] as const).map(kind => <Menu.Group key={kind}>
                  <Menu.Label className="motion-block-menu-label">{kind === 'blockColor' ? 'Text color' : 'Background color'}</Menu.Label>
                  {COLORS.map(color => <Menu.Item key={color.name} className="motion-block-menu-item" onSelect={() => commit(view.state.tr.setNodeMarkup(request.pos, undefined, { ...node.attrs, [kind]: color.color }))}>
                    <span aria-hidden="true" className="motion-block-color-sample" style={{ color: kind === 'blockColor' ? color.color ?? undefined : undefined, backgroundColor: kind === 'blockBackground' ? color.color ? `${color.color}40` : undefined : undefined }}>A</span>
                    {color.name} {kind === 'blockColor' ? 'text' : 'background'}
                  </Menu.Item>)}
                </Menu.Group>)}
              </Menu.SubContent></Menu.Portal>
            </Menu.Sub>}
            {isTable && TABLE_ACTIONS.some(action => matches(action.label)) && <Menu.Group>
              <Menu.Separator className="motion-block-menu-separator" />
              <Menu.Label className="motion-block-menu-label">Table</Menu.Label>
              {TABLE_ACTIONS.filter(action => matches(action.label)).map(({ label, command, Icon }) => <Menu.Item key={label} className="motion-block-menu-item" disabled={!mutable || !command(tableState)} onSelect={() => {
                view.dispatch(view.state.tr.setSelection(Selection.fromJSON(view.state.doc, request.selection)));
                command(view.state, tr => commit(tr));
              }}><Icon size={18} />{label}</Menu.Item>)}
              <Menu.Separator className="motion-block-menu-separator" />
            </Menu.Group>}
            {matches('Copy link to block') && <Menu.Item className="motion-block-menu-item" onSelect={() => {
              const offset = request.pos - request.rootPos;
              const link = `motion://page/${pageId}?block=${encodeURIComponent(request.blockId)}${offset ? `&offset=${offset}` : ''}`;
              void (async () => {
                try { await navigator.clipboard.writeText(link); toast({ message: 'Block link copied', duration: 2000 }); }
                catch { toast({ message: 'Could not copy the link. Try again.', duration: 3000 }); }
              })();
            }}><Link2 size={18} />Copy link to block</Menu.Item>}
            {matches('Duplicate') && <Menu.Item className="motion-block-menu-item" disabled={!mutable} onSelect={() => {
              const insertPos = request.pos + node.nodeSize;
              const tr = view.state.tr.insert(insertPos, duplicateNode(node));
              commit(tr.setSelection(Selection.near(tr.doc.resolve(insertPos + 1))));
            }}><Copy size={18} />Duplicate</Menu.Item>}
            {matches('Move up') && <Menu.Item className="motion-block-menu-item" disabled={!mutable || index === 0} onSelect={() => move(-1)}><ArrowUp size={18} />Move up</Menu.Item>}
            {matches('Move down') && <Menu.Item className="motion-block-menu-item" disabled={!mutable || index === siblings.childCount - 1} onSelect={() => move(1)}><ArrowDown size={18} />Move down</Menu.Item>}
            {matches('Delete') && <Menu.Item className="motion-block-menu-item is-destructive" disabled={!mutable} onSelect={() => commit(view.state.tr.delete(request.pos, request.pos + node.nodeSize))}><Trash2 size={18} />Delete</Menu.Item>}
            {!['Turn into', 'Color', 'Copy link to block', 'Duplicate', 'Move up', 'Move down', 'Delete', ...TABLE_ACTIONS.filter(() => isTable).map(action => action.label), ...TYPES.filter(() => convertible).map(item => item.label), ...COLORS.map(color => color.name)].some(matches) && <div className="motion-block-menu-empty">No matching actions</div>}
          </div>
          <div className="motion-block-menu-footer">
            {edited && !Number.isNaN(edited.getTime()) && <span>Last edited {edited.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</span>}
            <span>{wordCount} {wordCount === 1 ? 'word' : 'words'}, {words.length} characters</span>
          </div>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
