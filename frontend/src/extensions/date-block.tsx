/**
 * DateBlock — Inline date component with optional reminder.
 * Renders as a styled date chip that can be clicked to edit.
 */
import { Node as TiptapNode, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer, NodeViewWrapper } from "@tiptap/react";
import { useState, useCallback, useRef, useEffect } from "react";
import { Calendar, Bell } from "lucide-react";
import { cn } from "@/lib/utils";
import { scheduleReminder, cancelReminder, requestNotificationPermission } from "@/lib/notifications";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    dateBlock: {
      setDateBlock: (options?: { date?: string; reminder?: boolean }) => ReturnType;
    };
  }
}

function formatDate(dateStr: string): string {
  if (!dateStr) return "No date";
  try {
    const d = new Date(dateStr);
    const now = new Date();
    const diffMs = d.getTime() - now.getTime();
    const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

    const formatted = d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: d.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
    });

    if (diffDays === 0) return `Today (${formatted})`;
    if (diffDays === 1) return `Tomorrow (${formatted})`;
    if (diffDays === -1) return `Yesterday (${formatted})`;
    return formatted;
  } catch {
    return dateStr;
  }
}

function isOverdue(dateStr: string): boolean {
  if (!dateStr) return false;
  try {
    const d = new Date(dateStr);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return d < today;
  } catch {
    return false;
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function DateBlockView(props: any) {
  const { node, updateAttributes } = props;
  const [editing, setEditing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const overdue = isOverdue(node.attrs.date);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.showPicker?.();
    }
  }, [editing]);

  // Close on click outside
  useEffect(() => {
    if (!editing) return;
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setEditing(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [editing]);

  const handleDateChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      updateAttributes({ date: e.target.value });
    },
    [updateAttributes],
  );

  const toggleReminder = useCallback(async () => {
    const willEnable = !node.attrs.reminder;
    if (willEnable) {
      await requestNotificationPermission();
    }
    updateAttributes({ reminder: willEnable });
  }, [node.attrs.reminder, updateAttributes]);

  // Schedule / cancel reminder when attrs change
  const nodeId = props.node.attrs?.id ?? props.getPos?.()?.toString() ?? "date";
  useEffect(() => {
    if (node.attrs.reminder && node.attrs.date) {
      scheduleReminder(
        `date-${nodeId}`,
        node.attrs.date,
        node.attrs.reminderTime || "09:00",
        `Date reminder: ${formatDate(node.attrs.date)}`,
      );
    } else {
      cancelReminder(`date-${nodeId}`);
    }
    return () => cancelReminder(`date-${nodeId}`);
  }, [node.attrs.reminder, node.attrs.date, node.attrs.reminderTime, nodeId]);

  if (editing) {
    return (
      <NodeViewWrapper className="date-block inline" data-type="dateBlock">
        <div
          ref={containerRef}
          className="inline-flex flex-col gap-2 rounded-lg border border-[var(--color-accent)] bg-[var(--color-surface)] p-3 shadow-lg"
        >
          <div className="flex items-center gap-2">
            <Calendar size={14} className="text-[var(--color-accent)]" />
            <input
              ref={inputRef}
              type="date"
              value={node.attrs.date}
              onChange={handleDateChange}
              className="bg-transparent text-sm text-[var(--color-text)] outline-none
                         border-b border-[var(--color-border)] pb-0.5 cursor-pointer"
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Enter" || e.key === "Escape") setEditing(false);
              }}
              onKeyUp={(e) => e.stopPropagation()}
            />
          </div>
          <button
            onClick={toggleReminder}
            className={cn(
              "flex items-center gap-1.5 text-xs rounded px-2 py-1 transition-colors cursor-pointer",
              node.attrs.reminder
                ? "bg-[var(--color-accent)]/10 text-[var(--color-accent)]"
                : "text-[var(--color-text-muted)] hover:text-[var(--color-text-secondary)]",
            )}
          >
            <Bell size={12} />
            <span>{node.attrs.reminder ? "Reminder on" : "Add reminder"}</span>
          </button>
          {node.attrs.reminder && (
            <input
              type="time"
              value={node.attrs.reminderTime || "09:00"}
              onChange={(e) => updateAttributes({ reminderTime: e.target.value })}
              className="bg-transparent text-xs text-[var(--color-text-secondary)] outline-none
                         border border-[var(--color-border)] rounded px-2 py-0.5 w-fit"
              onKeyDown={(e) => e.stopPropagation()}
              onKeyUp={(e) => e.stopPropagation()}
            />
          )}
        </div>
      </NodeViewWrapper>
    );
  }

  return (
    <NodeViewWrapper className="date-block inline" data-type="dateBlock">
      <span
        onClick={() => setEditing(true)}
        className={cn(
          "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-sm cursor-pointer transition-colors",
          overdue
            ? "bg-red-500/10 text-red-500 hover:bg-red-500/20"
            : "bg-[var(--color-accent)]/10 text-[var(--color-accent)] hover:bg-[var(--color-accent)]/20",
        )}
      >
        <Calendar size={13} />
        <span className="font-medium">{formatDate(node.attrs.date)}</span>
        {node.attrs.reminder && <Bell size={11} />}
      </span>
    </NodeViewWrapper>
  );
}

export const DateBlock = TiptapNode.create({
  name: "dateBlock",
  group: "block",
  atom: true,

  addAttributes() {
    return {
      date: {
        default: new Date().toISOString().split("T")[0],
      },
      reminder: { default: false },
      reminderTime: { default: "09:00" },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-type='dateBlock']" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-type": "dateBlock" }),
      HTMLAttributes.date || "",
    ];
  },

  addCommands() {
    return {
      setDateBlock:
        (options) =>
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            attrs: {
              date: options?.date || new Date().toISOString().split("T")[0],
              reminder: options?.reminder ?? false,
            },
          }),
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(DateBlockView);
  },
});
