import { useCallback, useEffect, useRef } from 'react';
import { X, FileText, PanelLeftOpen, PanelLeftClose, ChevronDown } from 'lucide-react';
import { useTabStore, type Tab } from '@/stores/tab-store';
import { useBlockStore } from '@/stores/block-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { useUIStore } from '@/stores/ui-store';
import { useShortcutStore, formatBinding } from '@/stores/shortcut-store';
import { useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utils';
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger } from './ui/context-menu';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from './ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip';

export function TabBar() {
  const { tabs, activeTabId, setActiveTab, closeTab, closeOtherTabs, closeAllTabs } = useTabStore();
  const openPage = useBlockStore(s => s.openPage);
  const workspaceId = useWorkspaceStore(s => s.activeWorkspaceId);
  const collapsed = useUIStore(s => s.sidebarCollapsed);
  const overlay = useUIStore(s => s.sidebarOverlayOpen);
  const toggleSidebar = useUIStore(s => s.toggleSidebar);
  const shortcut = useShortcutStore(s => s.shortcuts.find(item => item.id === 'toggleSidebar')?.binding);
  const narrow = useMediaQuery('(max-width: 999px)');
  const hidden = narrow ? !overlay : collapsed;
  const scrollRef = useRef<HTMLDivElement>(null);
  const activate = useCallback((tab: Tab) => {
    setActiveTab(tab.id);
    if (workspaceId) void openPage(workspaceId, tab.pageId);
  }, [openPage, setActiveTab, workspaceId]);
  const syncActive = () => {
    const state = useTabStore.getState();
    const next = state.tabs.find(tab => tab.id === state.activeTabId);
    if (next) activate(next);
    else useBlockStore.getState().setActivePageId(null);
  };
  const close = (id: string) => { closeTab(id); syncActive(); };
  useEffect(() => {
    scrollRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeTabId, tabs.length]);
  return (
    <div className="studio-tabbar flex h-11 min-w-0 items-center bg-[var(--color-bg-secondary)] border-b border-[var(--color-border-subtle)] shrink-0" data-tauri-drag-region>
      <Tooltip><TooltipTrigger asChild>
        <button data-sidebar-toggle aria-label={hidden ? 'Show sidebar' : 'Hide sidebar'} aria-expanded={!hidden} onClick={toggleSidebar} className="studio-icon-button mx-2 shrink-0">{hidden ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}</button>
      </TooltipTrigger><TooltipContent>{hidden ? 'Show' : 'Hide'} sidebar {shortcut && formatBinding(shortcut)}</TooltipContent></Tooltip>
      <div ref={scrollRef} role="tablist" aria-label="Open documents" className="flex flex-1 min-w-0 h-full overflow-x-auto gap-1 py-1" onKeyDown={event => {
        const index = tabs.findIndex(tab => tab.id === activeTabId);
        const next = event.key === 'ArrowRight' ? tabs[(index + 1) % tabs.length] : event.key === 'ArrowLeft' ? tabs[(index - 1 + tabs.length) % tabs.length] : event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs[tabs.length - 1] : undefined;
        if (next) { event.preventDefault(); activate(next); requestAnimationFrame(() => scrollRef.current?.querySelector<HTMLElement>(`[data-tab-id="${next.id}"]`)?.focus()); }
      }}>
        {tabs.map(tab => <ContextMenu key={tab.id}><ContextMenuTrigger asChild>
          <div className={cn('studio-tab group flex shrink-0 items-center rounded-md min-w-[140px] max-w-[230px]', tab.id === activeTabId && 'is-active')} onAuxClick={event => { if (event.button === 1) { event.preventDefault(); close(tab.id); } }}>
            <button role="tab" data-tab-id={tab.id} aria-selected={tab.id === activeTabId} tabIndex={tab.id === activeTabId ? 0 : -1} title={tab.title} onClick={() => activate(tab)} className="flex min-w-0 flex-1 items-center gap-2 h-8 pl-3 text-[13px]">
              {tab.emoji ? <span aria-hidden="true">{tab.emoji}</span> : <FileText size={14} className="shrink-0" />}<span className="truncate">{tab.title}</span>
            </button>
            <button aria-label={`Close ${tab.title}`} onClick={() => close(tab.id)} className="studio-tab-close p-1 mx-1 rounded opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"><X size={13} /></button>
          </div>
        </ContextMenuTrigger><ContextMenuContent>
          <ContextMenuItem onClick={() => close(tab.id)}>Close</ContextMenuItem>
          <ContextMenuItem onClick={() => { closeOtherTabs(tab.id); syncActive(); }}>Close others</ContextMenuItem>
          <ContextMenuSeparator /><ContextMenuItem onClick={() => { closeAllTabs(); syncActive(); }}>Close all</ContextMenuItem>
        </ContextMenuContent></ContextMenu>)}
      </div>
      <DropdownMenu><DropdownMenuTrigger asChild><button aria-label="Open tabs" className="studio-icon-button mx-2 shrink-0"><ChevronDown size={17} /></button></DropdownMenuTrigger><DropdownMenuContent align="end" className="max-h-80 overflow-y-auto min-w-56">
        {tabs.length ? tabs.map(tab => <DropdownMenuItem key={tab.id} onSelect={() => activate(tab)}><FileText size={14} /><span className="truncate max-w-64">{tab.title}</span>{tab.id === activeTabId && <span className="sr-only">Current document</span>}</DropdownMenuItem>) : <div className="p-3 text-xs text-[var(--color-text-secondary)]">No documents open</div>}
      </DropdownMenuContent></DropdownMenu>
    </div>
  );
}
