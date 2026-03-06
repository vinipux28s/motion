/**
 * ButtonBlock — A clickable button that can open a URL or run a simple action.
 */
import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer, NodeViewWrapper } from "@tiptap/react";
import { useState } from "react";
import { ExternalLink, Pencil } from "lucide-react";
import { motionAlert, motionConfirm } from "@/components/ui/modal";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    buttonBlock: {
      setButtonBlock: (options?: { label?: string; url?: string }) => ReturnType;
    };
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ButtonBlockView(props: any) {
  const { node, updateAttributes } = props;
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(node.attrs.label);
  const [url, setUrl] = useState(node.attrs.url);
  const [actionType, setActionType] = useState(node.attrs.actionType || "url");
  const [actionPayload, setActionPayload] = useState(node.attrs.actionPayload || "");

  const handleSave = () => {
    updateAttributes({ label, url, actionType, actionPayload });
    setEditing(false);
  };

  const handleExecute = async (e: React.MouseEvent) => {
    if (editing) return;
    if (actionType === "url" && url) {
      window.open(url, "_blank");
    } else if (actionType === "confirm") {
      const confirmed = await motionConfirm(actionPayload || "Are you sure?");
      if (confirmed) {
        await motionAlert("Action confirmed!");
      }
    } else if (actionType === "insertBlock") {
      props.editor.commands.insertContent(actionPayload || "Inserted content");
    } else if (actionType === "updatePage") {
      await motionAlert(`Page update simulated with payload: ${actionPayload}`);
    } else {
      e.preventDefault();
      setEditing(true);
    }
  };

  if (editing) {
    return (
      <NodeViewWrapper className="button-block not-prose my-2" data-type="buttonBlock">
        <div className="flex flex-col gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Button label"
            className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-2 py-1 text-sm
                       text-[var(--color-text)] outline-none focus:ring-2 focus:ring-[var(--color-accent)]/50"
            onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") handleSave(); }}
            onKeyUp={(e) => e.stopPropagation()}
            autoFocus
          />
          <select
            value={actionType}
            onChange={(e) => setActionType(e.target.value)}
            className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-2 py-1 text-sm text-[var(--color-text)] outline-none focus:ring-2 focus:ring-[var(--color-accent)]/50"
          >
            <option value="url">Open Link</option>
            <option value="insertBlock">Insert Block</option>
            <option value="updatePage">Update Page</option>
            <option value="confirm">Confirm Action</option>
          </select>
          {actionType === "url" ? (
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://..."
              className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-2 py-1 text-sm font-mono
                         text-[var(--color-text)] outline-none focus:ring-2 focus:ring-[var(--color-accent)]/50"
              onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") handleSave(); }}
              onKeyUp={(e) => e.stopPropagation()}
            />
          ) : (
             <input
              type="text"
              value={actionPayload}
              onChange={(e) => setActionPayload(e.target.value)}
              placeholder={actionType === "insertBlock" ? "Text to insert" : actionType === "confirm" ? "Confirmation message" : "Action payload"}
              className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-2 py-1 text-sm font-mono
                         text-[var(--color-text)] outline-none focus:ring-2 focus:ring-[var(--color-accent)]/50"
              onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") handleSave(); }}
              onKeyUp={(e) => e.stopPropagation()}
            />
          )}
          <button
            onClick={handleSave}
            className="self-start rounded-md bg-[var(--color-accent)] px-3 py-1 text-sm text-white hover:opacity-90 transition-opacity cursor-pointer"
          >
            Save
          </button>
        </div>
      </NodeViewWrapper>
    );
  }

  return (
    <NodeViewWrapper className="button-block not-prose my-2" data-type="buttonBlock">
      <div className="flex items-center gap-2">
        <button
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-white
                     hover:opacity-90 transition-opacity no-underline cursor-pointer"
          onClick={handleExecute}
        >
          {node.attrs.label || "Button"}
          {actionType === "url" && node.attrs.url && <ExternalLink size={14} />}
        </button>
        <button
          onClick={() => setEditing(true)}
          className="rounded-md p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text-secondary)]
                     hover:bg-[var(--color-surface)] transition-colors cursor-pointer"
        >
          <Pencil size={14} />
        </button>
      </div>
    </NodeViewWrapper>
  );
}

export const ButtonBlock = Node.create({
  name: "buttonBlock",
  group: "block",
  atom: true,

  addAttributes() {
    return {
      label: { default: "Button" },
      url: { default: "" },
      actionType: { default: "url" },
      actionPayload: { default: "" },
      variant: { default: "primary" },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-type='buttonBlock']" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-type": "buttonBlock" })];
  },

  addCommands() {
    return {
      setButtonBlock:
        (options) =>
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            attrs: {
              label: options?.label ?? "Button",
              url: options?.url ?? "",
            },
          }),
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(ButtonBlockView);
  },
});
