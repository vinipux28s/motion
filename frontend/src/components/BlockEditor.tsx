import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { EditorState, Selection, TextSelection, NodeSelection, type Transaction } from "@tiptap/pm/state";
import { EditorView } from "@tiptap/pm/view";
import { Schema, DOMParser as ProseMirrorDOMParser, type MarkType, type Node as ProseMirrorNode, type NodeSpec } from "@tiptap/pm/model";
import { baseKeymap, toggleMark, newlineInCode, splitBlockKeepMarks as splitTextBlock } from "@tiptap/pm/commands";
import { splitListItemKeepMarks, liftListItem, sinkListItem } from "@tiptap/pm/schema-list";
import { keymap } from "@tiptap/pm/keymap";
import { schema as basicSchema } from "@tiptap/pm/schema-basic";
import * as Y from "yjs";
import { initProseMirrorDoc, prosemirrorToYXmlFragment, redoCommand, undoCommand, ySyncPlugin, yUndoPlugin } from "y-prosemirror";
import { ArrowLeft, ArrowRight, ChevronRight, FileText, MoreHorizontal, Focus, LockKeyhole, Upload, MessageSquare } from "lucide-react";

import { SlashMenu, type SlashMenuRef } from "./SlashMenu";
import { PageHeader } from "./PageHeader";
import { EditorSyncStatus } from "./EditorSyncStatus";
import { BlockContextMenu } from "./BlockContextMenu";
import { BLOCK_MENU_EVENT, BLOCK_FOCUS_EVENT, focusLinkedBlock, type BlockMenuRequest } from "@/lib/editor-block-menu";
import { EditorFormatToolbar, type InlineMark, type FormatState, type TextBlockType } from "./EditorFormatToolbar";
import { richNodes, richBlockType, createRichNode, RICH_TYPES, RICH_SLASH_ITEMS } from "@/lib/editor-rich-schema";
import { createRichViews } from "@/lib/editor-rich-node-views";
import { tableEditing, goToNextCell, isInTable } from "@tiptap/pm/tables";
import { blockInteractions } from "@/lib/editor-block-interactions";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "./ui/dropdown-menu";
import { ImportDialog } from "./ImportDialog";
import { CommentsPanel } from "./CommentsPanel";
import { Button } from "@/components/ui/button";
import { useBlockStore } from "@/stores/block-store";
import { useUIStore } from "@/stores/ui-store";
import { usePageHistory } from "@/stores/page-history";
import { useRecentsStore } from "@/stores/recents-store";
import { cn } from "@/lib/utils";
import { scheduleLocalWrite } from "@/lib/local-persistence";
import { connectToRemote, getXmlFragment, getOrCreateDoc, persistPageState } from "@/lib/sync-engine";
import { filterSlashItems, type SlashCommandItem } from "@/extensions/slash-commands";
import type { Block, BlockProperties, BlockType } from "@/types";

import "@/styles/editor.css";

interface BlockEditorProps {
  pageId: string;
}

type EditorBlockType = Exclude<BlockType, "page">;

type LocalSlashItem = SlashCommandItem & { blockType: EditorBlockType; attrs?: BlockProperties };

interface SlashState {
  query: string;
  clientRect: DOMRect;
}

type BubbleState = FormatState;

interface TopBlock {
  node: ProseMirrorNode;
  pos: number;
  index: number;
}

const EMPTY_PARAGRAPH = "<p></p>";
const EMPTY_BUBBLE_STATE: BubbleState = {
  visible: false,
  top: 0,
  left: 0,
  active: {
    strong: false,
    em: false,
    underline: false,
    strike: false,
    code: false,
  },
  textColor: null,
  highlightColor: null,
  blockType: "paragraph",
  link: null,
};

const STAGE_1_TYPES = new Set<BlockType>([
  "paragraph",
  "heading_1",
  "heading_2",
  "heading_3",
  "bulleted_list",
  "numbered_list",
  "todo",
  "quote",
  "code",
  "divider",
  ...RICH_TYPES,
]);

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
    title: "Bulleted List",
    description: "Simple bullet list item",
    icon: "list",
    group: "Lists",
    preview: `<ul style="margin:0;padding-left:1.25rem"><li>List item</li></ul>`,
    blockType: "bulleted_list",
    command: () => undefined,
  },
  {
    title: "Numbered List",
    description: "Simple numbered list item",
    icon: "listOrdered",
    group: "Lists",
    preview: `<ol style="margin:0;padding-left:1.25rem"><li>List item</li></ol>`,
    blockType: "numbered_list",
    command: () => undefined,
  },
  {
    title: "To-do",
    description: "Checkbox task",
    icon: "checkSquare",
    group: "Lists",
    preview: `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" checked disabled />Done task</label>`,
    blockType: "todo",
    command: () => undefined,
  },
  {
    title: "Quote",
    description: "Blockquote for emphasis",
    icon: "quote",
    group: "Blocks",
    preview: `<blockquote style="border-left:3px solid var(--color-accent);padding-left:12px;margin:0">Quoted text</blockquote>`,
    blockType: "quote",
    command: () => undefined,
  },
  {
    title: "Divider",
    description: "Horizontal rule",
    icon: "minus",
    group: "Blocks",
    preview: `<hr style="border:none;border-top:1px solid var(--color-border)" />`,
    blockType: "divider",
    command: () => undefined,
  },
  ...RICH_SLASH_ITEMS.map(item => ({ ...item, blockType: item.blockType as EditorBlockType, command: () => undefined })),
];

const blockAttrs = {
  id: { default: null },
};

const inlineBlockAttrs = {
  ...blockAttrs,
  blockType: { default: "paragraph" },
};

const nodes: Record<string, NodeSpec> = {
  doc: { content: "block+" },
  text: { group: "inline" },
  hard_break: {
    inline: true,
    group: "inline",
    selectable: false,
    parseDOM: [{ tag: "br" }],
    toDOM: () => ["br"],
  },
  paragraph: {
    attrs: inlineBlockAttrs,
    content: "inline*",
    group: "block",
    parseDOM: [{ tag: "p" }],
    toDOM: (node) => ["p", { "data-block-id": node.attrs.id }, 0],
  },
  heading: {
    attrs: { ...blockAttrs, level: { default: 1 } },
    content: "inline*",
    group: "block",
    defining: true,
    parseDOM: [1, 2, 3].map((level) => ({
      tag: `h${level}`,
      attrs: { level },
    })),
    toDOM: (node) => [`h${node.attrs.level}`, { "data-block-id": node.attrs.id }, 0],
  },
  blockquote: {
    attrs: blockAttrs,
    content: "inline*",
    group: "block",
    defining: true,
    parseDOM: [{ tag: "blockquote" }],
    toDOM: (node) => ["blockquote", { "data-block-id": node.attrs.id }, 0],
  },
  code_block: {
    attrs: blockAttrs,
    content: "text*",
    marks: "",
    group: "block",
    code: true,
    defining: true,
    parseDOM: [{ tag: "pre", preserveWhitespace: "full" }],
    toDOM: (node) => ["pre", { "data-block-id": node.attrs.id }, ["code", 0]],
  },
  horizontal_rule: {
    attrs: blockAttrs,
    group: "block",
    parseDOM: [{ tag: "hr" }],
    toDOM: (node) => ["hr", { "data-block-id": node.attrs.id }],
  },
  bullet_list: {
    attrs: blockAttrs,
    content: "list_item+",
    group: "block",
    parseDOM: [{ tag: "ul" }],
    toDOM: (node) => ["ul", { "data-block-id": node.attrs.id }, 0],
  },
  ordered_list: {
    attrs: { ...blockAttrs, order: { default: 1 } },
    content: "list_item+",
    group: "block",
    parseDOM: [{ tag: "ol" }],
    toDOM: (node) => ["ol", { "data-block-id": node.attrs.id, start: node.attrs.order }, 0],
  },
  list_item: {
    content: "paragraph block*",
    defining: true,
    parseDOM: [{ tag: "li" }],
    toDOM: () => ["li", 0],
  },
  todo: {
    attrs: { ...blockAttrs, checked: { default: false } },
    content: "inline*",
    group: "block",
    parseDOM: [{ tag: "label[data-type='todo']" }],
    toDOM: (node) => [
      "label",
      { "data-type": "todo", "data-block-id": node.attrs.id },
      ["input", { type: "checkbox", checked: node.attrs.checked ? "checked" : null, contenteditable: "false" }],
      ["span", 0],
    ],
  },
  ...richNodes,
};

