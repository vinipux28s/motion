import { useCallback } from "react";
import { motion } from "framer-motion";
import { FileText, Plus, Sparkles, Command } from "lucide-react";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { useBlockStore } from "@/stores/block-store";

export function EmptyState() {
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const { createBlock, openPage } = useBlockStore();

  const handleCreate = useCallback(async () => {
    if (!activeWorkspaceId) return;
    const page = await createBlock({
      type: "page",
      properties: { text: "Untitled" },
      workspaceId: activeWorkspaceId,
    });
    openPage(activeWorkspaceId, page.id);
  }, [activeWorkspaceId, createBlock, openPage]);

  return (
    <div className="flex h-full items-center justify-center">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.25, 0.1, 0.25, 1] }}
        className="flex flex-col items-center gap-6 max-w-md text-center px-8"
      >
        {/* Icon */}
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.1, duration: 0.3, type: "spring", stiffness: 200 }}
          className="flex h-16 w-16 items-center justify-center rounded-2xl
                     bg-[var(--color-accent-muted)] text-[var(--color-accent)]"
        >
          <FileText size={32} strokeWidth={1.5} />
        </motion.div>

        {/* Text */}
        <div className="space-y-2">
          <h2 className="text-xl font-semibold text-[var(--color-text)]">
            Welcome to Motion
          </h2>
          <p className="text-sm text-[var(--color-text-tertiary)] leading-relaxed">
            Your local-first knowledge base. Select a page from the sidebar
            or create a new one to start writing.
          </p>
        </div>

        {/* CTA */}
        <motion.button
          onClick={handleCreate}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          className="flex items-center gap-2 rounded-lg bg-[var(--color-accent)]
                     px-5 py-2.5 text-sm font-medium text-white shadow-md
                     hover:bg-[var(--color-accent-hover)]
                     transition-colors duration-150 cursor-pointer"
        >
          <Plus size={16} />
          New Page
        </motion.button>

        {/* Keyboard hint */}
        <div className="flex items-center gap-3 text-[11px] text-[var(--color-text-muted)]">
          <span className="flex items-center gap-1">
            <kbd className="rounded border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-1.5 py-0.5">
              ⌘K
            </kbd>
            Command palette
          </span>
          <span className="text-[var(--color-border)]">·</span>
          <span className="flex items-center gap-1">
            <kbd className="rounded border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-1.5 py-0.5">
              ⌘N
            </kbd>
            New page
          </span>
        </div>
      </motion.div>
    </div>
  );
}
