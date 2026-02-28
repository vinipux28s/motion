import { useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus,
  Search,
  FileText,
  Settings,
  Trash2,
  ChevronRight,
  Hash,
  Command,
} from "lucide-react";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { useBlockStore } from "@/stores/block-store";
import { cn } from "@/lib/utils";
import type { Block, BlockProperties } from "@/types";

export function Sidebar() {
  const {
    workspaces,
    activeWorkspaceId,
    loadWorkspaces,
    createWorkspace,
    setActiveWorkspace,
  } = useWorkspaceStore();
  const {
    pages,
    activePageId,
    loadPages,
    openPage,
    createBlock,
    deleteBlock,
    searchResults,
    search,
    clearSearch,
  } = useBlockStore();

  const [searchQuery, setSearchQuery] = useState("");
  const [isCreatingPage, setIsCreatingPage] = useState(false);
  const [hoveredPageId, setHoveredPageId] = useState<string | null>(null);

  // Bootstrap
  useEffect(() => {
    loadWorkspaces().then(async () => {
      const state = useWorkspaceStore.getState();
      if (state.workspaces.length === 0) {
        try {
          await state.createWorkspace("My Workspace");
        } catch (e) {
          console.error("Failed to create default workspace:", e);
        }
      }
    });
  }, []);

  useEffect(() => {
    if (activeWorkspaceId) {
      loadPages(activeWorkspaceId);
    }
  }, [activeWorkspaceId, loadPages]);

  const handleSearch = useCallback(
    (value: string) => {
      setSearchQuery(value);
      if (activeWorkspaceId) {
        if (value.trim()) {
          search(activeWorkspaceId, value);
        } else {
          clearSearch();
        }
      }
    },
    [activeWorkspaceId, search, clearSearch]
  );

  const handleCreatePage = useCallback(async () => {
    if (!activeWorkspaceId || isCreatingPage) return;
    setIsCreatingPage(true);
    try {
      const page = await createBlock({
        type: "page",
        properties: { text: "Untitled" },
        workspaceId: activeWorkspaceId,
      });
      openPage(activeWorkspaceId, page.id);
    } catch (err) {
      console.error("Failed to create page:", err);
    } finally {
      setIsCreatingPage(false);
    }
  }, [activeWorkspaceId, isCreatingPage, createBlock, openPage]);

  const handleDeletePage = useCallback(
    async (e: React.MouseEvent, pageId: string) => {
      e.stopPropagation();
      await deleteBlock(pageId);
    },
    [deleteBlock]
  );

  const getPageTitle = (page: Block): string => {
    try {
      const props: BlockProperties & { text?: string } = JSON.parse(
        page.properties
      );
      return props.text || "Untitled";
    } catch {
      return "Untitled";
    }
  };

  const displayItems = searchQuery.trim() ? searchResults : pages;

  return (
    <aside
      className="group/sidebar flex h-full w-[260px] shrink-0 flex-col overflow-hidden
                 border-r border-[var(--color-sidebar-border)] bg-[var(--color-sidebar)]"
    >
      {/* ── Workspace header ──────────────────────────────── */}
      <div className="flex items-center gap-2 px-3 py-3 border-b border-[var(--color-sidebar-border)]">
        <div
          className="flex h-6 w-6 items-center justify-center rounded-md
                     bg-[var(--color-accent)] text-[10px] font-bold text-white"
        >
          M
        </div>
        <select
          className="flex-1 truncate bg-transparent text-sm font-semibold text-[var(--color-text)]
                     outline-none cursor-pointer appearance-none"
          value={activeWorkspaceId ?? ""}
          onChange={(e) => setActiveWorkspace(e.target.value)}
        >
          {workspaces.map((w) => (
            <option key={w.id} value={w.id} className="bg-[var(--color-surface)]">
              {w.name}
            </option>
          ))}
        </select>
        <button
          className="rounded-md p-1 text-[var(--color-text-tertiary)]
                     hover:bg-[var(--color-sidebar-hover)] hover:text-[var(--color-text-secondary)]
                     transition-colors duration-100"
          title="Settings"
        >
          <Settings size={15} />
        </button>
      </div>

      {/* ── Quick actions ─────────────────────────────────── */}
      <div className="flex flex-col gap-0.5 px-2 pt-3 pb-2">
        <button
          onClick={() => {
            // Dispatch Ctrl+K via keydown to open command palette
            window.dispatchEvent(
              new KeyboardEvent("keydown", { key: "k", ctrlKey: true })
            );
          }}
          className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm
                     text-[var(--color-text-tertiary)]
                     hover:bg-[var(--color-sidebar-hover)] hover:text-[var(--color-text-secondary)]
                     transition-colors duration-100 cursor-pointer"
        >
          <Search size={15} />
          <span className="flex-1 text-left">Search</span>
          <kbd
            className="text-[10px] text-[var(--color-text-muted)] border border-[var(--color-border)]
                       rounded px-1 py-0.5 bg-[var(--color-bg-secondary)]"
          >
            ⌘K
          </kbd>
        </button>
      </div>

      {/* ── Search input (only when typing) ───────────────── */}
      <div className="px-2 pb-2">
        <div
          className="flex items-center gap-2 rounded-lg border border-[var(--color-border)]
                     bg-[var(--color-bg-secondary)] px-2.5 py-1.5"
        >
          <Search size={13} className="text-[var(--color-text-muted)] shrink-0" />
          <input
            type="text"
            placeholder="Filter pages..."
            value={searchQuery}
            onChange={(e) => handleSearch(e.target.value)}
            className="flex-1 bg-transparent text-xs text-[var(--color-text)]
                       placeholder:text-[var(--color-text-muted)] outline-none"
          />
        </div>
      </div>

      {/* ── Section: Pages ────────────────────────────────── */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-3 py-1.5">
          <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-muted)]">
            Pages
          </span>
          <button
            className="rounded-md p-0.5 text-[var(--color-text-muted)]
                       hover:bg-[var(--color-sidebar-hover)] hover:text-[var(--color-text-secondary)]
                       transition-colors duration-100 disabled:opacity-30"
            onClick={handleCreatePage}
            disabled={isCreatingPage}
            title="New page"
          >
            <Plus size={14} />
          </button>
        </div>

        {/* ── Page list ─────────────────────────────────── */}
        <nav className="flex-1 overflow-y-auto px-2 pb-4">
          <AnimatePresence initial={false}>
            {displayItems.map((page) => (
              <motion.button
                key={page.id}
                layout
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.15 }}
                className={cn(
                  "group/page flex w-full items-center gap-2 rounded-lg px-2 py-1.5",
                  "text-left text-sm transition-colors duration-75 cursor-pointer",
                  page.id === activePageId
                    ? "bg-[var(--color-sidebar-active)] text-[var(--color-text)]"
                    : "text-[var(--color-text-secondary)] hover:bg-[var(--color-sidebar-hover)]"
                )}
                onClick={() =>
                  activeWorkspaceId && openPage(activeWorkspaceId, page.id)
                }
                onMouseEnter={() => setHoveredPageId(page.id)}
                onMouseLeave={() => setHoveredPageId(null)}
              >
                <FileText
                  size={14}
                  className={cn(
                    "shrink-0 transition-colors",
                    page.id === activePageId
                      ? "text-[var(--color-accent)]"
                      : "text-[var(--color-text-muted)]"
                  )}
                />
                <span className="flex-1 truncate">{getPageTitle(page)}</span>

                {/* Delete button — appears on hover */}
                <motion.button
                  initial={{ opacity: 0 }}
                  animate={{
                    opacity: hoveredPageId === page.id ? 1 : 0,
                  }}
                  className="shrink-0 rounded p-0.5 text-[var(--color-text-muted)]
                             hover:text-[var(--color-danger)] hover:bg-[var(--color-danger)]/10
                             transition-colors duration-100"
                  onClick={(e) => handleDeletePage(e, page.id)}
                  title="Delete page"
                >
                  <Trash2 size={12} />
                </motion.button>
              </motion.button>
            ))}
          </AnimatePresence>

          {displayItems.length === 0 && (
            <div className="px-2 py-6 text-center text-xs text-[var(--color-text-muted)]">
              {searchQuery ? "No results found" : "No pages yet"}
            </div>
          )}
        </nav>
      </div>

      {/* ── Bottom section ────────────────────────────────── */}
      <div className="border-t border-[var(--color-sidebar-border)] px-2 py-2">
        <button
          onClick={handleCreatePage}
          disabled={isCreatingPage}
          className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm
                     text-[var(--color-text-tertiary)]
                     hover:bg-[var(--color-sidebar-hover)] hover:text-[var(--color-text)]
                     transition-colors duration-100 disabled:opacity-30 cursor-pointer"
        >
          <Plus size={15} className="text-[var(--color-accent)]" />
          <span>New page</span>
        </button>
      </div>
    </aside>
  );
}
