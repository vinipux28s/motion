import { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Sidebar } from './components/Sidebar';
import { BlockEditor } from './components/BlockEditor';
import { EmptyState } from './components/EmptyState';
import { CommandPalette } from './components/CommandPalette';
import { SettingsDialog } from './components/SettingsDialog';
import { useBlockStore } from './stores/block-store';
import { useWorkspaceStore } from './stores/workspace-store';
import { useUIStore } from './stores/ui-store';
import { startSyncLoop, stopSyncLoop } from './lib/sync-engine';
import { useKeyboardShortcuts } from './hooks/use-keyboard-shortcuts';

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
  useWorkspaceStore((s) => s.activeWorkspaceId);
  useKeyboardShortcuts();

  const settingsOpen = useUIStore((s) => s.settingsOpen);
  const closeSettings = useUIStore((s) => s.closeSettings);

  useEffect(() => {
    startSyncLoop();
    return () => stopSyncLoop();
  }, []);

  return (
    <div className="flex h-screen overflow-hidden bg-[var(--color-bg)]">
      <Sidebar />

      <main className="flex-1 flex flex-col overflow-hidden relative">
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
      <SettingsDialog
        open={settingsOpen}
        onOpenChange={(open) => !open && closeSettings()}
      />
    </div>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppLayout />
    </QueryClientProvider>
  );
}

export default App;
