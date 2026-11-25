import { useEffect, useRef, useCallback, useMemo } from 'react';
import { listen } from '@tauri-apps/api/event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { motion } from 'framer-motion';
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
import { useAuthStore } from './stores/auth-store';
import { Login } from './components/Login';
import { connectWorkspaceTree, startSyncLoop, stopSyncLoop } from './lib/sync-engine';
import { queueLinkedBlockFocus } from './lib/editor-block-menu';
import { useKeyboardShortcuts } from './hooks/use-keyboard-shortcuts';
import { useLocalStorage } from './hooks/use-local-storage';
import {
  TooltipProvider,
} from './components/ui/tooltip';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './components/ui/dialog';
import { useMediaQuery } from './hooks/use-media-query';
import { Toaster } from './components/ui/toaster';
import { MotionModalProvider } from './components/ui/modal';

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
  const applyWorkspaceTreePages = useBlockStore((s) => s.applyWorkspaceTreePages);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  useKeyboardShortcuts();

  const settingsOpen = useUIStore((s) => s.settingsOpen);
  const closeSettings = useUIStore((s) => s.closeSettings);
  const remoteSyncEnabled = useUIStore((s) => s.remoteSyncEnabled);
  const remoteSyncUrl = useUIStore((s) => s.remoteSyncUrl);
  const sidebarCollapsed = useUIStore((s) => s.sidebarCollapsed);
  const focusMode = useUIStore(s => s.focusMode);
  const narrow = useMediaQuery("(max-width: 999px)");
  const overlayOpen = useUIStore(s => s.sidebarOverlayOpen);
  const setOverlayOpen = useUIStore(s => s.setSidebarOverlayOpen);

  const openTab = useTabStore((s) => s.openTab);
  const updateTabMeta = useTabStore((s) => s.updateTabMeta);
  const workspacePages = useMemo(
    () => Array.from(blocks.values()).filter((block) => block.workspace_id === activeWorkspaceId && block.type === 'page'),
    [activeWorkspaceId, blocks],
  );
  const workspaceTreeSeedKey = useMemo(
    () => workspacePages.map((page) => `${page.id}:${page.parent_id ?? ''}:${page.position}`).join('|'),
    [workspacePages],
  );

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

  // Listen for deep-link navigation events (motion://page/<id>)
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen<string>('deep-link-navigate', (event) => {
      try {
        const raw = event.payload;
        const match = raw.match(/motion:\/\/page\/([a-zA-Z0-9-]+)/);
        if (match?.[1]) {
          const pageId = match[1];
          const url = new URL(raw);
          const databaseId = url.searchParams.get('database'), viewId = url.searchParams.get('view');
          if (databaseId && viewId) {
            try { localStorage.setItem(`motion-database-view:${databaseId}`, viewId); } catch { /* Session-only selection. */ }
            window.dispatchEvent(new CustomEvent('motion:database-view', { detail: { databaseId, viewId } }));
          }
          queueLinkedBlockFocus(raw, pageId);
          useBlockStore.getState().setActivePageId(pageId);
        }
      } catch { /* ignore malformed deep links */ }
    }).then((fn) => { unlisten = fn; });
    return () => { unlisten?.(); };
  }, []);

  const hideSidebar = sidebarCollapsed || narrow || focusMode;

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
    if (!remoteSyncEnabled) {
      stopSyncLoop();
      return;
    }
    startSyncLoop();
    return () => stopSyncLoop();
  }, [remoteSyncEnabled]);

  useEffect(() => {
    if (!remoteSyncEnabled || !activeWorkspaceId) return;

    let cleanup: (() => void) | null = null;
    let cancelled = false;

    void connectWorkspaceTree(activeWorkspaceId, remoteSyncUrl, workspacePages, (pages) => {
      applyWorkspaceTreePages(activeWorkspaceId, pages);
    }).then((disconnect) => {
      if (cancelled) {
        disconnect();
        return;
      }
      cleanup = disconnect;
    });

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [activeWorkspaceId, applyWorkspaceTreePages, remoteSyncEnabled, remoteSyncUrl, workspaceTreeSeedKey]);

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-screen overflow-hidden bg-[var(--color-bg)]">
        {/* ── Sidebar ─────────────────── */}
        <motion.div
          animate={{ width: hideSidebar ? 0 : sidebarWidth }}
          inert={hideSidebar}
          aria-hidden={hideSidebar}
          transition={{ duration: 0.08, ease: 'easeOut' }}
          className="relative shrink-0 overflow-hidden"
        >
          <div style={{ width: sidebarWidth }} className="h-full">
            <Sidebar />
          </div>
        </motion.div>

        {/* ── Resize handle ────────────── */}
        {!hideSidebar && (
          <div
            className="w-1 shrink-0 cursor-col-resize group relative
                       hover:bg-[var(--color-accent)]/30 active:bg-[var(--color-accent)]/50
                       transition-colors duration-150"
            role="separator" aria-label="Resize sidebar" aria-orientation="vertical" tabIndex={0}
            aria-valuemin={200} aria-valuemax={400} aria-valuenow={sidebarWidth}
            onKeyDown={event => { if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); setSidebarWidth(Math.max(200, Math.min(400, sidebarWidth + (event.key === "ArrowRight" ? 16 : -16)))); } }}
            onMouseDown={handleResizeStart}
          >
            <div className="absolute inset-y-0 -left-1 -right-1" />
          </div>
        )}

        <Dialog open={overlayOpen && narrow && !focusMode} onOpenChange={setOverlayOpen}>
          <DialogContent onCloseAutoFocus={event => { event.preventDefault(); document.querySelector<HTMLElement>("[data-sidebar-toggle]")?.focus(); }} className="studio-sidebar-overlay fixed left-0 top-0 translate-x-0 translate-y-0 h-dvh max-h-none w-[300px] max-w-[85vw] p-0 gap-0 rounded-none" aria-describedby="sidebar-description">
            <DialogTitle className="sr-only">Workspace navigation</DialogTitle>
            <DialogDescription id="sidebar-description" className="sr-only">Find a document or manage your workspace.</DialogDescription>
            <Sidebar />
          </DialogContent>
        </Dialog>

        {/* ── Main content ─────────────── */}
        <main className="min-w-0 flex-1 flex flex-col overflow-hidden relative">
          {/* Tab bar (includes sidebar toggle) */}
          {!focusMode && <TabBar />}

          {activePageId ? (
            <div className="flex-1 flex flex-col overflow-hidden">
              <BlockEditor pageId={activePageId} />
            </div>
          ) : (
            <div className="flex-1 flex flex-col overflow-hidden">
              <EmptyState />
            </div>
          )}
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
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  return (
    <QueryClientProvider client={queryClient}>
      {isAuthenticated ? <AppLayout /> : <Login />}
      <Toaster />
      <MotionModalProvider />
    </QueryClientProvider>
  );
}

export default App;
