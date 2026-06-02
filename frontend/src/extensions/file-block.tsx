/**
 * FileBlock — Embedded file attachment block.
 * Shows a styled file card with name, size, and download link.
 */
import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer, NodeViewWrapper } from "@tiptap/react";
import { File, Download, Trash2 } from "lucide-react";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    fileBlock: {
      setFileBlock: (options: { src: string; name: string; size?: string }) => ReturnType;
    };
  }
}

export const FileBlock = Node.create({
  name: "fileBlock",
  group: "block",
  atom: true,

  addAttributes() {
    return {
      src: { default: "" },
      name: { default: "Untitled file" },
      size: { default: "" },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-type='file-block']" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-type": "file-block" }),
      ["a", { href: HTMLAttributes.src, download: HTMLAttributes.name }, HTMLAttributes.name],
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(FileNodeView);
  },

  addCommands() {
    return {
      setFileBlock:
        (options) =>
        ({ commands }) => {
          return commands.insertContent({
            type: this.name,
            attrs: options,
          });
        },
    };
  },
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function FileNodeView(props: any) {
  const { src, name, size } = props.node.attrs;
  const deleteNode = props.deleteNode;
  const ext = name.split(".").pop()?.toUpperCase() || "FILE";

  return (
    <NodeViewWrapper>
      <div
        className="group relative flex items-center gap-3 rounded-lg border border-[var(--color-border)]
                   bg-[var(--color-bg-secondary)] p-3 my-2"
        data-type="file-block"
      >
        <div className="shrink-0 flex items-center justify-center w-10 h-10 rounded-lg
                        bg-[var(--color-surface)] border border-[var(--color-border)]">
          <File size={18} className="text-[var(--color-text-muted)]" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium text-[var(--color-text)] truncate">{name}</div>
          <div className="text-xs text-[var(--color-text-muted)]">
            {ext}{size ? ` · ${size}` : ""}
          </div>
        </div>

        <a
          href={src}
          download={name}
          contentEditable={false}
          onClick={(e) => e.stopPropagation()}
          className="shrink-0 rounded-md p-1.5 text-[var(--color-text-muted)]
                     hover:bg-[var(--color-accent)]/20 hover:text-[var(--color-accent)]
                     transition-colors cursor-pointer"
        >
          <Download size={16} />
        </a>

        <button
          contentEditable={false}
          onClick={deleteNode}
          className="absolute top-2 right-2 rounded p-1 opacity-0 group-hover:opacity-100
                     text-[var(--color-text-muted)] hover:bg-red-500/20 hover:text-red-400
                     transition-all cursor-pointer"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </NodeViewWrapper>
  );
}
