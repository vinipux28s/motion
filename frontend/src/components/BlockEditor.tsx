import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { EditorState } from "@tiptap/pm/state";
import { EditorView } from "@tiptap/pm/view";
import { schema } from "@tiptap/pm/schema-basic";
import { baseKeymap, toggleMark } from "@tiptap/pm/commands";
import { history, redo, undo } from "@tiptap/pm/history";
import { keymap } from "@tiptap/pm/keymap";
import { TextSelection } from "@tiptap/pm/state";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import * as Y from "yjs";
import { ArrowLeft, ArrowRight, ChevronRight, FileText, Plus } from "lucide-react";

import { SlashMenu, type SlashMenuRef } from "./SlashMenu";
import { PageHeader } from "./PageHeader";
import { Button } from "@/components/ui/button";
import { useBlockStore } from "@/stores/block-store";
import { usePageHistory } from "@/stores/page-history";
import { useRecentsStore } from "@/stores/recents-store";
import { cn } from "@/lib/utils";
import {
  getBlocksMap,
  getOrCreateDoc,
  persistPageState,
} from "@/lib/sync-engine";
import {
  filterSlashItems,
  type SlashCommandItem,
} from "@/extensions/slash-commands";
import type { Block, BlockProperties, BlockType } from "@/types";

import "@/styles/editor.css";

interface BlockEditorProps {
  pageId: string;
}

type BlockMap = Y.Map<unknown>;

type LocalSlashItem = SlashCommandItem & { blockType: BlockType };

interface SlashState {
  blockId: string;
  query: string;
  clientRect: DOMRect;
}

const EMPTY_PARAGRAPH = "<p></p>";
const LOCAL_SLASH_ITEMS: LocalSlashItem[] = [
  {
    title: "Text",
    description: "Plain text paragraph",
    icon: "type",
    group: "Basic",
    preview: `<p style="color:var(--color-text-secondary)">Start writing with plain text...</p>`,
    blockType: "paragraph",
    command: () => undefined,
  },
  {
    title: "Heading 1",
    description: "Large section heading",
    icon: "heading1",
    group: "Basic",
    preview: `<h1 style="font-size:1.875rem;font-weight:700;margin:0">Heading 1</h1>`,
    blockType: "heading_1",
    command: () => undefined,
  },
  {
    title: "Heading 2",
    description: "Medium section heading",
    icon: "heading2",
    group: "Basic",
    preview: `<h2 style="font-size:1.5rem;font-weight:600;margin:0">Heading 2</h2>`,
    blockType: "heading_2",
    command: () => undefined,
  },
  {
    title: "Heading 3",
    description: "Small section heading",
    icon: "heading3",
    group: "Basic",
    preview: `<h3 style="font-size:1.125rem;font-weight:600;margin:0">Heading 3</h3>`,
    blockType: "heading_3",
    command: () => undefined,
  },
  {
    title: "Code",
    description: "Code block",
    icon: "codeXml",
    group: "Basic",
    preview: `<pre style="margin:0;padding:10px;border-radius:6px;background:var(--color-bg-secondary)">const value = "Motion";</pre>`,
    blockType: "code",
    command: () => undefined,
  },
];

function safeParseProps(json: string): BlockProperties {
  try {
    return JSON.parse(json);
  } catch {
    return {};
  }
}

function stripHtml(html: string): string {
  const div = document.createElement("div");
  div.innerHTML = html;
  return div.textContent?.trim() ?? "";
}

function blockNodeType(type: BlockType): "paragraph" | "heading" | "code_block" {
  if (type === "heading_1" || type === "heading_2" || type === "heading_3") {
    return "heading";
  }
  if (type === "code") return "code_block";
  return "paragraph";
}

function headingLevel(type: BlockType): number | undefined {
  if (type === "heading_1") return 1;
  if (type === "heading_2") return 2;
  if (type === "heading_3") return 3;
  return undefined;
}

function createDoc(type: BlockType, text = ""): ProseMirrorNode {
  const nodeType = blockNodeType(type);
  const attrs = nodeType === "heading" ? { level: headingLevel(type) ?? 1 } : null;
  const content = text ? [schema.text(text)] : undefined;
  return schema.node("doc", null, [schema.node(nodeType, attrs, content)]);
}

function docFromJson(value: unknown, type: BlockType, text = ""): ProseMirrorNode {
  if (value && typeof value === "object") {
    try {
      return schema.nodeFromJSON(value);
    } catch {
      // Fall back to the read-model text below.
    }
  }
  return createDoc(type, text);
}

