import { DOMSerializer, type Node as PMNode } from '@tiptap/pm/model';
import { Plugin, Selection, type Transaction } from '@tiptap/pm/state';
import { type EditorView, type NodeView, type NodeViewConstructor } from '@tiptap/pm/view';
import { addRowAfter, addColumnAfter, deleteRow, deleteColumn, isInTable } from '@tiptap/pm/tables';
import { convertFileSrc, isTauri } from '@tauri-apps/api/core';
import { openUrl } from '@tauri-apps/plugin-opener';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { initProseMirrorDoc } from 'y-prosemirror';
import { useBlockStore } from '@/stores/block-store';
import { useUIStore } from '@/stores/ui-store';
import { getOrCreateDoc, getXmlFragment, connectToRemote } from './sync-engine';
import { saveAsset } from './tauri-bridge';
import { safeWebUrl, videoEmbedUrl } from './editor-rich-schema';

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const dom = document.createElement(tag);
  dom.className = className;
  if (text) dom.textContent = text;
  return dom;
}
function controlButton(label: string, action: () => void) {
  const button = element('button', '', label);
  button.type = 'button';
  button.addEventListener('click', action);
  return button;
}
function field(form: HTMLElement, label: string, value: string, placeholder = '') {
  const input = element('input');
  input.setAttribute('aria-label', label);
  input.value = value;
  input.placeholder = placeholder || label;
  form.appendChild(input);
  return input;
}
function openExternal(href: string) {
  const url = safeWebUrl(href);
  if (isTauri()) void openUrl(url);
  else window.open(url, '_blank', 'noopener,noreferrer');
}

function renderMediaPreview(node: PMNode, body: HTMLElement, error: (message: string) => void) {
  const kind = String(node.attrs.kind);
  let src = '';
  try { src = node.attrs.localPath ? convertFileSrc(node.attrs.localPath) : safeWebUrl(node.attrs.src); }
  catch { error('This URL is not supported. Use a web URL.'); }
  if (!src) { body.appendChild(element('div', 'motion-media-placeholder', `Add ${kind === 'embed' ? 'a website' : kind.replace('_', ' ')} using a URL${['image', 'video', 'audio', 'file'].includes(kind) ? ' or upload a file' : ''}.`)); return; }
  if (kind === 'image') {
    const image = element('img'); image.src = src; image.alt = node.attrs.caption || node.attrs.name || 'Page image';
    image.addEventListener('error', () => error('The image could not be loaded. Check its URL or local file.'));
    body.appendChild(image);
  } else if (kind === 'audio' || (kind === 'video' && (node.attrs.localPath || !videoEmbedUrl(src)))) {
    const player = element(kind === 'audio' ? 'audio' : 'video');
    player.controls = true; player.preload = 'metadata'; player.src = src;
    player.addEventListener('error', () => error('This media could not be loaded. Check its URL or local file.'));
    body.appendChild(player);
  } else if (kind === 'embed' || kind === 'video') {
    if (kind === 'embed' && new URL(src).origin === window.location.origin) {
      error('This page cannot embed itself. Choose an external website.');
      return;
    }
    const frame = element('iframe');
    frame.src = kind === 'video' ? videoEmbedUrl(src)! : src;
    frame.title = node.attrs.caption || (kind === 'video' ? 'Video embed' : 'Website embed');
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups allow-presentation');
    frame.setAttribute('allow', 'fullscreen; picture-in-picture');
    frame.referrerPolicy = 'strict-origin-when-cross-origin'; frame.loading = 'lazy';
    body.append(frame, controlButton('Open website', () => openExternal(src)));
    if (kind === 'embed') body.appendChild(element('small', '', 'Some websites block embedded views. Use Open website to visit them.'));
  } else {
    const link = element('a', 'motion-link-card');
    link.href = src; link.target = '_blank'; link.rel = 'noopener noreferrer';
    link.textContent = kind === 'file' ? `↓ ${node.attrs.name || 'Download file'}` : node.attrs.caption || new URL(src).hostname;
    if (kind === 'file') link.download = node.attrs.name || 'file';
    else link.addEventListener('click', event => { event.preventDefault(); openExternal(src); });
    body.appendChild(link);
    if (kind === 'web_bookmark') body.appendChild(element('small', '', src));
  }
  if (node.attrs.caption && kind !== 'web_bookmark') body.appendChild(element('p', 'motion-media-caption', node.attrs.caption));
}

