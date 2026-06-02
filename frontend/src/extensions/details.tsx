import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer, NodeViewWrapper, NodeViewContent } from "@tiptap/react";
import { useState, useCallback, useEffect } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    details: {
      setDetails: () => ReturnType;
    };
  }
}

/* ── Details (wrapper) ──────────────────────────────────── */

export const Details = Node.create({
  name: "details",
  group: "block",
  content: "detailsSummary detailsContent",
  defining: true,

  addAttributes() {
    return {
      open: {
        default: false,
        parseHTML: (el) => (el as HTMLDetailsElement).hasAttribute("open"),
        renderHTML: (attrs) => (attrs.open ? { open: "true" } : {}),
      },
    };
  },

  parseHTML() {
    return [{ tag: "details" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["details", mergeAttributes(HTMLAttributes), 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(DetailsNodeView);
  },

  addCommands() {
    return {
      setDetails:
        () =>
        ({ commands }) => {
          return commands.insertContent({
            type: this.name,
            attrs: { open: true },
            content: [
              {
                type: "detailsSummary",
                content: [{ type: "text", text: "Toggle" }],
              },
              {
                type: "detailsContent",
                content: [{ type: "paragraph" }],
              },
            ],
          });
        },
    };
  },
});

/* ── Details NodeView (React) ────────────────────────────── */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function DetailsNodeView(props: any) {
  const { node, updateAttributes } = props;
  const [isOpen, setIsOpen] = useState(!!node.attrs.open);

  // Sync with node attrs when they change externally
  useEffect(() => {
    setIsOpen(!!node.attrs.open);
  }, [node.attrs.open]);

  const toggle = useCallback(() => {
    const next = !isOpen;
    setIsOpen(next);
    updateAttributes({ open: next });
  }, [isOpen, updateAttributes]);

  return (
    <NodeViewWrapper
      className={cn(
        "details-toggle border border-[var(--color-border)] rounded-lg my-2",
        "bg-[var(--color-bg-secondary)]",
      )}
      data-details-open={isOpen ? "true" : "false"}
    >
      <div className="flex items-start">
        <button
          contentEditable={false}
          onClick={toggle}
          className="shrink-0 p-2 pt-2.5 cursor-pointer select-none text-[var(--color-text-tertiary)]
                     hover:text-[var(--color-text-secondary)] transition-colors"
        >
          <ChevronRight
            size={14}
            className={cn("transition-transform duration-150", isOpen && "rotate-90")}
          />
        </button>
        <div className="flex-1 min-w-0">
          <NodeViewContent />
        </div>
      </div>
    </NodeViewWrapper>
  );
}

/* ── DetailsSummary ─────────────────────────────────────── */

export const DetailsSummary = Node.create({
  name: "detailsSummary",
  group: "",
  content: "inline*",
  defining: true,

  parseHTML() {
    return [{ tag: "summary" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        class: "details-summary font-medium py-1.5 pr-3 text-[var(--color-text)]",
      }),
      0,
    ];
  },
});

/* ── DetailsContent ─────────────────────────────────────── */

export const DetailsContent = Node.create({
  name: "detailsContent",
  group: "",
  content: "block+",
  defining: true,

  parseHTML() {
    return [{ tag: "details > div", priority: 60 }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        class: "details-content pb-2 pr-3",
      }),
      0,
    ];
  },
});
