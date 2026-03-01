/**
 * Peek Store — manages side-peek and center-peek page views.
 *
 * Supports opening a page in:
 * - "side"   : right-side panel (Notion-style side peek)
 * - "center" : centered modal overlay (center peek)
 */
import { create } from "zustand";

export type PeekMode = "side" | "center";

interface PeekView {
  pageId: string;
  mode: PeekMode;
}

interface PeekState {
  peek: PeekView | null;
  /** Open a page in peek mode */
  openPeek: (pageId: string, mode: PeekMode) => void;
  /** Close peek */
  closePeek: () => void;
}

export const usePeekStore = create<PeekState>((set) => ({
  peek: null,
  openPeek: (pageId, mode) => set({ peek: { pageId, mode } }),
  closePeek: () => set({ peek: null }),
}));
