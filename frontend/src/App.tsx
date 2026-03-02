import { useEffect, useRef, useCallback } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { PanelLeftClose, PanelLeftOpen, Maximize2, Minimize2 } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { BlockEditor } from './components/BlockEditor';
import { TabBar } from './components/TabBar';
import { PagePeek } from './components/PagePeek';
import { EmptyState } from './components/EmptyState';
import { CommandPalette } from './components/CommandPalette';
import { SettingsDialog } from './components/SettingsDialog';
import { useBlockStore } from './stores/block-store';
import { useWorkspaceStore } from './stores/workspace-store';
import { useUIStore } from './stores/ui-store';
import { useTabStore } from './stores/tab-store';
import { startSyncLoop, stopSyncLoop } from './lib/sync-engine';
import { useKeyboardShortcuts } from './hooks/use-keyboard-shortcuts';
import { useLocalStorage } from './hooks/use-local-storage';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  TooltipProvider,
} from './components/ui/tooltip';
import { Kbd } from './components/ui/kbd';
import { Toaster } from './components/ui/toaster';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,
      retry: 1,
    },
  },
});

function AppLayout() {
  const activePageId = useBlockStore((s) => s.activePageId);
  const blocks = useBlockStore((s) => s.blocks);
  useWorkspaceStore((s) => s.activeWorkspaceId);
  useKeyboardShortcuts();

  const settingsOpen = useUIStore((s) => s.settingsOpen);
  const closeSettings = useUIStore((s) => s.closeSettings);
  const sidebarCollapsed = useUIStore((s) => s.sidebarCollapsed);
  const sidebarHovered = useUIStore((s) => s.sidebarHovered);
  const setSidebarHovered = useUIStore((s) => s.setSidebarHovered);
  const focusMode = useUIStore((s) => s.focusMode);
  const toggleSidebar = useUIStore((s) => s.toggleSidebar);

  const openTab = useTabStore((s) => s.openTab);
  const updateTabMeta = useTabStore((s) => s.updateTabMeta);

  // Auto-open a tab when a page is opened
  useEffect(() => {
    if (!activePageId) return;
    const page = blocks.get(activePageId);
    let title = "Untitled";
    let emoji: string | null = null;
    if (page) {
      try {
        const props = JSON.parse(page.properties);
        title = props.text || "Untitled";
        emoji = props.emoji || null;
      } catch { /* */ }
    }
    openTab(activePageId, title, emoji);
  }, [activePageId]);

  // Keep tab meta in sync with block changes
  useEffect(() => {
    if (!activePageId) return;
    const page = blocks.get(activePageId);
    if (!page) return;
    try {
      const props = JSON.parse(page.properties);
      updateTabMeta(activePageId, props.text || "Untitled", props.emoji || null);
    } catch { /* */ }
  }, [activePageId, blocks]);

  const showFloatingSidebar = sidebarCollapsed && sidebarHovered;

  const [sidebarWidth, setSidebarWidth] = useLocalStorage('sidebar-width', 260);
  const isResizing = useRef(false);

  const handleResizeStart = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      isResizing.current = true;
      const startX = e.clientX;
      const startWidth = sidebarWidth;

      const handleMove = (ev: MouseEvent) => {
        if (!isResizing.current) return;
        const newWidth = Math.max(200, Math.min(400, startWidth + ev.clientX - startX));
        setSidebarWidth(newWidth);
      };

      const handleUp = () => {
        isResizing.current = false;
        document.removeEventListener('mousemove', handleMove);
        document.removeEventListener('mouseup', handleUp);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
      };

      document.addEventListener('mousemove', handleMove);
      document.addEventListener('mouseup', handleUp);
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    },
    [sidebarWidth, setSidebarWidth]
  );

  useEffect(() => {
    startSyncLoop();
    return () => stopSyncLoop();
  }, []);

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-screen overflow-hidden bg-[var(--color-bg)]">
        {/* ── Sidebar ─────────────────── */}
        <motion.div
          animate={{ width: sidebarCollapsed ? 0 : sidebarWidth }}
          transition={{ duration: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
          className="relative shrink-0 overflow-hidden"
        >
          <div style={{ width: sidebarWidth }} className="h-full">
            <Sidebar />
          </div>
        </motion.div>

        {/* ── Resize handle ────────────── */}
        {!sidebarCollapsed && (
          <div
            className="w-1 shrink-0 cursor-col-resize group relative
                       hover:bg-[var(--color-accent)]/30 active:bg-[var(--color-accent)]/50
                       transition-colors duration-150"
            onMouseDown={handleResizeStart}
          >
            <div className="absolute inset-y-0 -left-1 -right-1" />
          </div>
        )}

        {/* ── Floating sidebar (shows on hover when collapsed & unlocked) ── */}
        {sidebarCollapsed && (
          <div
            className="fixed top-0 left-0 w-2 h-full z-40"
            onMouseEnter={() => setSidebarHovered(true)}
          />
        )}
        <AnimatePresence>
          {showFloatingSidebar && (
            <>
              {/* Backdrop overlay */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="fixed inset-0 z-40 bg-black/20"
                onClick={() => setSidebarHovered(false)}
              />
              {/* Floating sidebar panel */}
              <motion.div
                initial={{ x: -sidebarWidth, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: -sidebarWidth, opacity: 0 }}
                transition={{ duration: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
                className="fixed top-0 left-0 h-full z-50 shadow-2xl"
                style={{ width: sidebarWidth }}
                onMouseLeave={() => setSidebarHovered(false)}
              >
                <Sidebar />
              </motion.div>
            </>
          )}
        </AnimatePresence>

        {/* ── Main content ─────────────── */}
        <main className="flex-1 flex flex-col overflow-hidden relative">
          {/* Tab bar */}
          <TabBar />

          {/* Sidebar toggle */}
          <div className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={toggleSidebar}
                  className="rounded-md p-1.5
                             text-[var(--color-text-tertiary)]
                             hover:bg-[var(--color-surface)] hover:text-[var(--color-text-secondary)]
                             transition-colors duration-100"
                >
                  {sidebarCollapsed ? (
                    <PanelLeftOpen size={16} />
                  ) : (
                    <PanelLeftClose size={16} />
                  )}
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">
                <span>{sidebarCollapsed ? 'Show' : 'Hide'} sidebar</span>
                <Kbd className="ml-2">⌘.</Kbd>
              </TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={() => useUIStore.getState().toggleFocusMode()}
                  className="rounded-md p-1.5
                             text-[var(--color-text-tertiary)]
                             hover:bg-[var(--color-surface)] hover:text-[var(--color-text-secondary)]
                             transition-colors duration-100"
                >
                  {focusMode ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">
                <span>{focusMode ? 'Exit' : 'Enter'} focus mode</span>
              </TooltipContent>
            </Tooltip>
          </div>

          <AnimatePresence mode="wait">
            {activePageId ? (
              <motion.div
                key={activePageId}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
                className="flex-1 flex flex-col overflow-hidden"
              >
                <BlockEditor pageId={activePageId} />
              </motion.div>
            ) : (
              <motion.div
                key="empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="flex-1 flex flex-col overflow-hidden"
              >
                <EmptyState />
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        <CommandPalette />
        <PagePeek />
        <SettingsDialog
          open={settingsOpen}
          onOpenChange={(open) => !open && closeSettings()}
        />
      </div>
    </TooltipProvider>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppLayout />
      <Toaster />
    </QueryClientProvider>
  );
}

export default App;
