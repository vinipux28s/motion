import { NodeSelection, Selection } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';

export const BLOCK_MENU_EVENT = 'motion-block-menu';
export const BLOCK_FOCUS_EVENT = 'motion-focus-block';
const BLOCK_FOCUS_KEY = 'motion-pending-block-focus';
export interface BlockMenuRequest {
  blockId: string;
  pos: number;
  rootPos: number;
  x: number;
  y: number;
  selection: ReturnType<Selection['toJSON']>;
}

export function queueLinkedBlockFocus(url: string, pageId: string) {
  const uri = url.match(/motion:\/\/page\/[a-zA-Z0-9-]+(?:\?[^"\]\\\s]*)?/)?.[0];
  if (!uri) return;
  const params = new URL(uri).searchParams;
  const blockId = params.get('block');
  if (!blockId) return;
  const offset = Number(params.get('offset') ?? 0);
  sessionStorage.setItem(BLOCK_FOCUS_KEY, JSON.stringify({ pageId, blockId, offset: Number.isSafeInteger(offset) && offset >= 0 ? offset : 0 }));
  window.dispatchEvent(new Event(BLOCK_FOCUS_EVENT));
}

export function focusLinkedBlock(view: EditorView, pageId: string) {
  const saved = sessionStorage.getItem(BLOCK_FOCUS_KEY);
  if (!saved || view.isDestroyed) return;
  let request: { pageId: string; blockId: string; offset: number };
  try { request = JSON.parse(saved); } catch { sessionStorage.removeItem(BLOCK_FOCUS_KEY); return; }
  if (request.pageId !== pageId) return;
  let target = -1;
  view.state.doc.forEach((node, pos) => {
    if (node.attrs.id === request.blockId) target = pos + (request.offset < node.nodeSize ? request.offset : 0);
  });
  if (target < 0) return; // The page may still be loading its blocks.
  const node = view.state.doc.nodeAt(target);
  if (!node) return;
  sessionStorage.removeItem(BLOCK_FOCUS_KEY);
  const selection = node.isAtom ? NodeSelection.create(view.state.doc, target) : Selection.near(view.state.doc.resolve(target + 1));
  view.dispatch(view.state.tr.setSelection(selection));
  view.focus();
  const dom = view.nodeDOM(target);
  if (dom instanceof HTMLElement) dom.scrollIntoView({ block: 'center' });
}

/** Keep the clicked table cell while the menu's search field owns DOM focus. */
export function openBlockMenu(view: EditorView, point: { x: number; y: number }, blockId?: string, cell?: HTMLElement | null) {
  const located = blockId ? null : view.posAtCoords({ left: point.x, top: point.y });
  let rootPos = 0;
  let rootId = blockId ?? '';
  let pos = 0;
  if (blockId) {
    view.state.doc.forEach((node, offset) => { if (node.attrs.id === blockId) rootPos = pos = offset; });
  } else {
    if (!located) return;
    const inside = located.inside >= 0 ? view.state.doc.nodeAt(located.inside) : null;
    const anchor = cell ? view.posAtDOM(cell, 0) : inside?.isAtom ? located.inside : located.pos;
    const resolved = view.state.doc.resolve(anchor);
    rootPos = resolved.depth ? resolved.before(1) : anchor;
    const root = view.state.doc.nodeAt(rootPos);
    if (!root) return;
    rootId = root.attrs.id;
    pos = rootPos;
    // Nested tables have their own actions; operations must not target the outer columns.
    for (let depth = resolved.depth; depth > 0; depth--) {
      if (resolved.node(depth).type.name === 'table') { pos = resolved.before(depth); break; }
    }
  }
  const node = view.state.doc.nodeAt(pos);
  if (!node || !rootId) return;
  let selection = view.state.selection;
  if (node.type.name === 'table') {
    if (cell && !cell.classList.contains('selectedCell')) {
      selection = Selection.near(view.state.doc.resolve(view.posAtDOM(cell, 0)));
    } else if (selection.from <= pos || selection.to >= pos + node.nodeSize) {
      selection = Selection.near(view.state.doc.resolve(pos + 4));
    }
  }
  const detail: BlockMenuRequest = { blockId: rootId, rootPos, pos, x: point.x, y: point.y, selection: selection.toJSON() };
  view.dom.dispatchEvent(new CustomEvent<BlockMenuRequest>(BLOCK_MENU_EVENT, { detail, bubbles: true }));
}
