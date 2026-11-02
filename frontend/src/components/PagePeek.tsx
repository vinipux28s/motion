import { useEffect, useRef } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Maximize2, PanelRight, PanelRightClose, X } from 'lucide-react';
import { BlockEditor } from './BlockEditor';
import { usePeekStore } from '@/stores/peek-store';
import { useBlockStore } from '@/stores/block-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { useMediaQuery } from '@/hooks/use-media-query';

export function PagePeek() {
  const { peek, closePeek, openPeek } = usePeekStore();
  const workspaceId = useWorkspaceStore(s => s.activeWorkspaceId);
  const narrow = useMediaQuery('(max-width: 1199px)');
  const center = narrow || peek?.mode === 'center';
  const trigger = useRef<HTMLElement | null>(null);
  useEffect(() => { if (peek) trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; }, [peek?.pageId]);
  return (
    <Dialog.Root open={!!peek} modal={center} onOpenChange={open => { if (!open) closePeek(); }}>
      <Dialog.Portal>
        {center && <Dialog.Overlay className="fixed inset-0 z-40 bg-black/45" />}
        {peek && <Dialog.Content aria-describedby={undefined} onInteractOutside={event => { if (!center) event.preventDefault(); }} onCloseAutoFocus={event => { event.preventDefault(); trigger.current?.focus(); }} className={center
          ? 'studio-peek fixed z-50 left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(900px,calc(100vw-48px))] h-[min(820px,calc(100dvh-64px))] rounded-[10px] shadow-lg flex flex-col overflow-hidden bg-[var(--color-bg)]'
          : 'studio-peek fixed z-40 right-0 top-0 h-dvh w-[50vw] max-w-[900px] bg-[var(--color-bg)] border-l border-[var(--color-border)] flex flex-col overflow-hidden'}>
          <div className="flex items-center gap-2 border-b border-[var(--color-border-subtle)] px-3 h-11 shrink-0">
            <Dialog.Title className="text-sm font-medium flex-1">Document preview</Dialog.Title>
            {!narrow && <button aria-label={center ? 'Switch to side preview' : 'Switch to centered preview'} className="studio-icon-button" onClick={() => openPeek(peek.pageId, center ? 'side' : 'center')}>{center ? <PanelRight size={16} /> : <PanelRightClose size={16} />}</button>}
            <button aria-label="Open as full page" className="studio-icon-button" onClick={() => { if (workspaceId) void useBlockStore.getState().openPage(workspaceId, peek.pageId); closePeek(); }}><Maximize2 size={16} /></button>
            <Dialog.Close className="studio-icon-button" aria-label="Close preview"><X size={16} /></Dialog.Close>
          </div>
          <div className="flex-1 min-h-0"><BlockEditor pageId={peek.pageId} /></div>
        </Dialog.Content>}
      </Dialog.Portal>
    </Dialog.Root>
  );
}
