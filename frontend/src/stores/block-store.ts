import { create } from 'zustand';
import type { Block, BlockProperties, BlockType } from '../types';
import * as bridge from '../lib/tauri-bridge';
import { trackLocalWrite } from '../lib/local-persistence';
import {
  deleteWorkspaceTreePage,
  readWorkspaceTreePages,
  upsertWorkspaceTreePage,
} from '../lib/sync-engine';

interface BlockState {
  /** Map of block id → Block for O(1) lookups */
  blocks: Map<string, Block>;
  /** The currently open page block id */
  activePageId: string | null;
  /** Root-level page blocks (sidebar) */
  pages: Block[];
  /** Child pages by parent page id */
  childPages: Map<string, Block[]>;
  /** Set of page ids whose children have been loaded */
  expandedLoaded: Set<string>;
  /** Set of page ids whose content has been fully loaded from DB */
  contentLoaded: Set<string>;
  /** Search results */
  searchResults: Block[];
  isLoading: boolean;

  // ── Actions ─────────────────────────────────────────────────

  /** Load root pages for a workspace (sidebar) */
  loadPages: (workspaceId: string) => Promise<void>;

  /** Load child pages for a parent page (lazy, for tree expand) */
  loadChildPages: (workspaceId: string, parentId: string) => Promise<Block[]>;

  /** Load all children of a block (page content) */
  loadChildren: (workspaceId: string, parentId: string) => Promise<Block[]>;

  /** Set the active page and load its children */
  openPage: (workspaceId: string, pageId: string) => Promise<void>;

  /** Set active page when workspace context is unavailable, e.g. deep links */
  setActivePageId: (pageId: string | null) => void;

