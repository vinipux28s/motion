import { useEffect, useRef, useMemo, useCallback, useState } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Image from "@tiptap/extension-image";
import Highlight from "@tiptap/extension-highlight";
import Typography from "@tiptap/extension-typography";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import { TextStyle } from "@tiptap/extension-text-style";
import Color from "@tiptap/extension-color";
import Superscript from "@tiptap/extension-superscript";
import Subscript from "@tiptap/extension-subscript";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { mergeAttributes } from "@tiptap/core";
import { Table } from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import { common, createLowlight } from "lowlight";
import { Callout } from "@/extensions/callout";
import { Details, DetailsSummary, DetailsContent } from "@/extensions/details.tsx";
import { BlockHandle } from "@/extensions/block-handle";
import { Audio } from "@/extensions/audio";
import { Columns, Column } from "@/extensions/columns";
import { WebBookmark } from "@/extensions/web-bookmark";
import { FileBlock } from "@/extensions/file-block";
import { MathBlock } from "@/extensions/math-block";
import { Embed } from "@/extensions/embed";
import { Comment } from "@/extensions/comment";
import { Breadcrumb } from "@/extensions/breadcrumb";
import { ButtonBlock } from "@/extensions/button-block";
import { SyncedBlock } from "@/extensions/synced-block";
import { EmojiNode } from "@/extensions/emoji-node";
import { DateBlock } from "@/extensions/date-block";
import { FormBlock } from "@/extensions/form-block";
import { motion } from "framer-motion";
import { FileText, Clock, MoreHorizontal, ChevronRight, ArrowLeft, ArrowRight, ListTree, Lock, Unlock, MessageSquare } from "lucide-react";
import {
  SlashCommands,
  getSlashCommandItems,
  filterSlashItems,
} from "@/extensions/slash-commands";
import { createSlashMenuRenderer } from "@/extensions/slash-menu-renderer";

import { useBlockStore } from "@/stores/block-store";
import { usePageHistory } from "@/stores/page-history";
import { useRecentsStore } from "@/stores/recents-store";
import { cn } from "@/lib/utils";
import type { BlockProperties } from "@/types";
import { FloatingToolbar } from "./FloatingToolbar";
import { TableToolbar } from "./TableToolbar";
import { CommentsPanel } from "./CommentsPanel";
import { openUrl } from "@tauri-apps/plugin-opener";
import { PageHeader } from "./PageHeader";
import { ImportDialog } from "./ImportDialog";
import { toast } from "@/components/ui/toaster";
import { htmlToMarkdown } from "@/lib/markdown-export";
import { uploadToS3, isS3Configured } from "@/lib/s3-upload";
import { connectToRemote, disconnectFromRemote, setWorkspaceId } from "@/lib/sync-engine";
import { useUIStore } from "@/stores/ui-store";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  TooltipProvider,
} from "@/components/ui/tooltip";

import "@/styles/editor.css";

const SAVE_DEBOUNCE_MS = 500;

interface BlockEditorProps {
  pageId: string;
}

function safeParseProps(json: string): BlockProperties {
  try {
    return JSON.parse(json);
  } catch {
    return {};
  }
}

function formatRelativeTime(dateString?: string): string {
  if (!dateString) return "";
  const date = new Date(dateString);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString();
}

// ── Table of Contents ─────────────────────────────────────────

interface TocHeading {
  id: string;
  text: string;
  level: number;
}

