import { useState, useCallback, useEffect } from "react";
import {
  Settings,
  Keyboard,
  Palette,
  Info,
  Monitor,
  Moon,
  Sun,
  RotateCcw,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useUIStore } from "@/stores/ui-store";
import {
  useShortcutStore,
  formatBinding,
  type ShortcutId,
  type KeyBinding,
} from "@/stores/shortcut-store";


interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type SettingsTab = "general" | "appearance" | "shortcuts" | "about";

const tabs: { id: SettingsTab; label: string; icon: React.ElementType }[] = [
  { id: "general", label: "General", icon: Settings },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "shortcuts", label: "Shortcuts", icon: Keyboard },
  { id: "about", label: "About", icon: Info },
];

export function SettingsDialog({ open, onOpenChange }: SettingsDialogProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>("general");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-4">
          <DialogTitle>Settings</DialogTitle>
        </DialogHeader>

        <div className="flex border-t border-[var(--color-border)] min-h-[400px]">
          {/* ── Tab nav ─────────────────────────── */}
          <nav className="w-48 shrink-0 border-r border-[var(--color-border)] bg-[var(--color-bg)] p-2">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors duration-75",
                  activeTab === tab.id
                    ? "bg-[var(--color-surface)] text-[var(--color-text)]"
                    : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)] hover:text-[var(--color-text)]"
                )}
              >
                <tab.icon size={15} />
                {tab.label}
              </button>
            ))}
          </nav>

          {/* ── Tab content ─────────────────────── */}
          <div className="flex-1 p-6 overflow-y-auto">
            {activeTab === "general" && <GeneralTab />}
            {activeTab === "appearance" && <AppearanceTab />}
            {activeTab === "shortcuts" && <ShortcutsTab />}
            {activeTab === "about" && <AboutTab />}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function GeneralTab() {
  const { saveMode, setSaveMode, saveInterval, setSaveInterval, saveIntervalUnit, setSaveIntervalUnit } = useUIStore();

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-sm font-medium text-[var(--color-text)] mb-1">
          Save behaviour
        </h3>
        <p className="text-xs text-[var(--color-text-tertiary)] mb-3">
          Choose how and when documents are persisted.
        </p>

        {/* ── Mode selector ────────────────────── */}
        <select
          value={saveMode}
          onChange={(e) => setSaveMode(e.target.value as "auto" | "interval" | "manual")}
          className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]
                     px-3 py-1.5 text-sm text-[var(--color-text)]
                     outline-none focus:ring-2 focus:ring-[var(--color-accent)]/50 w-full"
        >
          <option value="auto">Auto-save (as you type)</option>
          <option value="interval">Save every…</option>
          <option value="manual">Manual save only</option>
        </select>

        {/* ── Cascading interval inputs ─────────── */}
        {saveMode === "interval" && (
          <div className="flex items-center gap-2 mt-3">
            <span className="text-sm text-[var(--color-text-secondary)]">Every</span>
            <input
              type="number"
              min={1}
              max={999}
              value={saveInterval}
              onChange={(e) => setSaveInterval(Math.max(1, Number(e.target.value)))}
              className="w-16 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]
                         px-2 py-1.5 text-sm text-[var(--color-text)] text-center
                         outline-none focus:ring-2 focus:ring-[var(--color-accent)]/50"
            />
            <select
              value={saveIntervalUnit}
              onChange={(e) => setSaveIntervalUnit(e.target.value as "minutes" | "hours" | "days")}
              className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]
                         px-3 py-1.5 text-sm text-[var(--color-text)]
                         outline-none focus:ring-2 focus:ring-[var(--color-accent)]/50"
            >
              <option value="minutes">minute(s)</option>
              <option value="hours">hour(s)</option>
              <option value="days">day(s)</option>
            </select>
          </div>
        )}
      </div>
    </div>
  );
}

