import { useCallback, useSyncExternalStore } from 'react';
import { getPageSyncStatus, onPageSyncStatusChange } from '@/lib/sync-engine';

export function EditorSyncStatus({ pageId, workspaceId, enabled }: {
  pageId: string;
  workspaceId: string;
  enabled: boolean;
}) {
  const subscribe = useCallback((listener: () => void) => {
    const unsubscribe = onPageSyncStatusChange(pageId, workspaceId, listener);
    window.addEventListener('online', listener);
    window.addEventListener('offline', listener);
    return () => {
      unsubscribe();
      window.removeEventListener('online', listener);
      window.removeEventListener('offline', listener);
    };
  }, [pageId, workspaceId]);
  const snapshot = useCallback(() => navigator.onLine ? getPageSyncStatus(pageId, workspaceId) : 'offline', [pageId, workspaceId]);
  const remoteStatus = useSyncExternalStore(subscribe, snapshot);
  const status = enabled ? remoteStatus : 'offline';
  const label = status === 'synced' ? 'Synced' : status === 'syncing' ? 'Syncing...' : 'Offline (Local SQLite)';

  return (
    <div className="motion-editor-sync-status" role="status" aria-live="polite" aria-atomic="true" data-sync-status={status}>
      <span className="motion-editor-sync-dot" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