function TableOfContents({ editor }: { editor: ReturnType<typeof useEditor> }) {
  const [headings, setHeadings] = useState<TocHeading[]>([]);

  useEffect(() => {
    if (!editor) return;

    const extractHeadings = () => {
      const items: TocHeading[] = [];
      editor.state.doc.descendants((node, pos) => {
        if (node.type.name === "heading") {
          const id = `heading-${pos}`;
          items.push({
            id,
            text: node.textContent || "Untitled",
            level: node.attrs.level as number,
          });
        }
      });
      setHeadings(items);
    };

    extractHeadings();
    editor.on("update", extractHeadings);
    return () => { editor.off("update", extractHeadings); };
  }, [editor]);

  if (headings.length === 0) {
    return (
      <div className="w-56 shrink-0 border-l border-[var(--color-border)]/50 p-4">
        <p className="text-xs text-[var(--color-text-muted)]">
          Add headings to see a table of contents.
        </p>
      </div>
    );
  }

  return (
    <nav className="w-56 shrink-0 border-l border-[var(--color-border)]/50 overflow-y-auto py-4 px-3">
      <h4 className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-muted)] mb-3">
        On this page
      </h4>
      <ul className="space-y-0.5">
        {headings.map((h) => (
          <li key={h.id}>
            <button
              onClick={() => {
                if (!editor) return;
                // Find the heading node at position and scroll to it
                const pos = parseInt(h.id.replace("heading-", ""), 10);
                editor.chain().focus().setTextSelection(pos + 1).run();
                // Scroll the heading into view
                const { view } = editor;
                const dom = view.domAtPos(pos + 1);
                if (dom.node) {
                  const el = dom.node instanceof HTMLElement ? dom.node : dom.node.parentElement;
                  el?.scrollIntoView({ behavior: "smooth", block: "center" });
                }
              }}
              className={cn(
                "w-full text-left text-xs py-1 rounded px-2 truncate",
                "text-[var(--color-text-muted)] hover:text-[var(--color-text)]",
                "hover:bg-[var(--color-sidebar-hover)] transition-colors cursor-pointer",
              )}
              style={{ paddingLeft: `${(h.level - 1) * 12 + 8}px` }}
              title={h.text}
            >
              {h.text}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

// ── Floating Table Toolbar ───────────────────────────────────

function FloatingTableToolbar({ editor }: { editor: ReturnType<typeof useEditor> }) {
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!editor) return;

    const update = () => {
      // Find the table node the cursor is inside
      const { selection } = editor.state;
      const $pos = selection.$from;

      let tableNode: HTMLElement | null = null;
      for (let depth = $pos.depth; depth >= 0; depth--) {
        if ($pos.node(depth).type.name === "table") {
          const domNode = editor.view.nodeDOM($pos.before(depth));
          if (domNode instanceof HTMLElement) {
            tableNode = domNode;
          }
          break;
        }
      }

      if (!tableNode) {
        setPos(null);
        return;
      }

      // Position toolbar above the table, inside the scrollable container
      const scrollContainer = editor.view.dom.closest(".overflow-y-auto");
      if (!scrollContainer) {
        setPos(null);
        return;
      }

      const containerRect = scrollContainer.getBoundingClientRect();
      const tableRect = tableNode.getBoundingClientRect();

      setPos({
        top: tableRect.top - containerRect.top + scrollContainer.scrollTop - 40,
        left: tableRect.left - containerRect.left,
        width: tableRect.width,
      });
    };

    update();
    editor.on("selectionUpdate", update);
    editor.on("update", update);

    // Also update on scroll
    const scrollEl = editor.view.dom.closest(".overflow-y-auto");
    const onScroll = () => update();
    scrollEl?.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      editor.off("selectionUpdate", update);
      editor.off("update", update);
      scrollEl?.removeEventListener("scroll", onScroll);
    };
  }, [editor]);

  if (!pos || !editor) return null;

  return (
    <div
      ref={toolbarRef}
      className="absolute z-20 flex justify-center pointer-events-none"
      style={{
        top: `${pos.top}px`,
        left: `${pos.left}px`,
        width: `${pos.width}px`,
      }}
    >
      <div className="pointer-events-auto">
        <TableToolbar editor={editor} />
      </div>
    </div>
  );
}

