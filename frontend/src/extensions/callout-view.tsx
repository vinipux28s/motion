/**
 * CalloutView — React NodeView for callout blocks with clickable emoji picker.
 */
import { useState, useRef, useCallback } from "react";
import { NodeViewWrapper, NodeViewContent } from "@tiptap/react";
import { EmojiPicker } from "@/components/EmojiPicker";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function CalloutView(props: any) {
  const { node, updateAttributes } = props;
  const [showPicker, setShowPicker] = useState(false);
  const emojiRef = useRef<HTMLSpanElement>(null);

  const handleEmojiClick = useCallback(() => {
    setShowPicker(true);
  }, []);

  const handleSelect = useCallback(
    (emoji: string) => {
      updateAttributes({ emoji });
      setShowPicker(false);
    },
    [updateAttributes],
  );

  return (
    <NodeViewWrapper
      className="callout-node"
      data-type="callout"
      data-emoji={node.attrs.emoji}
    >
      <div className="flex gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]/50 p-3 my-1">
        <span
          ref={emojiRef}
          contentEditable={false}
          className="callout-emoji shrink-0 text-xl cursor-pointer hover:opacity-70 transition-opacity select-none"
          onClick={handleEmojiClick}
          role="button"
          title="Click to change emoji"
        >
          {node.attrs.emoji || "💡"}
        </span>
        <NodeViewContent className="callout-content flex-1 min-w-0" />
      </div>

      {showPicker && (
        <EmojiPicker
          onSelect={handleSelect}
          onClose={() => setShowPicker(false)}
        />
      )}
    </NodeViewWrapper>
  );
}
