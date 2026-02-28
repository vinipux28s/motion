import { useEffect, useCallback, useRef } from "react";
import { useBlockStore } from "@/stores/block-store";
import { useWorkspaceStore } from "@/stores/workspace-store";

interface ShortcutAction {
  key: string;
  ctrl?: boolean;
  shift?: boolean;
  alt?: boolean;
  action: () => void;
  /** If true, fires even when an input/textarea/contenteditable is focused */
  global?: boolean;
}

/**
 * Registers global keyboard shortcuts for the application.
 * Call this once at the root layout level.
 */
export function useKeyboardShortcuts() {
  useWorkspaceStore((s) => s.activeWorkspaceId); // subscribe to rerender
  const { createBlock, openPage, pages, activePageId } = useBlockStore();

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
    const shortcuts: ShortcutAction[] = [
      // ⌘N — New page
      {
        key: "n",
        ctrl: true,
        action: handleCreatePage,
        global: true,
      },
      // ⌘↑ / ⌘↓ — Navigate pages
      {
        key: "ArrowUp",
        ctrl: true,
        action: () => handleNavigatePages(-1),
        global: true,
      },
      {
        key: "ArrowDown",
        ctrl: true,
        action: () => handleNavigatePages(1),
        global: true,
      },
      // ⌘\ — Focus editor (blur sidebar)
      {
        key: "\\",
        ctrl: true,
        action: () => {
          const editor = document.querySelector<HTMLElement>(".ProseMirror");
          editor?.focus();
        },
        global: true,
      },
    ];

    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInputFocused =
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable;

      for (const shortcut of shortcuts) {
        const ctrlMatch = shortcut.ctrl
          ? e.ctrlKey || e.metaKey
          : !e.ctrlKey && !e.metaKey;
        const shiftMatch = shortcut.shift ? e.shiftKey : !e.shiftKey;
        const altMatch = shortcut.alt ? e.altKey : !e.altKey;
        const keyMatch = e.key.toLowerCase() === shortcut.key.toLowerCase();

        if (ctrlMatch && shiftMatch && altMatch && keyMatch) {
          if (!shortcut.global && isInputFocused) continue;
          e.preventDefault();
          e.stopPropagation();
          shortcut.action();
          return;
        }
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [handleCreatePage, handleNavigatePages]);
}
