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
      <DialogContent className="studio-settings max-w-[800px] p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-4">
          <DialogTitle>Settings</DialogTitle>
        </DialogHeader>

        <div className="flex border-t border-[var(--color-border)] min-h-[360px] max-h-[70vh]">
          {/* ── Tab nav ─────────────────────────── */}
          <nav aria-label="Settings sections" className="w-44 shrink-0 border-r border-[var(--color-border)] bg-[var(--color-bg)] p-2">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                aria-current={activeTab === tab.id ? "page" : undefined}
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
  const enabled = useUIStore(s => s.remoteSyncEnabled);
  const setEnabled = useUIStore(s => s.setRemoteSyncEnabled);
  const url = useUIStore(s => s.remoteSyncUrl);
  const setUrl = useUIStore(s => s.setRemoteSyncUrl);
  const [draft, setDraft] = useState(url);
  const [error, setError] = useState("");
  useEffect(() => setDraft(url), [url]);
  return (
    <div className="space-y-8">
      <section className="space-y-2">
        <h3 className="text-sm font-semibold">Automatic saving</h3>
        <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">Motion saves your changes on this device automatically. You can keep writing without an internet connection.</p>
        <p className="text-xs text-[var(--color-text-secondary)]">The document status shows when saving finishes and offers a retry if a write fails.</p>
      </section>
      <section className="space-y-3">
        <div className="flex items-start justify-between gap-4">
          <div><h3 className="text-sm font-semibold">Remote sync</h3><p className="text-sm text-[var(--color-text-secondary)] mt-1">Optionally connect to your sync server.</p></div>
          <input type="checkbox" role="switch" aria-label="Remote sync" checked={enabled} onChange={event => setEnabled(event.target.checked)} className="h-5 w-5 accent-[var(--color-accent)] mt-1" />
        </div>
        {enabled && <details open className="studio-settings-details">
          <summary className="text-sm py-2 cursor-pointer">Connection details</summary>
          <label htmlFor="sync-endpoint" className="block text-xs my-2">Sync server address</label>
          <form onSubmit={event => {
            event.preventDefault();
            try {
              const parsed = new URL(draft);
              if (!["ws:", "wss:", "http:", "https:"].includes(parsed.protocol)) throw new Error();
              setUrl(draft); setError("");
            } catch { setError("Enter a valid ws:// or wss:// server address."); }
          }} className="space-y-3">
            <input id="sync-endpoint" value={draft} onChange={event => setDraft(event.target.value)} aria-invalid={!!error} aria-describedby={error ? "sync-address-error" : undefined} className="studio-input w-full" spellCheck={false} />
            {error && <p id="sync-address-error" role="alert" className="text-xs text-[var(--color-danger)]">{error}</p>}
            <button type="submit" className="studio-primary-button">Apply address</button>
          </form>
        </details>}
      </section>
    </div>
  );
}

function AppearanceTab() {
  const { theme, setTheme, editorFontSize, setEditorFontSize } = useUIStore();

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
        <select aria-label="Editor font size" value={editorFontSize} onChange={event => setEditorFontSize(Number(event.target.value))} className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-sm text-[var(--color-text)] outline-none focus:ring-2 focus:ring-[var(--color-accent)]/50">
          <option value="14">14px</option>
          <option value="15">15px</option>
          <option value="16">16px (default)</option>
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
          Choose a shortcut, then press your preferred combination. Escape cancels.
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
            aria-label={`Rebind ${shortcut.label}`}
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
                     bg-[var(--color-accent-muted)] text-xl font-bold text-[var(--color-accent)]"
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
          A local-first workspace for writing and organizing your documents.
        </p>
        <p className="text-xs text-[var(--color-text-tertiary)]">
          Your documents stay available on this device when you’re offline.
        </p>
      </div>
    </div>
  );
}
