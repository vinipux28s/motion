/**
 * Columns — Multi-column layout extension for TipTap.
 * Creates a side-by-side column layout (2 or 3 columns).
 */
import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer, NodeViewWrapper, NodeViewContent } from "@tiptap/react";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    columns: {
      setColumns: (count?: number) => ReturnType;
    };
  }
}

export const Columns = Node.create({
  name: "columns",
  group: "block",
  content: "column+",
  defining: true,

  addAttributes() {
    return {
      count: { default: 2 },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-type='columns']" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "columns",
        style: `display: grid; grid-template-columns: repeat(${HTMLAttributes.count || 2}, 1fr); gap: 16px;`,
      }),
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ColumnsNodeView);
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
    };
  },
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ColumnsNodeView(props: any) {
  const count = props.node?.attrs?.count ?? 2;
  return (
    <NodeViewWrapper>
      <div
        className="grid gap-4 my-2"
        style={{ gridTemplateColumns: `repeat(${count}, 1fr)` }}
      >
        <NodeViewContent />
      </div>
    </NodeViewWrapper>
  );
}

export const Column = Node.create({
  name: "column",
  group: "",
  content: "block+",
  defining: true,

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
