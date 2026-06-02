import { create } from "zustand";
import type { Block } from "../types";

export interface TrashedPage {
  block: Block;
  deletedAt: string;
  parentTitle?: string;
}

function loadTrash(): TrashedPage[] {
  try {
    const raw = localStorage.getItem("motion-trash");
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function persist(items: TrashedPage[]) {
  // Keep max 50 items to avoid bloating localStorage
  const trimmed = items.slice(0, 50);
  localStorage.setItem("motion-trash", JSON.stringify(trimmed));
}

interface TrashState {
  items: TrashedPage[];

  /** Move a page to trash (call before actual deletion) */
  moveToTrash: (block: Block, parentTitle?: string) => void;

  /** Restore a page from trash (returns the block data) */
  restoreFromTrash: (blockId: string) => TrashedPage | undefined;

  /** Permanently remove from trash */
  permanentDelete: (blockId: string) => void;

  /** Clear all trash */
  emptyTrash: () => void;
}

export const useTrashStore = create<TrashState>((set, get) => ({
  items: loadTrash(),

  moveToTrash: (block, parentTitle) => {
    const item: TrashedPage = {
      block,
      deletedAt: new Date().toISOString(),
      parentTitle,
    };
    const items = [item, ...get().items];
    persist(items);
    set({ items });
  },

  restoreFromTrash: (blockId) => {
    const found = get().items.find((i) => i.block.id === blockId);
    if (found) {
      const items = get().items.filter((i) => i.block.id !== blockId);
      persist(items);
      set({ items });
    }
    return found;
  },

  permanentDelete: (blockId) => {
    const items = get().items.filter((i) => i.block.id !== blockId);
    persist(items);
    set({ items });
  },

  emptyTrash: () => {
    persist([]);
    set({ items: [] });
  },
}));
