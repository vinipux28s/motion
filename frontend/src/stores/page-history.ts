import { create } from "zustand";

interface PageHistoryState {
  /** Stack of visited page IDs */
  history: string[];
  /** Current index in the history stack */
  currentIndex: number;

  /** Push a new page visit */
  push: (pageId: string) => void;

  /** Go back one step */
  goBack: () => string | null;

  /** Go forward one step */
  goForward: () => string | null;

  /** Can we go back? */
  canGoBack: () => boolean;

  /** Can we go forward? */
  canGoForward: () => boolean;
}

export const usePageHistory = create<PageHistoryState>((set, get) => ({
  history: [],
  currentIndex: -1,

  push: (pageId: string) => {
    const { history, currentIndex } = get();

    // Don't push if it's the same as current page
    if (history[currentIndex] === pageId) return;

    // Trim forward history when navigating to new page
    const trimmed = history.slice(0, currentIndex + 1);
    trimmed.push(pageId);

    // Keep max 50 entries
    if (trimmed.length > 50) trimmed.shift();

    set({
      history: trimmed,
      currentIndex: trimmed.length - 1,
    });
  },

  goBack: () => {
    const { history, currentIndex } = get();
    if (currentIndex <= 0) return null;
    const newIndex = currentIndex - 1;
    set({ currentIndex: newIndex });
    return history[newIndex];
  },

  goForward: () => {
    const { history, currentIndex } = get();
    if (currentIndex >= history.length - 1) return null;
    const newIndex = currentIndex + 1;
    set({ currentIndex: newIndex });
    return history[newIndex];
  },

  canGoBack: () => get().currentIndex > 0,

  canGoForward: () => {
    const { history, currentIndex } = get();
    return currentIndex < history.length - 1;
  },
}));
