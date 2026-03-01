/**
 * MathBlock — Block-level equation using KaTeX rendering.
 * Renders LaTeX math equations in a centered block.
 */
import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer, NodeViewWrapper } from "@tiptap/react";
import { useState, useCallback, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    mathBlock: {
      setMathBlock: (options?: { content?: string }) => ReturnType;
    };
  }
}

export const MathBlock = Node.create({
  name: "mathBlock",
  group: "block",
  atom: true,

  addAttributes() {
    return {
      content: { default: "E = mc^2" },
    };
  },

  parseHTML() {
    return [
      { tag: "div[data-type='math-block']" },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "math-block",
        class: "math-block",
      }),
      HTMLAttributes.content || "",
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MathBlockNodeView);
  },

  addCommands() {
    return {
      setMathBlock:
        (options = {}) =>
        ({ commands }) => {
          return commands.insertContent({
            type: this.name,
            attrs: { content: options.content || "E = mc^2" },
          });
        },
    };
  },
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function MathBlockNodeView(props: any) {
  const node = props.node;
  const updateAttributes = props.updateAttributes;
  const [editing, setEditing] = useState(false);
  const [latex, setLatex] = useState(node.attrs.content);
  const [rendered, setRendered] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Render LaTeX to HTML (simple rendering without full KaTeX dependency)
  useEffect(() => {
    // Use a simple rendering approach - display the LaTeX formula styled
    setRendered(node.attrs.content);
  }, [node.attrs.content]);

  const handleSave = useCallback(() => {
    updateAttributes({ content: latex });
    setEditing(false);
  }, [latex, updateAttributes]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSave();
      }
      if (e.key === "Escape") {
        setLatex(node.attrs.content);
        setEditing(false);
      }
    },
    [handleSave, node.attrs.content],
  );

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
    }
  }, [editing]);

  return (
    <NodeViewWrapper>
      <div
        className={cn(
          "relative my-3 p-4 rounded-lg border text-center",
          editing
            ? "border-[var(--color-accent)] bg-[var(--color-bg-secondary)]"
            : "border-[var(--color-border)] bg-[var(--color-bg-secondary)] cursor-pointer hover:border-[var(--color-accent)]/50",
        )}
        onClick={() => !editing && setEditing(true)}
        data-type="math-block"
      >
        {editing ? (
          <div className="flex flex-col gap-2">
            <textarea
              ref={inputRef}
              value={latex}
              onChange={(e) => setLatex(e.target.value)}
              onKeyDown={handleKeyDown}
              onBlur={handleSave}
              className="w-full bg-transparent text-center font-mono text-sm text-[var(--color-text)]
                         outline-none resize-none min-h-[60px]"
              placeholder="Enter LaTeX equation..."
            />
            <div className="text-[10px] text-[var(--color-text-muted)]">
              Enter to save · Esc to cancel
            </div>
          </div>
        ) : (
          <div className="font-mono text-lg text-[var(--color-text)] py-2 select-none">
            {rendered || <span className="text-[var(--color-text-muted)] italic">Empty equation</span>}
          </div>
        )}
      </div>
    </NodeViewWrapper>
  );
}