export function BlockEditor({ pageId }: BlockEditorProps) {
  const { blocks, updateBlock, deleteBlock, createBlock, openPage, getBreadcrumbs } = useBlockStore();
  const workspaceId = blocks.get(pageId)?.workspace_id ?? "";
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pageIdRef = useRef(pageId);
  pageIdRef.current = pageId;
  const pageHistory = usePageHistory();
  const [showToc, setShowToc] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [locked, setLocked] = useState(false);
  const [isInTable, setIsInTable] = useState(false);

  // Track page visits in history + recents
  useEffect(() => {
    pageHistory.push(pageId);
    useRecentsStore.getState().addRecent(pageId);
  }, [pageId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Remote sync via SignalR when enabled
  const remoteSyncEnabled = useUIStore((s) => s.remoteSyncEnabled);
  const remoteSyncUrl = useUIStore((s) => s.remoteSyncUrl);

  useEffect(() => {
    if (!remoteSyncEnabled || !workspaceId) return;
    setWorkspaceId(workspaceId);
    let cleanup: (() => void) | undefined;
    connectToRemote(pageId, remoteSyncUrl).then((fn) => {
      cleanup = fn;
    }).catch((err) => {
      console.warn("[Sync] Failed to connect:", err);
    });
    return () => {
      cleanup?.();
      disconnectFromRemote(pageId);
    };
  }, [pageId, workspaceId, remoteSyncEnabled, remoteSyncUrl]);

  const page = blocks.get(pageId);
  const pageProps = page ? safeParseProps(page.properties) : {};

  const wordCount = useMemo(() => {
    const content = (pageProps.content as string) || "";
    const text = content.replace(/<[^>]*>/g, " ").trim();
    if (!text) return 0;
    return text.split(/\s+/).filter(Boolean).length;
  }, [pageProps.content]);

  const readingTime = useMemo(() => {
    const mins = Math.max(1, Math.ceil(wordCount / 200));
    return `${mins} min read`;
  }, [wordCount]);

  const breadcrumbs = useMemo(() => getBreadcrumbs(pageId), [pageId, getBreadcrumbs, blocks]);

  // Listen for "Sub-page" slash command
  useEffect(() => {
    const handleCreateSubpage = async () => {
      if (!workspaceId) return;
      try {
        const child = await createBlock({
          parentId: pageId,
          type: "page",
          properties: { text: "Untitled" },
          workspaceId,
        });
        await openPage(workspaceId, child.id);
      } catch (err) {
        console.error("Failed to create sub-page:", err);
      }
    };
    window.addEventListener("motion:create-subpage", handleCreateSubpage);
    return () => window.removeEventListener("motion:create-subpage", handleCreateSubpage);
  }, [pageId, workspaceId, createBlock, openPage]);

  const handleTitleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (!page) return;
      const current = safeParseProps(page.properties);
      updateBlock(pageId, {
        properties: { ...current, text: e.target.value },
      });
    },
    [page, pageId, updateBlock]
  );

  const handleEmojiChange = useCallback(
    (emoji: string | undefined) => {
      if (!page) return;
      const current = safeParseProps(page.properties);
      updateBlock(pageId, {
        properties: { ...current, emoji },
      });
    },
    [page, pageId, updateBlock]
  );

  const handleCoverChange = useCallback(
    (cover: string | undefined) => {
      if (!page) return;
      const current = safeParseProps(page.properties);
      updateBlock(pageId, {
        properties: { ...current, cover },
      });
    },
    [page, pageId, updateBlock]
  );

  const extensions = useMemo(() => [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      codeBlock: false, // replaced by CodeBlockLowlight
      // StarterKit v3 bundles link + underline — disable them so our
      // standalone imports (with custom config) are used instead.
      link: false,
      underline: false,
    }),
    Placeholder.configure({
      placeholder: ({ node }) => {
        if (node.type.name === "heading") return "Heading";
        return "Type '/' for commands...";
      },
    }),
    Underline,
    Link.configure({
      openOnClick: false,
      HTMLAttributes: { class: "editor-link" },
    }),
    TaskList,
    TaskItem.configure({ nested: true }),
    Image.configure({ inline: false, allowBase64: false }),
    Highlight.configure({ multicolor: true }),
    Typography,
    TextStyle,
    Color,
    Superscript,
    Subscript,
    CodeBlockLowlight.extend({
      renderHTML({ node, HTMLAttributes }) {
        return [
          "pre",
          mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, {
            "data-language": node.attrs.language || "plain",
          }),
          [
            "code",
            {
              class: node.attrs.language
                ? this.options.languageClassPrefix + node.attrs.language
                : null,
            },
            0,
          ],
        ];
      },
    }).configure({
      lowlight: createLowlight(common),
    }),
    Table.configure({
      resizable: true,
      HTMLAttributes: { class: "editor-table" },
    }),
    TableRow,
    TableCell,
    TableHeader,
    Callout,
    Details,
    DetailsSummary,
    DetailsContent,
    BlockHandle,
    Audio,
    Columns,
    Column,
    WebBookmark,
    FileBlock,
    MathBlock,
    Embed,
    Comment,
    Breadcrumb,
    ButtonBlock,
    SyncedBlock,
    EmojiNode,
    DateBlock,
    FormBlock,
    SlashCommands.configure({
      suggestion: {
        items: ({ query }: { query: string }) =>
          filterSlashItems(getSlashCommandItems(), query),
        render: createSlashMenuRenderer,
      },
    }),
  ], []);

  const editor = useEditor(
    {
      extensions,
      content: (pageProps.content as string) || "<p></p>",
      editorProps: {
        attributes: {
          class: "tiptap-editor",
          spellcheck: "true",
        },
        handleClick: (_view, _pos, event) => {
          // Open links in system browser on Ctrl/Cmd+Click
          const target = event.target as HTMLElement;
          const link = target.closest("a");
          if (link && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            const href = link.getAttribute("href");
            if (href) {
              openUrl(href).catch((err) =>
                console.error("Failed to open URL:", err),
              );
            }
            return true;
          }
          return false;
        },
        handlePaste: (view, event) => {
          const items = event.clipboardData?.items;
          if (!items) return false;

          for (const item of Array.from(items)) {
            if (item.type.startsWith("image/")) {
              event.preventDefault();
              const file = item.getAsFile();
              if (!file) return false;

              if (isS3Configured()) {
                uploadToS3(file, { prefix: "images" }).then((src) => {
                  view.dispatch(
                    view.state.tr.replaceSelectionWith(
                      view.state.schema.nodes.image.create({ src })
                    )
                  );
                }).catch(() => toast({ message: "Upload failed" }));
              } else {
                const reader = new FileReader();
                reader.onload = (e) => {
                  const src = e.target?.result as string;
                  view.dispatch(
                    view.state.tr.replaceSelectionWith(
                      view.state.schema.nodes.image.create({ src })
                    )
                  );
                };
                reader.readAsDataURL(file);
              }
              return true;
            }
          }
          return false;
        },
        handleDrop: (view, event) => {
          const files = event.dataTransfer?.files;
          if (!files || files.length === 0) return false;

          const file = files[0];
          if (!file.type.startsWith("image/")) return false;

          event.preventDefault();
          const dropPos = view.posAtCoords({
            left: event.clientX,
            top: event.clientY,
          });

          if (isS3Configured()) {
            uploadToS3(file, { prefix: "images" }).then((src) => {
              if (dropPos) {
                view.dispatch(
                  view.state.tr.insert(
                    dropPos.pos,
                    view.state.schema.nodes.image.create({ src })
                  )
                );
              }
            }).catch(() => toast({ message: "Upload failed" }));
          } else {
            const reader = new FileReader();
            reader.onload = (e) => {
              const src = e.target?.result as string;
              if (dropPos) {
                view.dispatch(
                  view.state.tr.insert(
                    dropPos.pos,
                    view.state.schema.nodes.image.create({ src })
                  )
                );
              }
            };
            reader.readAsDataURL(file);
          }
          return true;
        },
      },
      onUpdate: ({ editor }) => {
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        const currentPageId = pageIdRef.current;
        saveTimerRef.current = setTimeout(() => {
          const html = editor.getHTML();
          const currentProps = safeParseProps(
            useBlockStore.getState().blocks.get(currentPageId)?.properties ?? "{}"
          );
          useBlockStore
            .getState()
            .updateBlock(currentPageId, {
              properties: { ...currentProps, content: html },
            })
            .catch((err: unknown) =>
              console.error("Failed to save content:", err)
            );
        }, SAVE_DEBOUNCE_MS);
      },
      onSelectionUpdate: ({ editor }) => {
        setIsInTable(editor.isActive("table"));
      },
    },
    [] // Editor created once — content swapped on page change
  );

  // Swap editor content when page changes (without recreating the editor)
  useEffect(() => {
    if (!editor || !page) return;
    const content = (safeParseProps(page.properties).content as string) || "<p></p>";
    // Flush any pending save for the PREVIOUS page before swapping
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    // setContent with emitUpdate=false to avoid triggering onUpdate
    editor.commands.setContent(content, { emitUpdate: false });
  }, [pageId, editor]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [pageId]);

  // Toggle editor editability based on lock state
  useEffect(() => {
    if (editor) editor.setEditable(!locked);
  }, [locked, editor]);

  if (!page) return null;

  return (
    <>
    <TooltipProvider delayDuration={300}>
      <div className="flex flex-col h-full overflow-hidden">
        {/* ── Page Header / Breadcrumb bar ────────────── */}
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="flex items-center gap-1 px-6 py-2 border-b border-[var(--color-border)]/50
                     text-xs text-[var(--color-text-muted)] shrink-0"
        >
          {/* Back / Forward navigation */}
          <div className="flex items-center gap-0.5 mr-1">
            <button
              onClick={() => {
                const prev = pageHistory.goBack();
                if (prev && workspaceId) openPage(workspaceId, prev);
              }}
              disabled={!pageHistory.canGoBack()}
              className="rounded-md p-1 hover:bg-[var(--color-bg-secondary)] disabled:opacity-25
                         transition-colors cursor-pointer disabled:cursor-default"
              title="Go back"
            >
              <ArrowLeft size={13} />
            </button>
            <button
              onClick={() => {
                const next = pageHistory.goForward();
                if (next && workspaceId) openPage(workspaceId, next);
              }}
              disabled={!pageHistory.canGoForward()}
              className="rounded-md p-1 hover:bg-[var(--color-bg-secondary)] disabled:opacity-25
                         transition-colors cursor-pointer disabled:cursor-default"
              title="Go forward"
            >
              <ArrowRight size={13} />
            </button>
          </div>

          {breadcrumbs.map((crumb, i) => {
            const crumbProps = safeParseProps(crumb.properties);
            const title = (crumbProps.text as string) || "Untitled";
            const isLast = i === breadcrumbs.length - 1;
            return (
              <span key={crumb.id} className="flex items-center gap-1 min-w-0">
                {i === 0 && (
                  <FileText size={12} className="text-[var(--color-accent)] shrink-0" />
                )}
                {i > 0 && (
                  <ChevronRight size={10} className="text-[var(--color-text-muted)]/50 shrink-0" />
                )}
                {isLast ? (
                  <span className="truncate max-w-[200px] text-[var(--color-text-secondary)]">
                    {title}
                  </span>
                ) : (
                  <button
                    onClick={() => openPage(workspaceId, crumb.id)}
                    className="truncate max-w-[140px] hover:text-[var(--color-text-secondary)]
                               transition-colors cursor-pointer"
                  >
                    {title}
                  </button>
                )}
              </span>
            );
          })}

          <div className="flex-1" />

          {/* Word count */}
          <span className="text-[var(--color-text-muted)] tabular-nums">
            {wordCount} {wordCount === 1 ? "word" : "words"}
          </span>

          <span className="text-[var(--color-border)]">·</span>

          <span className="text-[var(--color-text-muted)]">
            {readingTime}
          </span>

          <span className="text-[var(--color-border)]">·</span>

          {/* Last edited */}
          {page.updated_at && (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="flex items-center gap-1 cursor-default">
                  <Clock size={11} />
                  {formatRelativeTime(page.updated_at)}
                </span>
              </TooltipTrigger>
              <TooltipContent>
                Last edited: {new Date(page.updated_at).toLocaleString()}
              </TooltipContent>
            </Tooltip>
          )}

          {/* Lock Toggle */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={() => setLocked((v) => !v)}
                className={cn(
                  "rounded p-1 transition-colors",
                  locked
                    ? "bg-yellow-500/20 text-yellow-400"
                    : "hover:bg-[var(--color-surface)] text-[var(--color-text-muted)]",
                )}
              >
                {locked ? <Lock size={14} /> : <Unlock size={14} />}
              </button>
            </TooltipTrigger>
            <TooltipContent>{locked ? "Unlock page" : "Lock page (read-only)"}</TooltipContent>
          </Tooltip>

          {/* TOC Toggle */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={() => setShowToc((v) => !v)}
                className={cn(
                  "rounded p-1 transition-colors",
                  showToc
                    ? "bg-[var(--color-accent)]/20 text-[var(--color-accent)]"
                    : "hover:bg-[var(--color-surface)] text-[var(--color-text-muted)]",
                )}
              >
                <ListTree size={14} />
              </button>
            </TooltipTrigger>
            <TooltipContent>Table of contents</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={() => setShowComments((v) => !v)}
                className={cn(
                  "rounded p-1 transition-colors",
                  showComments
                    ? "bg-[var(--color-accent)]/20 text-[var(--color-accent)]"
                    : "hover:bg-[var(--color-surface)] text-[var(--color-text-muted)]",
                )}
              >
                <MessageSquare size={14} />
              </button>
            </TooltipTrigger>
            <TooltipContent>Comments</TooltipContent>
          </Tooltip>

          {/* More menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="rounded p-1 hover:bg-[var(--color-surface)] transition-colors">
                <MoreHorizontal size={14} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem
                onClick={() => {
                  if (editor) {
                    navigator.clipboard.writeText(editor.getText());
                    toast({ message: "Copied as plain text", duration: 2000 });
                  }
                }}
              >
                Copy as text
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  if (editor) {
                    navigator.clipboard.writeText(editor.getHTML());
                    toast({ message: "Copied as HTML", duration: 2000 });
                  }
                }}
              >
                Copy as HTML
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  if (editor) {
                    const md = htmlToMarkdown(editor.getHTML());
                    navigator.clipboard.writeText(md);
                    toast({ message: "Copied as Markdown", duration: 2000 });
                  }
                }}
              >
                Copy as Markdown
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  if (editor) {
                    const title = (pageProps.text as string) || "Untitled";
                    const md = `# ${title}\n\n` + htmlToMarkdown(editor.getHTML());
                    const blob = new Blob([md], { type: "text/markdown" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `${title.replace(/[^a-zA-Z0-9 ]/g, "").trim() || "page"}.md`;
                    a.click();
                    URL.revokeObjectURL(url);
                    toast({ message: "Downloaded as .md file", duration: 2000 });
                  }
                }}
              >
                Export as Markdown
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  if (!editor) return;
                  const title = (pageProps.text as string) || "Untitled";
                  const html = editor.getHTML();
                  const printWindow = window.open("", "_blank");
                  if (printWindow) {
                    printWindow.document.write(`<!DOCTYPE html>
<html><head><title>${title}</title>
<style>
body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 720px; margin: 2rem auto; padding: 0 1rem; color: #1a1a1a; line-height: 1.6; }
h1 { font-size: 2rem; margin-bottom: 0.5em; }
h2 { font-size: 1.5rem; }
h3 { font-size: 1.25rem; }
pre { background: #f5f5f5; padding: 1rem; border-radius: 6px; overflow-x: auto; }
code { background: #f0f0f0; padding: 2px 4px; border-radius: 3px; font-size: 0.9em; }
pre code { background: none; padding: 0; }
blockquote { border-left: 3px solid #ddd; margin-left: 0; padding-left: 1rem; color: #666; }
table { border-collapse: collapse; width: 100%; }
th, td { border: 1px solid #ddd; padding: 8px 12px; text-align: left; }
th { background: #f5f5f5; font-weight: 600; }
img { max-width: 100%; height: auto; }
ul[data-type="taskList"] { list-style: none; padding-left: 0; }
ul[data-type="taskList"] li { display: flex; align-items: flex-start; gap: 0.5rem; }
@media print { body { margin: 0; } }
</style>
</head><body><h1>${title}</h1>${html}</body></html>`);
                    printWindow.document.close();
                    setTimeout(() => printWindow.print(), 250);
                  }
                }}
              >
                Print / PDF
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setShowImport(true)}>
                Import content
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-red-400 focus:text-red-300 focus:bg-red-500/10"
                onClick={() => {
                  const title = (pageProps.text as string) || "Untitled";
                  deleteBlock(pageId);
                  toast({ message: `"${title}" deleted` });
                }}
              >
                Delete page
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </motion.div>

        {/* ── Page cover + emoji ─────────────────── */}
        <PageHeader
          emoji={pageProps.emoji as string | undefined}
          cover={pageProps.cover as string | undefined}
          coverYPosition={pageProps.coverYPosition as number | undefined}
          onEmojiChange={handleEmojiChange}
          onCoverChange={handleCoverChange}
          onCoverYPositionChange={(y) => {
            updateBlock(pageId, {
              properties: { ...pageProps, coverYPosition: y },
            });
          }}
        />

        {/* ── Page title ────────────────────────── */}
        <div className={cn(
          "pb-4 px-8 w-full max-w-[720px] mx-auto shrink-0",
          !pageProps.emoji && !pageProps.cover ? "pt-10" : "pt-2",
        )}>
          <input
            type="text"
            value={(pageProps.text as string) ?? "Untitled"}
            onChange={handleTitleChange}
            className="w-full text-[2.2rem] font-bold bg-transparent border-none outline-none
                       text-[var(--color-text)] placeholder:text-[var(--color-text-muted)]
                       caret-[var(--color-accent)] leading-tight tracking-tight"
            placeholder="Untitled"
            spellCheck={false}
          />
        </div>

        {/* Floating selection toolbar */}
        {editor && <FloatingToolbar editor={editor} pageId={pageId} />}

        {/* ── Editor body ───────────────────────── */}
        <div className="flex flex-1 overflow-hidden">
          <div className="flex-1 overflow-y-auto overflow-x-hidden relative">
            <EditorContent editor={editor} />
            {/* Table toolbar — floats above the active table */}
            {editor && isInTable && (
              <FloatingTableToolbar editor={editor} />
            )}
          </div>

          {/* ── Table of Contents ──────────────── */}
          {showToc && editor && (
            <TableOfContents editor={editor} />
          )}

          {/* ── Comments Panel ─────────────────── */}
          <CommentsPanel
            pageId={pageId}
            open={showComments}
            onClose={() => setShowComments(false)}
          />
        </div>
      </div>
    </TooltipProvider>

    <ImportDialog
      open={showImport}
      onOpenChange={setShowImport}
      onImport={(html) => {
        if (!editor) return;
        editor.chain().focus().insertContent(html).run();
        toast({ message: "Content imported successfully" });
      }}
    />
    </>
  );
}