export function createRichViews(workspaceId: string, pageId: string, commit: (view: EditorView, tr: Transaction) => void) {
  const refreshers = new Set<() => void>();
  const construct: NodeViewConstructor = (initial, view, getPos): NodeView => {
    let node = initial;
    let disposed = false;
    let cleanupSource: (() => void) | null = null;
    let linkedSource = '';
    const dom = element('div', 'motion-rich-block');
    const instanceId = crypto.randomUUID();
    dom.dataset.richView = instanceId;
    const controls = element('fieldset', 'motion-block-controls');
    controls.contentEditable = 'false';
    const body = element('div', 'motion-rich-body');
    const message = element('div', 'motion-rich-message');
    message.setAttribute('role', 'status');
    let contentDOM: HTMLElement | undefined;
    let editing = !(initial.type.name === 'media' ? initial.attrs.src || initial.attrs.localPath : initial.attrs.kind === 'button' ? initial.attrs.url : initial.attrs.kind === 'synced_block' ? initial.attrs.sourceBlockId : false);
    const edit = controlButton('Edit', () => {
      editing = !editing;
      controls.hidden = !editing;
      if (editing) controls.querySelector<HTMLInputElement>('input, select')?.focus();
    });
    edit.className = 'motion-rich-edit';
    const setAttrs = (attrs: Record<string, unknown>) => {
      const pos = getPos();
      if (pos === undefined || !view.editable || disposed) return;
      if (node.isAtom) editing = false;
      view.dispatch(view.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...attrs }));
    };
    const error = (text: string) => { message.textContent = text; };
    const runTable = (command: typeof addRowAfter) => {
      const pos = getPos();
      if (pos === undefined || !view.editable) return;
      if (!isInTable(view.state)) view.dispatch(view.state.tr.setSelection(Selection.near(view.state.doc.resolve(pos + 4))));
      command(view.state, tr => commit(view, tr));
    };

    if (node.type.name === 'table') {
      const table = element('table');
      contentDOM = element('tbody');
      table.appendChild(contentDOM);
      controls.append(controlButton('+ Row', () => runTable(addRowAfter)), controlButton('+ Column', () => runTable(addColumnAfter)), controlButton('Remove row', () => runTable(deleteRow)), controlButton('Remove column', () => runTable(deleteColumn)));
      dom.append(controls, table);
    } else if (node.type.name === 'toggle') {
      contentDOM = element('div', 'motion-toggle-content');
      dom.append(controls, contentDOM);
    } else if (node.type.name === 'tabs') {
      contentDOM = element('div', 'motion-tabs-content');
      dom.append(controls, contentDOM);
    } else {
      dom.contentEditable = 'false';
      dom.append(body, edit, controls, message);
    }

    function renderMedia() {
      const kind = String(node.attrs.kind);
      const form = element('form', 'motion-media-form');
      const url = field(form, `${kind} URL`, node.attrs.src, 'https://...');
      const caption = field(form, 'Caption', node.attrs.caption ?? '', 'Add a caption');
      form.appendChild(controlButton('Apply', () => form.requestSubmit()));
      form.addEventListener('submit', event => {
        event.preventDefault();
        try { setAttrs({ src: safeWebUrl(url.value), localPath: '', caption: caption.value }); error(''); }
        catch (err) { error((err as Error).message); }
      });
      controls.appendChild(form);
      if (['image', 'video', 'audio', 'file'].includes(kind)) {
        const label = element('label', 'motion-upload-label', 'Upload file');
        const input = element('input');
        input.type = 'file';
        input.setAttribute('aria-label', `Upload ${kind}`);
        input.accept = kind === 'file' ? '*/*' : `${kind}/*`;
        label.appendChild(input);
        controls.appendChild(label);
        input.addEventListener('change', async () => {
          const file = input.files?.[0];
          if (!file) return;
          if (file.size > 50 * 1024 * 1024) { error('Choose a file smaller than 50 MB.'); return; }
          input.disabled = true;
          error('Saving locally...');
          try {
            const asset = await saveAsset({ workspaceId, blockId: node.attrs.id ?? undefined, fileName: file.name, contentType: file.type || 'application/octet-stream', data: Array.from(new Uint8Array(await file.arrayBuffer())) });
            if (!disposed) { setAttrs({ localPath: asset.local_path, src: '', name: file.name }); error(''); }
          } catch (err) { if (!disposed) error(`Upload failed: ${String(err)}`); }
          finally { input.disabled = false; }
        });
      }
      renderMediaPreview(node, body, error);
    }

    function renderComponent() {
      const kind = node.attrs.kind;
      if (kind === 'equation') {
        body.innerHTML = katex.renderToString(node.attrs.latex, { displayMode: true, throwOnError: false, trust: false });
        const form = element('form');
        const latex = field(form, 'LaTeX equation', node.attrs.latex, 'E = mc^2');
        form.appendChild(controlButton('Apply equation', () => form.requestSubmit()));
        form.addEventListener('submit', event => { event.preventDefault(); setAttrs({ latex: latex.value }); });
        controls.appendChild(form);
      } else if (kind === 'button') {
        const form = element('form');
        const label = field(form, 'Button label', node.attrs.label);
        const action = element('select'); action.setAttribute('aria-label', 'Button action');
        for (const [value, title] of [['url', 'Open link'], ['insert', 'Insert text']]) { const option = element('option', '', title); option.value = value; action.appendChild(option); }
        action.value = node.attrs.action;
        form.appendChild(action);
        const payload = field(form, 'Button destination or text', node.attrs.url, 'https://... or text to insert');
        form.appendChild(controlButton('Save button', () => form.requestSubmit()));
        form.addEventListener('submit', event => {
          event.preventDefault();
          try { setAttrs({ label: label.value || 'Button', action: action.value, url: action.value === 'url' ? safeWebUrl(payload.value) : payload.value }); error(''); }
          catch (err) { error((err as Error).message); }
        });
        controls.appendChild(form);
        body.appendChild(controlButton(node.attrs.label, () => {
          try {
            if (node.attrs.action === 'url') { if (node.attrs.url) openExternal(node.attrs.url); else error('Set a destination first.'); }
            else if (view.editable) {
              const pos = getPos();
              if (pos !== undefined) commit(view, view.state.tr.insert(pos + node.nodeSize, view.state.schema.nodes.paragraph.create(null, node.attrs.url ? view.state.schema.text(node.attrs.url) : undefined)));
            }
          } catch (err) { error((err as Error).message); }
        }));
      } else if (kind === 'synced_block') {
        const pages = element('select'); pages.setAttribute('aria-label', 'Source page');
        const placeholder = element('option', '', 'Choose a page'); placeholder.value = ''; pages.appendChild(placeholder);
        for (const page of useBlockStore.getState().blocks.values()) if (page.type === 'page' && page.workspace_id === workspaceId) {
          const option = element('option', '', JSON.parse(page.properties).text || 'Untitled'); option.value = page.id; pages.appendChild(option);
        }
        pages.value = node.attrs.sourcePageId;
        const sources = element('select'); sources.setAttribute('aria-label', 'Source block');
        const loadSources = async (selectedPage: string) => {
          sources.replaceChildren();
          if (!selectedPage) return;
          try {
            const children = await useBlockStore.getState().loadChildren(workspaceId, selectedPage);
            if (disposed) return;
            for (const block of children.filter(block => block.type !== 'page' && block.type !== 'synced_block' && block.id !== node.attrs.id)) {
              const option = element('option', '', String(JSON.parse(block.properties).text || block.type).slice(0, 80)); option.value = block.id; sources.appendChild(option);
            }
            if (node.attrs.sourceBlockId) sources.value = node.attrs.sourceBlockId;
          } catch (err) { error(`Could not load source blocks: ${String(err)}`); }
        };
        pages.addEventListener('change', () => { void loadSources(pages.value); });
        controls.append(pages, sources, controlButton('Link block', () => { if (pages.value && sources.value) setAttrs({ sourcePageId: pages.value, sourceBlockId: sources.value }); }));
        if (node.attrs.sourcePageId) void loadSources(node.attrs.sourcePageId);
      }
    }

    function refresh() {
      if (disposed) return;
      controls.disabled = !view.editable;
      edit.disabled = !view.editable;
      if (node.type.name !== 'component') return;
      if (node.attrs.kind === 'table_of_contents') {
        body.replaceChildren();
        view.state.doc.descendants((heading, pos) => {
          if (heading.type.name !== 'heading' && !(heading.type.name === 'toggle' && heading.attrs.level)) return;
          const label = heading.type.name === 'toggle' ? heading.firstChild?.textContent : heading.textContent;
          const button = controlButton(label || 'Untitled heading', () => {
            const target = view.nodeDOM(pos);
            if (target instanceof HTMLElement) target.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
          });
          button.style.paddingLeft = `${(heading.attrs.level - 1) * 14 + 8}px`;
          body.appendChild(button);
        });
        if (!body.childElementCount) body.textContent = 'Add headings to build a table of contents.';
      } else if (node.attrs.kind === 'breadcrumb') {
        body.replaceChildren();
        useBlockStore.getState().getBreadcrumbs(pageId).forEach((page, index) => {
          if (index) body.appendChild(element('span', '', ' › '));
          body.appendChild(controlButton(JSON.parse(page.properties).text || 'Untitled', () => { void useBlockStore.getState().openPage(workspaceId, page.id); }));
        });
      } else if (node.attrs.kind === 'synced_block') {
        const key = `${node.attrs.sourcePageId}/${node.attrs.sourceBlockId}`;
        if (linkedSource !== key) {
          cleanupSource?.(); cleanupSource = null; linkedSource = key;
          if (node.attrs.sourcePageId && node.attrs.sourceBlockId) {
            const sourcePageId = node.attrs.sourcePageId;
            const sourceBlockId = node.attrs.sourceBlockId;
            void getOrCreateDoc(sourcePageId).then(async doc => {
              if (disposed || linkedSource !== key) return;
              const update = () => {
                body.replaceChildren();
                const fragment = getXmlFragment(doc);
                let source: PMNode | undefined;
                if (fragment.length) initProseMirrorDoc(fragment, view.state.schema).doc.forEach(candidate => { if (candidate.attrs.id === sourceBlockId) source = candidate; });
                const stored = useBlockStore.getState().blocks.get(sourceBlockId);
                if (!source && stored) {
                  try { const pm = JSON.parse(stored.properties).pm; if (pm) source = view.state.schema.nodeFromJSON(pm); }
                  catch { /* A source from an older schema may have text only. */ }
                }
                if (source?.type.name === 'media') renderMediaPreview(source, body, error);
                else if (source?.type.name === 'component' && source.attrs.kind === 'equation') body.innerHTML = katex.renderToString(source.attrs.latex, { displayMode: true, throwOnError: false, trust: false });
                else if (source) {
                  const content = element('div', 'motion-synced-content');
                  content.appendChild(DOMSerializer.fromSchema(view.state.schema).serializeNode(source));
                  body.appendChild(content);
                } else body.textContent = stored ? String(JSON.parse(stored.properties).text || '') : 'The source block is unavailable.';
                body.appendChild(controlButton('Open original', () => { void useBlockStore.getState().openPage(workspaceId, sourcePageId); }));
              };
              doc.on('update', update);
              const unsubscribe = useBlockStore.subscribe(update);
              let disconnect: (() => void) | null = null;
              cleanupSource = () => { doc.off('update', update); unsubscribe(); disconnect?.(); };
              update();
              const settings = useUIStore.getState();
              if (settings.remoteSyncEnabled) {
                const release = await connectToRemote(sourcePageId, settings.remoteSyncUrl);
                if (disposed || linkedSource !== key) release(); else disconnect = release;
              }
            }).catch(err => { if (!disposed) error(`Source connection failed: ${String(err)}`); });
          } else body.textContent = 'Choose a source page and block to mirror here.';
        }
      }
    }

    function render() {
      dom.dataset.blockId = node.attrs.id ?? '';
      dom.dataset.richType = node.type.name === 'component' || node.type.name === 'media' ? node.attrs.kind : node.type.name;
      controls.disabled = !view.editable;
      if (node.type.name === 'table') return;
      controls.replaceChildren();
      if (node.type.name === 'toggle') {
        dom.dataset.open = String(node.attrs.open); dom.dataset.level = String(node.attrs.level);
        const button = controlButton(node.attrs.open ? '▾' : '▸', () => setAttrs({ open: !node.attrs.open }));
        button.setAttribute('aria-label', node.attrs.open ? 'Collapse toggle' : 'Expand toggle');
        button.setAttribute('aria-expanded', String(node.attrs.open));
        controls.appendChild(button);
      } else if (node.type.name === 'tabs') {
        const activeIndex = Math.min(node.attrs.active, node.childCount - 1);
        dom.dataset.active = String(activeIndex);
        const style = element('style');
        style.textContent = `[data-rich-view="${instanceId}"] > .motion-tabs-content > * {display:none} [data-rich-view="${instanceId}"] > .motion-tabs-content > :nth-child(${activeIndex + 1}) {display:block}`;
        controls.appendChild(style);
        controls.setAttribute('role', 'tablist');
        node.forEach((pane, _offset, index) => {
          const tab = controlButton(pane.attrs.label, () => {
            const pos = getPos();
            if (pos === undefined || !view.editable) return;
            let target = pos + 1;
            for (let i = 0; i < index; i++) target += node.child(i).nodeSize;
            const tr = view.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, active: index });
            view.dispatch(tr.setSelection(Selection.near(tr.doc.resolve(target + 2))).scrollIntoView());
            view.focus();
          });
          tab.setAttribute('role', 'tab'); tab.setAttribute('aria-selected', String(index === node.attrs.active));
          controls.appendChild(tab);
        });
        controls.appendChild(controlButton('+ Tab', () => {
          const pos = getPos();
          if (pos === undefined || !view.editable) return;
          const pane = view.state.schema.nodes.tab_pane.create({ label: `Tab ${node.childCount + 1}` }, view.state.schema.nodes.paragraph.create());
          const insertPos = pos + node.nodeSize - 1;
          const tr = view.state.tr.insert(insertPos, pane).setNodeMarkup(pos, undefined, { ...node.attrs, active: node.childCount });
          commit(view, tr.setSelection(Selection.near(tr.doc.resolve(insertPos + 2))));
        }));
        const name = field(controls, 'Tab name', node.child(Math.min(node.attrs.active, node.childCount - 1)).attrs.label);
        name.addEventListener('change', () => {
          const pos = getPos(); if (pos === undefined || !view.editable) return;
          let panePos = pos + 1;
          for (let i = 0; i < node.attrs.active; i++) panePos += node.child(i).nodeSize;
          view.dispatch(view.state.tr.setNodeMarkup(panePos, undefined, { label: name.value || 'Tab' }));
        });
      } else {
        body.replaceChildren();
        if (node.type.name === 'media') renderMedia(); else renderComponent();
        const configurable = node.type.name === 'media' || ['equation', 'button', 'synced_block'].includes(node.attrs.kind);
        edit.hidden = !configurable || editing;
        edit.setAttribute('aria-label', `Edit ${String(node.attrs.kind).replace(/_/g, ' ')}`);
        controls.hidden = !configurable || !editing;
        refresh();
      }
    }
    render();
    refreshers.add(refresh);
    const unsubscribe = useBlockStore.subscribe(() => { if (node.type.name === 'component' && node.attrs.kind === 'breadcrumb') refresh(); });
    return {
      dom, contentDOM,
      update(next) {
        if (next.type !== node.type) return false;
        const changed = JSON.stringify(next.attrs) !== JSON.stringify(node.attrs);
        const tabLabelsChanged = next.type.name === 'tabs' && (next.childCount !== node.childCount || Array.from({ length: next.childCount }, (_, index) => next.child(index).attrs.label !== node.child(index).attrs.label).some(Boolean));
        node = next;
        if (changed || tabLabelsChanged) render();
        return true;
      },
      stopEvent(event) { return !contentDOM || controls.contains(event.target as globalThis.Node); },
      ignoreMutation(mutation) { return !contentDOM || controls.contains(mutation.target) || (mutation.type === 'attributes' && mutation.target === dom); },
      destroy() { disposed = true; cleanupSource?.(); unsubscribe(); refreshers.delete(refresh); },
    };
  };
  return {
    nodeViews: Object.fromEntries(['table', 'media', 'component', 'toggle', 'tabs'].map(name => [name, construct])),
    plugin: new Plugin({ view: () => ({ update() { refreshers.forEach(refresh => refresh()); } }) }),
  };
}
