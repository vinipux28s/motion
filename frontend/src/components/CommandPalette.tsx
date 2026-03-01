import { useEffect, useState, useCallback, useRef } from "react";
import { Command } from "cmdk";
import { AnimatePresence, motion } from "framer-motion";
import {
  FileText,
  Plus,
  Search,
  Settings,
  Moon,
  Sun,
  Monitor,
} from "lucide-react";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { useBlockStore } from "@/stores/block-store";
import { useUIStore } from "@/stores/ui-store";
import type { Block, BlockProperties } from "@/types";

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const pages = useBlockStore((s) => s.pages);
  const { createBlock, openPage } = useBlockStore();

  // ⌘+K to toggle
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const handleCreatePage = useCallback(async () => {
    if (!activeWorkspaceId) return;
    const page = await createBlock({
      type: "page",
      properties: { text: "Untitled" },
      workspaceId: activeWorkspaceId,
    });
    openPage(activeWorkspaceId, page.id);
    setOpen(false);
  }, [activeWorkspaceId, createBlock, openPage]);

  const handleOpenPage = useCallback(
    (pageId: string) => {
      if (!activeWorkspaceId) return;
      openPage(activeWorkspaceId, pageId);
      setOpen(false);
    },
    [activeWorkspaceId, openPage]
  );

  const getPageTitle = (page: Block): string => {
    try {
      const props: BlockProperties & { text?: string } = JSON.parse(
        page.properties
      );
      return props.text || "Untitled";
    } catch {
      return "Untitled";
    }
  };

  const getPageEmoji = (page: Block): string | null => {
    try {
      const props = JSON.parse(page.properties);
      return props.emoji || null;
    } catch {
      return null;
    }
  };

  const { theme, setTheme, openSettings } = useUIStore();

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          />

          {/* Dialog */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -10 }}
            transition={{ duration: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
            className="fixed left-1/2 top-[20%] z-50 w-[560px] -translate-x-1/2
                       rounded-xl border border-[var(--color-border)]
                       bg-[var(--color-surface)] shadow-lg overflow-hidden"
          >
            <Command
              className="flex flex-col"
              loop
            >
              {/* Search input */}
              <div className="flex items-center gap-3 border-b border-[var(--color-border)] px-4 py-3">
                <Search size={16} className="text-[var(--color-text-tertiary)] shrink-0" />
                <Command.Input
                  ref={inputRef}
                  autoFocus
                  placeholder="Type a command or search..."
                  className="flex-1 bg-transparent text-sm text-[var(--color-text)]
                             placeholder:text-[var(--color-text-muted)] outline-none"
                />
                <kbd className="hidden sm:inline-flex items-center gap-1 rounded-md
                               border border-[var(--color-border)] bg-[var(--color-bg-secondary)]
                               px-1.5 py-0.5 text-[10px] font-medium text-[var(--color-text-tertiary)]">
                  ESC
                </kbd>
              </div>

              {/* Command list */}
              <Command.List className="max-h-[320px] overflow-y-auto p-2">
                <Command.Empty className="py-6 text-center text-sm text-[var(--color-text-tertiary)]">
                  No results found.
                </Command.Empty>

                {/* Actions */}
                <Command.Group
                  heading="Actions"
                  className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5
                             [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium
                             [&_[cmdk-group-heading]]:text-[var(--color-text-tertiary)]"
                >
                  <CommandItem
                    icon={<Plus size={15} />}
                    label="New page"
                    shortcut="⌘N"
                    onSelect={handleCreatePage}
                  />
                  <CommandItem
                    icon={<Settings size={15} />}
                    label="Settings"
                    shortcut="⌘,"
                    onSelect={() => {
                      setOpen(false);
                      openSettings();
                    }}
                  />
                </Command.Group>

                {/* Theme */}
                <Command.Group
                  heading="Theme"
                  className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5
                             [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium
                             [&_[cmdk-group-heading]]:text-[var(--color-text-tertiary)]"
                >
                  <CommandItem
                    icon={<Moon size={15} />}
                    label="Dark theme"
                    onSelect={() => { setTheme("dark"); setOpen(false); }}
                    active={theme === "dark"}
                  />
                  <CommandItem
                    icon={<Sun size={15} />}
                    label="Light theme"
                    onSelect={() => { setTheme("light"); setOpen(false); }}
                    active={theme === "light"}
                  />
                  <CommandItem
                    icon={<Monitor size={15} />}
                    label="System theme"
                    onSelect={() => { setTheme("system"); setOpen(false); }}
                    active={theme === "system"}
                  />
                </Command.Group>

                {/* Pages */}
                {pages.length > 0 && (
                  <Command.Group
                    heading="Pages"
                    className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5
                               [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium
                               [&_[cmdk-group-heading]]:text-[var(--color-text-tertiary)]"
                  >
                    {pages.map((page) => {
                      const emoji = getPageEmoji(page);
                      return (
                        <CommandItem
                          key={page.id}
                          icon={emoji ? <span className="text-sm">{emoji}</span> : <FileText size={15} />}
                          label={getPageTitle(page)}
                          onSelect={() => handleOpenPage(page.id)}
                        />
                      );
                    })}
                  </Command.Group>
                )}
              </Command.List>

              {/* Footer */}
              <div className="flex items-center justify-between border-t border-[var(--color-border)]
                              px-4 py-2 text-[11px] text-[var(--color-text-muted)]">
                <span>Motion</span>
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1">
                    <kbd className="rounded border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-1 py-0.5 text-[10px]">↑↓</kbd>
                    Navigate
                  </span>
                  <span className="flex items-center gap-1">
                    <kbd className="rounded border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-1 py-0.5 text-[10px]">↵</kbd>
                    Select
                  </span>
                </div>
              </div>
            </Command>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

// ── Command Item ────────────────────────────────────────────────

function CommandItem({
  icon,
  label,
  shortcut,
  onSelect,
  active,
}: {
  icon: React.ReactNode;
  label: string;
  shortcut?: string;
  onSelect: () => void;
  active?: boolean;
}) {
  return (
    <Command.Item
      value={label}
      onSelect={onSelect}
      className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm
                 text-[var(--color-text-secondary)] cursor-pointer
                 data-[selected=true]:bg-[var(--color-surface-hover)]
                 data-[selected=true]:text-[var(--color-text)]
                 transition-colors duration-75"
    >
      <span className="shrink-0 text-[var(--color-text-tertiary)]">{icon}</span>
      <span className="flex-1 truncate">{label}</span>
      {active && (
        <span className="text-[var(--color-accent)] text-xs">✓</span>
      )}
      {shortcut && (
        <kbd className="ml-auto text-[11px] text-[var(--color-text-muted)]
                       rounded border border-[var(--color-border)] bg-[var(--color-bg-secondary)]
                       px-1.5 py-0.5">
          {shortcut}
        </kbd>
      )}
    </Command.Item>
  );
}
