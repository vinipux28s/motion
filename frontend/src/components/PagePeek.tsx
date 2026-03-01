/**
 * PagePeek — Side peek and center peek views for opening pages
 * without navigating away from the current page.
 *
 * - Side peek: slides in from the right (~50% width)
 * - Center peek: centered modal with backdrop
 */
import { useCallback, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Maximize2, PanelRightClose, PanelRight } from "lucide-react";
import { BlockEditor } from "@/components/BlockEditor";
import { usePeekStore, type PeekMode } from "@/stores/peek-store";
import { useBlockStore } from "@/stores/block-store";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { cn } from "@/lib/utils";

export function PagePeek() {
  const peek = usePeekStore((s) => s.peek);
  const closePeek = usePeekStore((s) => s.closePeek);
  const openPeek = usePeekStore((s) => s.openPeek);
  const openPage = useBlockStore((s) => s.openPage);
  const workspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const backdropRef = useRef<HTMLDivElement>(null);

  // Close on Escape
  useEffect(() => {
    if (!peek) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") closePeek();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [peek, closePeek]);

  const handleOpenFull = useCallback(() => {
    if (!peek || !workspaceId) return;
    openPage(workspaceId, peek.pageId);
    closePeek();
  }, [peek, workspaceId, openPage, closePeek]);

  const toggleMode = useCallback(() => {
    if (!peek) return;
    const next: PeekMode = peek.mode === "side" ? "center" : "side";
    openPeek(peek.pageId, next);
  }, [peek, openPeek]);

  return (
    <AnimatePresence>
      {peek?.mode === "side" && (
        <SidePeek
          key={`side-${peek.pageId}`}
          pageId={peek.pageId}
          onClose={closePeek}
          onOpenFull={handleOpenFull}
          onToggleMode={toggleMode}
        />
      )}
      {peek?.mode === "center" && (
        <CenterPeek
          key={`center-${peek.pageId}`}
          pageId={peek.pageId}
          onClose={closePeek}
          onOpenFull={handleOpenFull}
          onToggleMode={toggleMode}
          backdropRef={backdropRef}
        />
      )}
    </AnimatePresence>
  );
}

/* ────────────────── Side Peek ────────────────── */

interface PeekProps {
  pageId: string;
  onClose: () => void;
  onOpenFull: () => void;
  onToggleMode: () => void;
}

function SidePeek({ pageId, onClose, onOpenFull, onToggleMode }: PeekProps) {
  return (
    <>
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.15 }}
        className="fixed inset-0 z-50 bg-black/20"
        onClick={onClose}
      />
      {/* Panel */}
      <motion.div
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ duration: 0.25, ease: [0.25, 0.1, 0.25, 1] }}
        className="fixed top-0 right-0 h-full z-50
                   w-[50vw] min-w-[400px] max-w-[800px]
                   bg-[var(--color-bg)] border-l border-[var(--color-border)]
                   shadow-2xl flex flex-col overflow-hidden"
      >
        <PeekHeader
          mode="side"
          onClose={onClose}
          onOpenFull={onOpenFull}
          onToggleMode={onToggleMode}
        />
        <div className="flex-1 overflow-hidden">
          <BlockEditor pageId={pageId} />
        </div>
      </motion.div>
    </>
  );
}

/* ────────────────── Center Peek ────────────────── */

interface CenterPeekProps extends PeekProps {
  backdropRef: React.RefObject<HTMLDivElement | null>;
}

function CenterPeek({
  pageId,
  onClose,
  onOpenFull,
  onToggleMode,
  backdropRef,
}: CenterPeekProps) {
  return (
    <>
      {/* Backdrop */}
      <motion.div
        ref={backdropRef}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.15 }}
        className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center"
        onClick={(e) => {
          if (e.target === backdropRef.current) onClose();
        }}
      >
        {/* Modal */}
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 24, scale: 0.96 }}
          transition={{ duration: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
          className="w-[70vw] max-w-[900px] h-[80vh]
                     bg-[var(--color-bg)] rounded-2xl border border-[var(--color-border)]
                     shadow-2xl flex flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <PeekHeader
            mode="center"
            onClose={onClose}
            onOpenFull={onOpenFull}
            onToggleMode={onToggleMode}
          />
          <div className="flex-1 overflow-hidden">
            <BlockEditor pageId={pageId} />
          </div>
        </motion.div>
      </motion.div>
    </>
  );
}

/* ────────────────── Shared Header ────────────────── */

function PeekHeader({
  mode,
  onClose,
  onOpenFull,
  onToggleMode,
}: {
  mode: PeekMode;
  onClose: () => void;
  onOpenFull: () => void;
  onToggleMode: () => void;
}) {
  return (
    <div
      className="flex items-center justify-between px-3 py-1.5
                 border-b border-[var(--color-border)] bg-[var(--color-bg)]
                 shrink-0"
    >
      <div className="flex items-center gap-1">
        <button
          onClick={onToggleMode}
          className={cn(
            "rounded-md p-1.5 text-[var(--color-text-tertiary)]",
            "hover:bg-[var(--color-surface)] hover:text-[var(--color-text-secondary)]",
            "transition-colors cursor-pointer",
          )}
          title={mode === "side" ? "Switch to center peek" : "Switch to side peek"}
        >
          {mode === "side" ? <PanelRightClose size={14} /> : <PanelRight size={14} />}
        </button>
        <button
          onClick={onOpenFull}
          className={cn(
            "rounded-md p-1.5 text-[var(--color-text-tertiary)]",
            "hover:bg-[var(--color-surface)] hover:text-[var(--color-text-secondary)]",
            "transition-colors cursor-pointer",
          )}
          title="Open as full page"
        >
          <Maximize2 size={14} />
        </button>
      </div>
      <button
        onClick={onClose}
        className={cn(
          "rounded-md p-1.5 text-[var(--color-text-tertiary)]",
          "hover:bg-[var(--color-surface)] hover:text-[var(--color-text-secondary)]",
          "transition-colors cursor-pointer",
        )}
        title="Close"
      >
        <X size={14} />
      </button>
    </div>
  );
}