const stage1Schema = new Schema({
  nodes: Object.fromEntries(Object.entries(nodes).map(([name, spec]) => [name, spec.group?.split(" ").includes("block")
    ? { ...spec, attrs: { ...spec.attrs, blockColor: { default: null }, blockBackground: { default: null } } }
    : spec])),
  marks: basicSchema.spec.marks
    .append({
      underline: {
        parseDOM: [{ tag: "u" }, { style: "text-decoration", getAttrs: (value) => String(value).includes("underline") && null }],
        toDOM: () => ["u", 0],
      },
      strike: {
        parseDOM: [{ tag: "s" }, { tag: "del" }, { style: "text-decoration", getAttrs: (value) => String(value).includes("line-through") && null }],
        toDOM: () => ["s", 0],
      },
      text_color: {
        attrs: { color: {} },
        parseDOM: [{ style: "color", getAttrs: (color) => ({ color }) }],
        toDOM: (mark) => ["span", { style: `color: ${mark.attrs.color}` }, 0],
      },
      highlight: {
        attrs: { color: {} },
        parseDOM: [{ style: "background-color", getAttrs: (color) => ({ color }) }],
        toDOM: (mark) => ["span", { style: `background-color: ${mark.attrs.color}` }, 0],
      },
    }),
});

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

function getBlockText(block: Block): string {
  return String(safeParseProps(block.properties).text ?? "");
}

function getPageTitle(page: Block | undefined): string {
  if (!page) return "Untitled";
  return String(safeParseProps(page.properties).text ?? "Untitled");
}

function normalizeType(type: BlockType): EditorBlockType {
  return STAGE_1_TYPES.has(type) ? (type as EditorBlockType) : "paragraph";
}

function headingLevel(type: EditorBlockType): number {
  if (type === "heading_1") return 1;
  if (type === "heading_2") return 2;
  if (type === "heading_3") return 3;
  return 1;
}

function nodeTypeToBlockType(node: ProseMirrorNode): EditorBlockType {
  const rich = richBlockType(node);
  if (rich) return rich as EditorBlockType;
  if (node.type.name === "heading") {
    return `heading_${node.attrs.level || 1}` as EditorBlockType;
  }
  if (node.type.name === "bullet_list") return "bulleted_list";
  if (node.type.name === "ordered_list") return "numbered_list";
  if (node.type.name === "blockquote") return "quote";
  if (node.type.name === "code_block") return "code";
  if (node.type.name === "horizontal_rule") return "divider";
  if (node.type.name === "todo") return "todo";
  return "paragraph";
}

function storedNode(block: Block): ProseMirrorNode | null {
  const props = safeParseProps(block.properties);
  if (!props.pm || typeof props.pm !== "object") return null;
  try {
    const parsed = stage1Schema.nodeFromJSON(props.pm);
    return parsed.type.name === "doc" ? parsed.firstChild : parsed;
  } catch {
    return null;
  }
}

function makeInline(text: string): ProseMirrorNode[] | undefined {
  return text ? [stage1Schema.text(text)] : undefined;
}

function blockToNode(block: Block, text = getBlockText(block)): ProseMirrorNode {
  const type = normalizeType(block.type);
  if (text === getBlockText(block)) {
    const stored = storedNode(block);
    if (stored && nodeTypeToBlockType(stored) === type) {
      return stored.type.create({ ...stored.attrs, id: block.id }, stored.content, stored.marks);
    }
  }

  const props = safeParseProps(block.properties);
  if (RICH_TYPES.includes(type)) return createRichNode(stage1Schema, type, block.id, props, text);

  switch (type) {
    case "heading_1":
    case "heading_2":
    case "heading_3":
      return stage1Schema.nodes.heading.create({ id: block.id, level: headingLevel(type) }, makeInline(text));
    case "bulleted_list":
      return stage1Schema.nodes.bullet_list.create(
        { id: block.id },
        stage1Schema.nodes.list_item.create(null, stage1Schema.nodes.paragraph.create(null, makeInline(text))),
      );
    case "numbered_list":
      return stage1Schema.nodes.ordered_list.create(
        { id: block.id, order: 1 },
        stage1Schema.nodes.list_item.create(null, stage1Schema.nodes.paragraph.create(null, makeInline(text))),
      );
    case "todo":
      return stage1Schema.nodes.todo.create({ id: block.id, checked: Boolean(props.checked) }, makeInline(text));
    case "quote":
      return stage1Schema.nodes.blockquote.create({ id: block.id }, makeInline(text));
    case "code":
      return stage1Schema.nodes.code_block.create({ id: block.id }, makeInline(text));
    case "divider":
      return stage1Schema.nodes.horizontal_rule.create({ id: block.id });
    default:
      return stage1Schema.nodes.paragraph.create({ id: block.id, blockType: "paragraph" }, makeInline(text));
  }
}

function normalizeOrderedListNodes(nodes: ProseMirrorNode[]): ProseMirrorNode[] {
  let nextOrder = 1;
  let changed = false;

  const normalized = nodes.map((node) => {
    if (node.type.name !== "ordered_list") {
      nextOrder = 1;
      return node;
    }

    const order = nextOrder;
    nextOrder += node.childCount;

    if (node.attrs.order === order) return node;
    changed = true;
    return node.type.create({ ...node.attrs, order }, node.content, node.marks);
  });

  return changed ? normalized : nodes;
}

function createEditorDoc(nodes: ProseMirrorNode[]): ProseMirrorNode {
  return stage1Schema.nodes.doc.create(null, normalizeOrderedListNodes(nodes));
}

function normalizeOrderedListDoc(doc: ProseMirrorNode): ProseMirrorNode {
  const nodes: ProseMirrorNode[] = [];
  doc.forEach((node) => nodes.push(node));
  const normalized = normalizeOrderedListNodes(nodes);
  return normalized === nodes ? doc : stage1Schema.nodes.doc.create(null, normalized);
}

function pageDocFromBlocks(blocks: Block[]): ProseMirrorNode {
  const nodes = blocks.length > 0
    ? blocks.map((block) => blockToNode(block))
    : [stage1Schema.nodes.paragraph.create({ id: "empty", blockType: "paragraph" })];
  return createEditorDoc(nodes);
}

