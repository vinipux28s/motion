import { useEffect, useState, useCallback, useSyncExternalStore } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Wifi, WifiOff, Loader2, Plus,
  Search,
  FileText,
  Settings,
  Trash2,
  Copy,
  Pencil,
  MoreHorizontal,
  Star,
  ChevronRight,
  FilePlus,
  HardDrive,
  RotateCcw,
  LayoutTemplate,
  ChevronsLeft,
  Pin,
  PinOff,
  Clock,
  PanelRight,
  Columns2,
} from "lucide-react";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { useBlockStore } from "@/stores/block-store";
import { useFavoritesStore } from "@/stores/favorites-store";
import { useTrashStore } from "@/stores/trash-store";
import { useRecentsStore } from "@/stores/recents-store";
import { usePeekStore } from "@/stores/peek-store";
import { TemplatePicker } from "@/components/TemplatePicker";
import type { PageTemplate } from "@/lib/page-templates";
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
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useUIStore } from "@/stores/ui-store";
import { toast } from "@/components/ui/toaster";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { getSyncStatus, onSyncStatusChange, type SyncStatus } from "@/lib/sync-engine";

// ── Sync status hook ───────────────────────────────────────────

function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(
    onSyncStatusChange,
    getSyncStatus,
    () => 'local' as SyncStatus,
  );
}

// ── Helpers ────────────────────────────────────────────────────

function getPageTitle(page: Block): string {
  try {
    const props: BlockProperties & { text?: string } = JSON.parse(
      page.properties,
    );
    return props.text || "Untitled";
  } catch {
    return "Untitled";
  }
}

function getPageEmoji(page: Block): string | null {
  try {
    const props = JSON.parse(page.properties);
    return props.emoji || null;
  } catch {
    return null;
  }
}

// ── PageTreeItem (recursive) ──────────────────────────────────

interface PageTreeItemProps {
  page: Block;
  depth: number;
  activePageId: string | null;
  activeWorkspaceId: string | null;
  hoveredPageId: string | null;
  setHoveredPageId: (id: string | null) => void;
  expandedIds: Record<string, boolean>;
  toggleExpanded: (id: string) => void;
  onOpen: (pageId: string) => void;
  onDelete: (e: React.MouseEvent | Event, pageId: string) => void;
  onDuplicate: (page: Block) => void;
  onCreateSubPage: (parentId: string) => void;
}

