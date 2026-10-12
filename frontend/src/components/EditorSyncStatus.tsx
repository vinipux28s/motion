import { useCallback, useState, useSyncExternalStore } from 'react';
import { Check, Loader2, AlertCircle, RotateCcw, Cloud, CloudOff } from 'lucide-react';
import { getPageSyncStatus, onPageSyncStatusChange, persistPageState } from '@/lib/sync-engine';
import { getPagePersistenceStatus, onPagePersistenceChange } from '@/lib/local-persistence';

export function EditorSyncStatus({ pageId, workspaceId, enabled }: { pageId: string; workspaceId: string; enabled: boolean }) {
  const subscribe = useCallback((listener: () => void) => onPagePersistenceChange(pageId, listener), [pageId]);
  const snapshot = useCallback(() => getPagePersistenceStatus(pageId), [pageId]);
  const local = useSyncExternalStore(subscribe, snapshot);
  const remoteSubscribe = useCallback((listener: () => void) => {
    const unsubscribe = onPageSyncStatusChange(pageId, workspaceId, listener);
    window.addEventListener('online', listener); window.addEventListener('offline', listener);
    return () => { unsubscribe(); window.removeEventListener('online', listener); window.removeEventListener('offline', listener); };
  }, [pageId, workspaceId]);
  const remoteSnapshot = useCallback(() => navigator.onLine ? getPageSyncStatus(pageId, workspaceId) : 'offline', [pageId, workspaceId]);
  const remote = useSyncExternalStore(remoteSubscribe, remoteSnapshot);
  const [retrying, setRetrying] = useState(false);
  const label = local === 'error' ? 'Couldn’t save' : local === 'saving' ? 'Saving…' : 'Saved on this device';
  const remoteLabel = remote === 'synced' ? 'Synced' : remote === 'syncing' ? 'Syncing…' : remote === 'error' ? 'Sync unavailable' : 'Working offline';
  return (
    <div className="motion-editor-sync-status" data-persistence-status={local} data-sync-status={enabled ? remote : 'local'}>
      <span role="status" aria-live="polite" aria-atomic="true" className="flex items-center gap-2" style={{ color: local === 'error' ? 'var(--color-danger)' : undefined }}>
        {local === 'saving' ? <Loader2 size={13} className="animate-spin" /> : local === 'error' ? <AlertCircle size={13} /> : <Check size={13} />}{label}
      </span>
      {local === 'error' && <button className="flex items-center gap-1 underline underline-offset-2" disabled={retrying} onClick={async () => {
        setRetrying(true); try { await persistPageState(pageId); } catch { /* Failed work stays queued for another retry. */ } finally { setRetrying(false); }
      }}><RotateCcw size={12} />Retry save</button>}
      {enabled && <span className="flex items-center gap-2 text-[var(--color-text-secondary)]">{remote === 'offline' || remote === 'error' ? <CloudOff size={13} /> : <Cloud size={13} />}{remoteLabel}</span>}
    </div>
  );
}
