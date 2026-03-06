import { useCallback, useState, useEffect, useRef } from "react";
import { BubbleMenu } from "@tiptap/react/menus";
import type { Editor } from "@tiptap/react";
import { motion, AnimatePresence } from "framer-motion";
import { motionPrompt } from "@/components/ui/modal";
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Code,
  Highlighter,
  Link,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  CheckSquare,
  Quote,
  Eraser,
  Sparkles,
  MessageSquare,
  Type,
  ChevronDown,
  ChevronLeft,
  CodeXml,
  Palette,
  Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  TooltipProvider,
} from "@/components/ui/tooltip";
import { Kbd } from "@/components/ui/kbd";
import { callGroq, TRANSLATE_LANGUAGES, type AiAction } from "@/lib/ai-service";
import { useAiStore } from "@/stores/ai-store";
import { useCommentStore } from "@/extensions/comment";

interface FloatingToolbarProps {
  editor: Editor;
  pageId?: string;
}

type Section = "main" | "turnInto" | "ai" | "color" | "translate";

export function FloatingToolbar({ editor, pageId }: FloatingToolbarProps) {
  const [activeSection, setActiveSection] = useState<Section>("main");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    const reset = () => { setActiveSection("main"); setAiError(null); };
    editor.on("selectionUpdate", reset);
    editor.on("blur", reset);
    return () => {
      editor.off("selectionUpdate", reset);
      editor.off("blur", reset);
    };
  }, [editor]);

  const handleAiAction = useCallback(
    async (action: AiAction, language?: string) => {
      const { apiKey, model } = useAiStore.getState();
      const effectiveKey = (await import("@/lib/ai-service")).getEffectiveApiKey(apiKey);
      const { from, to } = editor.state.selection;
      const selectedText = editor.state.doc.textBetween(from, to, "\n");

      if (!selectedText.trim()) {
        setAiError("Select some text first.");
        return;
      }

      setAiLoading(true);
      setAiError(null);

      const result = await callGroq(effectiveKey, { action, text: selectedText, language }, model);

      setAiLoading(false);

      if (!result.ok) {
        setAiError(result.error);
        return;
      }

      // Replace selected text with AI result
      editor
        .chain()
        .focus()
        .deleteRange({ from, to })
        .insertContentAt(from, result.text)
        .run();

      setActiveSection("main");
    },
    [editor],
  );

  const handleLink = useCallback(async () => {
    const url = await motionPrompt("Enter URL", { placeholder: "https://..." });
    if (url) {
      editor.chain().focus().setLink({ href: url }).run();
    }
  }, [editor]);

  const currentBlockType = () => {
    if (editor.isActive("heading", { level: 1 })) return "Heading 1";
    if (editor.isActive("heading", { level: 2 })) return "Heading 2";
    if (editor.isActive("heading", { level: 3 })) return "Heading 3";
    if (editor.isActive("bulletList")) return "Bullet list";
    if (editor.isActive("orderedList")) return "Numbered list";
    if (editor.isActive("taskList")) return "Task list";
    if (editor.isActive("blockquote")) return "Quote";
    if (editor.isActive("codeBlock")) return "Code";
    return "Text";
  };

  return (
    <TooltipProvider delayDuration={200}>
    <BubbleMenu
      editor={editor}
    >
      <div
        className="flex flex-col rounded-xl border border-[var(--color-border)]
                   bg-[var(--color-surface-elevated)] shadow-lg backdrop-blur-xl
                   overflow-hidden"
      >
        <AnimatePresence mode="wait" initial={false}>
          {activeSection === "main" && (
            <motion.div
              key="main"
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 8 }}
              transition={{ duration: 0.12 }}
              className="flex items-center gap-0.5 px-1.5 py-1"
            >
              {/* Turn into */}
              <button
                className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium
                           text-[var(--color-text-secondary)]
                           hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]
                           transition-colors duration-75 cursor-pointer"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setActiveSection("turnInto");
                }}
              >
                <Type size={12} />
                <span>{currentBlockType()}</span>
                <ChevronDown size={10} />
              </button>

              <Sep />

              <ToolBtn
                icon={<Bold size={14} />}
                active={editor.isActive("bold")}
                title="Bold"
                shortcut="⌘B"
                onClick={() => editor.chain().focus().toggleBold().run()}
              />
              <ToolBtn
                icon={<Italic size={14} />}
                active={editor.isActive("italic")}
                title="Italic"
                shortcut="⌘I"
                onClick={() => editor.chain().focus().toggleItalic().run()}
              />
              <ToolBtn
                icon={<Underline size={14} />}
                active={editor.isActive("underline")}
                title="Underline"
                shortcut="⌘U"
                onClick={() => editor.chain().focus().toggleUnderline().run()}
              />
              <ToolBtn
                icon={<Strikethrough size={14} />}
                active={editor.isActive("strike")}
                title="Strikethrough"
                onClick={() => editor.chain().focus().toggleStrike().run()}
              />
              <ToolBtn
                icon={<Code size={14} />}
                active={editor.isActive("code")}
                title="Inline code"
                onClick={() => editor.chain().focus().toggleCode().run()}
              />
              <ToolBtn
                icon={<Highlighter size={14} />}
                active={editor.isActive("highlight")}
                title="Highlight"
                onClick={() => editor.chain().focus().toggleHighlight().run()}
              />
              <ToolBtn
                icon={<Palette size={14} />}
                title="Text color"
                onClick={() => setActiveSection("color")}
              />
              <ToolBtn
                icon={<Link size={14} />}
                active={editor.isActive("link")}
                title="Link"
                onClick={handleLink}
              />

              <Sep />

              <ToolBtn
                icon={<Eraser size={14} />}
                title="Clear formatting"
                onClick={() =>
                  editor.chain().focus().clearNodes().unsetAllMarks().run()
                }
              />
              <ToolBtn
                icon={<MessageSquare size={14} />}
                title="Add comment"
                onClick={async () => {
                  const { from, to } = editor.state.selection;
                  if (from === to) return; // No selection
                  const selectedText = editor.state.doc.textBetween(from, to, " ");
                  const commentText = await motionPrompt("Add a comment", { placeholder: "Write your comment..." });
                  if (!commentText?.trim()) return;
                  const threadId = useCommentStore.getState().addThread(
                    pageId ?? "", // pageId from parent
                    selectedText,
                    commentText.trim(),
                  );
                  editor.chain().focus().setComment(threadId).run();
                }}
              />
              <ToolBtn
                icon={<Sparkles size={14} />}
                title="AI actions"
                onClick={() => setActiveSection("ai")}
                accent
              />
            </motion.div>
          )}

          {activeSection === "turnInto" && (
            <motion.div
              key="turnInto"
              initial={{ opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8 }}
              transition={{ duration: 0.12 }}
              className="flex flex-col w-48 py-1"
            >
              <button
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium
                           text-[var(--color-text-tertiary)]
                           hover:text-[var(--color-text-secondary)] transition-colors cursor-pointer"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setActiveSection("main");
                }}
              >
                <ChevronLeft size={12} />
                Turn into
              </button>
              <div className="h-px bg-[var(--color-border)] my-0.5 mx-2" />

              <TurnItem
                icon={<Type size={14} />}
                label="Text"
                active={editor.isActive("paragraph")}
                onClick={() => {
                  editor.chain().focus().setParagraph().run();
                  setActiveSection("main");
                }}
              />
              <TurnItem
                icon={<Heading1 size={14} />}
                label="Heading 1"
                active={editor.isActive("heading", { level: 1 })}
                onClick={() => {
                  editor.chain().focus().toggleHeading({ level: 1 }).run();
                  setActiveSection("main");
                }}
              />
              <TurnItem
                icon={<Heading2 size={14} />}
                label="Heading 2"
                active={editor.isActive("heading", { level: 2 })}
                onClick={() => {
                  editor.chain().focus().toggleHeading({ level: 2 }).run();
                  setActiveSection("main");
                }}
              />
              <TurnItem
                icon={<Heading3 size={14} />}
                label="Heading 3"
                active={editor.isActive("heading", { level: 3 })}
                onClick={() => {
                  editor.chain().focus().toggleHeading({ level: 3 }).run();
                  setActiveSection("main");
                }}
              />
              <TurnItem
                icon={<List size={14} />}
                label="Bullet list"
                active={editor.isActive("bulletList")}
                onClick={() => {
                  editor.chain().focus().toggleBulletList().run();
                  setActiveSection("main");
                }}
              />
              <TurnItem
                icon={<ListOrdered size={14} />}
                label="Numbered list"
                active={editor.isActive("orderedList")}
                onClick={() => {
                  editor.chain().focus().toggleOrderedList().run();
                  setActiveSection("main");
                }}
              />
              <TurnItem
                icon={<CheckSquare size={14} />}
                label="Task list"
                active={editor.isActive("taskList")}
                onClick={() => {
                  editor.chain().focus().toggleTaskList().run();
                  setActiveSection("main");
                }}
              />
              <TurnItem
                icon={<Quote size={14} />}
                label="Quote"
                active={editor.isActive("blockquote")}
                onClick={() => {
                  editor.chain().focus().toggleBlockquote().run();
                  setActiveSection("main");
                }}
              />
              <TurnItem
                icon={<CodeXml size={14} />}
                label="Code block"
                active={editor.isActive("codeBlock")}
                onClick={() => {
                  editor.chain().focus().toggleCodeBlock().run();
                  setActiveSection("main");
                }}
              />
            </motion.div>
          )}

          {activeSection === "ai" && (
            <motion.div
              key="ai"
              initial={{ opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8 }}
              transition={{ duration: 0.12 }}
              className="flex flex-col w-52 py-1"
            >
              <button
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium
                           text-[var(--color-text-tertiary)]
                           hover:text-[var(--color-text-secondary)] transition-colors cursor-pointer"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setActiveSection("main");
                  setAiError(null);
                }}
              >
                <ChevronLeft size={12} />
                AI actions
              </button>
              <div className="h-px bg-[var(--color-border)] my-0.5 mx-2" />

              {aiLoading ? (
                <div className="flex items-center justify-center gap-2 py-6 text-xs text-[var(--color-text-tertiary)]">
                  <Loader2 size={14} className="animate-spin" />
                  Processing...
                </div>
              ) : (
                <>
                  {aiError && (
                    <div className="mx-2 mb-1 rounded-md bg-red-500/10 border border-red-500/20 px-2.5 py-1.5 text-[10px] text-red-400">
                      {aiError}
                    </div>
                  )}
                  <AiItem icon="✨" label="Improve writing" onClick={() => handleAiAction("improve")} />
                  <AiItem icon="🔍" label="Proofread" onClick={() => handleAiAction("proofread")} />
                  <AiItem icon="💡" label="Explain" onClick={() => handleAiAction("explain")} />
                  <AiItem icon="📋" label="Summarize" onClick={() => handleAiAction("summarize")} />
                  <AiItem icon="🔄" label="Reformat" onClick={() => handleAiAction("reformat")} />
                  <AiItem icon="✂️" label="Make shorter" onClick={() => handleAiAction("shorter")} />
                  <AiItem icon="📝" label="Make longer" onClick={() => handleAiAction("longer")} />
                  <AiItem
                    icon="🌐"
                    label="Translate…"
                    onClick={() => setActiveSection("translate")}
                  />
                </>
              )}
            </motion.div>
          )}

          {activeSection === "translate" && (
            <motion.div
              key="translate"
              initial={{ opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8 }}
              transition={{ duration: 0.12 }}
              className="flex flex-col w-48 py-1 max-h-72 overflow-y-auto"
            >
              <button
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium
                           text-[var(--color-text-tertiary)]
                           hover:text-[var(--color-text-secondary)] transition-colors cursor-pointer"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setActiveSection("ai");
                }}
              >
                <ChevronLeft size={12} />
                Translate to
              </button>
              <div className="h-px bg-[var(--color-border)] my-0.5 mx-2" />

              {aiLoading ? (
                <div className="flex items-center justify-center gap-2 py-6 text-xs text-[var(--color-text-tertiary)]">
                  <Loader2 size={14} className="animate-spin" />
                  Translating...
                </div>
              ) : (
                TRANSLATE_LANGUAGES.map((lang) => (
                  <button
                    key={lang}
                    className="flex items-center gap-2 px-3 py-1.5 text-sm text-[var(--color-text-secondary)]
                               hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]
                               transition-colors duration-75 cursor-pointer"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleAiAction("translate", lang);
                    }}
                  >
                    {lang}
                  </button>
                ))
              )}
            </motion.div>
          )}

          {activeSection === "color" && (
            <ColorSection editor={editor} onBack={() => setActiveSection("main")} />
          )}
        </AnimatePresence>
      </div>
    </BubbleMenu>
    </TooltipProvider>
  );
}