function PageTreeItem({
  page,
  depth,
  activePageId,
  activeWorkspaceId,
  hoveredPageId,
  setHoveredPageId,
  expandedIds,
  toggleExpanded,
  onOpen,
  onDelete,
  onDuplicate,
  onCreateSubPage,
}: PageTreeItemProps) {
  const { childPages, expandedLoaded, loadChildPages } = useBlockStore();
  const { favorites, toggleFavorite } = useFavoritesStore();
  const isFav = favorites.has(page.id);
  const isExpanded = expandedIds[page.id] ?? false;
  const children = childPages.get(page.id) ?? [];
  const hasLoadedChildren = expandedLoaded.has(page.id);

  // Load children when first expanded
  useEffect(() => {
    if (isExpanded && !hasLoadedChildren && activeWorkspaceId) {
      loadChildPages(activeWorkspaceId, page.id);
    }
  }, [isExpanded, hasLoadedChildren, activeWorkspaceId, page.id, loadChildPages]);

  const isActive = page.id === activePageId;
  const emoji = getPageEmoji(page);

  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <motion.div
            layout
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -8 }}
            transition={{ duration: 0.15 }}
            className={cn(
              "group/page flex w-full items-center rounded-lg py-1",
              "text-left text-sm transition-colors duration-75 cursor-pointer",
              isActive
                ? "bg-[var(--color-sidebar-active)] text-[var(--color-text)]"
                : "text-[var(--color-text-secondary)] hover:bg-[var(--color-sidebar-hover)]",
            )}
            style={{ paddingLeft: `${8 + depth * 16}px`, paddingRight: "8px" }}
            onClick={() => onOpen(page.id)}
            onMouseEnter={() => setHoveredPageId(page.id)}
            onMouseLeave={() => setHoveredPageId(null)}
          >
            {/* Expand/collapse chevron */}
            <button
              className={cn(
                "shrink-0 rounded p-0.5 transition-colors duration-75 mr-0.5",
                "text-[var(--color-text-muted)] hover:text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)]",
              )}
              onClick={(e) => {
                e.stopPropagation();
                toggleExpanded(page.id);
              }}
            >
              <ChevronRight
                size={12}
                className={cn(
                  "transition-transform duration-150",
                  isExpanded && "rotate-90",
                )}
              />
            </button>

            {emoji ? (
              <span className="shrink-0 text-sm mr-2 leading-none">{emoji}</span>
            ) : (
              <FileText
                size={14}
                className={cn(
                  "shrink-0 transition-colors mr-2",
                  isActive
                    ? "text-[var(--color-accent)]"
                    : "text-[var(--color-text-muted)]",
                )}
              />
            )}
            <span className="flex-1 truncate">{getPageTitle(page)}</span>

            {/* Hover actions: add sub-page + more */}
            <span
              className={cn(
                "shrink-0 flex items-center gap-0.5 transition-opacity duration-100",
                hoveredPageId === page.id ? "opacity-100" : "opacity-0",
              )}
            >
              <button
                className="rounded p-0.5 text-[var(--color-text-muted)]
                           hover:text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)]
                           transition-colors duration-100"
                onClick={(e) => {
                  e.stopPropagation();
                  onCreateSubPage(page.id);
                }}
                title="Add sub-page"
              >
                <Plus size={13} />
              </button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    className="rounded p-0.5 text-[var(--color-text-muted)]
                               hover:text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)]
                               transition-colors duration-100"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <MoreHorizontal size={13} />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" side="right" className="w-48">
                  <DropdownMenuItem onClick={() => onCreateSubPage(page.id)}>
                    <FilePlus size={14} />
                    <span>Add sub-page</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onDuplicate(page)}>
                    <Copy size={14} />
                    <span>Duplicate</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem>
                    <Pencil size={14} />
                    <span>Rename</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => toggleFavorite(page.id)}>
                    <Star size={14} className={isFav ? 'fill-yellow-400 text-yellow-400' : ''} />
                    <span>{isFav ? 'Remove from favorites' : 'Add to favorites'}</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-red-400 focus:text-red-300 focus:bg-red-500/10"
                    onClick={(e) => onDelete(e, page.id)}
                  >
                    <Trash2 size={14} />
                    <span>Delete</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </span>
          </motion.div>
        </ContextMenuTrigger>
        <ContextMenuContent className="w-48">
          <ContextMenuItem onClick={() => onOpen(page.id)}>
            <FileText size={14} />
            <span>Open</span>
          </ContextMenuItem>
          <ContextMenuItem onClick={() => usePeekStore.getState().openPeek(page.id, "side")}>
            <PanelRight size={14} />
            <span>Open in side peek</span>
          </ContextMenuItem>
          <ContextMenuItem onClick={() => usePeekStore.getState().openPeek(page.id, "center")}>
            <Columns2 size={14} />
            <span>Open in center peek</span>
          </ContextMenuItem>
          <ContextMenuItem onClick={() => onCreateSubPage(page.id)}>
            <FilePlus size={14} />
            <span>Add sub-page</span>
          </ContextMenuItem>
          <ContextMenuItem onClick={() => onDuplicate(page)}>
            <Copy size={14} />
            <span>Duplicate</span>
            <ContextMenuShortcut>⌘D</ContextMenuShortcut>
          </ContextMenuItem>
          <ContextMenuItem>
            <Pencil size={14} />
            <span>Rename</span>
          </ContextMenuItem>
          <ContextMenuItem onClick={() => toggleFavorite(page.id)}>
            <Star size={14} className={isFav ? 'fill-yellow-400 text-yellow-400' : ''} />
            <span>{isFav ? 'Remove from favorites' : 'Add to favorites'}</span>
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem
            className="text-red-400 focus:text-red-300 focus:bg-red-500/10"
            onClick={(e) => onDelete(e, page.id)}
          >
            <Trash2 size={14} />
            <span>Delete</span>
            <ContextMenuShortcut>Del</ContextMenuShortcut>
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>

      {/* Render children recursively */}
      <AnimatePresence initial={false}>
        {isExpanded &&
          children.map((child) => (
            <PageTreeItem
              key={child.id}
              page={child}
              depth={depth + 1}
              activePageId={activePageId}
              activeWorkspaceId={activeWorkspaceId}
              hoveredPageId={hoveredPageId}
              setHoveredPageId={setHoveredPageId}
              expandedIds={expandedIds}
              toggleExpanded={toggleExpanded}
              onOpen={onOpen}
              onDelete={onDelete}
              onDuplicate={onDuplicate}
              onCreateSubPage={onCreateSubPage}
            />
          ))}
        {isExpanded && hasLoadedChildren && children.length === 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="text-[11px] text-[var(--color-text-muted)] py-1 italic"
            style={{ paddingLeft: `${24 + depth * 16}px` }}
          >
            No pages inside
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

// ── Sync Status Indicator ──────────────────────────────────────

const SYNC_STATUS_CONFIG: Record<SyncStatus, { label: string; color: string; icon: 'wifi' | 'wifi-off' | 'loader' | 'save' }> = {
  local: { label: 'Saved locally', color: 'text-emerald-400', icon: 'save' },
  online: { label: 'Synced', color: 'text-emerald-400', icon: 'wifi' },
  connecting: { label: 'Connecting...', color: 'text-amber-400', icon: 'loader' },
  offline: { label: 'Offline — changes saved locally', color: 'text-amber-400', icon: 'wifi-off' },
  error: { label: 'Sync error', color: 'text-red-400', icon: 'wifi-off' },
};

function SyncIndicator() {
  const status = useSyncStatus();
  const cfg = SYNC_STATUS_CONFIG[status];

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className={cn("flex items-center gap-2 px-2 py-1 text-xs rounded-md", cfg.color)}>
          {cfg.icon === 'save' && <HardDrive size={12} />}
          {cfg.icon === 'wifi' && <Wifi size={12} />}
          {cfg.icon === 'wifi-off' && <WifiOff size={12} />}
          {cfg.icon === 'loader' && <Loader2 size={12} className="animate-spin" />}
          <span className="truncate">{cfg.label}</span>
        </div>
      </TooltipTrigger>
      <TooltipContent side="right">
        {status === 'local' && 'Changes are saved locally to your device'}
        {status === 'online' && 'All changes synced to server'}
        {status === 'connecting' && 'Establishing connection to server...'}
        {status === 'offline' && 'Working offline — changes will sync when back online'}
        {status === 'error' && 'Failed to connect — retrying automatically'}
      </TooltipContent>
    </Tooltip>
  );
}

