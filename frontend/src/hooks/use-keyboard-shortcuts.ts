import { useEffect, useCallback, useRef } from "react";
import { useBlockStore } from "@/stores/block-store";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { useUIStore } from "@/stores/ui-store";
import { useShortcutStore, matchesBinding } from "@/stores/shortcut-store";

/**
 * Registers global keyboard shortcuts for the application.
 * Call this once at the root layout level.
 */
export function useKeyboardShortcuts() {
  useWorkspaceStore((s) => s.activeWorkspaceId); // subscribe to rerender
  const { createBlock, openPage, pages, activePageId } = useBlockStore();
  const shortcuts = useShortcutStore((s) => s.shortcuts);

  const pagesRef = useRef(pages);
  pagesRef.current = pages;
  const activePageIdRef = useRef(activePageId);
  activePageIdRef.current = activePageId;

  const handleCreatePage = useCallback(async () => {
    const wsId = useWorkspaceStore.getState().activeWorkspaceId;
    if (!wsId) return;
    try {
      const page = await createBlock({
        type: "page",
        properties: { text: "Untitled" },
        workspaceId: wsId,
      });
      openPage(wsId, page.id);
    } catch (err) {
      console.error("Shortcut: failed to create page", err);
    }
  }, [createBlock, openPage]);

  const handleNavigatePages = useCallback(
    (direction: 1 | -1) => {
      const currentPages = pagesRef.current;
      if (currentPages.length === 0) return;

      const wsId = useWorkspaceStore.getState().activeWorkspaceId;
      if (!wsId) return;

      const currentIdx = currentPages.findIndex(
        (p) => p.id === activePageIdRef.current
      );
      let nextIdx: number;

      if (currentIdx === -1) {
        nextIdx = direction === 1 ? 0 : currentPages.length - 1;
      } else {
        nextIdx =
          (currentIdx + direction + currentPages.length) % currentPages.length;
      }

      openPage(wsId, currentPages[nextIdx].id);
    },
    [openPage]
  );

  useEffect(() => {
    const actionMap: Record<string, { action: () => void; global: boolean }> = {
      commandPalette: { action: () => { const ui = useUIStore.getState(); ui.setCommandPaletteOpen(!ui.commandPaletteOpen); }, global: true },
      newPage: { action: handleCreatePage, global: true },
      prevPage: { action: () => handleNavigatePages(-1), global: true },
      nextPage: { action: () => handleNavigatePages(1), global: true },
      toggleSidebar: { action: () => useUIStore.getState().toggleSidebar(), global: true },
      focusEditor: {
        action: () => {
          const editor = document.querySelector<HTMLElement>(".ProseMirror");
          editor?.focus();
        },
        global: true,
      },
    };

    const handler = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.getModifierState('AltGraph')) return;
      const target = e.target as HTMLElement;
      const isInputFocused =
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable;
      // A saved global shortcut must never consume ordinary typing.
      if (isInputFocused && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) return;

      for (const shortcut of shortcuts) {
        if (matchesBinding(e, shortcut.binding)) {
          const mapped = actionMap[shortcut.id];
          if (!mapped) continue; // Editor-handled shortcuts (bold, etc.)
          if (!shortcut.global && isInputFocused) continue;

          e.preventDefault();
          e.stopPropagation();
          mapped.action();
          return;
        }
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [handleCreatePage, handleNavigatePages, shortcuts]);
}