function getEditorFragment(doc: Y.Doc, blocks: Block[], shouldSeed: boolean): Y.XmlFragment {
  const fragment = getXmlFragment(doc);
  if (shouldSeed && fragment.length === 0) {
    prosemirrorToYXmlFragment(pageDocFromBlocks(blocks), fragment);
  }
  return fragment;
}

function topBlocks(doc: ProseMirrorNode): TopBlock[] {
  const blocks: TopBlock[] = [];
  let pos = 0;
  doc.forEach((node, _offset, index) => {
    blocks.push({ node, pos, index });
    pos += node.nodeSize;
  });
  return blocks;
}

function topBlockAt(doc: ProseMirrorNode, position: number): TopBlock | null {
  const blocks = topBlocks(doc);
  return blocks.find((block, index) => {
    const end = block.pos + block.node.nodeSize;
    return position >= block.pos && (position < end || index === blocks.length - 1);
  }) ?? null;
}

function isListBlock(node: ProseMirrorNode): boolean {
  return node.type.name === "bullet_list" || node.type.name === "ordered_list";
}

function textStartOffset(node: ProseMirrorNode): number {
  if (isListBlock(node)) return 3;
  return 1;
}

function textPos(top: TopBlock, offset: number): number {
  return top.pos + textStartOffset(top.node) + offset;
}

function textOffset(view: EditorView, top: TopBlock): number {
  return Math.max(0, view.state.selection.from - top.pos - textStartOffset(top.node));
}

function selectionCoversDocument(view: EditorView): boolean {
  const { from, to, empty } = view.state.selection;
  if (empty) return false;
  return from <= 1 && to >= view.state.doc.content.size - 1;
}

function setEditorDoc(view: EditorView, doc: ProseMirrorNode, position?: number): void {
  const tr = view.state.tr.replaceWith(0, view.state.doc.content.size, doc.content);
  const nextPosition = Math.min(position ?? 1, tr.doc.content.size);
  view.dispatch(tr.setSelection(Selection.near(tr.doc.resolve(nextPosition))).scrollIntoView());
  requestAnimationFrame(() => view.focus());
}

function normalizeEditorListOrders(view: EditorView): void {
  const normalized = normalizeOrderedListDoc(view.state.doc);
  if (normalized !== view.state.doc) {
    setEditorDoc(view, normalized, view.state.selection.from);
  }
}

function slashQuery(text: string): string | null {
  const match = text.match(/(?:^|\s)\/([^/\n]*)$/);
  return match ? match[1] : null;
}

function removeSlashTrigger(text: string): string {
  return text.replace(/(^|\s)\/[^/\n]*$/, "$1");
}

function markActive(view: EditorView, markName: InlineMark): boolean {
  const mark = stage1Schema.marks[markName];
  const { from, to, empty } = view.state.selection;
  if (!mark) return false;
  if (empty) return Boolean(mark.isInSet(view.state.storedMarks ?? view.state.selection.$from.marks()));
  return view.state.doc.rangeHasMark(from, to, mark);
}

function markColor(view: EditorView, markName: "text_color" | "highlight"): string | null {
  const markType = stage1Schema.marks[markName];
  const { from, to, empty } = view.state.selection;
  if (!markType) return null;
  if (empty) {
    return markType.isInSet(view.state.storedMarks ?? view.state.selection.$from.marks())?.attrs.color ?? null;
  }

  let color: string | null = null;
  view.state.doc.nodesBetween(from, to, (node) => {
    if (!node.isText) return;
    const mark = markType.isInSet(node.marks);
    if (mark && color === null) color = mark.attrs.color;
  });
  return color;
}

function selectionRect(): DOMRect | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null;
  const rect = selection.getRangeAt(0).getBoundingClientRect();
  return rect.width > 0 || rect.height > 0 ? rect : null;
}

function bubbleState(view: EditorView): BubbleState {
  const { from, to, empty } = view.state.selection;
  const rect = empty || from === to ? null : selectionRect();
  if (!rect || !view.editable || document.body.classList.contains("motion-is-dragging") || !(view.state.selection instanceof TextSelection) || String(view.state.doc.textBetween(from, to)).length === 0) {
    return EMPTY_BUBBLE_STATE;
  }

  const width = 240;
  const top = topBlockAt(view.state.doc, from);
  let link: string | null = null;
  view.state.doc.nodesBetween(from, to, node => {
    if (!link && node.isText) link = stage1Schema.marks.link.isInSet(node.marks)?.attrs.href ?? null;
  });
  return {
    visible: true,
    top: Math.max(8, Math.min(window.innerHeight - 172, rect.bottom + 8)),
    left: Math.max(8, Math.min(window.innerWidth - width - 8, rect.left + rect.width / 2 - width / 2)),
    active: {
      strong: markActive(view, "strong"),
      em: markActive(view, "em"),
      underline: markActive(view, "underline"),
      strike: markActive(view, "strike"),
      code: markActive(view, "code"),
    },
    blockType: view.state.selection.$from.parent.type.name === "toggle_title" ? "toggle_title"
      : view.state.selection.$from.depth >= 2 && view.state.selection.$from.node(-1).type.name === "list_item"
        ? nodeTypeToBlockType(view.state.selection.$from.node(-2))
        : top ? nodeTypeToBlockType(view.state.selection.$from.parent) : "paragraph",
    link,
    textColor: markColor(view, "text_color"),
    highlightColor: markColor(view, "highlight"),
  };
}

function toggleInlineMark(view: EditorView, markType: MarkType, attrs?: Record<string, unknown>): void {
  toggleMark(markType, attrs)(view.state, view.dispatch, view);
  view.focus();
}

function setColorMark(view: EditorView, markName: "text_color" | "highlight", color: string | null): void {
  const markType = stage1Schema.marks[markName];
  const { from, to, empty } = view.state.selection;
  if (!markType || empty) return;

  let tr = view.state.tr.removeMark(from, to, markType);
  if (color) tr = tr.addMark(from, to, markType.create({ color }));
  view.dispatch(tr.scrollIntoView());
  view.focus();
}