// ── TrashList ─────────────────────────────────────────────────

function TrashList({
  onRestore,
  onClose,
}: {
  onRestore: (item: import("@/stores/trash-store").TrashedPage) => void;
  onClose: () => void;
}) {
  const { items, permanentDelete, emptyTrash } = useTrashStore();

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-8 text-center">
        <Trash2 size={32} className="text-[var(--color-text-muted)]" />
        <p className="text-sm text-[var(--color-text-muted)]">Trash is empty</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="max-h-64 overflow-y-auto space-y-1">
        {items.map((item) => {
          const title = item.parentTitle || "Untitled";
          const date = new Date(item.deletedAt);
          const ago = formatTimeAgo(date);
          return (
            <div
              key={item.block.id}
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm
                         hover:bg-[var(--color-sidebar-hover)] group/trash"
            >
              <FileText size={14} className="shrink-0 text-[var(--color-text-muted)]" />
              <div className="flex-1 min-w-0">
                <div className="truncate text-[var(--color-text)]">{title}</div>
                <div className="text-[11px] text-[var(--color-text-muted)]">{ago}</div>
              </div>
              <button
                onClick={() => onRestore(item)}
                className="shrink-0 rounded-md p-1 text-[var(--color-text-muted)]
                           hover:bg-[var(--color-accent)]/20 hover:text-[var(--color-accent)]
                           opacity-0 group-hover/trash:opacity-100 transition-opacity"
                title="Restore"
              >
                <RotateCcw size={13} />
              </button>
              <button
                onClick={() => permanentDelete(item.block.id)}
                className="shrink-0 rounded-md p-1 text-[var(--color-text-muted)]
                           hover:bg-red-500/20 hover:text-red-400
                           opacity-0 group-hover/trash:opacity-100 transition-opacity"
                title="Delete permanently"
              >
                <Trash2 size={13} />
              </button>
            </div>
          );
        })}
      </div>
      <div className="flex justify-end border-t border-[var(--color-border)] pt-2">
        <button
          onClick={() => { emptyTrash(); onClose(); }}
          className="text-xs text-red-400 hover:text-red-300 transition-colors cursor-pointer"
        >
          Empty trash
        </button>
      </div>
    </div>
  );
}

