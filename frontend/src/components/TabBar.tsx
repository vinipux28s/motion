import { useCallback, useRef } from "react";
import { X, FileText } from "lucide-react";
import { useTabStore, type Tab } from "@/stores/tab-store";
import { useBlockStore } from "@/stores/block-store";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { cn } from "@/lib/utils";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";

export function TabBar() {
  const tabs = useTabStore((s) => s.tabs);
  const activeTabId = useTabStore((s) => s.activeTabId);
  const setActiveTab = useTabStore((s) => s.setActiveTab);
  const closeTab = useTabStore((s) => s.closeTab);
  const closeOtherTabs = useTabStore((s) => s.closeOtherTabs);
  const closeAllTabs = useTabStore((s) => s.closeAllTabs);
  const openPage = useBlockStore((s) => s.openPage);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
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
      // If there's a next active tab, navigate to its page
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

  if (tabs.length <= 1) return null;

  return (
    <div className="flex items-center h-9 bg-[var(--color-bg-secondary)] border-b border-[var(--color-border)] shrink-0 select-none">
      <div
        ref={scrollRef}
        className="flex-1 flex items-stretch overflow-x-auto scrollbar-none"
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
                    "group flex items-center gap-1.5 px-3 min-w-[120px] max-w-[200px] h-full",
                    "text-xs border-r border-[var(--color-border)] transition-colors duration-75 cursor-pointer",
                    isActive
                      ? "bg-[var(--color-bg)] text-[var(--color-text)] border-b-2 border-b-[var(--color-accent)]"
                      : "text-[var(--color-text-tertiary)] hover:bg-[var(--color-surface)] hover:text-[var(--color-text-secondary)]",
                  )}
                >
                  {tab.emoji ? (
                    <span className="shrink-0 text-xs leading-none">{tab.emoji}</span>
                  ) : (
                    <FileText size={12} className="shrink-0 text-[var(--color-text-muted)]" />
                  )}
                  <span className="flex-1 truncate text-left">{tab.title}</span>
                  <span
                    onClick={(e) => handleCloseTab(e, tab)}
                    className={cn(
                      "shrink-0 rounded p-0.5 transition-colors",
                      isActive || "opacity-0 group-hover:opacity-100",
                      "hover:bg-[var(--color-surface)]",
                    )}
                  >
                    <X size={12} />
                  </span>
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
