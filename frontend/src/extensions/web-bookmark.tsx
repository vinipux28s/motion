/**
 * WebBookmark — Rich link preview block for URLs.
 * Shows title, description, and favicon-like styling.
 */
import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer, NodeViewWrapper } from "@tiptap/react";
import { ExternalLink, Trash2 } from "lucide-react";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    webBookmark: {
      setWebBookmark: (options: { url: string; title?: string; description?: string }) => ReturnType;
    };
  }
}

export const WebBookmark = Node.create({
  name: "webBookmark",
  group: "block",
  atom: true,

  addAttributes() {
    return {
      url: { default: "" },
      title: { default: "" },
      description: { default: "" },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-type='web-bookmark']" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-type": "web-bookmark" }),
      ["a", { href: HTMLAttributes.url, target: "_blank" }, HTMLAttributes.title || HTMLAttributes.url],
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(BookmarkNodeView);
  },

  addCommands() {
    return {
      setWebBookmark:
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
function BookmarkNodeView(props: any) {
  const { url, title, description } = props.node.attrs;
  const deleteNode = props.deleteNode;
  const displayUrl = url.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const domain = displayUrl.split("/")[0];

  return (
    <NodeViewWrapper>
      <div
        className="group relative flex items-stretch rounded-lg border border-[var(--color-border)]
                   bg-[var(--color-bg-secondary)] overflow-hidden my-2 hover:border-[var(--color-accent)]/50
                   transition-colors cursor-pointer"
        onClick={() => window.open(url, "_blank")}
        data-type="web-bookmark"
      >
        <div className="flex-1 p-3 min-w-0">
          <div className="text-sm font-medium text-[var(--color-text)] truncate">
            {title || domain}
          </div>
          {description && (
            <div className="text-xs text-[var(--color-text-muted)] mt-0.5 line-clamp-2">
              {description}
            </div>
          )}
          <div className="flex items-center gap-1.5 mt-1.5 text-xs text-[var(--color-text-tertiary)]">
            <ExternalLink size={10} />
            <span className="truncate">{displayUrl}</span>
          </div>
        </div>

        <div className="w-1 shrink-0 bg-[var(--color-accent)]/30" />

        <button
          contentEditable={false}
          onClick={(e) => {
            e.stopPropagation();
            deleteNode();
          }}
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
