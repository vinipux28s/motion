import { useState } from "react";
import { motion } from "framer-motion";
import {
  Settings,
  Keyboard,
  Palette,
  Info,
  Monitor,
  Moon,
  Sun,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { Kbd } from "@/components/ui/kbd";
import { useUIStore } from "@/stores/ui-store";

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

const shortcuts = [
  { keys: ["⌘", "N"], description: "New page" },
  { keys: ["⌘", "K"], description: "Command palette" },
  { keys: ["⌘", "\\"], description: "Focus editor" },
  { keys: ["⌘", "."], description: "Toggle sidebar" },
  { keys: ["⌘", "↑"], description: "Previous page" },
  { keys: ["⌘", "↓"], description: "Next page" },
  { keys: ["⌘", "B"], description: "Bold" },
  { keys: ["⌘", "I"], description: "Italic" },
  { keys: ["⌘", "U"], description: "Underline" },
  { keys: ["⌘", "E"], description: "Code" },
  { keys: ["⌘", "Shift", "H"], description: "Highlight" },
  { keys: ["⌘", "Shift", "S"], description: "Strikethrough" },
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
  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-sm font-medium text-[var(--color-text)] mb-1">
          Auto-save
        </h3>
        <p className="text-xs text-[var(--color-text-tertiary)] mb-3">
          Documents are automatically saved as you type.
        </p>
        <div className="flex items-center gap-2">
          <div className="h-5 w-9 rounded-full bg-[var(--color-accent)] relative cursor-pointer">
            <motion.div
              className="absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm"
              animate={{ left: 18 }}
              transition={{ type: "spring", stiffness: 500, damping: 30 }}
            />
          </div>
          <span className="text-sm text-[var(--color-text-secondary)]">
            Enabled
          </span>
        </div>
      </div>

      <div className="h-px bg-[var(--color-border)]" />

      <div>
        <h3 className="text-sm font-medium text-[var(--color-text)] mb-1">
          Sync interval
        </h3>
        <p className="text-xs text-[var(--color-text-tertiary)] mb-3">
          How often to sync changes with the backend.
        </p>
        <select className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-sm text-[var(--color-text)] outline-none focus:ring-2 focus:ring-[var(--color-accent)]/50">
          <option value="1000">Every second</option>
          <option value="5000">Every 5 seconds</option>
          <option value="10000">Every 10 seconds</option>
          <option value="30000">Every 30 seconds</option>
        </select>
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
  return (
    <div className="space-y-1">
      <p className="text-xs text-[var(--color-text-tertiary)] mb-4">
        Keyboard shortcuts for common actions. On Windows, ⌘ is Ctrl.
      </p>
      {shortcuts.map((shortcut, i) => (
        <div
          key={i}
          className="flex items-center justify-between rounded-lg px-3 py-2 text-sm
                     hover:bg-[var(--color-surface)] transition-colors"
        >
          <span className="text-[var(--color-text-secondary)]">
            {shortcut.description}
          </span>
          <div className="flex items-center gap-1">
            {shortcut.keys.map((key, j) => (
              <Kbd key={j}>{key}</Kbd>
            ))}
          </div>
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
