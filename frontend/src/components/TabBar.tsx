import { useCallback, useRef } from "react";
import { X, FileText, PanelLeftOpen, PanelLeftClose } from "lucide-react";
import { useTabStore, type Tab } from "@/stores/tab-store";
import { useBlockStore } from "@/stores/block-store";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { useUIStore } from "@/stores/ui-store";
import { cn } from "@/lib/utils";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Kbd } from "@/components/ui/kbd";

export function TabBar() {
  const tabs = useTabStore((s) => s.tabs);
  const activeTabId = useTabStore((s) => s.activeTabId);
  const setActiveTab = useTabStore((s) => s.setActiveTab);
  const closeTab = useTabStore((s) => s.closeTab);
  const closeOtherTabs = useTabStore((s) => s.closeOtherTabs);
  const closeAllTabs = useTabStore((s) => s.closeAllTabs);
  const openPage = useBlockStore((s) => s.openPage);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);

  const sidebarCollapsed = useUIStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useUIStore((s) => s.toggleSidebar);
  const setSidebarHovered = useUIStore((s) => s.setSidebarHovered);

  const scrollRef = useRef<HTMLDivElement>(null);

  const handleTabClick = useCallback(
    (tab: Tab) => {
      setActiveTab(tab.id);
      if (activeWorkspaceId) {
        openPage(activeWorkspaceId, tab.pageId);
      }
    },
    [setActiveTab, openPage, activeWorkspaceId],
  );

  const handleCloseTab = useCallback(
    (e: React.MouseEvent, tab: Tab) => {
      e.stopPropagation();
      closeTab(tab.id);
      const state = useTabStore.getState();
      if (state.activeTabId) {
        const nextTab = state.tabs.find((t) => t.id === state.activeTabId);
        if (nextTab && activeWorkspaceId) {
          openPage(activeWorkspaceId, nextTab.pageId);
        }
      }
    },
    [closeTab, openPage, activeWorkspaceId],
  );

  const handleMiddleClick = useCallback(
    (e: React.MouseEvent, tab: Tab) => {
      if (e.button === 1) {
        e.preventDefault();
        handleCloseTab(e, tab);
      }
    },
    [handleCloseTab],
  );

  return (
    <div
      className="flex items-end h-10 bg-[var(--color-bg-secondary)] shrink-0 select-none"
      data-tauri-drag-region
    >
      {/* ── Sidebar toggle ─────────── */}
      <div className="flex items-center h-full px-1.5 shrink-0">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              onClick={toggleSidebar}
              onMouseEnter={() => {
                if (sidebarCollapsed) setSidebarHovered(true);
              }}
              className="rounded-md p-1.5
                         text-[var(--color-text-tertiary)]
                         hover:bg-[var(--color-surface)] hover:text-[var(--color-text-secondary)]
                         transition-colors duration-100"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen size={16} />
              ) : (
                <PanelLeftClose size={16} />
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            <span>{sidebarCollapsed ? "Show" : "Hide"} sidebar</span>
            <Kbd className="ml-2">⌘.</Kbd>
          </TooltipContent>
        </Tooltip>
      </div>

      {/* ── Tabs ─────────── */}
      <div
        ref={scrollRef}
        className="flex-1 flex items-end overflow-x-auto scrollbar-none gap-px"
      >
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          return (
            <ContextMenu key={tab.id}>
              <ContextMenuTrigger asChild>
                <button
                  onClick={() => handleTabClick(tab)}
                  onMouseDown={(e) => handleMiddleClick(e, tab)}
                  className={cn(
                    "group relative flex items-center gap-2 px-3.5 h-9 min-w-[140px] max-w-[220px]",
                    "text-[13px] rounded-t-lg transition-colors duration-75 cursor-pointer",
                    isActive
                      ? "bg-[var(--color-bg)] text-[var(--color-text)] shadow-[0_-1px_3px_rgba(0,0,0,0.06)]"
                      : "text-[var(--color-text-tertiary)] hover:bg-[var(--color-surface)]/60 hover:text-[var(--color-text-secondary)]",
                  )}
                >
                  {tab.emoji ? (
                    <span className="shrink-0 text-sm leading-none">{tab.emoji}</span>
                  ) : (
                    <FileText size={13} className="shrink-0 text-[var(--color-text-muted)]" />
                  )}
                  <span className="flex-1 truncate text-left font-medium">{tab.title}</span>
                  {tabs.length > 1 && (
                    <span
                      onClick={(e) => handleCloseTab(e, tab)}
                      className={cn(
                        "shrink-0 rounded-md p-0.5 transition-colors",
                        isActive || "opacity-0 group-hover:opacity-100",
                        "hover:bg-[var(--color-border)]",
                      )}
                    >
                      <X size={13} />
                    </span>
                  )}
                </button>
              </ContextMenuTrigger>
              <ContextMenuContent className="w-48">
                <ContextMenuItem onClick={() => closeTab(tab.id)}>
                  Close
                </ContextMenuItem>
                <ContextMenuItem onClick={() => closeOtherTabs(tab.id)}>
                  Close others
                </ContextMenuItem>
                <ContextMenuSeparator />
                <ContextMenuItem onClick={closeAllTabs}>
                  Close all
                </ContextMenuItem>
              </ContextMenuContent>
            </ContextMenu>
          );
        })}
      </div>
    </div>
  );
}
