import { create } from "zustand";

/** Serializable key binding */
export interface KeyBinding {
  key: string;
  ctrl?: boolean;
  shift?: boolean;
  alt?: boolean;
}

/** All configurable shortcut action ids */
export type ShortcutId =
  | "newPage"
  | "prevPage"
  | "nextPage"
  | "focusEditor"
  | "toggleSidebar"
  | "commandPalette"
  | "bold"
  | "italic"
  | "underline"
  | "code"
  | "highlight"
  | "strikethrough";

export interface ShortcutDef {
  id: ShortcutId;
  label: string;
  binding: KeyBinding;
  global?: boolean;
}

/** Default shortcut bindings */
const DEFAULT_SHORTCUTS: ShortcutDef[] = [
  { id: "commandPalette", label: "Search and commands", binding: { key: "k", ctrl: true }, global: true },
  { id: "newPage", label: "New page", binding: { key: "n", ctrl: true }, global: true },
  { id: "prevPage", label: "Previous page", binding: { key: "ArrowUp", ctrl: true }, global: true },
  { id: "nextPage", label: "Next page", binding: { key: "ArrowDown", ctrl: true }, global: true },
  { id: "focusEditor", label: "Focus editor", binding: { key: "\\", ctrl: true }, global: true },
  { id: "toggleSidebar", label: "Toggle sidebar", binding: { key: ".", ctrl: true }, global: true },
  { id: "bold", label: "Bold", binding: { key: "b", ctrl: true } },
  { id: "italic", label: "Italic", binding: { key: "i", ctrl: true } },
  { id: "underline", label: "Underline", binding: { key: "u", ctrl: true } },
  { id: "code", label: "Code", binding: { key: "e", ctrl: true } },
  { id: "highlight", label: "Highlight", binding: { key: "h", ctrl: true, shift: true } },
  { id: "strikethrough", label: "Strikethrough", binding: { key: "s", ctrl: true, shift: true } },
];

function loadShortcuts(): ShortcutDef[] {
  try {
    const saved = localStorage.getItem("motion-shortcuts");
    if (saved) {
      const parsed = JSON.parse(saved) as ShortcutDef[];
      // Merge saved bindings with defaults (in case new shortcuts were added)
      return DEFAULT_SHORTCUTS.map((def) => {
        const override = parsed.find((s) => s.id === def.id);
        return override ? { ...def, binding: override.binding } : def;
      });
    }
  } catch { /* ignore */ }
  return DEFAULT_SHORTCUTS;
}

interface ShortcutState {
  shortcuts: ShortcutDef[];
  getBinding: (id: ShortcutId) => KeyBinding;
  updateBinding: (id: ShortcutId, binding: KeyBinding) => void;
  resetToDefaults: () => void;
}

export const useShortcutStore = create<ShortcutState>((set, get) => ({
  shortcuts: loadShortcuts(),

  getBinding: (id) => {
    const s = get().shortcuts.find((s) => s.id === id);
    return s?.binding ?? { key: "" };
  },

  updateBinding: (id, binding) => {
    const shortcuts = get().shortcuts.map((s) =>
      s.id === id ? { ...s, binding } : s,
    );
    set({ shortcuts });
    localStorage.setItem("motion-shortcuts", JSON.stringify(shortcuts));
  },

  resetToDefaults: () => {
    set({ shortcuts: DEFAULT_SHORTCUTS });
    localStorage.removeItem("motion-shortcuts");
  },
}));

/** Format a keybinding for display */
export function formatBinding(binding: KeyBinding): string {
  const parts: string[] = [];
  if (binding.ctrl) parts.push(/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl");
  if (binding.shift) parts.push("Shift");
  if (binding.alt) parts.push("Alt");

  // Prettify key names
  const keyMap: Record<string, string> = {
    ArrowUp: "↑",
    ArrowDown: "↓",
    ArrowLeft: "←",
    ArrowRight: "→",
    "\\": "\\",
    ".": ".",
  };
  parts.push(keyMap[binding.key] || binding.key.toUpperCase());
  return parts.join("+");
}

/** Check if a keyboard event matches a binding */
export function matchesBinding(e: KeyboardEvent, binding: KeyBinding): boolean {
  const ctrlMatch = binding.ctrl ? (e.ctrlKey || e.metaKey) : !(e.ctrlKey || e.metaKey);
  const shiftMatch = binding.shift ? e.shiftKey : !e.shiftKey;
  const altMatch = binding.alt ? e.altKey : !e.altKey;
  const keyMatch = e.key.toLowerCase() === binding.key.toLowerCase();
  return ctrlMatch && shiftMatch && altMatch && keyMatch;
}