function getOrSeedYBlock(doc: Y.Doc, block: Block): BlockMap {
  const blocksMap = getBlocksMap(doc);
  const existing = blocksMap.get(block.id);
  if (existing && typeof existing === "object" && "set" in existing) {
    return existing as BlockMap;
  }

  const props = safeParseProps(block.properties);
  const yBlock = new Y.Map<unknown>();
  yBlock.set("id", block.id);
  yBlock.set("type", block.type);
  yBlock.set("text", props.text ?? "");
  yBlock.set("pm", props.pm ?? createDoc(block.type, String(props.text ?? "")).toJSON());
  blocksMap.set(block.id, yBlock);
  return yBlock;
}

function getBlockText(block: Block): string {
  const props = safeParseProps(block.properties);
  return String(props.text ?? "");
}

function getPageTitle(page: Block | undefined): string {
  if (!page) return "Untitled";
  return String(safeParseProps(page.properties).text ?? "Untitled");
}

function slashQuery(text: string): string | null {
  const match = text.match(/(?:^| )\/([^\s]*)$/);
  return match ? match[1] : null;
}

function removeSlashTrigger(text: string): string {
  return text.replace(/(^| )\/[^\s]*$/, "$1");
}

function setViewDoc(view: EditorView, doc: ProseMirrorNode, cursorOffset: number): void {
  const state = EditorState.create({
    doc,
    plugins: view.state.plugins,
    selection: TextSelection.create(doc, Math.max(1, cursorOffset + 1)),
  });
  view.updateState(state);
  requestAnimationFrame(() => view.focus());
}

function VanillaProseMirrorBlock({
  block,
  pageDoc,
  autoFocus,
  locked,
  onEnter,
  onKeyDown,
  onPersist,
  onRegisterView,
  onSlashChange,
  onSlashClose,
}: {
  block: Block;
  pageDoc: Y.Doc;
  autoFocus: boolean;
  locked: boolean;
  onEnter: () => void;
  onKeyDown: (blockId: string, view: EditorView, event: KeyboardEvent) => boolean;
  onPersist: (block: Block, doc: ProseMirrorNode, text: string) => void;
  onRegisterView: (blockId: string, view: EditorView | null) => void;
  onSlashChange: (blockId: string, query: string, clientRect: DOMRect) => void;
  onSlashClose: (blockId: string) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const lockedRef = useRef(locked);
  const enterRef = useRef(onEnter);
  const keyDownRef = useRef(onKeyDown);
  const persistRef = useRef(onPersist);
  const registerViewRef = useRef(onRegisterView);
  const slashChangeRef = useRef(onSlashChange);
  const slashCloseRef = useRef(onSlashClose);
  lockedRef.current = locked;
  enterRef.current = onEnter;
  keyDownRef.current = onKeyDown;
  persistRef.current = onPersist;
  registerViewRef.current = onRegisterView;
  slashChangeRef.current = onSlashChange;
  slashCloseRef.current = onSlashClose;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const yBlock = getOrSeedYBlock(pageDoc, block);
    const state = EditorState.create({
      doc: docFromJson(yBlock.get("pm"), block.type, getBlockText(block)),
      plugins: [
        history(),
        keymap({
          "Mod-b": toggleMark(schema.marks.strong),
          "Mod-i": toggleMark(schema.marks.em),
          "Mod-z": undo,
          "Mod-y": redo,
          "Shift-Mod-z": redo,
          Enter: () => {
            enterRef.current();
            return true;
          },
        }),
        keymap(baseKeymap),
      ],
    });

    const view = new EditorView(host, {
      state,
      editable: () => !lockedRef.current,
      handleKeyDown: (activeView, event) => keyDownRef.current(block.id, activeView, event),
      dispatchTransaction(transaction) {
        const nextState = view.state.apply(transaction);
        view.updateState(nextState);
        if (!transaction.docChanged) return;

        const text = nextState.doc.textContent;
        const query = slashQuery(text);
        yBlock.set("type", block.type);
        yBlock.set("text", text);
        yBlock.set("pm", nextState.doc.toJSON());
        if (query === null) {
          slashCloseRef.current(block.id);
        } else {
          try {
            const rect = view.coordsAtPos(nextState.selection.from);
            slashChangeRef.current(
              block.id,
              query,
              new DOMRect(rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top),
            );
          } catch {
            slashCloseRef.current(block.id);
          }
        }
        persistRef.current(block, nextState.doc, text);
      },
    });

    viewRef.current = view;
    registerViewRef.current(block.id, view);
    if (autoFocus) {
      requestAnimationFrame(() => view.focus());
    }

    return () => {
      registerViewRef.current(block.id, null);
      view.destroy();
      viewRef.current = null;
    };
  }, [block.id, block.type, pageDoc]);

  useEffect(() => {
    viewRef.current?.setProps({ editable: () => !locked });
  }, [locked]);

  useEffect(() => {
    if (autoFocus) {
      requestAnimationFrame(() => viewRef.current?.focus());
    }
  }, [autoFocus]);

  return (
    <div
      className={cn(
        "motion-block-row group flex min-h-8 items-start gap-2 px-8",
        locked && "opacity-80",
      )}
      data-block-id={block.id}
    >
      <div className="mt-1.5 h-4 w-4 shrink-0 rounded text-[var(--color-text-tertiary)] opacity-0 transition-opacity group-hover:opacity-100">
        ::
      </div>
      <div ref={hostRef} className="motion-prosemirror-block min-w-0 flex-1" />
    </div>
  );
}

