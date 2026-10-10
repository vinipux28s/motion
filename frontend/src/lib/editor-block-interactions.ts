import { Plugin, PluginKey, Selection } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';

function blocks(view: EditorView) {
  const result: { id: string; pos: number; size: number; element: HTMLElement }[] = [];
  view.state.doc.forEach((node, pos) => {
    const element = view.nodeDOM(pos);
    if (element instanceof HTMLElement) result.push({ id: node.attrs.id, pos, size: node.nodeSize, element });
  });
  return result;
}

/** Pointer dragging works in the desktop WebView without the OS file-drop handler. */
const dragKey = new PluginKey<string | null>('motionBlockDrag');
export const blockInteractions = new Plugin({
  key: dragKey,
  state: {
    init: () => null,
    apply: (tr, previous) => tr.getMeta(dragKey) === undefined ? previous : tr.getMeta(dragKey),
  },
  props: {
    decorations(state) {
      const decorations: Decoration[] = [];
      state.doc.forEach((node, pos) => {
        decorations.push(Decoration.node(pos, pos + node.nodeSize, {
          class: 'motion-editor-block',
          style: dragKey.getState(state) === node.attrs.id ? 'opacity: 0.35' : '',
        }));
        const offset = node.isTextblock ? 1 : node.type.name.endsWith('_list') ? 3 : 0;
        decorations.push(Decoration.widget(pos + offset, () => {
          const grip = document.createElement('button');
          grip.type = 'button';
          grip.className = `motion-block-grip${offset === 0 ? ' motion-block-grip-leaf' : ''}`;
          grip.dataset.dragBlockId = node.attrs.id;
          grip.setAttribute('aria-label', 'Drag to move block');
          grip.title = 'Drag to move block';
          grip.tabIndex = -1;
          grip.innerHTML = '<svg width="12" height="18" viewBox="0 0 12 18" fill="currentColor" aria-hidden="true"><circle cx="3" cy="3" r="1.2"/><circle cx="9" cy="3" r="1.2"/><circle cx="3" cy="9" r="1.2"/><circle cx="9" cy="9" r="1.2"/><circle cx="3" cy="15" r="1.2"/><circle cx="9" cy="15" r="1.2"/></svg>';
          return grip;
        }, {
          key: `grip-${node.attrs.id ?? pos}-${node.type.name}`,
          side: -1, ignoreSelection: true,
          stopEvent: event => ['mousedown', 'pointerdown', 'click'].includes(event.type),
        }));
      });
      return DecorationSet.create(state.doc, decorations);
    },
  },
  view(view) {
    let sourceId: string | null = null;
    let start = { x: 0, y: 0 };
    let pointer = start;
    let pointerId: number | null = null;
    let preview: HTMLElement | null = null;
    let indicator: HTMLElement | null = null;
    let boundary: number | null = null;
    let frame = 0;
    let destroyed = false;
    const owner = view.dom.ownerDocument;
    const scrollArea = view.dom.closest('.motion-block-editor');

    function cleanup() {
      cancelAnimationFrame(frame);
      preview?.remove();
      indicator?.remove();
      if (!destroyed && dragKey.getState(view.state)) view.dispatch(view.state.tr.setMeta(dragKey, null));
      owner.body.classList.remove('motion-is-dragging');
      sourceId = null;
      pointerId = null;
      preview = indicator = null;
      boundary = null;
      owner.removeEventListener('pointermove', move);
      owner.removeEventListener('pointerup', finish);
      owner.removeEventListener('pointercancel', cleanup);
      owner.removeEventListener('keydown', cancel, true);
      owner.defaultView?.removeEventListener('blur', cleanup);
    }

    function draw() {
      if (!preview || !indicator) return;
      preview.style.left = `${pointer.x + 14}px`;
      preview.style.top = `${pointer.y - 14}px`;
      const canvas = scrollArea?.getBoundingClientRect() ?? view.dom.getBoundingClientRect();
      const inside = pointer.x >= canvas.left && pointer.x <= canvas.right && pointer.y >= canvas.top && pointer.y <= canvas.bottom;
      boundary = null;
      indicator.hidden = !inside;
      if (inside) {
        if (scrollArea) {
          const speed = pointer.y < canvas.top + 40 ? -12 : pointer.y > canvas.bottom - 40 ? 12 : 0;
          scrollArea.scrollTop += speed;
        }
        const rows = blocks(view);
        const next = rows.find(row => pointer.y < row.element.getBoundingClientRect().top + row.element.getBoundingClientRect().height / 2);
        const last = rows[rows.length - 1];
        if (next || last) {
          const rect = (next ?? last)!.element.getBoundingClientRect();
          boundary = next ? next.pos : view.state.doc.content.size;
          indicator.style.cssText = `left:${rect.left}px;top:${next ? rect.top : rect.bottom}px;width:${rect.width}px`;
        }
      }
      frame = requestAnimationFrame(draw);
    }

    function move(event: PointerEvent) {
      if (event.pointerId !== pointerId) return;
      pointer = { x: event.clientX, y: event.clientY };
      if (!preview && Math.hypot(pointer.x - start.x, pointer.y - start.y) >= 4) {
        const source = blocks(view).find(row => row.id === sourceId);
        if (!source || !view.editable) { cleanup(); return; }
        preview = owner.createElement('div');
        preview.className = 'motion-unified-editor motion-block-drag-preview';
        preview.setAttribute('aria-hidden', 'true');
        preview.style.width = `${source.element.getBoundingClientRect().width}px`;
        const content = owner.createElement('div');
        content.className = 'ProseMirror';
        const clone = source.element.cloneNode(true) as HTMLElement;
        clone.querySelectorAll('.motion-block-grip').forEach(grip => grip.remove());
        clone.removeAttribute('data-block-id');
        clone.classList.remove('motion-editor-block', 'ProseMirror-selectednode');
        content.appendChild(clone);
        preview.appendChild(content);
        indicator = owner.createElement('div');
        indicator.className = 'motion-block-drop-line';
        owner.body.append(preview, indicator);
        view.dispatch(view.state.tr.setMeta(dragKey, sourceId));
        owner.body.classList.add('motion-is-dragging');
        draw();
      }
      if (preview) event.preventDefault();
    }

    function finish(event: PointerEvent) {
      if (event.pointerId !== pointerId) return;
      pointer = { x: event.clientX, y: event.clientY };
      if (preview) { cancelAnimationFrame(frame); draw(); }
      const source = blocks(view).find(row => row.id === sourceId);
      const target = boundary;
      const wasDragging = !!preview;
      cleanup();
      if (!wasDragging || !source || target === null || !view.editable || (target >= source.pos && target <= source.pos + source.size)) return;
      const node = view.state.doc.nodeAt(source.pos)!;
      const tr = view.state.tr.delete(source.pos, source.pos + source.size);
      const insertPos = tr.mapping.map(target);
      tr.insert(insertPos, node);
      view.dispatch(tr.setSelection(Selection.near(tr.doc.resolve(insertPos + 1))).scrollIntoView());
      view.focus();
    }

    function cancel(event: KeyboardEvent) {
      if (event.key === 'Escape' && sourceId) { event.preventDefault(); event.stopPropagation(); cleanup(); }
    }

    function down(event: PointerEvent) {
      const grip = (event.target as Element).closest<HTMLElement>('.motion-block-grip');
      if (!grip || !view.editable || event.button !== 0) return;
      event.preventDefault();
      cleanup();
      sourceId = grip.dataset.dragBlockId ?? null;
      pointerId = event.pointerId;
      start = pointer = { x: event.clientX, y: event.clientY };
      owner.addEventListener('pointermove', move, { passive: false });
      owner.addEventListener('pointerup', finish);
      owner.addEventListener('pointercancel', cleanup);
      owner.addEventListener('keydown', cancel, true);
      owner.defaultView?.addEventListener('blur', cleanup);
    }

    view.dom.addEventListener('pointerdown', down);
    return { destroy() { destroyed = true; cleanup(); view.dom.removeEventListener('pointerdown', down); } };
  },
});
