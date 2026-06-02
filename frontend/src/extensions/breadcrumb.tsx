/**
 * Breadcrumb — Shows the page hierarchy path.
 * Auto-generated from the page's parent chain.
 */
import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer, NodeViewWrapper } from "@tiptap/react";
import { ChevronRight, FileText } from "lucide-react";
import { useBlockStore } from "@/stores/block-store";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    breadcrumb: {
      setBreadcrumb: () => ReturnType;
    };
  }
}

function BreadcrumbView() {
  const activePageId = useBlockStore((s) => s.activePageId);
  const blocks = useBlockStore((s) => s.blocks);

  // Build breadcrumb trail by walking parent chain
  const trail: { id: string; title: string; emoji?: string }[] = [];
  if (activePageId) {
    let currentId: string | null = activePageId;
    while (currentId) {
      const block = blocks.get(currentId);
      if (!block || block.type !== "page") break;
      try {
        const props = JSON.parse(block.properties);
        trail.unshift({
          id: block.id,
          title: props.text || "Untitled",
          emoji: props.emoji,
        });
      } catch {
        trail.unshift({ id: block.id, title: "Untitled" });
      }
      currentId = block.parent_id;
    }
  }

  return (
    <NodeViewWrapper className="breadcrumb-block not-prose py-1" data-type="breadcrumb">
      <nav className="flex items-center gap-1 text-sm text-[var(--color-text-tertiary)] flex-wrap">
        {trail.map((item, i) => (
          <span key={item.id} className="flex items-center gap-1">
            {i > 0 && <ChevronRight size={12} className="text-[var(--color-text-muted)]" />}
            <span
              className={
                i === trail.length - 1
                  ? "text-[var(--color-text-secondary)] font-medium"
                  : "hover:text-[var(--color-text-secondary)] cursor-pointer transition-colors"
              }
              onClick={() => {
                if (i < trail.length - 1) {
                  const { openPage } = useBlockStore.getState();
                  const block = blocks.get(item.id);
                  if (block) openPage(block.workspace_id, block.id);
                }
              }}
            >
              {item.emoji ? (
                <span className="mr-0.5">{item.emoji}</span>
              ) : (
                <FileText size={12} className="inline mr-0.5" />
              )}
              {item.title}
            </span>
          </span>
        ))}
        {trail.length === 0 && (
          <span className="text-[var(--color-text-muted)] italic">No breadcrumb</span>
        )}
      </nav>
    </NodeViewWrapper>
  );
}

export const Breadcrumb = Node.create({
  name: "breadcrumb",
  group: "block",
  atom: true,

  parseHTML() {
    return [{ tag: "nav[data-type='breadcrumb']" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["nav", mergeAttributes(HTMLAttributes, { "data-type": "breadcrumb" })];
  },

  addCommands() {
    return {
      setBreadcrumb:
        () =>
        ({ commands }) =>
          commands.insertContent({ type: this.name }),
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(BreadcrumbView);
  },
});