export function BlockEditor({ pageId }: BlockEditorProps) {
  const focusMode = useUIStore(s => s.focusMode);
  const toggleFocusMode = useUIStore(s => s.toggleFocusMode);
  const [importOpen, setImportOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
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
  const remoteSyncEnabled = useUIStore((state) => state.remoteSyncEnabled);
  const remoteSyncUrl = useUIStore((state) => state.remoteSyncUrl);
  const pageProps = page ? safeParseProps(page.properties) : {};
  const pageHistory = usePageHistory();
  const editorHostRef = useRef<HTMLDivElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const blockMenuRef = useRef<BlockMenuRequest | null>(null);
  const [blockMenu, setBlockMenu] = useState<BlockMenuRequest | null>(null);
  const editorViewRef = useRef<EditorView | null>(null);
  const slashMenuRef = useRef<SlashMenuRef>(null);
  const saveTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const pageDocRef = useRef<Y.Doc | null>(null);
  const lockedRef = useRef(false);
  const slashStateRef = useRef<SlashState | null>(null);
  const contentBlocksRef = useRef<Block[]>([]);
  const [pageDoc, setPageDoc] = useState<Y.Doc | null>(null);
  const [remoteInitialSyncDone, setRemoteInitialSyncDone] = useState(false);
  const remoteInitialSyncDoneRef = useRef(false);
  const [locked, setLocked] = useState(false);
  const [slashState, setSlashState] = useState<SlashState | null>(null);
  const [formatState, setFormatState] = useState<BubbleState>(EMPTY_BUBBLE_STATE);

  const setSlashMenuState = useCallback((state: SlashState | null) => {
    slashStateRef.current = state;
    setSlashState(state);
  }, []);

  useEffect(() => {
    lockedRef.current = locked;
  }, [locked]);

  useEffect(() => {
    slashStateRef.current = slashState;
  }, [slashState]);

  useEffect(() => {
    remoteInitialSyncDoneRef.current = remoteInitialSyncDone;
  }, [remoteInitialSyncDone]);

  useEffect(() => {
    pageHistory.push(pageId);
    useRecentsStore.getState().addRecent(pageId);
  }, [pageHistory, pageId]);

  useEffect(() => {
    let cancelled = false;
    setRemoteInitialSyncDone(false);
    getOrCreateDoc(pageId).then((doc) => {
      if (!cancelled) {
        pageDocRef.current = doc;
        setPageDoc(doc);
      }
    });
    return () => {
      cancelled = true;
      void persistPageState(pageId).catch(() => {});
    };
  }, [pageId]);

  useEffect(() => {
    if (!pageDoc) return;
    if (!remoteSyncEnabled) {
      setRemoteInitialSyncDone(true);
      return;
    }

    let cleanup: (() => void) | null = null;
    let cancelled = false;
    setRemoteInitialSyncDone(false);

    void connectToRemote(pageId, remoteSyncUrl, {
      onSynced: () => {
        if (!cancelled) setRemoteInitialSyncDone(true);
      },
    }).then((disconnect) => {
      if (cancelled) {
        disconnect();
        return;
      }
      cleanup = disconnect;
    });

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [pageDoc, pageId, remoteSyncEnabled, remoteSyncUrl]);

  useEffect(() => {
    if (!pageDoc || !remoteInitialSyncDone) return;
    getEditorFragment(pageDoc, contentBlocksRef.current, true);
  }, [pageDoc, remoteInitialSyncDone]);

  useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;
    void loadChildren(workspaceId, pageId).then(async (children) => {
      if (cancelled) return;
      const editableBlocks = children.filter((child) => child.type !== "page");
      if (editableBlocks.length > 0) return;
      await createBlock({
        parentId: pageId,
        type: "paragraph",
        properties: { text: stripHtml(String(pageProps.content ?? EMPTY_PARAGRAPH)) },
        position: 0,
        workspaceId,
      });
    });
    return () => { cancelled = true; };
  }, [createBlock, loadChildren, pageId, pageProps.content, workspaceId]);

  const contentBlocks = useMemo(
    () => getChildren(pageId).filter((block) => block.type !== "page").sort((a, b) => a.position - b.position),
    [blocks, getChildren, pageId],
  );
  contentBlocksRef.current = contentBlocks;

  const breadcrumbs = useMemo(
    () => getBreadcrumbs(pageId),
    [blocks, getBreadcrumbs, pageId],
  );

  const wordCount = useMemo(() => {
    const text = contentBlocks.map(getBlockText).join(" ").trim();
    return text ? text.split(/\s+/).filter(Boolean).length : 0;
  }, [contentBlocks]);

  const persistNode = useCallback((id: string, node: ProseMirrorNode, position: number) => {
    const block = useBlockStore.getState().blocks.get(id);
    if (!block) return;

    const type = nodeTypeToBlockType(node);
    const text = node.textContent;
    const existing = safeParseProps(block.properties);
    const properties = type === 'database'
      ? { ...existing, text, pm: node.toJSON() }
      : {
          ...existing,
          ...node.attrs,
          text,
          checked: node.type.name === "todo" ? Boolean(node.attrs.checked) : undefined,
          pm: node.toJSON(),
        };

    scheduleLocalWrite(pageId, `editor:${id}`, () => {
      // Database controls can change the shared schema while this document write is queued.
      const current = useBlockStore.getState().blocks.get(id);
      const latestProperties = type === 'database' && current
        ? { ...safeParseProps(current.properties), text, pm: node.toJSON() }
        : properties;
      return updateBlock(id, { type, properties: latestProperties, position });
    }, 350);
  }, [pageId, updateBlock]);

  const persistDocument = useCallback((doc: ProseMirrorNode) => {
    doc.forEach((node, _offset, index) => {
      const id = node.attrs.id as string | null;
      if (id && id !== "empty") persistNode(id, node, index);
    });
  }, [persistNode]);

  const updateFormatState = useCallback((view: EditorView) => {
    requestAnimationFrame(() => setFormatState(blockMenuRef.current ? EMPTY_BUBBLE_STATE : bubbleState(view)));
  }, []);

  const closeBlockMenu = useCallback(() => {
    blockMenuRef.current = null;
    setBlockMenu(null);
  }, []);

  useEffect(() => {
    const host = editorHostRef.current;
    if (!host) return;
    const open = (event: Event) => {
      const request = (event as CustomEvent<BlockMenuRequest>).detail;
      blockMenuRef.current = request;
      setBlockMenu(request);
      setSlashMenuState(null);
      setFormatState(EMPTY_BUBBLE_STATE);
    };
    host.addEventListener(BLOCK_MENU_EVENT, open);
    const focus = () => { if (editorViewRef.current) focusLinkedBlock(editorViewRef.current, pageId); };
    window.addEventListener(BLOCK_FOCUS_EVENT, focus);
    return () => {
      host.removeEventListener(BLOCK_MENU_EVENT, open);
      window.removeEventListener(BLOCK_FOCUS_EVENT, focus);
      closeBlockMenu();
    };
  }, [pageDoc, pageId, closeBlockMenu, setSlashMenuState]);

  const commitBlockTransaction = useCallback((view: EditorView, tr: Transaction) => {
    const yDoc = pageDocRef.current;
    if (!yDoc || !workspaceId) return;
    const previousIds = new Set(topBlocks(view.state.doc).map(item => item.node.attrs.id));
    const ids = new Set<string>();
    const created: TopBlock[] = [];
    tr.doc.forEach((node, pos, index) => {
      let id = node.attrs.id as string | null;
      if (!id || ids.has(id)) {
        id = crypto.randomUUID();
        tr.setNodeMarkup(pos, undefined, { ...node.attrs, id });
        node = tr.doc.nodeAt(pos)!;
      }
      ids.add(id);
      if (!previousIds.has(id)) created.push({ node, pos, index });
    });
    setSlashMenuState(null);
    view.dispatch(tr.scrollIntoView());
    view.focus();
    created.forEach(({ node, index }) => {
      const id = node.attrs.id as string;
      void createBlock({
        id, parentId: pageId, type: nodeTypeToBlockType(node),
        properties: { text: node.textContent, pm: node.toJSON() },
        position: index, workspaceId,
      }).then(async () => {
        const doc = initProseMirrorDoc(getXmlFragment(yDoc), stage1Schema).doc;
        if (!topBlocks(doc).some(item => item.node.attrs.id === id)) {
          await deleteBlock(id);
          return;
        }
        persistDocument(doc);
      }).catch(error => console.error("[Editor] Failed to persist new block:", error));
    });
    previousIds.forEach(id => {
      if (id && id !== "empty" && !ids.has(id)) void deleteBlock(id);
    });
  }, [createBlock, deleteBlock, pageId, persistDocument, setSlashMenuState, workspaceId]);

  const splitBlock = useCallback((view: EditorView) => {
    if (!workspaceId || !pageDocRef.current || !view.editable) return false;
    const tr = view.state.tr.deleteSelection();
    const top = topBlockAt(tr.doc, tr.selection.from);
    if (!top || !tr.selection.$from.parent.isTextblock) return false;

    const offset = tr.selection.from - top.pos - 1;
    const leading = top.node.cut(0, offset);
    const trailing: ProseMirrorNode[] = [];
    // Keep inline nodes (and their marks), including inside list wrappers.
    top.node.cut(offset).descendants((node) => {
      if (node.isInline) {
        trailing.push(node);
        return false;
      }
      if (node.isTextblock && trailing.length > 0) trailing.push(stage1Schema.nodes.hard_break.create());
      return true;
    });
    const id = crypto.randomUUID();
    const paragraph = top.node.type.name === "todo"
      ? stage1Schema.nodes.todo.create({ id, checked: false }, trailing)
      : stage1Schema.nodes.paragraph.create({ id, blockType: "paragraph" }, trailing);
    tr.replaceWith(top.pos, top.pos + top.node.nodeSize, [leading, paragraph]);
    const cursor = top.pos + leading.nodeSize + 1;
    tr.setSelection(Selection.near(tr.doc.resolve(cursor))).scrollIntoView();
    commitBlockTransaction(view, tr);

    return true;
  }, [commitBlockTransaction, workspaceId]);

  const exitEmptyListBlock = useCallback(async (view: EditorView, top: TopBlock) => {
    if (!pageDocRef.current || !isListBlock(top.node) || top.node.textContent.length > 0) {
      return false;
    }

    const id = top.node.attrs.id as string | null;
    if (!id || id === "empty") return false;

    const block = contentBlocksRef.current.find((item) => item.id === id);
    if (!block) return false;

    const nextNode = stage1Schema.nodes.paragraph.create({ id, blockType: "paragraph" });
    const nextNodes = topBlocks(view.state.doc).map((item) => item.index === top.index ? nextNode : item.node);
    const nextDoc = createEditorDoc(nextNodes);
    const nextTop = topBlocks(nextDoc)[top.index];
    const { checked: _checked, ...nextProperties } = safeParseProps(block.properties);

    setSlashMenuState(null);
    setEditorDoc(view, nextDoc, textPos(nextTop, 0));
    persistNode(id, nextNode, top.index);
    void updateBlock(id, {
      type: "paragraph",
      properties: {
        ...nextProperties,
        text: "",
        pm: nextNode.toJSON(),
      },
    });
    return true;
  }, [persistNode, setSlashMenuState, updateBlock]);

  const mergeWithPrevious = useCallback(async (view: EditorView, top: TopBlock) => {
    if (top.index <= 0 || textOffset(view, top) !== 0 || !pageDocRef.current) return false;
    const currentId = top.node.attrs.id as string | null;
    if (!currentId || currentId === "empty") return false;

    const previous = topBlocks(view.state.doc)[top.index - 1];
    const previousId = previous.node.attrs.id as string | null;
    if (!previousId || previous.node.type.name === "horizontal_rule") return false;

    const currentBlock = contentBlocksRef.current.find((item) => item.id === currentId);
    const previousBlock = contentBlocksRef.current.find((item) => item.id === previousId);
    if (!currentBlock || !previousBlock) return false;

    const mergeOffset = previous.node.textContent.length;
    const mergedText = `${previous.node.textContent}${top.node.textContent}`;
    const mergedNode = blockToNode(previousBlock, mergedText);
    const nextNodes = topBlocks(view.state.doc)
      .filter((item) => item.index !== top.index)
      .map((item) => item.index === previous.index ? mergedNode : item.node);
    const nextDoc = createEditorDoc(nextNodes);
    const nextPrevious = topBlocks(nextDoc)[previous.index];

    setSlashMenuState(null);
    setEditorDoc(view, nextDoc, textPos(nextPrevious, mergeOffset));
    persistNode(previousId, nextPrevious.node, previous.index);
    await deleteBlock(currentId);
    return true;
  }, [deleteBlock, persistNode, setSlashMenuState]);

  const deleteEmptyBlock = useCallback(async (view: EditorView, top: TopBlock) => {
    const id = top.node.attrs.id as string | null;
    if (!id || id === "empty" || top.node.textContent.length > 0 || view.state.doc.childCount <= 1) {
      return false;
    }

    const nextNodes = topBlocks(view.state.doc)
      .filter((item) => item.index !== top.index)
      .map((item) => item.node);
    const nextDoc = createEditorDoc(nextNodes);
    const focusIndex = Math.min(top.index, nextNodes.length - 1);
    const focusTop = topBlocks(nextDoc)[focusIndex];

    setSlashMenuState(null);
    setEditorDoc(view, nextDoc, textPos(focusTop, 0));
    await deleteBlock(id);
    return true;
  }, [deleteBlock, setSlashMenuState]);

  const applySlashCommand = useCallback((item: SlashCommandItem) => {
    const view = editorViewRef.current;
    if (!view) return;
    const top = topBlockAt(view.state.doc, view.state.selection.from);
    if (!top) return;
    const id = top.node.attrs.id as string | null;
    if (!id) return;

    const localItem = item as LocalSlashItem;
    const selection = view.state.selection.$from;
    const parent = selection.parent;
    const position = parent.isTextblock ? selection.before() : top.pos;
    const current = parent.isTextblock ? parent : top.node;
    const nextText = removeSlashTrigger(current.textContent);
    if (RICH_TYPES.includes(localItem.blockType)) {
      const rich = createRichNode(stage1Schema, localItem.blockType, selection.depth === 1 ? id : null, localItem.attrs, nextText);
      const paragraph = stage1Schema.nodes.paragraph.create();
      const tr = view.state.tr.replaceWith(position, position + current.nodeSize, rich.isAtom ? [rich, paragraph] : rich);
      tr.setSelection(Selection.near(tr.doc.resolve(position + (rich.isAtom ? rich.nodeSize + 1 : rich.type.name === "toggle" ? 2 : 1))));
      commitBlockTransaction(view, tr);
      if (localItem.blockType === 'database' && selection.depth === 1) {
        void updateBlock(id, {
          type: 'database',
          properties: { text: nextText, ...localItem.attrs, pm: rich.toJSON() },
        });
      }
      return;
    }
    if (selection.depth > 1) {
      const temporary = { id: "", type: localItem.blockType, properties: "{}" } as Block;
      const replacement = blockToNode(temporary, nextText);
      const tr = view.state.tr.replaceWith(position, position + current.nodeSize, replacement.type.create({ ...replacement.attrs, id: null }, replacement.content));
      commitBlockTransaction(view, tr.setSelection(Selection.near(tr.doc.resolve(position + textStartOffset(replacement) + nextText.length))));
      return;
    }
    const block = contentBlocksRef.current.find((item) => item.id === id) ?? {
      id,
      parent_id: pageId,
      type: nodeTypeToBlockType(top.node),
      properties: JSON.stringify({ text: top.node.textContent, pm: top.node.toJSON() }),
      position: top.index,
      workspace_id: workspaceId,
      created_at: "",
      updated_at: "",
    } satisfies Block;
    const nextNode = blockToNode({ ...block, type: localItem.blockType }, nextText);
    const nextNodes = topBlocks(view.state.doc).map((item) => item.index === top.index ? nextNode : item.node);
    const nextDoc = createEditorDoc(nextNodes);
    const nextTop = topBlocks(nextDoc)[top.index];

    setSlashMenuState(null);
    setEditorDoc(view, nextDoc, textPos(nextTop, nextText.length));
    persistNode(id, nextTop.node, top.index);
    void updateBlock(id, {
      type: localItem.blockType,
      properties: {
        ...safeParseProps(block.properties),
        text: nextText,
        pm: nextTop.node.toJSON(),
      },
    });
  }, [commitBlockTransaction, pageId, persistNode, setSlashMenuState, updateBlock, workspaceId]);

  const handleKeyDown = useCallback((view: EditorView, event: KeyboardEvent): boolean => {
    if (["Backspace", "Delete"].includes(event.key) && view.state.selection instanceof NodeSelection && view.state.selection.node.isAtom) {
      commitBlockTransaction(view, view.state.tr.deleteSelection());
      return true;
    }
    if ((event.key === "Backspace" || event.key === "Delete") && selectionCoversDocument(view)) {
      const firstBlock = topBlocks(view.state.doc)[0];
      const fallbackBlock = contentBlocksRef.current[0];
      const id = firstBlock?.node.attrs.id as string | null ?? fallbackBlock?.id;
      if (id && id !== "empty") {
        event.preventDefault();
        event.stopPropagation();

        const nextNode = stage1Schema.nodes.paragraph.create({ id, blockType: "paragraph" });
        const nextDoc = createEditorDoc([nextNode]);
        const removedIds = topBlocks(view.state.doc)
          .map((block) => block.node.attrs.id as string | null)
          .filter((blockId): blockId is string => Boolean(blockId && blockId !== id && blockId !== "empty"));

        setSlashMenuState(null);
        setEditorDoc(view, nextDoc, 1);
        persistNode(id, nextNode, 0);
        removedIds.forEach((blockId) => void deleteBlock(blockId));
        return true;
      }
    }

    if (slashStateRef.current) {
      if (["Escape", "ArrowUp", "ArrowDown", "Enter"].includes(event.key) && !(event.key === "Enter" && event.shiftKey)) {
        event.preventDefault();
        event.stopPropagation();
        if (event.key === "Escape") {
          setSlashMenuState(null);
          view.focus();
          return true;
        }
        if (event.key === "Enter") {
          const firstItem = filterSlashItems(LOCAL_SLASH_ITEMS, slashStateRef.current.query)[0];
          if (firstItem && !slashMenuRef.current?.onKeyDown(event)) {
            applySlashCommand(firstItem);
          }
          return true;
        }
        return slashMenuRef.current?.onKeyDown(event) ?? true;
      }
    }

    return false;
  }, [applySlashCommand, commitBlockTransaction, deleteBlock, persistNode, setSlashMenuState]);

  // Yjs applies the initial sync to this view; rebuilding it would unmount rich-block controls.
  useEffect(() => {
    const host = editorHostRef.current;
    if (!host || !pageDoc) return;
    const yXmlFragment = getEditorFragment(pageDoc, contentBlocks, !remoteSyncEnabled || remoteInitialSyncDoneRef.current);
    const { doc, mapping } = initProseMirrorDoc(yXmlFragment, stage1Schema);

    const richViews = createRichViews(workspaceId, pageId, commitBlockTransaction);
    const view = new EditorView(host, {
      state: EditorState.create({
        doc,
        plugins: [
          ySyncPlugin(yXmlFragment, { mapping }),
          yUndoPlugin(),
          blockInteractions,
          keymap({
            "Mod-b": toggleMark(stage1Schema.marks.strong),
            "Mod-i": toggleMark(stage1Schema.marks.em),
            "Mod-z": undoCommand,
            "Mod-y": redoCommand,
            "Shift-Mod-z": redoCommand,
          }),
          keymap({
            Enter: (_state, _dispatch, view) => {
              if (!view) return false;
              const top = topBlockAt(view.state.doc, view.state.selection.from);
              if (view.state.selection.$from.depth >= 2 && view.state.selection.$from.node(-1).type === stage1Schema.nodes.list_item) {
                const dispatch = (tr: Transaction) => commitBlockTransaction(view, tr);
                return splitListItemKeepMarks(stage1Schema.nodes.list_item)(view.state, dispatch)
                  || liftListItem(stage1Schema.nodes.list_item)(view.state, dispatch);
              }
              if (newlineInCode(view.state, view.dispatch)) return true;
              if (top?.node.isAtom) {
                const position = top.pos + top.node.nodeSize;
                const tr = view.state.tr.insert(position, stage1Schema.nodes.paragraph.create());
                commitBlockTransaction(view, tr.setSelection(Selection.near(tr.doc.resolve(position + 1))));
                return true;
              }
              if (view.state.selection.$from.parent.type.name === "toggle_title") {
                view.dispatch(view.state.tr.setSelection(Selection.near(view.state.doc.resolve(view.state.selection.$from.after() + 1))).scrollIntoView());
                return true;
              }
              if (view.state.selection.$from.depth > 1) return splitTextBlock(view.state, tr => commitBlockTransaction(view, tr));
              if (top?.node.type.name === "todo" && top.node.content.size === 0) {
                commitBlockTransaction(view, view.state.tr.replaceWith(top.pos, top.pos + top.node.nodeSize,
                  stage1Schema.nodes.paragraph.create({ id: top.node.attrs.id })));
                return true;
              }
              return splitBlock(view);
            },
            "Shift-Enter": (_state, _dispatch, view) => {
              if (!view) return false;
              if (view.state.selection.$from.parent.type.name === "code_block") {
                view.dispatch(view.state.tr.insertText("\n").scrollIntoView());
                return true;
              }
              const hardBreak = stage1Schema.nodes.hard_break.create();
              view.dispatch(view.state.tr.replaceSelectionWith(hardBreak).scrollIntoView());
              return true;
            },
            Tab: (_state, _dispatch, view) => {
              if (!view) return false;
              if (isInTable(view.state)) return goToNextCell(1)(view.state, tr => commitBlockTransaction(view, tr));
              if (view.state.selection.$from.depth < 2 || view.state.selection.$from.node(-1).type !== stage1Schema.nodes.list_item) return false;
              sinkListItem(stage1Schema.nodes.list_item)(view.state, tr => commitBlockTransaction(view, tr));
              return true;
            },
            "Shift-Tab": (_state, _dispatch, view) => {
              if (!view) return false;
              if (isInTable(view.state)) return goToNextCell(-1)(view.state, tr => commitBlockTransaction(view, tr));
              if (view.state.selection.$from.depth < 2 || view.state.selection.$from.node(-1).type !== stage1Schema.nodes.list_item) return false;
              liftListItem(stage1Schema.nodes.list_item)(view.state, tr => commitBlockTransaction(view, tr));
              return true;
            },
            Backspace: (_state, _dispatch, view) => {
              if (!view) return false;
              const top = topBlockAt(view.state.doc, view.state.selection.from);
              if (!top || !view.state.selection.empty || (textOffset(view, top) !== 0 && view.state.selection.from !== Selection.atStart(view.state.doc).from)) return false;
              if (top.index === 0) {
                const titleInput = titleInputRef.current;
                if (!titleInput) return false;
                setSlashMenuState(null);
                titleInput.focus();
                titleInput.setSelectionRange(titleInput.value.length, titleInput.value.length);
                return true;
              }
              void exitEmptyListBlock(view, top).then((exited) => {
                if (exited) return;
                void mergeWithPrevious(view, top).then((merged) => {
                  if (!merged) void deleteEmptyBlock(view, top);
                });
              });
              return true;
            },
          }),
          keymap(baseKeymap),
          tableEditing(),
          richViews.plugin,
        ],
      }),
      editable: () => !lockedRef.current,
      nodeViews: richViews.nodeViews,
      handleKeyDown,
      handleClick(view, _pos, event) {
        const target = event.target as HTMLElement;
        const checkbox = target.closest("input[type='checkbox']");
        const blockEl = target.closest("[data-block-id]");
        const id = blockEl?.getAttribute("data-block-id");
        if (!checkbox || !id) return false;
        const top = topBlocks(view.state.doc).find((item) => item.node.attrs.id === id);
        if (!top || top.node.type.name !== "todo") return false;

        const checked = (checkbox as HTMLInputElement).checked;
        const nextNode = stage1Schema.nodes.todo.create({ id, checked }, top.node.content);
        const nextNodes = topBlocks(view.state.doc).map((item) => item.index === top.index ? nextNode : item.node);
        const nextDoc = createEditorDoc(nextNodes);
        const yDoc = pageDocRef.current;
        if (yDoc) {
          yDoc.transact(() => setEditorDoc(view, nextDoc, view.state.selection.from), "block-attribute");
        } else {
          setEditorDoc(view, nextDoc, view.state.selection.from);
        }
        persistNode(id, nextNode, top.index);
        return false;
      },
      dispatchTransaction(transaction) {
        if (transaction.docChanged && (!remoteSyncEnabled || remoteInitialSyncDoneRef.current)) {
          const ids = new Set<string>();
          let needsIdentity = false;
          transaction.doc.forEach(node => {
            const id = node.attrs.id;
            if (!id || ids.has(id)) needsIdentity = true;
            if (id) ids.add(id);
          });
          if (needsIdentity) {
            commitBlockTransaction(view, transaction);
            return;
          }
        }
        if (transaction.docChanged && blockMenuRef.current) closeBlockMenu();
        const nextState = view.state.apply(transaction);
        view.updateState(nextState);
        updateFormatState(view);
        if (!transaction.docChanged) return;

        requestAnimationFrame(() => {
          if (editorViewRef.current === view) { normalizeEditorListOrders(view); focusLinkedBlock(view, pageId); }
        });
        persistDocument(nextState.doc);
        const query = nextState.selection.$from.parent.isTextblock && !["code_block", "toggle_title"].includes(nextState.selection.$from.parent.type.name) ? slashQuery(nextState.selection.$from.parent.textContent) : null;
        if (query === null) {
          setSlashMenuState(null);
          return;
        }
        try {
          const rect = view.coordsAtPos(nextState.selection.from);
          setSlashMenuState({
            query,
            clientRect: new DOMRect(rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top),
          });
        } catch {
          setSlashMenuState(null);
        }
      },
    });

    editorViewRef.current = view;
    focusLinkedBlock(view, pageId);
    requestAnimationFrame(() => {
      if (editorViewRef.current === view) normalizeEditorListOrders(view);
    });
    return () => {
      editorViewRef.current = null;
      view.destroy();
    };
  }, [closeBlockMenu, commitBlockTransaction, deleteEmptyBlock, exitEmptyListBlock, handleKeyDown, mergeWithPrevious, pageDoc, persistDocument, persistNode, remoteSyncEnabled, setSlashMenuState, splitBlock, updateFormatState, workspaceId, pageId]);

  useEffect(() => {
    const view = editorViewRef.current;
    if (!view || contentBlocks.length === 0) return;
    const hasPlaceholder = view.state.doc.firstChild?.attrs.id === "empty";
    if (hasPlaceholder && view.state.doc.childCount > 1) {
      view.dispatch(view.state.tr.setNodeMarkup(0, undefined, {
        ...view.state.doc.firstChild!.attrs, id: contentBlocks[0].id,
      }));
    } else if (hasPlaceholder) {
      const placeholder = view.state.doc.firstChild!;
      const nextDoc = placeholder.content.size > 0
        ? createEditorDoc([placeholder.type.create({ ...placeholder.attrs, id: contentBlocks[0].id }, placeholder.content)])
        : pageDocFromBlocks(contentBlocks);
      const position = view.state.selection.from;
      const tr = view.state.tr.replaceWith(0, view.state.doc.content.size, nextDoc.content);
      view.dispatch(tr.setSelection(Selection.near(tr.doc.resolve(Math.min(position, tr.doc.content.size)))));
    }
  }, [contentBlocks]);

  useEffect(() => {
    editorViewRef.current?.setProps({ editable: () => !locked });
  }, [locked]);

  useEffect(() => {
    const timers = saveTimers.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const handleTitleChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      if (!page) return;
      void updateBlock(pageId, {
        properties: { ...pageProps, text: e.target.value },
      });
    },
    [page, pageId, pageProps, updateBlock],
  );

  const handleEmojiChange = useCallback(
    (emoji: string | undefined) => {
      void updateBlock(pageId, {
        properties: { ...pageProps, emoji },
      });
    },
    [pageId, pageProps, updateBlock],
  );

  const handleCoverChange = useCallback(
    (cover: string | undefined) => {
      void updateBlock(pageId, {
        properties: { ...pageProps, cover },
      });
    },
    [pageId, pageProps, updateBlock],
  );

  const toggleFormat = useCallback((mark: InlineMark) => {
    const view = editorViewRef.current;
    const markType = view ? stage1Schema.marks[mark] : null;
    if (!view || !markType) return;
    toggleInlineMark(view, markType);
    setFormatState(bubbleState(view));
  }, []);

  const setFormatColor = useCallback((kind: "text_color" | "highlight", color: string | null) => {
    const view = editorViewRef.current;
    if (!view) return;
    setColorMark(view, kind, color);
    setFormatState(bubbleState(view));
  }, []);

  const refocusEditor = useCallback(() => editorViewRef.current?.focus(), []);
  const clearFormatting = useCallback(() => {
    const view = editorViewRef.current;
    if (!view || !view.editable) return;
    view.dispatch(view.state.tr.removeMark(view.state.selection.from, view.state.selection.to));
    view.focus();
  }, []);
  const copySelection = useCallback(() => {
    const view = editorViewRef.current;
    if (view) void navigator.clipboard.writeText(view.state.doc.textBetween(view.state.selection.from, view.state.selection.to, "\n"));
  }, []);
  const setSelectionLink = useCallback((href: string | null) => {
    const view = editorViewRef.current;
    if (!view || !view.editable) return;
    const { from, to } = view.state.selection;
    const tr = view.state.tr.removeMark(from, to, stage1Schema.marks.link);
    if (href) tr.addMark(from, to, stage1Schema.marks.link.create({ href }));
    view.dispatch(tr);
    view.focus();
  }, []);
  const changeBlockType = useCallback((type: TextBlockType) => {
    const view = editorViewRef.current;
    if (!view || !view.editable) return;
    const top = topBlockAt(view.state.doc, view.state.selection.from);
    if (!top) return;
    const selection = view.state.selection.$from;
    if (selection.parent.type.name === "toggle_title") return;
    const nested = RICH_TYPES.includes(nodeTypeToBlockType(top.node)) && selection.depth > 1;
    const current = nested ? selection.parent : top.node;
    const position = nested ? selection.before() : top.pos;
    if (RICH_TYPES.includes(nodeTypeToBlockType(top.node)) && !nested) return;
    const inline: ProseMirrorNode[] = [];
    current.descendants(node => {
      if (node.isInline) { inline.push(node); return false; }
      if (node.isTextblock && inline.length) inline.push(stage1Schema.nodes.hard_break.create());
      return true;
    });
    const attrs = { ...current.attrs };
    let node: ProseMirrorNode;
    if (type === "bulleted_list" || type === "numbered_list") {
      node = stage1Schema.nodes[type === "bulleted_list" ? "bullet_list" : "ordered_list"].create(attrs,
        stage1Schema.nodes.list_item.create(null, stage1Schema.nodes.paragraph.create(null, inline)));
    } else if (type.startsWith("heading_")) {
      node = stage1Schema.nodes.heading.create({ ...attrs, level: headingLevel(type) }, inline);
    } else if (type === "code") {
      const text = current.textBetween(0, current.content.size, "\n", "\n");
      node = stage1Schema.nodes.code_block.create(attrs, text ? stage1Schema.text(text) : undefined);
    } else {
      const name = type === "quote" ? "blockquote" : type;
      node = stage1Schema.nodes[name].create(attrs, inline);
    }
    const { from, to } = view.state.selection;
    const first = position + textStartOffset(node);
    const fromOffset = view.state.doc.textBetween(position + 1, from).length;
    const toOffset = view.state.doc.textBetween(position + 1, Math.min(to, position + current.nodeSize - 1)).length;
    const tr = view.state.tr.replaceWith(position, position + current.nodeSize, node);
    tr.setSelection(TextSelection.create(tr.doc, first + Math.min(fromOffset, node.textContent.length), first + Math.min(toOffset, node.textContent.length)));
    commitBlockTransaction(view, tr);
  }, [commitBlockTransaction]);

  if (!page || !pageDoc) return null;

  const title = getPageTitle(page);
  const slashItems = slashState ? filterSlashItems(LOCAL_SLASH_ITEMS, slashState.query) : [];

  return (
    <div className="studio-editor relative flex h-full min-w-0 flex-col overflow-hidden">
      <div className="studio-page-toolbar flex shrink-0 items-center gap-1 border-b border-[var(--color-border-subtle)] px-4 py-2 text-xs text-[var(--color-text-secondary)]">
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
              {index === 0 && <FileText size={12} className="shrink-0 text-[var(--color-accent)]" />}
              {index > 0 && <ChevronRight size={10} className="shrink-0 text-[var(--color-text-muted)]/50" />}
              {isLast ? (
                <span className="max-w-[200px] truncate text-[var(--color-text-secondary)]">{crumbTitle}</span>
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
        {focusMode && <Button variant="ghost" size="sm" onClick={toggleFocusMode}><Focus size={14} />Exit focus mode</Button>}
        <DropdownMenu><DropdownMenuTrigger asChild><button aria-label="Page actions" className="studio-icon-button"><MoreHorizontal size={16} /></button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setLocked(value => !value)}><LockKeyhole size={14} />{locked ? 'Unlock page' : 'Lock page'}</DropdownMenuItem>
            <DropdownMenuItem onSelect={toggleFocusMode}><Focus size={14} />{focusMode ? 'Exit focus mode' : 'Enter focus mode'}</DropdownMenuItem>
            <DropdownMenuItem disabled={locked} onSelect={() => setImportOpen(true)}><Upload size={14} />Import content</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setCommentsOpen(value => !value)}><MessageSquare size={14} />{commentsOpen ? 'Hide comments' : 'Comments'}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

      </div>

      <div className="motion-block-editor min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
      <PageHeader
        disabled={locked}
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
          "studio-document-column mx-auto w-full shrink-0 px-8 pb-4",
          !pageProps.emoji && !pageProps.cover ? "pt-4" : "pt-2",
        )}
      >
        <input
          ref={titleInputRef}
          type="text"
          value={title}
          onChange={handleTitleChange}
          aria-label="Page title"
          readOnly={locked}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || locked) return;
            const input = event.currentTarget;
            const atEnd = input.selectionStart === input.value.length && input.selectionEnd === input.value.length;
            if (event.key !== "Enter" && !(event.key === "ArrowDown" && atEnd)) return;
            event.preventDefault();
            const view = editorViewRef.current;
            if (!view) return;
            setSlashMenuState(null);
            view.dispatch(view.state.tr.setSelection(Selection.atStart(view.state.doc)).scrollIntoView());
            view.focus();
          }}
          className="w-full border-none bg-transparent text-[2.2rem] font-bold leading-tight text-[var(--color-text)] outline-none caret-[var(--color-accent)] placeholder:text-[var(--color-text-muted)]"
          placeholder="Untitled"
          spellCheck={false}
        />
      </div>

        <div className="motion-unified-editor studio-document-column mx-auto w-full px-8 pb-24">
          <div ref={editorHostRef} />
        </div>
      </div>

      <EditorSyncStatus pageId={pageId} workspaceId={workspaceId} enabled={remoteSyncEnabled} />

      {blockMenu && editorViewRef.current && (
        <BlockContextMenu key={`${blockMenu.blockId}:${blockMenu.pos}`} view={editorViewRef.current} request={blockMenu}
          pageId={pageId} updatedAt={blocks.get(blockMenu.blockId)?.updated_at}
          onClose={closeBlockMenu} onTransaction={commitBlockTransaction} onTurnInto={changeBlockType} />
      )}

      {slashState && (
        <SlashMenu
          ref={slashMenuRef}
          items={slashItems}
          command={applySlashCommand}
          clientRect={() => slashState.clientRect}
        />
      )}

      <EditorFormatToolbar
        state={formatState}
        onToggle={toggleFormat}
        onColor={setFormatColor}
        onBlockType={changeBlockType}
        onClear={clearFormatting}
        onLink={setSelectionLink}
        onCopy={copySelection}
        onRefocus={refocusEditor}
      />
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} onImport={html => {
        const view = editorViewRef.current;
        if (!view || locked) return;
        const container = document.createElement('div');
        container.innerHTML = html;
        const content = ProseMirrorDOMParser.fromSchema(stage1Schema).parse(container).content;
        commitBlockTransaction(view, view.state.tr.insert(view.state.doc.content.size, content));
      }} />
      {commentsOpen && <div className="studio-comment-drawer"><CommentsPanel pageId={pageId} open={commentsOpen} onClose={() => setCommentsOpen(false)} /></div>}
    </div>
  );
}
