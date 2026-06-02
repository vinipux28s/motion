/**
 * Embed — Generic embed block for iframes (websites, widgets, etc.)
 */
import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer, NodeViewWrapper } from "@tiptap/react";
import { Globe, Trash2 } from "lucide-react";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    embed: {
      setEmbed: (options: { src: string; title?: string }) => ReturnType;
    };
  }
}

export const Embed = Node.create({
  name: "embed",
  group: "block",
  atom: true,

  addAttributes() {
    return {
      src: { default: "" },
      title: { default: "" },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-type='embed']" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-type": "embed" }),
      [
        "iframe",
        {
          src: HTMLAttributes.src,
          frameborder: "0",
          allowfullscreen: "true",
          style: "width:100%;aspect-ratio:16/9;border-radius:8px",
        },
      ],
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(EmbedNodeView);
  },

  addCommands() {
    return {
      setEmbed:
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
function EmbedNodeView(props: any) {
  const { src, title } = props.node.attrs;
  const deleteNode = props.deleteNode;

  return (
    <NodeViewWrapper>
      <div
        className="group relative rounded-lg border border-[var(--color-border)]
                   bg-[var(--color-bg-secondary)] overflow-hidden my-2"
        data-type="embed"
      >
        {src ? (
          <iframe
            src={src}
            title={title || "Embed"}
            className="w-full border-none"
            style={{ aspectRatio: "16/9" }}
            sandbox="allow-scripts allow-same-origin allow-popups"
          />
        ) : (
          <div className="flex items-center justify-center h-32 text-[var(--color-text-muted)]">
            <Globe size={24} className="mr-2" />
            No URL set
          </div>
        )}

        <button
          contentEditable={false}
          onClick={deleteNode}
          className="absolute top-2 right-2 rounded p-1 opacity-0 group-hover:opacity-100
                     bg-black/50 text-white hover:bg-red-500/70
                     transition-all cursor-pointer"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </NodeViewWrapper>
  );
}
