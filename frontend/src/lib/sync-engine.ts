/**
 * CRDT Sync Engine — bridges Yjs documents with the Tauri local DB and remote Hocuspocus server.
 *
 * Architecture:
 * 1. Each page is a Yjs Doc that tracks all block changes as CRDT operations
 * 2. Local changes → saved as Yjs binary state in SQLite immediately (instant, offline-first)
 * 3. When online → incremental Yjs updates sent via WebSocket to Hocuspocus
 * 4. Incoming remote updates merged automatically by Yjs (conflict-free)
 * 5. On reconnect → full state exchange ensures convergence
 */
import * as Y from 'yjs';
import { HocuspocusProvider, WebSocketStatus } from '@hocuspocus/provider';
import type { Block } from '@/types';
import * as bridge from './tauri-bridge';

// ── Types ───────────────────────────────────────────────────────

export type SyncStatus = 'local' | 'offline' | 'connecting' | 'online' | 'error';
export type PageSyncStatus = 'synced' | 'syncing' | 'offline' | 'error';

type StatusListener = (status: SyncStatus) => void;
type RemoteSyncedListener = () => void;

interface RemoteConnectionOptions {
  onSynced?: RemoteSyncedListener;
}

interface RemoteProviderEntry {
  provider: HocuspocusProvider;
  refs: number;
  synced: boolean;
  status: SyncStatus;
  unsyncedChanges: number;
  syncedCallbacks: Set<RemoteSyncedListener>;
}

// ── Document Registry ───────────────────────────────────────────

/** Cache of Yjs documents keyed by page block id */
const docs = new Map<string, Y.Doc>();
const loadingDocs = new Map<string, Promise<Y.Doc>>();
const providers = new Map<string, RemoteProviderEntry>();
const updateHandlers = new Map<string, (update: Uint8Array, origin: unknown) => void>();
const workspaceDocs = new Map<string, Y.Doc>();

/** Global connectivity status */
let currentStatus: SyncStatus = 'local';
const statusListeners = new Set<StatusListener>();
const roomStatusListeners = new Map<string, Set<() => void>>();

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

function roomSyncStatus(roomName: string): PageSyncStatus {
  const entry = providers.get(roomName);
  if (!entry || entry.status === 'local' || entry.status === 'offline') return 'offline';
  if (entry.status === 'error') return 'error';
  return entry.status === 'online' && entry.synced && entry.unsyncedChanges === 0 ? 'synced' : 'syncing';
}

/** Include the workspace tree because it carries this page's title and metadata. */
export function getPageSyncStatus(pageId: string, workspaceId: string): PageSyncStatus {
  const statuses = [roomSyncStatus(pageId)];
  const treeRoom = workspaceTreeRoomName(workspaceId);
  if (providers.has(treeRoom)) statuses.push(roomSyncStatus(treeRoom));
  if (statuses.includes('error')) return 'error';
  if (statuses.includes('offline')) return 'offline';
  return statuses.includes('syncing') ? 'syncing' : 'synced';
}

export function onPageSyncStatusChange(pageId: string, workspaceId: string, listener: () => void): () => void {
  const rooms = [pageId, workspaceTreeRoomName(workspaceId)];
  rooms.forEach((room) => {
    const listeners = roomStatusListeners.get(room) ?? new Set();
    listeners.add(listener);
    roomStatusListeners.set(room, listeners);
  });
  return () => rooms.forEach((room) => {
    const listeners = roomStatusListeners.get(room);
    listeners?.delete(listener);
    if (listeners?.size === 0) roomStatusListeners.delete(room);
  });
}

function notifyRoomStatus(roomName: string): void {
  roomStatusListeners.get(roomName)?.forEach((listener) => listener());
}

// ── Document Lifecycle ──────────────────────────────────────────

