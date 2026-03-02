/**
 * CRDT Sync Engine — bridges Yjs documents with the Tauri local DB and remote SignalR server.
 *
 * Architecture:
 * 1. Each page is a Yjs Doc that tracks all block changes as CRDT operations
 * 2. Local changes → saved as Yjs binary state in SQLite immediately (instant, offline-first)
 * 3. When online → incremental Yjs updates sent via WebSocket to SignalR hub
 * 4. Incoming remote updates merged automatically by Yjs (conflict-free)
 * 5. On reconnect → full state exchange ensures convergence
 */
import * as Y from 'yjs';
import { SignalRSyncProvider } from './signalr-sync-provider';
import * as bridge from './tauri-bridge';

// ── Types ───────────────────────────────────────────────────────

export type SyncStatus = 'local' | 'offline' | 'connecting' | 'online' | 'error';

type StatusListener = (status: SyncStatus) => void;

// ── Document Registry ───────────────────────────────────────────

/** Cache of Yjs documents keyed by page block id */
const docs = new Map<string, Y.Doc>();
const providers = new Map<string, SignalRSyncProvider>();
const updateHandlers = new Map<string, (update: Uint8Array, origin: unknown) => void>();

/** Global connectivity status */
let currentStatus: SyncStatus = 'local';
const statusListeners = new Set<StatusListener>();

/** Whether a remote server URL has been configured */
let remoteEnabled = false;

/** Debounce timer for local state persistence */
const saveTimers = new Map<string, ReturnType<typeof setTimeout>>();
const SAVE_DEBOUNCE_MS = 1000;

// ── Status Management ───────────────────────────────────────────

export function getSyncStatus(): SyncStatus {
  return currentStatus;
}

export function onSyncStatusChange(listener: StatusListener): () => void {
  statusListeners.add(listener);
  return () => statusListeners.delete(listener);
}

function setStatus(status: SyncStatus): void {
  if (currentStatus === status) return;
  console.log(`[Sync] Status: ${currentStatus} → ${status}`);
  currentStatus = status;
  statusListeners.forEach((fn) => fn(status));
}

// ── Document Lifecycle ──────────────────────────────────────────

/** Get or create a Yjs doc for a page, loading persisted state from SQLite */
export async function getOrCreateDoc(pageId: string): Promise<Y.Doc> {
  let doc = docs.get(pageId);
  if (doc) return doc;

  doc = new Y.Doc();
  docs.set(pageId, doc);

  // Load persisted Yjs state from local SQLite
  try {
    const savedState = await bridge.getYjsState(pageId);
    if (savedState && savedState.byteLength > 0) {
      Y.applyUpdate(doc, savedState);
    }
  } catch (err) {
    console.warn(`[Sync] Failed to load Yjs state for ${pageId}:`, err);
  }

  // Listen for all updates (local + remote) and persist to SQLite
  const handler = (_update: Uint8Array, _origin: unknown) => {
    // Debounce persistence to avoid excessive writes
    const existing = saveTimers.get(pageId);
    if (existing) clearTimeout(existing);

    saveTimers.set(
      pageId,
      setTimeout(() => {
        saveTimers.delete(pageId);
        const currentDoc = docs.get(pageId);
        if (!currentDoc) return;
        const fullState = Y.encodeStateAsUpdate(currentDoc);
        bridge.saveYjsState(pageId, fullState).catch((err) => {
          console.error(`[Sync] Failed to persist Yjs state for ${pageId}:`, err);
        });
      }, SAVE_DEBOUNCE_MS),
    );
  };

  doc.on('update', handler);
  updateHandlers.set(pageId, handler);

  return doc;
}

/** Get the shared XML fragment from a Yjs doc (for TipTap collaboration) */
export function getXmlFragment(doc: Y.Doc, name: string = 'prosemirror'): Y.XmlFragment {
  return doc.getXmlFragment(name);
}

/** Get the shared block map from a Yjs doc */
export function getBlocksMap(doc: Y.Doc): Y.Map<unknown> {
  return doc.getMap('blocks');
}

// ── WebSocket Sync Provider ─────────────────────────────────────

const DEFAULT_HUB_URL = 'http://localhost:5000/hubs/sync';

/** Workspace ID to use for SignalR groups (stored externally) */
let currentWorkspaceId = '';

export function setWorkspaceId(id: string): void {
  currentWorkspaceId = id;
}

