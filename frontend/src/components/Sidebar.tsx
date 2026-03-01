import { useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus,
  Search,
  FileText,
  Settings,
  Trash2,
  Copy,
  Pencil,
  MoreHorizontal,
  Star,
  Archive,
} from "lucide-react";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { useBlockStore } from "@/stores/block-store";
import { cn } from "@/lib/utils";
import type { Block, BlockProperties } from "@/types";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  TooltipProvider,
} from "@/components/ui/tooltip";
import { Kbd } from "@/components/ui/kbd";
import { useUIStore } from "@/stores/ui-store";
import { toast } from "@/components/ui/toaster";

export function Sidebar() {
  const {
    workspaces,
    activeWorkspaceId,
    loadWorkspaces,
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
  const openSettings = useUIStore((s) => s.openSettings);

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
      toast({ message: "New page created", duration: 2000 });
    } catch (err) {
      console.error("Failed to create page:", err);
      toast({ message: "Failed to create page" });
    } finally {
      setIsCreatingPage(false);
    }
  }, [activeWorkspaceId, isCreatingPage, createBlock, openPage]);

  const handleDeletePage = useCallback(
    async (e: React.MouseEvent | Event, pageId: string) => {
      if ("stopPropagation" in e) e.stopPropagation();
      const page = pages.find((p) => p.id === pageId);
      const title = page ? getPageTitle(page) : "Untitled";
      await deleteBlock(pageId);
      toast({
        message: `"${title}" deleted`,
      });
    },
    [deleteBlock, pages]
  );

  const handleDuplicatePage = useCallback(
    async (page: Block) => {
      if (!activeWorkspaceId) return;
      try {
        const props: BlockProperties & { text?: string } = JSON.parse(
          page.properties
        );
        const newPage = await createBlock({
          type: "page",
          properties: { text: `${props.text || "Untitled"} (copy)` },
          workspaceId: activeWorkspaceId,
        });
        openPage(activeWorkspaceId, newPage.id);
        toast({ message: "Page duplicated", duration: 2000 });
      } catch (err) {
        console.error("Failed to duplicate page:", err);
        toast({ message: "Failed to duplicate page" });
      }
    },
    [activeWorkspaceId, createBlock, openPage]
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
    <TooltipProvider delayDuration={400}>
      <aside
        className="group/sidebar flex h-full w-full shrink-0 flex-col overflow-hidden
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

          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <button
                    className="rounded-md p-1 text-[var(--color-text-tertiary)]
                               hover:bg-[var(--color-sidebar-hover)] hover:text-[var(--color-text-secondary)]
                               transition-colors duration-100"
                  >
                    <Settings size={15} />
                  </button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent side="bottom">Settings</TooltipContent>
            </Tooltip>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onClick={openSettings}>
                <Settings size={14} />
                <span>Workspace settings</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem>
                <Archive size={14} />
                <span>Archived pages</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* ── Quick actions ─────────────────────────────────── */}
        <div className="flex flex-col gap-0.5 px-2 pt-3 pb-2">
          <button
            onClick={() => {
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
            <Kbd>⌘K</Kbd>
          </button>
        </div>

        {/* ── Search input ───────────────────────────────────── */}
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
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  className="rounded-md p-0.5 text-[var(--color-text-muted)]
                             hover:bg-[var(--color-sidebar-hover)] hover:text-[var(--color-text-secondary)]
                             transition-colors duration-100 disabled:opacity-30"
                  onClick={handleCreatePage}
                  disabled={isCreatingPage}
                >
                  <Plus size={14} />
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">
                <span>New page</span>
                <Kbd className="ml-2">⌘N</Kbd>
              </TooltipContent>
            </Tooltip>
          </div>

          {/* ── Page list ─────────────────────────────────── */}
          <nav className="flex-1 overflow-y-auto px-2 pb-4">
            <AnimatePresence initial={false}>
              {displayItems.map((page) => (
                <ContextMenu key={page.id}>
                  <ContextMenuTrigger asChild>
                    <motion.button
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

                      {/* More actions button — appears on hover */}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <motion.span
                            initial={{ opacity: 0 }}
                            animate={{
                              opacity: hoveredPageId === page.id ? 1 : 0,
                            }}
                            className="shrink-0 rounded p-0.5 text-[var(--color-text-muted)]
                                       hover:text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)]
                                       transition-colors duration-100 cursor-pointer"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <MoreHorizontal size={14} />
                          </motion.span>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" side="right" className="w-48">
                          <DropdownMenuItem onClick={() => handleDuplicatePage(page)}>
                            <Copy size={14} />
                            <span>Duplicate</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem>
                            <Pencil size={14} />
                            <span>Rename</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem>
                            <Star size={14} />
                            <span>Add to favorites</span>
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-red-400 focus:text-red-300 focus:bg-red-500/10"
                            onClick={(e) => handleDeletePage(e, page.id)}
                          >
                            <Trash2 size={14} />
                            <span>Delete</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </motion.button>
                  </ContextMenuTrigger>
                  <ContextMenuContent className="w-48">
                    <ContextMenuItem
                      onClick={() =>
                        activeWorkspaceId && openPage(activeWorkspaceId, page.id)
                      }
                    >
                      <FileText size={14} />
                      <span>Open</span>
                    </ContextMenuItem>
                    <ContextMenuItem onClick={() => handleDuplicatePage(page)}>
                      <Copy size={14} />
                      <span>Duplicate</span>
                      <ContextMenuShortcut>⌘D</ContextMenuShortcut>
                    </ContextMenuItem>
                    <ContextMenuItem>
                      <Pencil size={14} />
                      <span>Rename</span>
                    </ContextMenuItem>
                    <ContextMenuItem>
                      <Star size={14} />
                      <span>Add to favorites</span>
                    </ContextMenuItem>
                    <ContextMenuSeparator />
                    <ContextMenuItem
                      className="text-red-400 focus:text-red-300 focus:bg-red-500/10"
                      onClick={(e) => handleDeletePage(e, page.id)}
                    >
                      <Trash2 size={14} />
                      <span>Delete</span>
                      <ContextMenuShortcut>Del</ContextMenuShortcut>
                    </ContextMenuItem>
                  </ContextMenuContent>
                </ContextMenu>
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
          <Tooltip>
            <TooltipTrigger asChild>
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
            </TooltipTrigger>
            <TooltipContent side="right">
              <span>Create a new page</span>
              <Kbd className="ml-2">⌘N</Kbd>
            </TooltipContent>
          </Tooltip>
        </div>
      </aside>
    </TooltipProvider>
  );
}