/** Get or create a Yjs doc for a page, loading persisted state from SQLite */
export async function getOrCreateDoc(pageId: string): Promise<Y.Doc> {
  const pending = loadingDocs.get(pageId);
  if (pending) return pending;
  const existing = docs.get(pageId);
  if (existing) return existing;

  const loading = (async () => {
    const doc = new Y.Doc();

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

    docs.set(pageId, doc);
    doc.on('update', handler);
    updateHandlers.set(pageId, handler);

    return doc;
  })();
  loadingDocs.set(pageId, loading);
  try { return await loading; }
  finally { loadingDocs.delete(pageId); }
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

const DEFAULT_SYNC_URL = 'ws://localhost:1234';

/** Workspace ID is tracked for future auth/scoping hooks. */
let currentWorkspaceId = '';

export function setWorkspaceId(id: string): void {
  currentWorkspaceId = id;
}

/**
 * Connect a Yjs document to the remote Hocuspocus sync server.
 * Returns a cleanup function.
 */
export async function connectToRemote(
  pageId: string,
  syncUrl: string = DEFAULT_SYNC_URL,
  options: RemoteConnectionOptions = {},
): Promise<() => void> {
  const doc = await getOrCreateDoc(pageId);
  return connectDocToRemote(pageId, doc, syncUrl, options);
}

function connectDocToRemote(
  roomName: string,
  doc: Y.Doc,
  syncUrl: string = DEFAULT_SYNC_URL,
  options: RemoteConnectionOptions = {},
): () => void {
  const existing = providers.get(roomName);
  if (existing) {
    existing.refs += 1;
    if (options.onSynced) {
      existing.syncedCallbacks.add(options.onSynced);
      if (existing.synced) queueMicrotask(options.onSynced);
    }
    return () => {
      if (options.onSynced) existing.syncedCallbacks.delete(options.onSynced);
      disconnectFromRemote(roomName);
    };
  }

  remoteEnabled = true;
  setStatus('connecting');
  console.log(`[Sync] Connecting Hocuspocus room "${roomName}" at ${syncUrl}`);
  const syncedCallbacks = new Set<RemoteSyncedListener>();
  if (options.onSynced) syncedCallbacks.add(options.onSynced);
  const entry: RemoteProviderEntry = {
    provider: null as unknown as HocuspocusProvider,
    refs: 1,
    synced: false,
    status: 'connecting',
    unsyncedChanges: 0,
    syncedCallbacks,
  };

  const provider = new HocuspocusProvider({
    url: syncUrl,
    name: roomName,
    document: doc,
    token: currentWorkspaceId,
    onStatus: ({ status }) => {
      switch (status) {
        case WebSocketStatus.Connected:
          entry.status = 'online';
          setStatus('online');
          break;
        case WebSocketStatus.Connecting:
          // Keep the offline state visible while retrying a lost connection.
          if (entry.status !== 'offline' && entry.status !== 'error') entry.status = 'connecting';
          entry.synced = false;
          setStatus('connecting');
          break;
        case WebSocketStatus.Disconnected:
          entry.status = 'offline';
          entry.synced = false;
          setStatus('offline');
          break;
      }
      notifyRoomStatus(roomName);
    },
    onAuthenticationFailed: ({ reason }) => {
      console.error(`[Sync] Hocuspocus authentication failed for ${roomName}:`, reason);
      entry.status = 'error';
      setStatus('error');
      notifyRoomStatus(roomName);
    },
    onClose: ({ event }) => {
      console.warn(`[Sync] Hocuspocus room "${roomName}" closed: ${event.code} ${event.reason}`);
      if (entry.status !== 'error') entry.status = 'offline';
      entry.synced = false;
      notifyRoomStatus(roomName);
    },
    onSynced: ({ state }) => {
      entry.synced = state;
      notifyRoomStatus(roomName);
      if (!state) return;
      entry.syncedCallbacks.forEach((callback) => callback());
    },
    onUnsyncedChanges: ({ number }) => {
      entry.unsyncedChanges = number;
      notifyRoomStatus(roomName);
    },
  });
  entry.provider = provider;

  providers.set(roomName, entry);
  notifyRoomStatus(roomName);

  return () => {
    if (options.onSynced) entry.syncedCallbacks.delete(options.onSynced);
    disconnectFromRemote(roomName);
  };
}

/** Disconnect and destroy the provider for a page */
export function disconnectFromRemote(pageId: string): void {
  const entry = providers.get(pageId);
  if (!entry) return;

  entry.refs -= 1;
  if (entry.refs > 0) return;

  entry.provider.destroy();
  providers.delete(pageId);
  notifyRoomStatus(pageId);

  // Update status based on remaining providers
  if (providers.size === 0) {
    setStatus(remoteEnabled ? 'offline' : 'local');
  }
}

// ── Workspace Tree Sync ────────────────────────────────────────

const WORKSPACE_TREE_MAP = 'workspace-tree';

type WorkspaceTreeListener = (pages: Block[]) => void;

export async function connectWorkspaceTree(
  workspaceId: string,
  syncUrl: string,
  seedPages: Block[],
  onChange: WorkspaceTreeListener,
): Promise<() => void> {
  const roomName = workspaceTreeRoomName(workspaceId);
  let doc = workspaceDocs.get(workspaceId);
  if (!doc) {
    doc = new Y.Doc();
    workspaceDocs.set(workspaceId, doc);
  }

  const tree = getWorkspaceTreeMap(doc);
  if (tree.size === 0 && seedPages.length > 0) {
    doc.transact(() => {
      seedPages.forEach((page) => upsertWorkspaceTreePage(page));
    }, 'workspace-tree-seed');
  }

  const observeTree = (_events: Y.YEvent<Y.AbstractType<unknown>>[], transaction: Y.Transaction) => {
    if (transaction.local) return;
    onChange(readWorkspaceTreePages(workspaceId));
  };

  tree.observeDeep(observeTree);
  const disconnect = connectDocToRemote(roomName, doc, syncUrl);

  return () => {
    tree.unobserveDeep(observeTree);
    disconnect();
  };
}

export function upsertWorkspaceTreePage(page: Block): void {
  if (page.type !== 'page') return;

  const doc = workspaceDocs.get(page.workspace_id);
  if (!doc) return;

  const tree = getWorkspaceTreeMap(doc);
  doc.transact(() => {
    const existing = tree.get(page.id);
    const yPage = existing && typeof existing === 'object' && 'set' in existing
      ? existing as Y.Map<unknown>
      : new Y.Map<unknown>();

    yPage.set('id', page.id);
    yPage.set('parent_id', page.parent_id);
    yPage.set('type', page.type);
    yPage.set('properties', page.properties);
    yPage.set('position', page.position);
    yPage.set('workspace_id', page.workspace_id);
    yPage.set('created_at', page.created_at);
    yPage.set('updated_at', page.updated_at);

    if (!existing) tree.set(page.id, yPage);
  }, 'workspace-tree-upsert');
}

export function deleteWorkspaceTreePage(workspaceId: string, pageId: string): void {
  const doc = workspaceDocs.get(workspaceId);
  if (!doc) return;

  doc.transact(() => {
    getWorkspaceTreeMap(doc).delete(pageId);
  }, 'workspace-tree-delete');
}

export function readWorkspaceTreePages(workspaceId: string): Block[] {
  const doc = workspaceDocs.get(workspaceId);
  if (!doc) return [];

  return Array.from(getWorkspaceTreeMap(doc).values())
    .map(yMapValueToBlock)
    .filter((page): page is Block => Boolean(page))
    .sort((a, b) => a.position - b.position);
}

function workspaceTreeRoomName(workspaceId: string): string {
  return `workspace:${workspaceId}:tree`;
}

function getWorkspaceTreeMap(doc: Y.Doc): Y.Map<Y.Map<unknown>> {
  return doc.getMap(WORKSPACE_TREE_MAP);
}

function yMapValueToBlock(value: unknown): Block | null {
  if (!value || typeof value !== 'object' || !('get' in value)) return null;

  const yPage = value as Y.Map<unknown>;
  const id = yPage.get('id');
  const workspaceId = yPage.get('workspace_id');
  if (typeof id !== 'string' || typeof workspaceId !== 'string') return null;

  return {
    id,
    parent_id: typeof yPage.get('parent_id') === 'string' ? yPage.get('parent_id') as string : null,
    type: 'page',
    properties: typeof yPage.get('properties') === 'string' ? yPage.get('properties') as string : '{}',
    position: typeof yPage.get('position') === 'number' ? yPage.get('position') as number : 0,
    workspace_id: workspaceId,
    created_at: typeof yPage.get('created_at') === 'string' ? yPage.get('created_at') as string : '',
    updated_at: typeof yPage.get('updated_at') === 'string' ? yPage.get('updated_at') as string : '',
  };
}

// ── Local Sync (SQLite ↔ Yjs) ───────────────────────────────────

/**
 * Force-persist the Yjs state for a specific page to SQLite.
 * Call this before app close or page navigation.
 */
export async function persistPageState(pageId: string): Promise<void> {
  // StrictMode cleanup or navigation must wait for SQLite hydration, never save an empty cache entry.
  const loading = loadingDocs.get(pageId);
  if (loading) await loading;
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
 * Called periodically — marks items as synced once Hocuspocus is online.
 */
export async function flushSyncQueue(): Promise<void> {
  try {
    const pending = await bridge.getPendingSyncs();
    if (pending.length === 0) return;

    // If we're online, Hocuspocus is already transmitting Yjs updates.
    // The CRDT state is the source of truth and is being relayed.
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

  await Promise.allSettled(loadingDocs.values());

  // Persist all pending states
  const persistPromises = Array.from(docs.keys()).map(persistPageState);
  await Promise.allSettled(persistPromises);

  // Clear debounce timers
  saveTimers.forEach((timer) => clearTimeout(timer));
  saveTimers.clear();

  // Disconnect providers
  providers.forEach(({ provider }) => provider.destroy());
  providers.clear();
  roomStatusListeners.forEach((listeners) => listeners.forEach((listener) => listener()));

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
