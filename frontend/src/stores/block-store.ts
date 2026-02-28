import { create } from 'zustand';
import type { Block, BlockProperties, BlockType } from '../types';
import * as bridge from '../lib/tauri-bridge';

interface BlockState {
  /** Map of block id → Block for O(1) lookups */
  blocks: Map<string, Block>;
  /** The currently open page block id */
  activePageId: string | null;
  /** Root-level page blocks (sidebar) */
  pages: Block[];
  /** Search results */
  searchResults: Block[];
  isLoading: boolean;

  // ── Actions ─────────────────────────────────────────────────

  /** Load root pages for a workspace (sidebar) */
  loadPages: (workspaceId: string) => Promise<void>;

  /** Load all children of a block (page content) */
  loadChildren: (workspaceId: string, parentId: string) => Promise<Block[]>;

  /** Set the active page and load its children */
  openPage: (workspaceId: string, pageId: string) => Promise<void>;

  /** Create a new block */
  createBlock: (params: {
    parentId?: string | null;
    type: BlockType;
    properties?: BlockProperties;
    position?: number;
    workspaceId: string;
  }) => Promise<Block>;

  /** Update a block's content */
  updateBlock: (id: string, changes: {
    type?: BlockType;
    properties?: BlockProperties;
    position?: number;
  }) => Promise<void>;

  /** Delete a block (soft-delete) */
  deleteBlock: (id: string) => Promise<void>;

  /** Full-text search */
  search: (workspaceId: string, query: string) => Promise<void>;

  /** Clear search results */
  clearSearch: () => void;

  /** Get children of a block from local cache */
  getChildren: (parentId: string) => Block[];
}

export const useBlockStore = create<BlockState>((set, get) => ({
  blocks: new Map(),
  activePageId: null,
  pages: [],
  searchResults: [],
  isLoading: false,

  loadPages: async (workspaceId: string) => {
    set({ isLoading: true });
    try {
      const pages = await bridge.getBlocks(workspaceId, null);
      const blocks = new Map(get().blocks);
      pages.forEach((p) => blocks.set(p.id, p));
      set({ pages, blocks, isLoading: false });
    } catch (err) {
      console.error('Failed to load pages:', err);
      set({ isLoading: false });
    }
  },

  loadChildren: async (workspaceId: string, parentId: string) => {
    const children = await bridge.getBlocks(workspaceId, parentId);
    const blocks = new Map(get().blocks);
    children.forEach((c) => blocks.set(c.id, c));
    set({ blocks });
    return children;
  },

  openPage: async (workspaceId: string, pageId: string) => {
    set({ activePageId: pageId, isLoading: true });
    try {
      const children = await bridge.getBlocks(workspaceId, pageId);
      const blocks = new Map(get().blocks);
      children.forEach((c) => blocks.set(c.id, c));
      set({ blocks, isLoading: false });
    } catch (err) {
      console.error('Failed to open page:', err);
      set({ isLoading: false });
    }
  },

  createBlock: async (params) => {
    const siblings = get().getChildren(params.parentId ?? '');
    const position = params.position ?? siblings.length;
    const properties = JSON.stringify(params.properties ?? { text: '' });

    const block = await bridge.createBlock({
      parentId: params.parentId,
      blockType: params.type,
      properties,
      position,
      workspaceId: params.workspaceId,
    });

    const blocks = new Map(get().blocks);
    blocks.set(block.id, block);

    // If it's a page, add to pages list
    if (params.type === 'page' && !params.parentId) {
      set((state) => ({
        blocks,
        pages: [...state.pages, block],
      }));
    } else {
      set({ blocks });
    }

    return block;
  },

  updateBlock: async (id: string, changes) => {
    const existing = get().blocks.get(id);
    if (!existing) return;

    const properties = changes.properties
      ? JSON.stringify(changes.properties)
      : undefined;

    await bridge.updateBlock({
      id,
      blockType: changes.type,
      properties,
      position: changes.position,
    });

    // Optimistic update
    const blocks = new Map(get().blocks);
    blocks.set(id, {
      ...existing,
      type: changes.type ?? existing.type,
      properties: properties ?? existing.properties,
      position: changes.position ?? existing.position,
      updated_at: new Date().toISOString(),
    });
    set({ blocks });

    // Update pages list if it's a page
    if (existing.type === 'page') {
      set((state) => ({
        pages: state.pages.map((p) =>
          p.id === id ? (blocks.get(id) ?? p) : p,
        ),
      }));
    }
  },

  deleteBlock: async (id: string) => {
    await bridge.deleteBlock(id);

    const blocks = new Map(get().blocks);
    blocks.delete(id);
    set((state) => ({
      blocks,
      pages: state.pages.filter((p) => p.id !== id),
    }));
  },

  search: async (workspaceId: string, query: string) => {
    if (!query.trim()) {
      set({ searchResults: [] });
      return;
    }
    const results = await bridge.searchBlocks(workspaceId, query);
    set({ searchResults: results });
  },

  clearSearch: () => set({ searchResults: [] }),

  getChildren: (parentId: string) => {
    const blocks = get().blocks;
    return Array.from(blocks.values())
      .filter((b) => b.parent_id === parentId)
      .sort((a, b) => a.position - b.position);
  },
}));