function formatTimeAgo(date: Date): string {
  const now = Date.now();
  const diff = now - date.getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return date.toLocaleDateString();
}

// ── Sidebar ───────────────────────────────────────────────────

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
    blocks,
    searchResults,
    search,
    clearSearch,
  } = useBlockStore();

  const [searchQuery, setSearchQuery] = useState("");
  const [isCreatingPage, setIsCreatingPage] = useState(false);
  const [hoveredPageId, setHoveredPageId] = useState<string | null>(null);
  const [trashOpen, setTrashOpen] = useState(false);
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false);
  const [expandedIds, setExpandedIds] = useLocalStorage<Record<string, boolean>>(
    "sidebar-expanded-pages",
    {},
  );
  const openSettings = useUIStore((s) => s.openSettings);
  const toggleSidebar = useUIStore((s) => s.toggleSidebar);
  const sidebarLocked = useUIStore((s) => s.sidebarLocked);
  const toggleSidebarLock = useUIStore((s) => s.toggleSidebarLock);

  const toggleExpanded = useCallback(
    (id: string) => {
      setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
    },
    [setExpandedIds],
  );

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
      loadPages(activeWorkspaceId).then(() => {
        // Restore last visited page on mount
        const { activePageId, openPage } = useBlockStore.getState();
        if (activePageId) return; // Already has a page open
        try {
          const saved = localStorage.getItem('motion-last-page');
          if (saved) {
            const { workspaceId, pageId } = JSON.parse(saved);
            if (workspaceId === activeWorkspaceId && pageId) {
              openPage(workspaceId, pageId);
            }
          }
        } catch { /* ignore parse errors */ }
      });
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
    [activeWorkspaceId, search, clearSearch],
  );

  const handleCreatePage = useCallback(
    async (parentId?: string | null, templateContent?: string, templateName?: string, templateEmoji?: string) => {
      if (!activeWorkspaceId || isCreatingPage) return;
      setIsCreatingPage(true);
      try {
        const props: Record<string, unknown> = {
          text: templateName || "Untitled",
        };
        if (templateContent) props.content = templateContent;
        if (templateEmoji) props.emoji = templateEmoji;

        const page = await createBlock({
          parentId: parentId ?? null,
          type: "page",
          properties: props,
          workspaceId: activeWorkspaceId,
        });
        openPage(activeWorkspaceId, page.id);
        // Auto-expand parent so child is visible
        if (parentId) {
          setExpandedIds((prev) => ({ ...prev, [parentId]: true }));
        }
        toast({
          message: parentId ? "Sub-page created" : "New page created",
          duration: 2000,
        });
      } catch (err) {
        console.error("Failed to create page:", err);
        toast({ message: "Failed to create page" });
      } finally {
        setIsCreatingPage(false);
      }
    },
    [activeWorkspaceId, isCreatingPage, createBlock, openPage, setExpandedIds],
  );

  const handleDeletePage = useCallback(
    async (e: React.MouseEvent | Event, pageId: string) => {
      if ("stopPropagation" in e) e.stopPropagation();
      const page = blocks.get(pageId);
      const title = page ? getPageTitle(page) : "Untitled";
      // Save to trash before deleting
      if (page) {
        useTrashStore.getState().moveToTrash(page, title);
      }
      await deleteBlock(pageId);
      toast({ message: `"${title}" moved to trash` });
    },
    [deleteBlock, blocks],
  );

  const handleDuplicatePage = useCallback(
    async (page: Block) => {
      if (!activeWorkspaceId) return;
      try {
        const props: BlockProperties & { text?: string } = JSON.parse(
          page.properties,
        );
        const newPage = await createBlock({
          parentId: page.parent_id,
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
    [activeWorkspaceId, createBlock, openPage],
  );

  const handleOpen = useCallback(
    (pageId: string) => {
      if (activeWorkspaceId) openPage(activeWorkspaceId, pageId);
    },
    [activeWorkspaceId, openPage],
  );

  const displayItems = searchQuery.trim() ? searchResults : pages;
  const { favorites } = useFavoritesStore();
  const favoritePages = displayItems.filter((p) => favorites.has(p.id));
  const { recentPageIds } = useRecentsStore();
  // Resolve recent page IDs to Block objects (only non-favorite existing pages)
  const recentPages = recentPageIds
    .filter((id) => !favorites.has(id))
    .map((id) => blocks.get(id))
    .filter((b): b is Block => !!b && b.type === "page")
    .slice(0, 5);

  return (
    <TooltipProvider delayDuration={400}>
      <aside
        className="group/sidebar flex h-full w-full shrink-0 flex-col overflow-hidden
                   border-r border-[var(--color-sidebar-border)] bg-[var(--color-sidebar)]"
      >
        {/* ── Workspace header ──────────────────────────────── */}
        <div className="group/header flex items-center gap-2 px-3 py-3 border-b border-[var(--color-sidebar-border)]">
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

          <div className="flex items-center gap-0.5">
            {/* Lock / Unlock sidebar */}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={toggleSidebarLock}
                  className="rounded-md p-1 text-[var(--color-text-tertiary)]
                             hover:bg-[var(--color-sidebar-hover)] hover:text-[var(--color-text-secondary)]
                             transition-colors duration-100"
                >
                  {sidebarLocked ? <Pin size={14} /> : <PinOff size={14} />}
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {sidebarLocked ? "Unlock sidebar (float on hover)" : "Lock sidebar open"}
              </TooltipContent>
            </Tooltip>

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
                <DropdownMenuItem onClick={() => setTrashOpen(true)}>
                  <Trash2 size={14} />
                  <span>Trash</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Close sidebar */}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={toggleSidebar}
                  className="rounded-md p-1 text-[var(--color-text-tertiary)]
                             hover:bg-[var(--color-sidebar-hover)] hover:text-[var(--color-text-secondary)]
                             transition-colors duration-100"
                >
                  <ChevronsLeft size={15} />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Close sidebar <Kbd>⌘.</Kbd></TooltipContent>
            </Tooltip>
          </div>
        </div>

        {/* ── Quick actions ─────────────────────────────────── */}
        <div className="flex flex-col gap-0.5 px-2 pt-3 pb-2">
          <button
            onClick={() => {
              window.dispatchEvent(
                new KeyboardEvent("keydown", { key: "k", ctrlKey: true }),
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
          <button
            onClick={() => setTemplatePickerOpen(true)}
            className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm
                       text-[var(--color-text-tertiary)]
                       hover:bg-[var(--color-sidebar-hover)] hover:text-[var(--color-text-secondary)]
                       transition-colors duration-100 cursor-pointer"
          >
            <LayoutTemplate size={15} />
            <span className="flex-1 text-left">Templates</span>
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

        {/* ── Section: Favorites ─────────────────────────────── */}
        {favoritePages.length > 0 && (
          <div className="flex flex-col px-2 pb-1">
            <div className="flex items-center px-1 py-1.5">
              <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-muted)]">
                Favorites
              </span>
            </div>
            <AnimatePresence initial={false}>
              {favoritePages.map((page) => (
                <PageTreeItem
                  key={`fav-${page.id}`}
                  page={page}
                  depth={0}
                  activePageId={activePageId}
                  activeWorkspaceId={activeWorkspaceId}
                  hoveredPageId={hoveredPageId}
                  setHoveredPageId={setHoveredPageId}
                  expandedIds={expandedIds}
                  toggleExpanded={toggleExpanded}
                  onOpen={handleOpen}
                  onDelete={handleDeletePage}
                  onDuplicate={handleDuplicatePage}
                  onCreateSubPage={(parentId) => handleCreatePage(parentId)}
                />
              ))}
            </AnimatePresence>
          </div>
        )}

        {/* ── Section: Recents ──────────────────────────────── */}
        {recentPages.length > 0 && !searchQuery.trim() && (
          <div className="flex flex-col px-2 pb-1">
            <div className="flex items-center px-1 py-1.5">
              <Clock size={11} className="mr-1.5 text-[var(--color-text-muted)]" />
              <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-muted)]">
                Recent
              </span>
            </div>
            {recentPages.map((page) => {
              const rEmoji = getPageEmoji(page);
              const rTitle = getPageTitle(page);
              const rActive = page.id === activePageId;
              return (
                <button
                  key={`recent-${page.id}`}
                  onClick={() => handleOpen(page.id)}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-2 py-1 text-sm text-left transition-colors duration-75 cursor-pointer",
                    rActive
                      ? "bg-[var(--color-sidebar-active)] text-[var(--color-text)]"
                      : "text-[var(--color-text-secondary)] hover:bg-[var(--color-sidebar-hover)]",
                  )}
                >
                  {rEmoji ? (
                    <span className="shrink-0 text-sm leading-none">{rEmoji}</span>
                  ) : (
                    <FileText size={14} className="shrink-0 text-[var(--color-text-muted)]" />
                  )}
                  <span className="flex-1 truncate">{rTitle}</span>
                </button>
              );
            })}
          </div>
        )}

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
                  onClick={() => handleCreatePage()}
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

          {/* ── Page tree ─────────────────────────────────── */}
          <nav className="flex-1 overflow-y-auto px-2 pb-4">
            <AnimatePresence initial={false}>
              {displayItems.map((page) => (
                <PageTreeItem
                  key={page.id}
                  page={page}
                  depth={0}
                  activePageId={activePageId}
                  activeWorkspaceId={activeWorkspaceId}
                  hoveredPageId={hoveredPageId}
                  setHoveredPageId={setHoveredPageId}
                  expandedIds={expandedIds}
                  toggleExpanded={toggleExpanded}
                  onOpen={handleOpen}
                  onDelete={handleDeletePage}
                  onDuplicate={handleDuplicatePage}
                  onCreateSubPage={(parentId) => handleCreatePage(parentId)}
                />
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
        <div className="border-t border-[var(--color-sidebar-border)] px-2 py-2 space-y-1">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={() => handleCreatePage()}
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

          {/* Sync status indicator */}
          <SyncIndicator />
        </div>
      </aside>

      {/* ── Trash Dialog ─────────────────────────────────── */}
      <Dialog open={trashOpen} onOpenChange={setTrashOpen}>
        <DialogContent className="max-w-md bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text)]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trash2 size={16} />
              Trash
            </DialogTitle>
          </DialogHeader>
          <TrashList
            onRestore={async (item) => {
              if (!activeWorkspaceId) return;
              try {
                const props = JSON.parse(item.block.properties);
                const restored = await createBlock({
                  parentId: item.block.parent_id,
                  type: item.block.type,
                  properties: props,
                  workspaceId: activeWorkspaceId,
                });
                openPage(activeWorkspaceId, restored.id);
                toast({ message: `"${item.parentTitle || 'Page'}" restored`, duration: 2000 });
              } catch (err) {
                console.error("Failed to restore page:", err);
                toast({ message: "Failed to restore page" });
              }
            }}
            onClose={() => setTrashOpen(false)}
          />
        </DialogContent>
      </Dialog>

      {/* ── Template Picker ──────────────────────────── */}
      <TemplatePicker
        open={templatePickerOpen}
        onOpenChange={setTemplatePickerOpen}
        onSelect={(tpl: PageTemplate) => {
          handleCreatePage(null, tpl.content, tpl.name, tpl.emoji);
        }}
      />
    </TooltipProvider>
  );
}
