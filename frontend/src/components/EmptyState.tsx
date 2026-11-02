import { useState } from 'react';
import { Plus, Search, FileText, LayoutTemplate, ArrowUpRight } from 'lucide-react';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { useBlockStore } from '@/stores/block-store';
import { useRecentsStore } from '@/stores/recents-store';
import { useUIStore } from '@/stores/ui-store';
import { useShortcutStore, formatBinding } from '@/stores/shortcut-store';
import { TemplatePicker } from './TemplatePicker';
import { Button } from './ui/button';
import { Kbd } from './ui/kbd';
import type { PageTemplate } from '@/lib/page-templates';

export function EmptyState() {
  const workspaceId = useWorkspaceStore(s => s.activeWorkspaceId);
  const workspace = useWorkspaceStore(s => s.workspaces.find(w => w.id === workspaceId));
  const { pages, blocks, isLoading, createBlock, openPage } = useBlockStore();
  const recentIds = useRecentsStore(s => s.recentPageIds);
  const shortcuts = useShortcutStore(s => s.shortcuts);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const empty = !pages.length;
  const recent = recentIds.map(id => blocks.get(id)).filter(page => page?.workspace_id === workspaceId && page.type === 'page').slice(0, 5);
  const create = async (template?: PageTemplate) => {
    if (!workspaceId || creating) return;
    setCreating(true); setError('');
    try {
      const page = await createBlock({ type: 'page', workspaceId, properties: { text: template?.name ?? 'Untitled', ...(template ? { emoji: template.emoji, content: template.content } : {}) } });
      await openPage(workspaceId, page.id);
    } catch { setError('Couldn’t create a page. Your existing documents are safe. Try again.'); }
    finally { setCreating(false); }
  };
  if (isLoading || !workspaceId) return <div className="studio-empty mx-auto w-full max-w-[600px] p-8 space-y-4" role="status" aria-label="Loading workspace"><div className="studio-skeleton h-8 w-48" /><div className="studio-skeleton h-20" /></div>;
  return (
    <div className="studio-empty overflow-y-auto flex-1">
      <div className="mx-auto max-w-[640px] px-8 py-16">
        <div className="flex items-center gap-3 mb-8"><FileText size={24} className="text-[var(--color-accent)]" /><span className="text-sm text-[var(--color-text-secondary)]">{workspace?.name ?? 'Motion'}</span></div>
        <h1 className="text-[32px] font-semibold leading-tight tracking-tight">{empty ? 'Make room for your ideas.' : 'Pick up where you left off.'}</h1>
        <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed mt-4 max-w-md">{empty ? 'Start with a blank page or a template. Your writing stays available on this device, even offline.' : 'Open a recent document, find a page, or start something new.'}</p>
        <div className="flex flex-wrap items-center gap-3 mt-7">
          <Button onClick={() => void create()} disabled={creating}><Plus size={16} className="mr-2" />{creating ? 'Creating…' : 'New page'}</Button>
          {empty ? <Button variant="outline" onClick={() => setTemplatesOpen(true)}><LayoutTemplate size={16} className="mr-2" />Choose a template</Button> : <Button variant="outline" onClick={() => useUIStore.getState().setCommandPaletteOpen(true)}><Search size={16} className="mr-2" />Find a document</Button>}
        </div>
        {error && <p role="alert" className="text-sm text-[var(--color-danger)] mt-4">{error} <button onClick={() => void create()} className="underline">Retry</button></p>}
        {!empty && <section className="mt-12"><h2 className="text-sm font-semibold mb-3">Recent documents</h2><div className="divide-y divide-[var(--color-border-subtle)]">{(recent.length ? recent : pages.slice(0, 5)).map(page => {
          if (!page) return null;
          let name = 'Untitled'; try { name = JSON.parse(page.properties).text || name; } catch { /* Plain fallback for old metadata. */ }
          return <button key={page.id} className="w-full py-3 flex items-center gap-3 text-sm text-left hover:text-[var(--color-accent)]" onClick={() => void openPage(workspaceId, page.id)}><FileText size={16} /><span className="truncate flex-1">{name}</span><ArrowUpRight size={15} /></button>;
        })}</div></section>}
        <div className="flex flex-wrap gap-4 text-xs text-[var(--color-text-secondary)] mt-10">{['commandPalette', 'newPage'].map(id => { const shortcut = shortcuts.find(s => s.id === id); return shortcut && <span key={id} className="flex items-center gap-2"><Kbd>{formatBinding(shortcut.binding)}</Kbd>{id === 'commandPalette' ? 'Search and commands' : 'New page'}</span>; })}</div>
      </div>
      <TemplatePicker open={templatesOpen} onOpenChange={setTemplatesOpen} onSelect={template => void create(template)} />
    </div>
  );
}
