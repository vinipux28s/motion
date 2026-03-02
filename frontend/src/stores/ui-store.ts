import { create } from "zustand";

type Theme = "dark" | "light" | "system";

interface UIState {
  settingsOpen: boolean;
  sidebarCollapsed: boolean;
  sidebarLocked: boolean;
  sidebarHovered: boolean;
  focusMode: boolean;
  theme: Theme;
  remoteSyncEnabled: boolean;
  remoteSyncUrl: string;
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

const savedSyncEnabled = localStorage.getItem("motion-remote-sync") !== "false"; // default: true
const savedSyncUrl = import.meta.env.VITE_SYNC_HUB_URL || "http://localhost:5000/hubs/sync";

// Listen for system theme changes
window
  .matchMedia("(prefers-color-scheme: dark)")
  .addEventListener("change", () => {
    const current = useUIStore.getState().theme;
    if (current === "system") applyTheme("system");
  });

export const useUIStore = create<UIState>((set) => ({
  settingsOpen: false,
  sidebarCollapsed: false,
  sidebarLocked: true,
  sidebarHovered: false,
  focusMode: false,
  theme: savedTheme,
  remoteSyncEnabled: savedSyncEnabled,
  remoteSyncUrl: savedSyncUrl,
  openSettings: () => set({ settingsOpen: true }),
  closeSettings: () => set({ settingsOpen: false }),
  toggleSettings: () => set((s) => ({ settingsOpen: !s.settingsOpen })),
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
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
  toggleFocusMode: () => set((s) => ({ focusMode: !s.focusMode, sidebarCollapsed: !s.focusMode ? true : s.sidebarCollapsed })),
  setTheme: (theme) => {
    applyTheme(theme);
    set({ theme });
  },
  setRemoteSyncEnabled: (enabled) => {
    localStorage.setItem("motion-remote-sync", String(enabled));
    set({ remoteSyncEnabled: enabled });
  },
  setRemoteSyncUrl: (url) => {
    localStorage.setItem("motion-remote-sync-url", url);
    set({ remoteSyncUrl: url });
  },
}));