export function BlockEditor({ pageId }: BlockEditorProps) {
  const {
    blocks,
    createBlock,
    deleteBlock,
    getBreadcrumbs,
    getChildren,
    loadChildren,
    openPage,
    updateBlock,
  } = useBlockStore();
  const page = blocks.get(pageId);
  const workspaceId = page?.workspace_id ?? "";
  const pageProps = page ? safeParseProps(page.properties) : {};
  const pageHistory = usePageHistory();
  const scrollRef = useRef<HTMLDivElement>(null);
  const saveTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const viewsRef = useRef(new Map<string, EditorView>());
  const slashMenuRef = useRef<SlashMenuRef>(null);
  const [pageDoc, setPageDoc] = useState<Y.Doc | null>(null);
  const [locked, setLocked] = useState(false);
  const [focusBlockId, setFocusBlockId] = useState<string | null>(null);
  const [slashState, setSlashState] = useState<SlashState | null>(null);

  useEffect(() => {
    pageHistory.push(pageId);
    useRecentsStore.getState().addRecent(pageId);
  }, [pageHistory, pageId]);

  useEffect(() => {
    let cancelled = false;
    getOrCreateDoc(pageId).then((doc) => {
      if (!cancelled) setPageDoc(doc);
    });
    return () => {
      cancelled = true;
      void persistPageState(pageId);
    };
  }, [pageId]);

  useEffect(() => {
    if (!workspaceId) return;
    void loadChildren(workspaceId, pageId).then(async (children) => {
      const editableBlocks = children.filter((child) => child.type !== "page");
      if (editableBlocks.length > 0) return;

      const legacyText = stripHtml(String(pageProps.content ?? EMPTY_PARAGRAPH));
      const firstBlock = await createBlock({
        parentId: pageId,
        type: "paragraph",
        properties: { text: legacyText },
        workspaceId,
      });
      setFocusBlockId(firstBlock.id);
    });
  }, [createBlock, loadChildren, pageId, pageProps.content, workspaceId]);

  const contentBlocks = useMemo(
    () => getChildren(pageId).filter((block) => block.type !== "page"),
    [blocks, getChildren, pageId],
  );

  const breadcrumbs = useMemo(
    () => getBreadcrumbs(pageId),
    [blocks, getBreadcrumbs, pageId],
  );

  const wordCount = useMemo(() => {
    const text = contentBlocks.map(getBlockText).join(" ").trim();
    return text ? text.split(/\s+/).filter(Boolean).length : 0;
  }, [contentBlocks]);

  const rowVirtualizer = useVirtualizer({
    count: contentBlocks.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 44,
    overscan: 10,
  });

  const registerView = useCallback((blockId: string, view: EditorView | null) => {
    if (view) {
      viewsRef.current.set(blockId, view);
    } else {
      viewsRef.current.delete(blockId);
    }
  }, []);

  const closeSlashMenu = useCallback((blockId: string) => {
    setSlashState((state) => (state?.blockId === blockId ? null : state));
  }, []);

  const openSlashMenu = useCallback(
    (blockId: string, query: string, clientRect: DOMRect) => {
      setSlashState({ blockId, query, clientRect });
    },
    [],
  );

  const persistBlock = useCallback(
    (block: Block, doc: ProseMirrorNode, text: string) => {
      const existing = saveTimers.current.get(block.id);
      if (existing) clearTimeout(existing);

      saveTimers.current.set(
        block.id,
        setTimeout(() => {
          saveTimers.current.delete(block.id);
          const props = safeParseProps(
            useBlockStore.getState().blocks.get(block.id)?.properties ?? "{}",
          );
          void useBlockStore.getState().updateBlock(block.id, {
            properties: {
              ...props,
              text,
              pm: doc.toJSON(),
            },
          });
        }, 400),
      );
    },
    [],
  );

  useEffect(() => {
    const timers = saveTimers.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const createParagraph = useCallback(
    async (afterBlock?: Block) => {
      if (!workspaceId) return;
      const position = afterBlock
        ? afterBlock.position + 1
        : contentBlocks.length;
      const block = await createBlock({
        parentId: pageId,
        type: "paragraph",
        properties: { text: "" },
        position,
        workspaceId,
      });
      setFocusBlockId(block.id);
      requestAnimationFrame(() => {
        rowVirtualizer.scrollToIndex(position, { align: "start" });
      });
    },
    [contentBlocks.length, createBlock, pageId, rowVirtualizer, workspaceId],
  );

  const replaceBlock = useCallback(
    (block: Block, type: BlockType, text: string, cursorOffset?: number) => {
      if (!pageDoc) return;
      const doc = createDoc(type, text);
      const yBlock = getOrSeedYBlock(pageDoc, block);
      yBlock.set("type", type);
      yBlock.set("text", text);
      yBlock.set("pm", doc.toJSON());
      void updateBlock(block.id, {
        type,
        properties: {
          ...safeParseProps(block.properties),
          text,
          pm: doc.toJSON(),
        },
      });

      const view = viewsRef.current.get(block.id);
      if (view && cursorOffset !== undefined) {
        setViewDoc(view, doc, cursorOffset);
      }
    },
    [pageDoc, updateBlock],
  );

  const splitBlock = useCallback(
    async (blockId: string, view: EditorView) => {
      if (!workspaceId || !pageDoc) return;
      const block = useBlockStore.getState().blocks.get(blockId);
      if (!block) return;

      const index = contentBlocks.findIndex((item) => item.id === blockId);
      const cursorOffset = view.state.selection.$from.parentOffset;
      const text = view.state.doc.textContent;
      const leadingText = text.slice(0, cursorOffset);
      const trailingText = text.slice(cursorOffset);
      const newPosition = block.position + 1;

      replaceBlock(block, block.type, leadingText);
      await Promise.all(
        contentBlocks
          .slice(index + 1)
          .map((item) => updateBlock(item.id, { position: item.position + 1 })),
      );
      const newBlock = await createBlock({
        parentId: pageId,
        type: block.type,
        properties: { text: trailingText, pm: createDoc(block.type, trailingText).toJSON() },
        position: newPosition,
        workspaceId,
      });
      getOrSeedYBlock(pageDoc, newBlock);
      setSlashState(null);
      setFocusBlockId(newBlock.id);
      requestAnimationFrame(() => {
        rowVirtualizer.scrollToIndex(index + 1, { align: "start" });
      });
    },
    [contentBlocks, createBlock, pageDoc, pageId, replaceBlock, rowVirtualizer, updateBlock, workspaceId],
  );

  const mergeWithPreviousBlock = useCallback(
    async (blockId: string, view: EditorView) => {
      if (!pageDoc || view.state.selection.$from.parentOffset !== 0) return false;

      const index = contentBlocks.findIndex((item) => item.id === blockId);
      if (index <= 0) return false;

      const block = contentBlocks[index];
      const previous = contentBlocks[index - 1];
      const previousText = getBlockText(previous);
      const currentText = view.state.doc.textContent;
      const mergeOffset = previousText.length;
      const mergedText = `${previousText}${currentText}`;
      const mergedDoc = createDoc(previous.type, mergedText);
      const previousYBlock = getOrSeedYBlock(pageDoc, previous);
      previousYBlock.set("type", previous.type);
      previousYBlock.set("text", mergedText);
      previousYBlock.set("pm", mergedDoc.toJSON());
      getBlocksMap(pageDoc).delete(block.id);

      setSlashState(null);
      await updateBlock(previous.id, {
        properties: {
          ...safeParseProps(previous.properties),
          text: mergedText,
          pm: mergedDoc.toJSON(),
        },
      });
      await deleteBlock(block.id);

      setFocusBlockId(previous.id);
      requestAnimationFrame(() => {
        rowVirtualizer.scrollToIndex(index - 1, { align: "start" });
        const previousView = viewsRef.current.get(previous.id);
        if (previousView) {
          setViewDoc(previousView, mergedDoc, mergeOffset);
        }
      });
      return true;
    },
    [contentBlocks, deleteBlock, pageDoc, rowVirtualizer, updateBlock],
  );

  const handleBlockKeyDown = useCallback(
    (blockId: string, view: EditorView, event: KeyboardEvent) => {
      if (slashState?.blockId === blockId) {
        if (event.key === "Escape") {
          event.preventDefault();
          setSlashState(null);
          viewsRef.current.get(blockId)?.focus();
          return true;
        }
        if (["ArrowUp", "ArrowDown"].includes(event.key)) {
          return slashMenuRef.current?.onKeyDown(event) ?? false;
        }
      }

      if (event.key === "Backspace" && view.state.selection.empty) {
        if (view.state.selection.$from.parentOffset === 0) {
          event.preventDefault();
          void mergeWithPreviousBlock(blockId, view);
          return true;
        }
      }

      if (event.key === "Enter") {
        if (slashState?.blockId === blockId && !event.shiftKey) {
          return slashMenuRef.current?.onKeyDown(event) ?? false;
        }
        event.preventDefault();
        if (event.shiftKey) {
          const hardBreak = schema.nodes.hard_break?.create();
          if (hardBreak) {
            view.dispatch(view.state.tr.replaceSelectionWith(hardBreak).scrollIntoView());
          }
          return true;
        }
        void splitBlock(blockId, view);
        return true;
      }

      return false;
    },
    [mergeWithPreviousBlock, slashState?.blockId, splitBlock],
  );

  const applySlashCommand = useCallback(
    (item: SlashCommandItem) => {
      if (!slashState || !pageDoc) return;
      const localItem = item as LocalSlashItem;
      const block = useBlockStore.getState().blocks.get(slashState.blockId);
      if (!block) return;

      const view = viewsRef.current.get(block.id);
      const nextText = removeSlashTrigger(view?.state.doc.textContent ?? "");
      const nextDoc = createDoc(localItem.blockType, nextText);
      const yBlock = getOrSeedYBlock(pageDoc, block);
      yBlock.set("type", localItem.blockType);
      yBlock.set("text", nextText);
      yBlock.set("pm", nextDoc.toJSON());

      setSlashState(null);
      setFocusBlockId(block.id);
      void updateBlock(block.id, {
        type: localItem.blockType,
        properties: {
          ...safeParseProps(block.properties),
          text: nextText,
          pm: nextDoc.toJSON(),
        },
      }).then(() => {
        requestAnimationFrame(() => viewsRef.current.get(block.id)?.focus());
      });
    },
    [pageDoc, slashState, updateBlock],
  );

  const handleTitleChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      if (!page) return;
      updateBlock(pageId, {
        properties: { ...pageProps, text: e.target.value },
      });
    },
    [page, pageId, pageProps, updateBlock],
  );

  const handleEmojiChange = useCallback(
    (emoji: string | undefined) => {
      updateBlock(pageId, {
        properties: { ...pageProps, emoji },
      });
    },
    [pageId, pageProps, updateBlock],
  );

  const handleCoverChange = useCallback(
    (cover: string | undefined) => {
      updateBlock(pageId, {
        properties: { ...pageProps, cover },
      });
    },
    [pageId, pageProps, updateBlock],
  );

  if (!page || !pageDoc) return null;

  const virtualItems = rowVirtualizer.getVirtualItems();
  const title = getPageTitle(page);
  const slashItems = slashState
    ? filterSlashItems(LOCAL_SLASH_ITEMS, slashState.query)
    : [];

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex shrink-0 items-center gap-1 border-b border-[var(--color-border)]/50 px-6 py-2 text-xs text-[var(--color-text-muted)]">
        <div className="mr-1 flex items-center gap-0.5">
          <button
            onClick={() => {
              const prev = pageHistory.goBack();
              if (prev && workspaceId) void openPage(workspaceId, prev);
            }}
            disabled={!pageHistory.canGoBack()}
            className="rounded-md p-1 transition-colors hover:bg-[var(--color-bg-secondary)] disabled:cursor-default disabled:opacity-25"
            title="Go back"
          >
            <ArrowLeft size={13} />
          </button>
          <button
            onClick={() => {
              const next = pageHistory.goForward();
              if (next && workspaceId) void openPage(workspaceId, next);
            }}
            disabled={!pageHistory.canGoForward()}
            className="rounded-md p-1 transition-colors hover:bg-[var(--color-bg-secondary)] disabled:cursor-default disabled:opacity-25"
            title="Go forward"
          >
            <ArrowRight size={13} />
          </button>
        </div>

        {breadcrumbs.map((crumb, index) => {
          const crumbTitle = getPageTitle(crumb);
          const isLast = index === breadcrumbs.length - 1;
          return (
            <span key={crumb.id} className="flex min-w-0 items-center gap-1">
              {index === 0 && (
                <FileText size={12} className="shrink-0 text-[var(--color-accent)]" />
              )}
              {index > 0 && (
                <ChevronRight size={10} className="shrink-0 text-[var(--color-text-muted)]/50" />
              )}
              {isLast ? (
                <span className="max-w-[200px] truncate text-[var(--color-text-secondary)]">
                  {crumbTitle}
                </span>
              ) : (
                <button
                  onClick={() => void openPage(workspaceId, crumb.id)}
                  className="max-w-[140px] truncate transition-colors hover:text-[var(--color-text-secondary)]"
                >
                  {crumbTitle}
                </button>
              )}
            </span>
          );
        })}

        <div className="flex-1" />
        <span className="tabular-nums">
          {wordCount} {wordCount === 1 ? "word" : "words"}
        </span>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setLocked((value) => !value)}
          className="h-7 px-2 text-xs"
        >
          {locked ? "Unlock" : "Lock"}
        </Button>
      </div>

      <PageHeader
        emoji={pageProps.emoji as string | undefined}
        cover={pageProps.cover as string | undefined}
        coverYPosition={pageProps.coverYPosition as number | undefined}
        onEmojiChange={handleEmojiChange}
        onCoverChange={handleCoverChange}
        onCoverYPositionChange={(coverYPosition) => {
          void updateBlock(pageId, {
            properties: { ...pageProps, coverYPosition },
          });
        }}
      />

      <div
        className={cn(
          "mx-auto w-full max-w-[720px] shrink-0 px-8 pb-4",
          !pageProps.emoji && !pageProps.cover ? "pt-10" : "pt-2",
        )}
      >
        <input
          type="text"
          value={title}
          onChange={handleTitleChange}
          className="w-full border-none bg-transparent text-[2.2rem] font-bold leading-tight text-[var(--color-text)] outline-none caret-[var(--color-accent)] placeholder:text-[var(--color-text-muted)]"
          placeholder="Untitled"
          spellCheck={false}
        />
      </div>

      <div ref={scrollRef} className="motion-block-editor flex-1 overflow-y-auto overflow-x-hidden">
        <div
          className="relative mx-auto w-full max-w-[720px] pb-24"
          style={{ height: rowVirtualizer.getTotalSize() + 72 }}
        >
          {virtualItems.map((virtualItem) => {
            const block = contentBlocks[virtualItem.index];
            if (!block) return null;
            return (
              <div
                key={block.id}
                data-index={virtualItem.index}
                ref={rowVirtualizer.measureElement}
                className="absolute left-0 top-0 w-full"
                style={{ transform: `translateY(${virtualItem.start}px)` }}
              >
                <VanillaProseMirrorBlock
                  block={block}
                  pageDoc={pageDoc}
                  autoFocus={focusBlockId === block.id}
                  locked={locked}
                  onKeyDown={handleBlockKeyDown}
                  onEnter={() => void createParagraph(block)}
                  onPersist={persistBlock}
                  onRegisterView={registerView}
                  onSlashChange={openSlashMenu}
                  onSlashClose={closeSlashMenu}
                />
              </div>
            );
          })}

          <div
            className="absolute left-0 w-full px-12 pt-4"
            style={{ transform: `translateY(${rowVirtualizer.getTotalSize()}px)` }}
          >
            <Button
              variant="ghost"
              size="sm"
              className="h-8 gap-2 text-[var(--color-text-muted)]"
              onClick={() => void createParagraph()}
            >
              <Plus size={14} />
              Add block
            </Button>
          </div>
        </div>
      </div>

      {slashState && (
        <SlashMenu
          ref={slashMenuRef}
          items={slashItems}
          command={applySlashCommand}
          clientRect={() => slashState.clientRect}
        />
      )}
    </div>
  );
}