// ── Color Section ─────────────────────────────────────────────

const TEXT_COLORS = [
  { name: "Default", value: "" },
  { name: "Gray", value: "#71717a" },
  { name: "Brown", value: "#a8763e" },
  { name: "Orange", value: "#f97316" },
  { name: "Yellow", value: "#eab308" },
  { name: "Green", value: "#22c55e" },
  { name: "Blue", value: "#3b82f6" },
  { name: "Purple", value: "#a855f7" },
  { name: "Pink", value: "#ec4899" },
  { name: "Red", value: "#ef4444" },
];

const BG_COLORS = [
  { name: "Default", value: "" },
  { name: "Gray", value: "rgba(113,113,122,0.15)" },
  { name: "Brown", value: "rgba(168,118,62,0.15)" },
  { name: "Orange", value: "rgba(249,115,22,0.15)" },
  { name: "Yellow", value: "rgba(234,179,8,0.2)" },
  { name: "Green", value: "rgba(34,197,94,0.15)" },
  { name: "Blue", value: "rgba(59,130,246,0.15)" },
  { name: "Purple", value: "rgba(168,85,247,0.15)" },
  { name: "Pink", value: "rgba(236,72,153,0.15)" },
  { name: "Red", value: "rgba(239,68,68,0.15)" },
];

