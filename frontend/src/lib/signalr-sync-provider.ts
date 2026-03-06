/**
 * SignalR Yjs Sync Provider — bridges Yjs documents with the .NET SignalR SyncHub.
 *
 * Protocol:
 * 1. Connects to the SignalR hub at /hubs/sync
 * 2. Joins a workspace group to receive scoped updates
 * 3. Sends incremental Yjs updates via "SendUpdate" hub method
 * 4. Receives remote updates via "ReceiveUpdate" and applies them to the local doc
 * 5. On connect, requests persisted server state via "RequestState" for convergence
 */
import * as signalR from "@microsoft/signalr";
import * as Y from "yjs";

export interface SignalRProviderOptions {
  /** The full SignalR hub URL (e.g., http://localhost:5000/hubs/sync) */
  hubUrl: string;
  /** The workspace GUID the document belongs to */
  workspaceId: string;
  /** The block/page GUID identifying this document */
  blockId: string;
  /** Auto-connect on creation (default: true) */
  autoConnect?: boolean;
  /** Maximum number of connection attempts before giving up (default: 5) */
  maxRetries?: number;
}

export type ProviderStatus = "disconnected" | "connecting" | "connected" | "error";
type StatusListener = (status: ProviderStatus) => void;

/** Exponential backoff retry delays: 2s, 4s, 8s, 16s, 30s */
const RETRY_DELAYS = [2000, 4000, 8000, 16000, 30000];

/**
 * Custom Yjs sync provider that communicates with the .NET SyncHub via SignalR.
 * Replaces y-websocket since y-websocket uses a binary protocol incompatible with SignalR.
 *
 * Gracefully handles missing backend: uses exponential backoff and stops retrying
 * after maxRetries to prevent console spam.
 */
export class SignalRSyncProvider {
  private connection: signalR.HubConnection;
  private doc: Y.Doc;
  private workspaceId: string;
  private blockId: string;
  private updateHandler: ((update: Uint8Array, origin: unknown) => void) | null =
    null;
  private _status: ProviderStatus = "disconnected";
  private statusListeners = new Set<StatusListener>();
  private destroyed = false;
  private retryCount = 0;
  private maxRetries: number;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(doc: Y.Doc, options: SignalRProviderOptions) {
    this.doc = doc;
    this.workspaceId = options.workspaceId;
    this.blockId = options.blockId;
    this.maxRetries = options.maxRetries ?? 5;

    this.connection = new signalR.HubConnectionBuilder()
      .withUrl(options.hubUrl)
      .configureLogging(signalR.LogLevel.None) // suppress internal SignalR logs
      .build();

    // Hub event handlers
    this.connection.on("ReceiveUpdate", (update: { blockId: string; yjsUpdate: string; clientId: string }) => {
      if (update.blockId === this.blockId) {
        const bytes = base64ToUint8Array(update.yjsUpdate);
        Y.applyUpdate(this.doc, bytes, "remote");
      }
    });

    this.connection.on("ReceiveState", (update: { blockId: string; yjsUpdate: string; clientId: string }) => {
      if (update.blockId === this.blockId && update.yjsUpdate) {
        const bytes = base64ToUint8Array(update.yjsUpdate);
        Y.applyUpdate(this.doc, bytes, "remote");
      }
    });

    // Connection lifecycle
    this.connection.onclose(() => {
      if (!this.destroyed) {
        this.setStatus("disconnected");
        this.scheduleRetry();
      }
    });

    // Listen for local Yjs updates and relay to server
    this.updateHandler = (update: Uint8Array, origin: unknown) => {
      if (origin !== "remote" && this._status === "connected") {
        this.sendUpdate(update).catch(() => {
          // Silently ignore send failures — the update is persisted locally
        });
      }
    };
    this.doc.on("update", this.updateHandler);

    if (options.autoConnect !== false) {
      void this.connect();
    }
  }

  /** Current connection status */
  get status(): ProviderStatus {
    return this._status;
  }

  /** Subscribe to status changes. Returns unsubscribe function. */
  onStatusChange(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    return () => this.statusListeners.delete(listener);
  }

  private setStatus(status: ProviderStatus): void {
    if (this._status === status) return;
    this._status = status;
    this.statusListeners.forEach((fn) => fn(status));
  }

  /** Connect to the SignalR hub and join the workspace group */
  async connect(): Promise<void> {
    if (this.destroyed) return;
    // Don't retry if we've exceeded the limit
    if (this.retryCount >= this.maxRetries) {
      this.setStatus("disconnected");
      return;
    }

    this.setStatus("connecting");

    try {
      await this.connection.start();
      this.retryCount = 0; // Reset on successful connection
      this.setStatus("connected");
      await this.joinAndRequestState();
    } catch {
      // Silently handle connection failure — backend likely not running
      this.setStatus("disconnected");
      this.scheduleRetry();
    }
  }

  /** Schedule a retry with exponential backoff */
  private scheduleRetry(): void {
    if (this.destroyed || this.retryCount >= this.maxRetries) return;

    const delay = RETRY_DELAYS[Math.min(this.retryCount, RETRY_DELAYS.length - 1)];
    this.retryCount++;

    if (this.retryCount === 1) {
      console.info(`[Sync] Remote server unreachable — will retry ${this.maxRetries} times with backoff`);
    }

    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.connect();
    }, delay);
  }

  /** Join workspace group and request persisted state for this block */
  private async joinAndRequestState(): Promise<void> {
    try {
      await this.connection.invoke("JoinWorkspace", this.workspaceId);
      await this.connection.invoke("RequestState", this.blockId);
    } catch {
      // Silently handle — server may not support these methods yet
    }
  }

  /** Send a Yjs update to the hub */
  private async sendUpdate(update: Uint8Array): Promise<void> {
    await this.connection.invoke("SendUpdate", this.workspaceId, {
      blockId: this.blockId,
      yjsUpdate: uint8ArrayToBase64(update),
      clientId: this.doc.clientID.toString(),
    });
  }

  /** Disconnect from the hub */
  async disconnect(): Promise<void> {
    try {
      if (this.connection.state === signalR.HubConnectionState.Connected) {
        await this.connection.invoke("LeaveWorkspace", this.workspaceId);
      }
      await this.connection.stop();
    } catch {
      // Ignore disconnect errors
    }
    this.setStatus("disconnected");
  }

  /** Permanently destroy this provider */
  async destroy(): Promise<void> {
    this.destroyed = true;
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.updateHandler) {
      this.doc.off("update", this.updateHandler);
      this.updateHandler = null;
    }
    this.statusListeners.clear();
    await this.disconnect();
  }
}

// ── Base64 Utilities ─────────────────────────────────────────────

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
