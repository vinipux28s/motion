/**
 * Columns — Multi-column layout extension for TipTap.
 * Creates a side-by-side column layout (2 or 3 columns).
 *
 * Uses CSS grid via renderHTML + editor.css instead of React NodeViews
 * to avoid the single-wrapper issue with NodeViewContent.
 */
import { Node, mergeAttributes } from "@tiptap/core";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    columns: {
      setColumns: (count?: number) => ReturnType;
      addColumn: () => ReturnType;
      removeColumn: () => ReturnType;
    };
  }
}

export const Columns = Node.create({
  name: "columns",
  group: "block",
  content: "column{2,}",
  defining: true,
  isolating: true,

  addAttributes() {
    return {
      count: { default: 2 },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-type='columns']" }];
  },

  renderHTML({ HTMLAttributes }) {
    const count = HTMLAttributes.count || 2;
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "columns",
        "data-columns": String(count),
        style: `grid-template-columns: repeat(${count}, 1fr);`,
      }),
      0,
    ];
  },

  addCommands() {
    return {
      setColumns:
        (count = 2) =>
        ({ commands }) => {
          const columnContent = Array.from({ length: count }, () => ({
            type: "column",
            content: [{ type: "paragraph" }],
          }));
          return commands.insertContent({
            type: this.name,
            attrs: { count },
            content: columnContent,
          });
        },
      addColumn:
        () =>
        ({ state, dispatch }) => {
          const { selection } = state;
          const { $from } = selection;
          for (let i = $from.depth; i > 0; i--) {
            if ($from.node(i).type.name === "columns") {
              const pos = $from.before(i);
              const node = state.doc.nodeAt(pos);
              if (node && dispatch) {
                const tr = state.tr;
                tr.setNodeMarkup(pos, undefined, { count: node.attrs.count + 1 });
                const newCol = state.schema.nodes.column.create(null, state.schema.nodes.paragraph.create());
                tr.insert(pos + node.nodeSize - 1, newCol);
                dispatch(tr);
              }
              return true;
            }
          }
          return false;
        },
      removeColumn:
        () =>
        ({ state, dispatch }) => {
          const { selection } = state;
          const { $from } = selection;
          for (let i = $from.depth; i > 0; i--) {
            if ($from.node(i).type.name === "columns") {
              const pos = $from.before(i);
              const node = state.doc.nodeAt(pos);
              if (node && node.attrs.count > 1 && dispatch) {
                const tr = state.tr;
                tr.setNodeMarkup(pos, undefined, { count: node.attrs.count - 1 });
                // Remove the last child
                const lastChildNode = node.lastChild;
                if (lastChildNode) {
                    tr.delete(pos + node.nodeSize - lastChildNode.nodeSize - 1, pos + node.nodeSize - 1);
                }
                dispatch(tr);
              }
              return true;
            }
          }
          return false;
        },
    };
  },
});

export const Column = Node.create({
  name: "column",
  group: "",
  content: "block+",
  defining: true,
  isolating: true,

  parseHTML() {
    return [{ tag: "div[data-type='column']" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "column",
        class: "column-block",
      }),
      0,
    ];
  },
});
