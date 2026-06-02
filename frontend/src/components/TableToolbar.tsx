/**
 * TableToolbar — Floating toolbar that appears above a selected table.
 * Provides buttons for inserting/deleting rows and columns, plus table deletion.
 */
import { useCallback, useState } from "react";
import type { Editor } from "@tiptap/react";
import {
  Minus,
  Trash2,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowLeft,
  Merge,
  Split,
} from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface TableToolbarProps {
  editor: Editor;
}

function ToolbarButton({
  onClick,
  icon: Icon,
  label,
  variant = "default",
}: {
  onClick: () => void;
  icon: React.ComponentType<{ size: number }>;
  label: string;
  variant?: "default" | "danger";
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          onClick={onClick}
          className={cn(
            "rounded p-1.5 transition-colors cursor-pointer",
            variant === "danger"
              ? "text-red-400 hover:bg-red-500/20 hover:text-red-300"
              : "text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]",
          )}
        >
          <Icon size={14} />
        </button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export function TableToolbar({ editor }: TableToolbarProps) {
  const addColumnBefore = useCallback(() => editor.chain().focus().addColumnBefore().run(), [editor]);
  const addColumnAfter = useCallback(() => editor.chain().focus().addColumnAfter().run(), [editor]);
  const deleteColumn = useCallback(() => editor.chain().focus().deleteColumn().run(), [editor]);
  const addRowBefore = useCallback(() => editor.chain().focus().addRowBefore().run(), [editor]);
  const addRowAfter = useCallback(() => editor.chain().focus().addRowAfter().run(), [editor]);
  const deleteRow = useCallback(() => editor.chain().focus().deleteRow().run(), [editor]);
  const deleteTable = useCallback(() => editor.chain().focus().deleteTable().run(), [editor]);
  const mergeCells = useCallback(() => editor.chain().focus().mergeCells().run(), [editor]);
  const splitCell = useCallback(() => editor.chain().focus().splitCell().run(), [editor]);
  const toggleHeaderRow = useCallback(() => editor.chain().focus().toggleHeaderRow().run(), [editor]);

  return (
    <div
      className="inline-flex items-center gap-0.5 rounded-lg border border-[var(--color-border)]
                 bg-[var(--color-surface-elevated)] shadow-lg backdrop-blur-xl px-1 py-0.5"
    >
      {/* Column operations */}
      <ToolbarButton onClick={addColumnBefore} icon={ArrowLeft} label="Insert column before" />
      <ToolbarButton onClick={addColumnAfter} icon={ArrowRight} label="Insert column after" />
      <ToolbarButton onClick={deleteColumn} icon={Minus} label="Delete column" />

      <div className="w-px h-4 bg-[var(--color-border)] mx-0.5" />

      {/* Row operations */}
      <ToolbarButton onClick={addRowBefore} icon={ArrowUp} label="Insert row above" />
      <ToolbarButton onClick={addRowAfter} icon={ArrowDown} label="Insert row below" />
      <ToolbarButton onClick={deleteRow} icon={Minus} label="Delete row" />

      <div className="w-px h-4 bg-[var(--color-border)] mx-0.5" />

      {/* Merge / Split */}
      <ToolbarButton onClick={mergeCells} icon={Merge} label="Merge cells" />
      <ToolbarButton onClick={splitCell} icon={Split} label="Split cell" />

      <div className="w-px h-4 bg-[var(--color-border)] mx-0.5" />

      {/* Header toggle */}
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            onClick={toggleHeaderRow}
            className="rounded px-2 py-1 text-xs font-medium transition-colors cursor-pointer
                       text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
          >
            H
          </button>
        </TooltipTrigger>
        <TooltipContent>Toggle header row</TooltipContent>
      </Tooltip>

      <div className="w-px h-4 bg-[var(--color-border)] mx-0.5" />

      {/* Delete table */}
      <ToolbarButton onClick={deleteTable} icon={Trash2} label="Delete table" variant="danger" />
    </div>
  );
}

/**
 * TableSizeGrid — Grid picker for creating a table of custom size.
 */
export function TableSizeGrid({ onSelect }: { onSelect: (rows: number, cols: number) => void }) {
  const [hover, setHover] = useState({ row: 0, col: 0 });
  const maxRows = 8;
  const maxCols = 8;

  return (
    <div className="p-2">
      <div className="text-[11px] text-center text-[var(--color-text-muted)] mb-2">
        {hover.row > 0 ? `${hover.row} × ${hover.col}` : "Select size"}
      </div>
      <div className="grid gap-0.5" style={{ gridTemplateColumns: `repeat(${maxCols}, 1fr)` }}>
        {Array.from({ length: maxRows * maxCols }, (_, i) => {
          const row = Math.floor(i / maxCols) + 1;
          const col = (i % maxCols) + 1;
          const isHighlighted = row <= hover.row && col <= hover.col;
          return (
            <button
              key={i}
              className={cn(
                "w-4 h-4 rounded-[2px] border transition-colors cursor-pointer",
                isHighlighted
                  ? "bg-[var(--color-accent)]/40 border-[var(--color-accent)]"
                  : "bg-[var(--color-surface)] border-[var(--color-border)]",
              )}
              onMouseEnter={() => setHover({ row, col })}
              onClick={() => onSelect(row, col)}
            />
          );
        })}
      </div>
    </div>
  );
}
