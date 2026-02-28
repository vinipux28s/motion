import { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Sidebar } from './components/Sidebar';
import { BlockEditor } from './components/BlockEditor';
import { EmptyState } from './components/EmptyState';
import { useBlockStore } from './stores/block-store';
import { useWorkspaceStore } from './stores/workspace-store';
import { startSyncLoop, stopSyncLoop } from './lib/sync-engine';

import './styles/globals.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 min — local-first so data is rarely stale
      retry: 1,
    },
  },
});

function AppLayout() {
  const activePageId = useBlockStore((s) => s.activePageId);
  // activeWorkspaceId used for future sync features
  useWorkspaceStore((s) => s.activeWorkspaceId);

  // Start the background sync loop
  useEffect(() => {
    startSyncLoop();
    return () => stopSyncLoop();
  }, []);

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      <Sidebar />
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {activePageId ? (
          <BlockEditor pageId={activePageId} />
        ) : (
          <EmptyState />
        )}
      </main>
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
