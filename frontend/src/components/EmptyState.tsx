import { FileText, Plus } from 'lucide-react';
import { useWorkspaceStore } from '../stores/workspace-store';
import { useBlockStore } from '../stores/block-store';
import { useCallback } from 'react';

import styles from './EmptyState.module.css';

export function EmptyState() {
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const { createBlock, openPage } = useBlockStore();

  const handleCreate = useCallback(async () => {
    if (!activeWorkspaceId) return;
    const page = await createBlock({
      type: 'page',
      properties: { text: 'Untitled' },
      workspaceId: activeWorkspaceId,
    });
    openPage(activeWorkspaceId, page.id);
  }, [activeWorkspaceId, createBlock, openPage]);

  return (
    <div className={styles.container}>
      <div className={styles.content}>
        <div className={styles.iconWrap}>
          <FileText size={48} strokeWidth={1.2} />
        </div>
        <h2 className={styles.title}>Welcome to Motion</h2>
        <p className={styles.subtitle}>
          Select a page from the sidebar, or create a new one to get started.
        </p>
        <button className={styles.createButton} onClick={handleCreate}>
          <Plus size={18} />
          New Page
        </button>
      </div>
    </div>
  );
}