  /** Create a new block */
  createBlock: (params: {
    id?: string;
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

  /** Apply remotely synced page tree metadata */
  applyWorkspaceTreePages: (workspaceId: string, pages: Block[]) => void;

  /** Full-text search */
  search: (workspaceId: string, query: string) => Promise<void>;

  /** Clear search results */
  clearSearch: () => void;

  /** Get children of a block from local cache */
  getChildren: (parentId: string) => Block[];

  /** Build breadcrumb chain from current page up to root */
  getBreadcrumbs: (pageId: string) => Block[];
}

export const useBlockStore = create<BlockState>((set, get) => ({
  blocks: new Map(),
  activePageId: null,
  pages: [],
  childPages: new Map(),
  expandedLoaded: new Set(),
  contentLoaded: new Set(),
  searchResults: [],
  isLoading: false,

  loadPages: async (workspaceId: string) => {
    set({ isLoading: true });
    try {
      const pages = await bridge.getBlocks(workspaceId, null);
      const syncedPages = readWorkspaceTreePages(workspaceId);
      const visiblePages = syncedPages.length > 0 ? syncedPages.filter((page) => !page.parent_id) : pages;
      const blocks = new Map(get().blocks);
      [...pages, ...syncedPages].forEach((p) => blocks.set(p.id, p));
      set({ pages: visiblePages, blocks, isLoading: false });
    } catch (err) {
      console.error('Failed to load pages:', err);
      set({ isLoading: false });
    }
  },

  loadChildPages: async (workspaceId: string, parentId: string) => {
    try {
      const children = await bridge.getBlocks(workspaceId, parentId);
      const syncedChildren = readWorkspaceTreePages(workspaceId).filter((page) => page.parent_id === parentId);
      // Filter only page-type children
      const subPages = syncedChildren.length > 0 ? syncedChildren : children.filter((c) => c.type === 'page');
      const blocks = new Map(get().blocks);
      [...children, ...syncedChildren].forEach((c) => blocks.set(c.id, c));

      const childPages = new Map(get().childPages);
      childPages.set(parentId, subPages);

      const expandedLoaded = new Set(get().expandedLoaded);
      expandedLoaded.add(parentId);

      set({ blocks, childPages, expandedLoaded });
      return subPages;
    } catch (err) {
      console.error('Failed to load child pages:', err);
      return [];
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
    set({ activePageId: pageId });
    // Persist last visited page
    localStorage.setItem('motion-last-page', JSON.stringify({ workspaceId, pageId }));

    // Skip DB fetch if content was already loaded (instant tab switch)
    if (get().contentLoaded.has(pageId)) {
      set({ isLoading: false });
      return;
    }

    set({ isLoading: true });
    try {
      const children = await bridge.getBlocks(workspaceId, pageId);
      const blocks = new Map(get().blocks);
      children.forEach((c) => blocks.set(c.id, c));

      // Also cache child pages for sidebar tree
      const subPages = children.filter((c) => c.type === 'page');
      const childPages = new Map(get().childPages);
      childPages.set(pageId, subPages);
      const expandedLoaded = new Set(get().expandedLoaded);
      expandedLoaded.add(pageId);

      // Mark page content as loaded so future switches are instant
      const contentLoaded = new Set(get().contentLoaded);
      contentLoaded.add(pageId);

      set({ blocks, childPages, expandedLoaded, contentLoaded, isLoading: false });
    } catch (err) {
      console.error('Failed to open page:', err);
      set({ isLoading: false });
    }
  },

  setActivePageId: (pageId) => set({ activePageId: pageId }),

  createBlock: async (params) => {
    const id = params.id ?? crypto.randomUUID();
    const siblings = get().getChildren(params.parentId ?? '');
    const position = params.position ?? siblings.length;
    const properties = JSON.stringify(params.properties ?? { text: '' });

    const block = await trackLocalWrite(params.type === 'page' ? id : params.parentId ?? id, `create:${id}`, () => bridge.createBlock({
      id,
      parentId: params.parentId,
      blockType: params.type,
      properties,
      position,
      workspaceId: params.workspaceId,
    }));

    const blocks = new Map(get().blocks);
    blocks.set(block.id, block);

    if (params.type === 'page') {
      upsertWorkspaceTreePage(block);

      if (!params.parentId) {
        // Root-level page → add to pages list
        set((state) => ({
          blocks,
          pages: [...state.pages, block],
        }));
      } else {
        // Sub-page → add to childPages cache
        const childPages = new Map(get().childPages);
        const existing = childPages.get(params.parentId) ?? [];
        childPages.set(params.parentId, [...existing, block]);
        set({ blocks, childPages });
      }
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

    // Apply metadata immediately; a failed disk write must not discard in-memory edits.
    const blocks = new Map(get().blocks);
    const updated = {
      ...existing,
      type: changes.type ?? existing.type,
      properties: properties ?? existing.properties,
      position: changes.position ?? existing.position,
      updated_at: new Date().toISOString(),
    };
    blocks.set(id, updated);
    set({ blocks });

    const pageId = existing.type === 'page' ? id : existing.parent_id ?? id;
    void trackLocalWrite(pageId, `metadata:${id}`, () => bridge.updateBlock({
      id, blockType: changes.type, properties, position: changes.position,
    })).catch(() => {});

    // Update pages list if it's a root page
    if (existing.type === 'page' && !existing.parent_id) {
      upsertWorkspaceTreePage(updated);
      set((state) => ({
        pages: state.pages.map((p) => (p.id === id ? updated : p)),
      }));
    }

    // Update childPages cache if it's a sub-page
    if (existing.type === 'page' && existing.parent_id) {
      upsertWorkspaceTreePage(updated);
      const childPages = new Map(get().childPages);
      const siblings = childPages.get(existing.parent_id);
      if (siblings) {
        childPages.set(
          existing.parent_id,
          siblings.map((p) => (p.id === id ? updated : p)),
        );
        set({ childPages });
      }
    }
  },

  deleteBlock: async (id: string) => {
    const block = get().blocks.get(id);
    await bridge.deleteBlock(id);
    if (block?.type === 'page') {
      deleteWorkspaceTreePage(block.workspace_id, id);
    }

    const blocks = new Map(get().blocks);
    blocks.delete(id);

    // Remove from childPages cache
    const childPages = new Map(get().childPages);
    if (block?.parent_id) {
      const siblings = childPages.get(block.parent_id);
      if (siblings) {
        childPages.set(
          block.parent_id,
          siblings.filter((p) => p.id !== id),
        );
      }
    }
    // Also remove any cached children of the deleted page
    childPages.delete(id);

    set((state) => ({
      blocks,
      pages: state.pages.filter((p) => p.id !== id),
      childPages,
      // If the deleted page was active, clear selection
      activePageId: state.activePageId === id ? null : state.activePageId,
    }));
  },

  applyWorkspaceTreePages: (workspaceId, syncedPages) => {
    set((state) => {
      const syncedIds = new Set(syncedPages.map((page) => page.id));
      const blocks = new Map(state.blocks);

      for (const block of blocks.values()) {
        if (block.workspace_id === workspaceId && block.type === 'page' && !syncedIds.has(block.id)) {
          blocks.delete(block.id);
        }
      }

      syncedPages.forEach((page) => blocks.set(page.id, page));

      const childPages = new Map(state.childPages);
      for (const [parentId] of childPages) {
        const parent = blocks.get(parentId);
        if (parent?.workspace_id === workspaceId) {
          childPages.delete(parentId);
        }
      }

      const rootPages: Block[] = [];
      const groupedChildren = new Map<string, Block[]>();
      syncedPages.forEach((page) => {
        if (!page.parent_id) {
          rootPages.push(page);
          return;
        }

        const existing = groupedChildren.get(page.parent_id) ?? [];
        existing.push(page);
        groupedChildren.set(page.parent_id, existing);
      });

      groupedChildren.forEach((children, parentId) => {
        childPages.set(parentId, children.sort((a, b) => a.position - b.position));
      });

      const activePage = state.activePageId ? state.blocks.get(state.activePageId) : null;

      return {
        blocks,
        pages: rootPages.sort((a, b) => a.position - b.position),
        childPages,
        activePageId: activePage?.workspace_id === workspaceId && activePage.type === 'page' && !syncedIds.has(activePage.id)
          ? null
          : state.activePageId,
      };
    });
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

  getBreadcrumbs: (pageId: string) => {
    const blocks = get().blocks;
    const chain: Block[] = [];
    let current = blocks.get(pageId);

    // Walk up the parent chain (max 20 levels to prevent infinite loop)
    let safety = 0;
    while (current && safety < 20) {
      chain.unshift(current);
      if (!current.parent_id) break;
      current = blocks.get(current.parent_id);
      safety++;
    }

    return chain;
  },
}));