/**
 * Connect a Yjs document to the remote SignalR SyncHub.
 * Returns a cleanup function.
 */
export async function connectToRemote(
  pageId: string,
  hubUrl: string = DEFAULT_HUB_URL,
): Promise<() => void> {
  const doc = await getOrCreateDoc(pageId);

  // Don't double-connect
  if (providers.has(pageId)) {
    return () => disconnectFromRemote(pageId);
  }

  remoteEnabled = true;
  setStatus('connecting');

  const provider = new SignalRSyncProvider(doc, {
    hubUrl,
    workspaceId: currentWorkspaceId,
    blockId: pageId,
    autoConnect: true,
  });

  provider.onStatusChange((providerStatus) => {
    console.log(`[Sync] Page ${pageId}: ${providerStatus}`);
    switch (providerStatus) {
      case 'connected':
        setStatus('online');
        break;
      case 'disconnected':
        setStatus('offline');
        break;
      case 'connecting':
        setStatus('connecting');
        break;
      case 'error':
        setStatus('error');
        break;
    }
  });

  providers.set(pageId, provider);

  return () => disconnectFromRemote(pageId);
}

/** Disconnect and destroy the provider for a page */
export function disconnectFromRemote(pageId: string): void {
  const provider = providers.get(pageId);
  if (provider) {
    void provider.destroy();
    providers.delete(pageId);
  }
  // Update status based on remaining providers
  if (providers.size === 0) {
    setStatus(remoteEnabled ? 'offline' : 'local');
  }
}

// ── Local Sync (SQLite ↔ Yjs) ───────────────────────────────────

/**
 * Force-persist the Yjs state for a specific page to SQLite.
 * Call this before app close or page navigation.
 */
export async function persistPageState(pageId: string): Promise<void> {
  const doc = docs.get(pageId);
  if (!doc) return;

  // Clear any pending debounce
  const timer = saveTimers.get(pageId);
  if (timer) {
    clearTimeout(timer);
    saveTimers.delete(pageId);
  }

  const fullState = Y.encodeStateAsUpdate(doc);
  await bridge.saveYjsState(pageId, fullState);
}

/**
 * Flush pending sync items from the local queue to the remote server.
 * Called periodically — marks items as synced once the WebSocket provider
 * has handled transmission (Yjs update mechanism handles the actual data flow).
 */
export async function flushSyncQueue(): Promise<void> {
  try {
    const pending = await bridge.getPendingSyncs();
    if (pending.length === 0) return;

    // If we're online, the WebSocket provider is already transmitting
    // Yjs updates. We can mark sync_queue items as synced since the
    // CRDT state is the source of truth and is being relayed.
    if (currentStatus === 'online') {
      const ids = pending.map((item) => item.id);
      await bridge.markSynced(ids);
      console.log(`[Sync] Flushed ${ids.length} pending items`);
    }
  } catch (err) {
    console.error('[Sync] Flush failed:', err);
  }
}

// ── Periodic Sync Timer ─────────────────────────────────────────

let syncInterval: ReturnType<typeof setInterval> | null = null;

export function startSyncLoop(intervalMs: number = 5000): void {
  if (syncInterval) return;
  console.log(`[Sync] Starting sync loop (interval: ${intervalMs}ms)`);
  syncInterval = setInterval(flushSyncQueue, intervalMs);
}

export function stopSyncLoop(): void {
  if (syncInterval) {
    clearInterval(syncInterval);
    syncInterval = null;
  }
}

// ── Cleanup ─────────────────────────────────────────────────────

/** Persist all docs, disconnect all providers, and destroy docs */
export async function destroyAll(): Promise<void> {
  stopSyncLoop();

  // Persist all pending states
  const persistPromises = Array.from(docs.keys()).map(persistPageState);
  await Promise.allSettled(persistPromises);

  // Clear debounce timers
  saveTimers.forEach((timer) => clearTimeout(timer));
  saveTimers.clear();

  // Disconnect providers
  const destroyPromises = Array.from(providers.values()).map((p) => p.destroy());
  await Promise.allSettled(destroyPromises);
  providers.clear();

  // Remove update handlers and destroy docs
  docs.forEach((doc, pageId) => {
    const handler = updateHandlers.get(pageId);
    if (handler) doc.off('update', handler);
    doc.destroy();
  });
  docs.clear();
  updateHandlers.clear();

  setStatus('local');
}
