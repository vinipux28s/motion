/**
 * Favorites Store — persists favorite page IDs in localStorage
 */
import { create } from "zustand";

interface FavoritesState {
  favorites: Set<string>;
  toggleFavorite: (pageId: string) => void;
  isFavorite: (pageId: string) => boolean;
}

const STORAGE_KEY = "motion-favorites";

function loadFavorites(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return new Set(JSON.parse(raw));
  } catch {
    // ignore
  }
  return new Set();
}

function persist(favorites: Set<string>) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...favorites]));
  } catch {
    // ignore
  }
}

export const useFavoritesStore = create<FavoritesState>((set, get) => ({
  favorites: loadFavorites(),
  toggleFavorite: (pageId) => {
    const next = new Set(get().favorites);
    if (next.has(pageId)) {
      next.delete(pageId);
    } else {
      next.add(pageId);
    }
    persist(next);
    set({ favorites: next });
  },
  isFavorite: (pageId) => get().favorites.has(pageId),
}));
