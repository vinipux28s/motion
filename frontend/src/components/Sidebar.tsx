import { useEffect, useState, useCallback } from 'react';
import { useWorkspaceStore } from '../stores/workspace-store';
import { useBlockStore } from '../stores/block-store';
import { Plus, Search, FileText, Settings, Trash2 } from 'lucide-react';
import type { Block, BlockProperties } from '../types';

import styles from './Sidebar.module.css';

export function Sidebar() {
  const { workspaces, activeWorkspaceId, loadWorkspaces, createWorkspace, setActiveWorkspace } =
    useWorkspaceStore();
  const { pages, activePageId, loadPages, openPage, createBlock, deleteBlock, searchResults, search, clearSearch } =
    useBlockStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [isCreatingPage, setIsCreatingPage] = useState(false);

  // Bootstrap: load workspaces on mount
  useEffect(() => {
    loadWorkspaces();
  }, [loadWorkspaces]);

  // Load pages when workspace changes
  useEffect(() => {
    if (activeWorkspaceId) {
      loadPages(activeWorkspaceId);
    }
  }, [activeWorkspaceId, loadPages]);

  // Create default workspace if none exist
  useEffect(() => {
    if (workspaces.length === 0 && !useWorkspaceStore.getState().isLoading) {
      // Small delay to avoid race with initial load
      const timer = setTimeout(async () => {
        if (useWorkspaceStore.getState().workspaces.length === 0) {
          await createWorkspace('My Workspace');
        }
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [workspaces.length, createWorkspace]);

  const handleSearch = useCallback(
    (value: string) => {
      setSearchQuery(value);
      if (activeWorkspaceId) {
        if (value.trim()) {
          search(activeWorkspaceId, value);
        } else {
          clearSearch();
        }
      }
    },
    [activeWorkspaceId, search, clearSearch],
  );

  const handleCreatePage = useCallback(async () => {
    if (!activeWorkspaceId || isCreatingPage) return;
    setIsCreatingPage(true);
    try {
      const page = await createBlock({
        type: 'page',
        properties: { text: 'Untitled' },
        workspaceId: activeWorkspaceId,
      });
      openPage(activeWorkspaceId, page.id);
    } finally {
      setIsCreatingPage(false);
    }
  }, [activeWorkspaceId, isCreatingPage, createBlock, openPage]);

  const handleDeletePage = useCallback(
    async (e: React.MouseEvent, pageId: string) => {
      e.stopPropagation();
      await deleteBlock(pageId);
    },
    [deleteBlock],
  );

  const getPageTitle = (page: Block): string => {
    try {
      const props: BlockProperties = JSON.parse(page.properties);
      return props.text || 'Untitled';
    } catch {
      return 'Untitled';
    }
  };

  const displayItems = searchQuery.trim() ? searchResults : pages;

  return (
    <aside className={styles.sidebar}>
      {/* ── Workspace header ──────────────────────────────────── */}
      <div className={styles.header}>
        <select
          className={styles.workspaceSelect}
          value={activeWorkspaceId ?? ''}
          onChange={(e) => setActiveWorkspace(e.target.value)}
        >
          {workspaces.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
        <button className={styles.iconButton} title="Settings">
          <Settings size={16} />
        </button>
      </div>

      {/* ── Search ────────────────────────────────────────────── */}
      <div className={styles.searchBox}>
        <Search size={14} className={styles.searchIcon} />
        <input
          type="text"
          placeholder="Search…"
          value={searchQuery}
          onChange={(e) => handleSearch(e.target.value)}
          className={styles.searchInput}
        />
      </div>

      {/* ── Page list ─────────────────────────────────────────── */}
      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <span>Pages</span>
          <button
            className={styles.iconButton}
            onClick={handleCreatePage}
            disabled={isCreatingPage}
            title="New page"
          >
            <Plus size={16} />
          </button>
        </div>

        <nav className={styles.pageList}>
          {displayItems.map((page) => (
            <button
              key={page.id}
              className={`${styles.pageItem} ${page.id === activePageId ? styles.active : ''}`}
              onClick={() => activeWorkspaceId && openPage(activeWorkspaceId, page.id)}
            >
              <FileText size={14} className={styles.pageIcon} />
              <span className={styles.pageTitle}>{getPageTitle(page)}</span>
              <button
                className={styles.deleteButton}
                onClick={(e) => handleDeletePage(e, page.id)}
                title="Delete page"
              >
                <Trash2 size={12} />
              </button>
            </button>
          ))}

          {displayItems.length === 0 && (
            <div className={styles.emptyState}>
              {searchQuery ? 'No results found' : 'No pages yet'}
            </div>
          )}
        </nav>
      </div>
    </aside>
  );
}
