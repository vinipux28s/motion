import { useCallback } from "react";
import { motion } from "framer-motion";
import { FileText, Plus, Sparkles } from "lucide-react";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { useBlockStore } from "@/stores/block-store";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";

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
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.25, 0.1, 0.25, 1] }}
        className="flex flex-col items-center gap-8 max-w-md text-center px-8"
      >
        {/* Animated icon */}
        <motion.div
          initial={{ scale: 0.6, opacity: 0, rotate: -10 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          transition={{
            delay: 0.15,
            duration: 0.5,
            type: "spring",
            stiffness: 200,
            damping: 15,
          }}
          className="relative"
        >
          <div
            className="flex h-20 w-20 items-center justify-center rounded-2xl
                       bg-[var(--color-accent)]/10 border border-[var(--color-accent)]/20"
          >
            <FileText size={36} strokeWidth={1.5} className="text-[var(--color-accent)]" />
          </div>
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.4, type: "spring", stiffness: 300 }}
            className="absolute -top-1.5 -right-1.5 flex h-7 w-7 items-center justify-center
                       rounded-full bg-[var(--color-accent)] shadow-lg shadow-[var(--color-accent)]/25"
          >
            <Sparkles size={14} className="text-white" />
          </motion.div>
        </motion.div>

        {/* Text */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25, duration: 0.4 }}
          className="space-y-3"
        >
          <h2 className="text-2xl font-bold text-[var(--color-text)] tracking-tight">
            Welcome to Motion
          </h2>
          <p className="text-sm text-[var(--color-text-tertiary)] leading-relaxed max-w-sm">
            Your local-first block editor. Select a page from the sidebar
            or create a new one to start capturing your thoughts.
          </p>
        </motion.div>

        {/* CTA */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35, duration: 0.4 }}
          className="flex flex-col items-center gap-4"
        >
          <Button onClick={handleCreate} size="lg" className="gap-2 shadow-lg shadow-[var(--color-accent)]/20">
            <Plus size={16} />
            Create your first page
          </Button>

          {/* Keyboard hints */}
          <div className="flex items-center gap-4 text-[11px] text-[var(--color-text-muted)]">
            <span className="flex items-center gap-1.5">
              <Kbd>⌘K</Kbd>
              Command palette
            </span>
            <span className="text-[var(--color-border)]">·</span>
            <span className="flex items-center gap-1.5">
              <Kbd>⌘N</Kbd>
              New page
            </span>
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}