function AppearanceTab() {
  const { theme, setTheme } = useUIStore();

  const themes = [
    { id: "dark" as const, label: "Dark", icon: Moon },
    { id: "light" as const, label: "Light", icon: Sun },
    { id: "system" as const, label: "System", icon: Monitor },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-sm font-medium text-[var(--color-text)] mb-1">
          Theme
        </h3>
        <p className="text-xs text-[var(--color-text-tertiary)] mb-3">
          Select your preferred color scheme.
        </p>
        <div className="grid grid-cols-3 gap-2">
          {themes.map((t) => (
            <button
              key={t.id}
              onClick={() => setTheme(t.id)}
              className={cn(
                "flex flex-col items-center gap-2 rounded-lg border p-4 transition-all duration-150",
                theme === t.id
                  ? "border-[var(--color-accent)] bg-[var(--color-accent)]/5 text-[var(--color-text)]"
                  : "border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)] hover:border-[var(--color-border-hover)]"
              )}
            >
              <t.icon size={20} />
              <span className="text-xs font-medium">{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="h-px bg-[var(--color-border)]" />

      <div>
        <h3 className="text-sm font-medium text-[var(--color-text)] mb-1">
          Font size
        </h3>
        <p className="text-xs text-[var(--color-text-tertiary)] mb-3">
          Adjust editor font size.
        </p>
        <select className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-sm text-[var(--color-text)] outline-none focus:ring-2 focus:ring-[var(--color-accent)]/50">
          <option value="14">14px</option>
          <option value="15">15px (default)</option>
          <option value="16">16px</option>
          <option value="18">18px</option>
        </select>
      </div>
    </div>
  );
}

function ShortcutsTab() {
  const { shortcuts, updateBinding, resetToDefaults } = useShortcutStore();
  const [editingId, setEditingId] = useState<ShortcutId | null>(null);
  const [listeningKeys, setListeningKeys] = useState<string | null>(null);

  const handleStartEdit = useCallback((id: ShortcutId) => {
    setEditingId(id);
    setListeningKeys("Press a key combo...");
  }, []);

  useEffect(() => {
    if (!editingId) return;
    const handler = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.key === 'Escape') {
        setEditingId(null);
        setListeningKeys(null);
        return;
      }

      // Ignore modifier-only presses
      if (["Control", "Meta", "Shift", "Alt"].includes(e.key)) return;

      const binding: KeyBinding = {
        key: e.key,
        ctrl: e.ctrlKey || e.metaKey || undefined,
        shift: e.shiftKey || undefined,
        alt: e.altKey || undefined,
      };

      updateBinding(editingId, binding);
      setEditingId(null);
      setListeningKeys(null);
    };

    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [editingId, updateBinding]);

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between mb-4">
        <p className="text-xs text-[var(--color-text-tertiary)]">
          Click a shortcut to rebind. On Windows, ⌘ is Ctrl.
        </p>
        <button
          onClick={resetToDefaults}
          className="flex items-center gap-1.5 text-xs text-[var(--color-text-tertiary)]
                     hover:text-[var(--color-text-secondary)] transition-colors cursor-pointer"
        >
          <RotateCcw size={12} />
          Reset
        </button>
      </div>
      {shortcuts.map((shortcut) => (
        <div
          key={shortcut.id}
          className="flex items-center justify-between rounded-lg px-3 py-2 text-sm
                     hover:bg-[var(--color-surface)] transition-colors"
        >
          <span className="text-[var(--color-text-secondary)]">
            {shortcut.label}
          </span>
          <button
            onClick={() => handleStartEdit(shortcut.id)}
            className={cn(
              "px-2 py-0.5 rounded-md text-xs font-mono transition-colors cursor-pointer",
              editingId === shortcut.id
                ? "bg-[var(--color-accent-muted)] text-[var(--color-accent)] border border-[var(--color-accent)]"
                : "bg-[var(--color-surface)] text-[var(--color-text-tertiary)] border border-[var(--color-border)] hover:border-[var(--color-border-hover)]",
            )}
          >
            {editingId === shortcut.id
              ? listeningKeys
              : formatBinding(shortcut.binding)}
          </button>
        </div>
      ))}
    </div>
  );
}

function AboutTab() {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <div
          className="flex h-12 w-12 items-center justify-center rounded-xl
                     bg-[var(--color-accent)] text-xl font-bold text-white"
        >
          M
        </div>
        <div>
          <h3 className="text-lg font-semibold text-[var(--color-text)]">
            Motion
          </h3>
          <p className="text-sm text-[var(--color-text-tertiary)]">
            Version 0.1.0-alpha
          </p>
        </div>
      </div>

      <div className="h-px bg-[var(--color-border)]" />

      <div className="text-sm text-[var(--color-text-secondary)] space-y-2">
        <p>
          A modern block-based editor built with Tauri, React, and TipTap.
        </p>
        <p className="text-xs text-[var(--color-text-tertiary)]">
          Powered by SeaORM • Tailwind CSS • Framer Motion
        </p>
      </div>
    </div>
  );
}