function ColorSection({ editor, onBack }: { editor: Editor; onBack: () => void }) {
  const customColorRef = useRef<HTMLInputElement>(null);
  const customBgRef = useRef<HTMLInputElement>(null);

  return (
    <motion.div
      key="color"
      initial={{ opacity: 0, x: 8 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -8 }}
      transition={{ duration: 0.12 }}
      className="flex flex-col w-56 py-1"
    >
      <button
        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium
                   text-[var(--color-text-tertiary)]
                   hover:text-[var(--color-text-secondary)] transition-colors cursor-pointer"
        onMouseDown={(e) => {
          e.preventDefault();
          onBack();
        }}
      >
        <ChevronLeft size={12} />
        Colors
      </button>
      <div className="h-px bg-[var(--color-border)] my-0.5 mx-2" />

      {/* Text color */}
      <div className="px-3 pt-1.5 pb-1">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
          Text color
        </span>
      </div>
      <div className="flex flex-wrap gap-1 px-3 pb-2">
        {TEXT_COLORS.map((c) => (
          <button
            key={c.name}
            className={cn(
              "w-6 h-6 rounded-md border transition-all cursor-pointer flex items-center justify-center text-xs font-bold",
              c.value
                ? "border-[var(--color-border)] hover:scale-110"
                : "border-[var(--color-border)] hover:border-[var(--color-border-hover)]",
            )}
            style={{ color: c.value || "var(--color-text)", backgroundColor: c.value ? `${c.value}20` : "transparent" }}
            title={c.name}
            onMouseDown={(e) => {
              e.preventDefault();
              if (c.value) {
                editor.chain().focus().setColor(c.value).run();
              } else {
                editor.chain().focus().unsetColor().run();
              }
              onBack();
            }}
          >
            A
          </button>
        ))}
        {/* Custom color */}
        <button
          className="w-6 h-6 rounded-md border border-dashed border-[var(--color-border)] hover:border-[var(--color-accent)]
                     flex items-center justify-center cursor-pointer transition-colors"
          title="Custom color"
          onMouseDown={(e) => {
            e.preventDefault();
            customColorRef.current?.click();
          }}
        >
          <span className="text-[8px]">+</span>
        </button>
        <input
          ref={customColorRef}
          type="color"
          className="sr-only"
          onChange={(e) => {
            editor.chain().focus().setColor(e.target.value).run();
            onBack();
          }}
        />
      </div>

      {/* Background color */}
      <div className="px-3 pt-1 pb-1">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
          Background
        </span>
      </div>
      <div className="flex flex-wrap gap-1 px-3 pb-2">
        {BG_COLORS.map((c) => (
          <button
            key={c.name}
            className={cn(
              "w-6 h-6 rounded-md border transition-all cursor-pointer",
              c.value
                ? "border-[var(--color-border)] hover:scale-110"
                : "border-[var(--color-border)] hover:border-[var(--color-border-hover)]",
            )}
            style={{ backgroundColor: c.value || "transparent" }}
            title={c.name}
            onMouseDown={(e) => {
              e.preventDefault();
              if (c.value) {
                editor.chain().focus().toggleHighlight({ color: c.value }).run();
              } else {
                editor.chain().focus().unsetHighlight().run();
              }
              onBack();
            }}
          />
        ))}
        {/* Custom background */}
        <button
          className="w-6 h-6 rounded-md border border-dashed border-[var(--color-border)] hover:border-[var(--color-accent)]
                     flex items-center justify-center cursor-pointer transition-colors"
          title="Custom background"
          onMouseDown={(e) => {
            e.preventDefault();
            customBgRef.current?.click();
          }}
        >
          <span className="text-[8px]">+</span>
        </button>
        <input
          ref={customBgRef}
          type="color"
          className="sr-only"
          onChange={(e) => {
            const hex = e.target.value;
            editor.chain().focus().toggleHighlight({ color: `${hex}30` }).run();
            onBack();
          }}
        />
      </div>
    </motion.div>
  );
}

