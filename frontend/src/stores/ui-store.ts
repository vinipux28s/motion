import { create } from "zustand";

type Theme = "dark" | "light" | "system";
type SaveMode = "auto" | "interval" | "manual";
type IntervalUnit = "minutes" | "hours" | "days";

interface UIState {
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;
  sidebarOverlayOpen: boolean;
  setSidebarOverlayOpen: (open: boolean) => void;
  sidebarBeforeFocus: boolean;
  editorFontSize: number;
  setEditorFontSize: (size: number) => void;
  settingsOpen: boolean;
  sidebarCollapsed: boolean;
  sidebarLocked: boolean;
  sidebarHovered: boolean;
  focusMode: boolean;
  theme: Theme;
  remoteSyncEnabled: boolean;
  remoteSyncUrl: string;
  saveMode: SaveMode;
  saveInterval: number;
  saveIntervalUnit: IntervalUnit;
  openSettings: () => void;
  closeSettings: () => void;
  toggleSettings: () => void;
  toggleSidebar: () => void;
  toggleSidebarLock: () => void;
  setSidebarHovered: (hovered: boolean) => void;
  toggleFocusMode: () => void;
  setTheme: (theme: Theme) => void;
  setRemoteSyncEnabled: (enabled: boolean) => void;
  setRemoteSyncUrl: (url: string) => void;
  setSaveMode: (mode: SaveMode) => void;
  setSaveInterval: (n: number) => void;
  setSaveIntervalUnit: (unit: IntervalUnit) => void;
}

function getSystemTheme(): "dark" | "light" {
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function applyTheme(theme: Theme) {
  const resolved = theme === "system" ? getSystemTheme() : theme;
  document.documentElement.setAttribute("data-theme", resolved);
  localStorage.setItem("motion-theme", theme);
}

// Initialize theme from localStorage on load
const savedTheme = (localStorage.getItem("motion-theme") as Theme) || "dark";
applyTheme(savedTheme);
document.documentElement.style.setProperty("--editor-font-size", `${Number(localStorage.getItem("motion-editor-font-size")) || 16}px`);

const savedSyncEnabled = localStorage.getItem("motion-remote-sync") === "true";
const DEFAULT_SYNC_WS_URL = "ws://localhost:1234";
const savedSyncUrl = normalizeSyncUrl(
  localStorage.getItem("motion-remote-sync-url")
  || import.meta.env.VITE_SYNC_WS_URL
  || DEFAULT_SYNC_WS_URL,
);
localStorage.setItem("motion-remote-sync-url", savedSyncUrl);
const savedSaveMode = (localStorage.getItem("motion-save-mode") as SaveMode) || "auto";
const savedSaveInterval = Number(localStorage.getItem("motion-save-interval")) || 5;
const savedSaveIntervalUnit = (localStorage.getItem("motion-save-interval-unit") as IntervalUnit) || "minutes";

function normalizeSyncUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed || trimmed.includes("/hubs/sync")) return DEFAULT_SYNC_WS_URL;
  if (trimmed.startsWith("http://")) return `ws://${trimmed.slice("http://".length)}`;
  if (trimmed.startsWith("https://")) return `wss://${trimmed.slice("https://".length)}`;
  return trimmed;
}

// Listen for system theme changes
window
  .matchMedia("(prefers-color-scheme: dark)")
  .addEventListener("change", () => {
    const current = useUIStore.getState().theme;
    if (current === "system") applyTheme("system");
  });

export const useUIStore = create<UIState>((set) => ({
  commandPaletteOpen: false,
  setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
  sidebarOverlayOpen: false,
  setSidebarOverlayOpen: (sidebarOverlayOpen) => set({ sidebarOverlayOpen }),
  sidebarBeforeFocus: false,
  editorFontSize: Number(localStorage.getItem("motion-editor-font-size")) || 16,
  setEditorFontSize: (editorFontSize) => {
    document.documentElement.style.setProperty("--editor-font-size", `${editorFontSize}px`);
    localStorage.setItem("motion-editor-font-size", String(editorFontSize));
    set({ editorFontSize });
  },
  settingsOpen: false,
  sidebarCollapsed: false,
  sidebarLocked: true,
  sidebarHovered: false,
  focusMode: false,
  theme: savedTheme,
  remoteSyncEnabled: savedSyncEnabled,
  remoteSyncUrl: savedSyncUrl,
  saveMode: savedSaveMode,
  saveInterval: savedSaveInterval,
  saveIntervalUnit: savedSaveIntervalUnit,
  openSettings: () => set({ settingsOpen: true }),
  closeSettings: () => set({ settingsOpen: false }),
  toggleSettings: () => set((s) => ({ settingsOpen: !s.settingsOpen })),
  toggleSidebar: () => set((s) => window.matchMedia("(max-width: 999px)").matches
    ? { sidebarOverlayOpen: !s.sidebarOverlayOpen }
    : { sidebarCollapsed: !s.sidebarCollapsed }),
  toggleSidebarLock: () =>
    set((s) => {
      const newLocked = !s.sidebarLocked;
      // When unlocking while expanded → collapse; when locking while collapsed → expand
      return {
        sidebarLocked: newLocked,
        sidebarCollapsed: !newLocked,
      };
    }),
  setSidebarHovered: (hovered) => set({ sidebarHovered: hovered }),
  toggleFocusMode: () => set((s) => s.focusMode
    ? { focusMode: false, sidebarCollapsed: s.sidebarBeforeFocus }
    : { focusMode: true, sidebarBeforeFocus: s.sidebarCollapsed, sidebarCollapsed: true, sidebarOverlayOpen: false }),
  setTheme: (theme) => {
    applyTheme(theme);
    set({ theme });
  },
  setRemoteSyncEnabled: (enabled) => {
    localStorage.setItem("motion-remote-sync", String(enabled));
    set({ remoteSyncEnabled: enabled });
  },
  setRemoteSyncUrl: (url) => {
    const normalized = normalizeSyncUrl(url);
    localStorage.setItem("motion-remote-sync-url", normalized);
    set({ remoteSyncUrl: normalized });
  },
  setSaveMode: (mode) => {
    localStorage.setItem("motion-save-mode", mode);
    set({ saveMode: mode });
  },
  setSaveInterval: (n) => {
    localStorage.setItem("motion-save-interval", String(n));
    set({ saveInterval: n });
  },
  setSaveIntervalUnit: (unit) => {
    localStorage.setItem("motion-save-interval-unit", unit);
    set({ saveIntervalUnit: unit });
  },
}));
