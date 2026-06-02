import { create } from "zustand";

export interface Tab {
  id: string;
  pageId: string;
  title: string;
  emoji?: string | null;
}

interface TabState {
  tabs: Tab[];
  activeTabId: string | null;
  openTab: (pageId: string, title?: string, emoji?: string | null) => string;
  closeTab: (tabId: string) => void;
  setActiveTab: (tabId: string) => void;
  updateTabMeta: (pageId: string, title: string, emoji?: string | null) => void;
  closeOtherTabs: (tabId: string) => void;
  closeAllTabs: () => void;
}

function generateId(): string {
  return crypto.randomUUID();
}

export const useTabStore = create<TabState>((set, get) => ({
  tabs: [],
  activeTabId: null,

  openTab: (pageId, title = "Untitled", emoji = null) => {
    const { tabs } = get();
    // If a tab with this pageId already exists, activate it
    const existing = tabs.find((t) => t.pageId === pageId);
    if (existing) {
      set({ activeTabId: existing.id });
      return existing.id;
    }
    // Create a new tab
    const id = generateId();
    const newTab: Tab = { id, pageId, title, emoji };
    set({
      tabs: [...tabs, newTab],
      activeTabId: id,
    });
    return id;
  },

  closeTab: (tabId) => {
    const { tabs, activeTabId } = get();
    const idx = tabs.findIndex((t) => t.id === tabId);
    if (idx === -1) return;

    const newTabs = tabs.filter((t) => t.id !== tabId);
    let newActiveTabId = activeTabId;

    // If closing the active tab, activate an adjacent one
    if (activeTabId === tabId) {
      if (newTabs.length > 0) {
        const newIdx = Math.min(idx, newTabs.length - 1);
        newActiveTabId = newTabs[newIdx].id;
      } else {
        newActiveTabId = null;
      }
    }

    set({ tabs: newTabs, activeTabId: newActiveTabId });
  },

  setActiveTab: (tabId) => {
    set({ activeTabId: tabId });
  },

  updateTabMeta: (pageId, title, emoji) => {
    set((s) => ({
      tabs: s.tabs.map((t) =>
        t.pageId === pageId ? { ...t, title, emoji: emoji ?? t.emoji } : t
      ),
    }));
  },

  closeOtherTabs: (tabId) => {
    set((s) => ({
      tabs: s.tabs.filter((t) => t.id === tabId),
      activeTabId: tabId,
    }));
  },

  closeAllTabs: () => {
    set({ tabs: [], activeTabId: null });
  },
}));