// ── Sub-components ────────────────────────────────────────────

function Sep() {
  return <div className="w-px h-4 bg-[var(--color-border)] mx-0.5" />;
}

function ToolBtn({
  icon,
  onClick,
  active = false,
  title,
  shortcut,
  accent = false,
}: {
  icon: React.ReactNode;
  onClick: () => void;
  active?: boolean;
  title: string;
  shortcut?: string;
  accent?: boolean;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          className={cn(
            "flex items-center justify-center rounded-md p-1.5",
            "transition-colors duration-75 cursor-pointer",
            active
              ? "bg-[var(--color-accent-muted)] text-[var(--color-accent)]"
              : accent
                ? "text-[var(--color-accent)] hover:bg-[var(--color-accent-muted)]"
                : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
          )}
          onMouseDown={(e) => {
            e.preventDefault();
            onClick();
          }}
          type="button"
        >
          {icon}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="flex items-center gap-1.5">
        <span>{title}</span>
        {shortcut && <Kbd>{shortcut}</Kbd>}
      </TooltipContent>
    </Tooltip>
  );
}

function TurnItem({
  icon,
  label,
  onClick,
  active,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  active: boolean;
}) {
  return (
    <button
      className={cn(
        "flex items-center gap-2 px-3 py-1.5 text-sm cursor-pointer",
        "transition-colors duration-75",
        active
          ? "bg-[var(--color-accent-muted)] text-[var(--color-accent)]"
          : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
      )}
      onMouseDown={(e) => {
        e.preventDefault();
        onClick();
      }}
      type="button"
    >
      <span className="shrink-0">{icon}</span>
      <span>{label}</span>
      {active && (
        <span className="ml-auto text-[var(--color-accent)] text-xs">✓</span>
      )}
    </button>
  );
}

function AiItem({
  icon,
  label,
  onClick,
}: {
  icon: string;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      className="flex items-center gap-2.5 px-3 py-1.5 text-sm
                 text-[var(--color-text-secondary)]
                 hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]
                 transition-colors duration-75 cursor-pointer"
      onMouseDown={(e) => {
        e.preventDefault();
        onClick();
      }}
      type="button"
    >
      <span className="text-base">{icon}</span>
      <span>{label}</span>
    </button>
  );
}
