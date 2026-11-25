/**
 * Bridge layer — all communication with the Rust backend goes through here.
 * Provides a typed, promise-based API over Tauri's `invoke`.
 */
import { invoke } from '@tauri-apps/api/core';
import type { Block, Workspace, Asset, SyncQueueItem } from '../types';

// ── Workspace commands ──────────────────────────────────────────

export async function getWorkspaces(): Promise<Workspace[]> {
  return invoke<Workspace[]>('get_workspaces');
}

export async function createWorkspace(name: string): Promise<Workspace> {
  return invoke<Workspace>('create_workspace', { name });
}

// ── Block commands ──────────────────────────────────────────────

export async function getBlocks(
  workspaceId: string,
  parentId?: string | null,
): Promise<Block[]> {
  return invoke<Block[]>('get_blocks', {
    workspaceId,
    parentId: parentId ?? null,
  });
}

export async function getBlock(id: string): Promise<Block> {
  return invoke<Block>('get_block', { id });
}

export async function getDatabases(workspaceId: string): Promise<Block[]> {
  return invoke<Block[]>('get_databases', { workspaceId });
}

export async function createBlock(params: {
  id?: string;
  parentId?: string | null;
  blockType: string;
  properties: string;
  position: number;
  workspaceId: string;
}): Promise<Block> {
  return invoke<Block>('create_block', {
    id: params.id ?? null,
    parentId: params.parentId ?? null,
    blockType: params.blockType,
    properties: params.properties,
    position: params.position,
    workspaceId: params.workspaceId,
  });
}

export async function updateBlock(params: {
  id: string;
  blockType?: string;
  properties?: string;
  position?: number;
}): Promise<boolean> {
  return invoke<boolean>('update_block', {
    id: params.id,
    blockType: params.blockType ?? null,
    properties: params.properties ?? null,
    position: params.position ?? null,
  });
}

export async function deleteBlock(id: string): Promise<boolean> {
  return invoke<boolean>('delete_block', { id });
}

// ── Search commands ─────────────────────────────────────────────

export async function searchBlocks(
  workspaceId: string,
  query: string,
): Promise<Block[]> {
  return invoke<Block[]>('search_blocks', { workspaceId, query });
}

// ── Asset commands ──────────────────────────────────────────────

export async function saveAsset(params: {
  blockId?: string | null;
  workspaceId: string;
  fileName: string;
  contentType: string;
  data: number[]; // byte array
}): Promise<Asset> {
  return invoke<Asset>('save_asset', {
    blockId: params.blockId ?? null,
    workspaceId: params.workspaceId,
    fileName: params.fileName,
    contentType: params.contentType,
    data: params.data,
  });
}

export async function getAssetPath(params: {
  workspaceId: string;
  assetId: string;
  extension: string;
}): Promise<string> {
  return invoke<string>('get_asset_path', params);
}

// ── Sync commands ───────────────────────────────────────────────

export async function getPendingSyncs(): Promise<SyncQueueItem[]> {
  return invoke<SyncQueueItem[]>('get_pending_syncs');
}

export async function markSynced(ids: number[]): Promise<void> {
  return invoke<void>('mark_synced', { ids });
}

// ── Yjs state commands ──────────────────────────────────────────

export async function saveYjsState(blockId: string, state: Uint8Array): Promise<boolean> {
  return invoke<boolean>('save_yjs_state', state, { headers: { 'x-block-id': blockId } });
}

export async function getYjsState(blockId: string): Promise<Uint8Array | null> {
  const result = await invoke<ArrayBuffer>('get_yjs_state', { blockId });
  return result.byteLength ? new Uint8Array(result) : null;
}
