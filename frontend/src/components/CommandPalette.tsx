import { useEffect, useMemo, useRef, useState } from 'react';
import { Command } from 'cmdk';
import { FileText, Plus, Search, Settings, Sun, Moon, Focus, AlertCircle } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog';
import { Kbd } from './ui/kbd';
import { useUIStore } from '@/stores/ui-store';
import { useBlockStore } from '@/stores/block-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { useShortcutStore, formatBinding } from '@/stores/shortcut-store';
import * as bridge from '@/lib/tauri-bridge';
import type { Block } from '@/types';

function title(block: Block) {
  try { return String(JSON.parse(block.properties).text || 'Untitled'); }
  catch { return 'Untitled'; }
}
interface SearchResult { page: Block; path: string; snippet?: string }

export function CommandPalette() {
  const open = useUIStore(s => s.commandPaletteOpen);
  const setOpen = useUIStore(s => s.setCommandPaletteOpen);
  const workspaceId = useWorkspaceStore(s => s.activeWorkspaceId);
  const workspace = useWorkspaceStore(s => s.workspaces.find(w => w.id === s.activeWorkspaceId));
  const blocks = useBlockStore(s => s.blocks);
  const shortcuts = useShortcutStore(s => s.shortcuts);
  const binding = (id: string) => shortcuts.find(s => s.id === id)?.binding;
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const trigger = useRef<HTMLElement | null>(null);
  const pages = useMemo(() => Array.from(blocks.values()).filter(b => b.type === 'page' && b.workspace_id === workspaceId), [blocks, workspaceId]);
  useEffect(() => {
    if (open) {
      trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setQuery(''); setError('');
    }
  }, [open]);
  useEffect(() => {
    if (!open || !workspaceId || !query.trim()) { setResults([]); setLoading(false); return; }
    let cancelled = false;
    setLoading(true); setError(''); setResults([]);
    const timer = setTimeout(async () => {
      try {
        const matches = await bridge.searchBlocks(workspaceId, query.trim());
        const cache = new Map(blocks);
        const documents = new Map<string, SearchResult>();
        for (const match of matches) {
          cache.set(match.id, match);
          let current: Block | undefined = match;
          const ancestors: Block[] = [];
          const seen = new Set<string>();
          while (current && !seen.has(current.id) && seen.size < 30) {
            seen.add(current.id);
            if (current.type === 'page') ancestors.unshift(current);
            if (!current.parent_id) break;
            const parent: Block = cache.get(current.parent_id) ?? await bridge.getBlock(current.parent_id);
            if (!parent || parent.workspace_id !== workspaceId) break;
            cache.set(parent.id, parent); current = parent;
          }
          const page = ancestors[ancestors.length - 1];
          if (page && !documents.has(page.id)) documents.set(page.id, {
            page, path: [workspace?.name, ...ancestors.slice(0, -1).map(title)].filter(Boolean).join(' / '),
            snippet: match.type !== 'page' ? title(match).slice(0, 160) : undefined,
          });
        }
        if (!cancelled) setResults([...documents.values()]);
      } catch { if (!cancelled) setError('Couldn’t search your documents. Try again.'); }
      finally { if (!cancelled) setLoading(false); }
    }, 180);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [open, query, workspaceId, workspace?.name, blocks, retry]);
  const actions = [
    { label: 'New page', icon: Plus, shortcut: binding('newPage'), run: async () => {
      if (!workspaceId) return;
      const page = await useBlockStore.getState().createBlock({ type: 'page', properties: { text: 'Untitled' }, workspaceId });
      await useBlockStore.getState().openPage(workspaceId, page.id);
    } },
    { label: 'Settings', icon: Settings, run: () => useUIStore.getState().openSettings() },
    { label: 'Toggle focus mode', icon: Focus, run: () => useUIStore.getState().toggleFocusMode() },
    { label: 'Dark theme', icon: Moon, run: () => useUIStore.getState().setTheme('dark') },
    { label: 'Light theme', icon: Sun, run: () => useUIStore.getState().setTheme('light') },
  ].filter(a => a.label.toLowerCase().includes(query.toLowerCase()));
  const visible: SearchResult[] = query.trim() ? results : pages.map(page => ({ page, path: workspace?.name ?? '' }));
  const openDocument = async (result: SearchResult) => {
    if (!workspaceId) return;
    useBlockStore.setState(s => ({ blocks: new Map(s.blocks).set(result.page.id, result.page) }));
    setOpen(false);
    await useBlockStore.getState().openPage(workspaceId, result.page.id);
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent aria-label="Search and commands" className="studio-command max-w-[640px] p-0 gap-0 overflow-hidden" onCloseAutoFocus={event => {
        event.preventDefault(); trigger.current?.focus();
      }}>
        <DialogTitle className="sr-only">Search and commands</DialogTitle>
        <DialogDescription className="sr-only">Search local documents or choose a workspace command.</DialogDescription>
        <Command shouldFilter={false} loop label="Search documents and commands">
          <div className="flex items-center gap-3 border-b border-[var(--color-border)] px-4 py-4 pr-12">
            <Search size={18} className="text-[var(--color-accent)]" />
            <Command.Input autoFocus value={query} onValueChange={setQuery} aria-label="Search documents and commands" placeholder="Search documents and commands…" className="w-full bg-transparent text-sm outline-none" />
          </div>
          <Command.List className="max-h-[min(440px,60vh)] overflow-y-auto p-2">
            {actions.length > 0 && <Command.Group heading="Commands">
              {actions.map(action => <Command.Item key={action.label} value={`action-${action.label}`} onSelect={() => {
                Promise.resolve(action.run()).then(() => setOpen(false)).catch(() => setError('Couldn’t complete that action. Try again.'));
              }} className="studio-command-item">
                <action.icon size={16} /><span className="flex-1">{action.label}</span>
                {action.shortcut && <Kbd>{formatBinding(action.shortcut)}</Kbd>}
              </Command.Item>)}
            </Command.Group>}
            <Command.Group heading={query ? 'Document matches' : 'Documents'}>
              {loading ? <div className="p-3 space-y-2" role="status" aria-label="Searching documents"><div className="studio-skeleton h-9" /><div className="studio-skeleton h-9" /></div>
                : visible.map(result => <Command.Item key={result.page.id} value={`page-${result.page.id}`} onSelect={() => void openDocument(result)} className="studio-command-item items-start">
                  <FileText size={16} className="mt-1 shrink-0" />
                  <div className="min-w-0"><div className="truncate font-medium">{title(result.page)}</div><div className="text-xs text-[var(--color-text-secondary)] truncate">{result.path}</div>{result.snippet && <p className="text-xs mt-1 text-[var(--color-text-secondary)] line-clamp-2">{result.snippet}</p>}</div>
                </Command.Item>)}
              {!loading && !error && !visible.length && <p className="px-3 py-5 text-sm text-[var(--color-text-secondary)]">{query ? 'No documents match. Try a different word.' : 'Create a page to start your workspace.'}</p>}
            </Command.Group>
            {error && <div role="alert" className="flex gap-2 p-3 text-sm text-[var(--color-danger)]"><AlertCircle size={16} /><span>{error}</span><button onClick={() => setRetry(n => n + 1)} className="underline">Retry</button></div>}
          </Command.List>
          <div className="border-t border-[var(--color-border-subtle)] px-4 py-3 text-xs text-[var(--color-text-secondary)] flex items-center gap-3"><span><Kbd>↑ ↓</Kbd> Navigate</span><span><Kbd>Enter</Kbd> Open</span><span className="ml-auto">Searches this workspace</span></div>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
