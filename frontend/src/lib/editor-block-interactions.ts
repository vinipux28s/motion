import { NodeSelection, Plugin } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

/** Native ProseMirror dragging keeps block moves in the same Yjs transaction flow. */
export const blockInteractions = new Plugin({
  props: {
    decorations(state) {
      const decorations: Decoration[] = [];
      const activePos = state.selection.$from.depth > 0 ? state.selection.$from.before(1) : state.selection.from;
      state.doc.forEach((node, pos) => {
        decorations.push(Decoration.node(pos, pos + node.nodeSize, {
          class: `motion-editor-block${pos === activePos ? ' motion-editor-block-active' : ''}`,
        }));
        // Leaf blocks have no content slot; place their grip immediately before them.
        const offset = node.isLeaf ? 0 : node.type.name.endsWith('_list') ? 3 : 1;
        decorations.push(Decoration.widget(pos + offset, (view, getPos) => {
          const grip = document.createElement('button');
          grip.type = 'button';
          grip.className = `motion-block-grip${node.isLeaf ? ' motion-block-grip-leaf' : ''}`;
          grip.setAttribute('aria-label', 'Drag to move block');
          grip.title = 'Drag to move block';
          grip.draggable = true;
          grip.tabIndex = -1;
          grip.innerHTML = '<svg width="12" height="18" viewBox="0 0 12 18" fill="currentColor" aria-hidden="true"><circle cx="3" cy="3" r="1.2"/><circle cx="9" cy="3" r="1.2"/><circle cx="3" cy="9" r="1.2"/><circle cx="9" cy="9" r="1.2"/><circle cx="3" cy="15" r="1.2"/><circle cx="9" cy="15" r="1.2"/></svg>';
          grip.addEventListener('mousedown', (event) => {
            if (!view.editable) { event.preventDefault(); return; }
            const position = getPos();
            if (position === undefined) return;
            const blockPos = position - offset;
            view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, blockPos)));
            view.focus();
          });
          return grip;
        }, {
          key: `grip-${node.attrs.id ?? pos}-${node.type.name}`,
          side: -1,
          ignoreSelection: true,
          stopEvent: (event) => event.type === 'mousedown',
        }));
      });
      return DecorationSet.create(state.doc, decorations);
    },
  },
});
