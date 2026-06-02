/**
 * SyncedBlock — A reference block that mirrors content from another block.
 * When the source updates, the synced block shows the updated content.
 */
import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer, NodeViewWrapper } from "@tiptap/react";
import { useEffect, useState } from "react";
import { RefreshCw, Link2 } from "lucide-react";
import { useBlockStore } from "@/stores/block-store";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    syncedBlock: {
      setSyncedBlock: (options: { sourceBlockId: string }) => ReturnType;
    };
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function SyncedBlockView(props: any) {
  const { node } = props;
  const blocks = useBlockStore((s) => s.blocks);
  const [content, setContent] = useState<string>("");
  const [title, setTitle] = useState<string>("");

  useEffect(() => {
    const sourceId = node.attrs.sourceBlockId;
    if (!sourceId) return;
    const block = blocks.get(sourceId);
    if (block) {
      try {
        const props = JSON.parse(block.properties);
        setTitle(props.text || "Untitled");
        setContent(props.content || "");
      } catch {
        setTitle("Untitled");
      }
    }
  }, [node.attrs.sourceBlockId, blocks]);

  return (
    <NodeViewWrapper className="synced-block not-prose my-2" data-type="syncedBlock">
      <div className="rounded-lg border border-dashed border-[var(--color-border)] bg-[var(--color-surface)]/50 p-3">
        <div className="flex items-center gap-1.5 mb-2 text-xs text-[var(--color-text-muted)]">
          <RefreshCw size={12} />
          <span>Synced from</span>
          <Link2 size={12} />
          <span className="font-medium text-[var(--color-text-secondary)]">{title || "Unknown source"}</span>
        </div>
        {content ? (
          <div
            className="prose prose-sm dark:prose-invert max-w-none text-[var(--color-text-secondary)]"
            dangerouslySetInnerHTML={{ __html: content }}
          />
        ) : (
          <p className="text-sm text-[var(--color-text-muted)] italic">
            {node.attrs.sourceBlockId ? "Loading synced content..." : "No source block configured"}
          </p>
        )}
      </div>
    </NodeViewWrapper>
  );
}

export const SyncedBlock = Node.create({
  name: "syncedBlock",
  group: "block",
  atom: true,

  addAttributes() {
    return {
      sourceBlockId: { default: "" },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-type='syncedBlock']" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-type": "syncedBlock" })];
  },

  addCommands() {
    return {
      setSyncedBlock:
        (options) =>
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            attrs: { sourceBlockId: options.sourceBlockId },
          }),
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(SyncedBlockView);
  },
});
