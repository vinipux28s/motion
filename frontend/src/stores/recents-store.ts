import { create } from "zustand";

interface RecentsState {
  /** Most-recent first. Max 20 entries. */
  recentPageIds: string[];
  /** Record a page visit */
  addRecent: (pageId: string) => void;
  /** Remove a page from recents (e.g. when deleted) */
  removeRecent: (pageId: string) => void;
  /** Clear all recents */
  clearRecents: () => void;
}

const MAX_RECENTS = 20;
const STORAGE_KEY = "motion-recents";

function loadRecents(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as string[];
  } catch { /* ignore */ }
  return [];
}

function saveRecents(ids: string[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
}

export const useRecentsStore = create<RecentsState>((set) => ({
  recentPageIds: loadRecents(),

  addRecent: (pageId) =>
    set((s) => {
      const filtered = s.recentPageIds.filter((id) => id !== pageId);
      const next = [pageId, ...filtered].slice(0, MAX_RECENTS);
      saveRecents(next);
      return { recentPageIds: next };
    }),

  removeRecent: (pageId) =>
    set((s) => {
      const next = s.recentPageIds.filter((id) => id !== pageId);
      saveRecents(next);
      return { recentPageIds: next };
    }),

  clearRecents: () => {
    saveRecents([]);
    return { recentPageIds: [] };
  },
}));
