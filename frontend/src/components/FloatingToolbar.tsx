import { useCallback, useState, useEffect } from "react";
import { BubbleMenu } from "@tiptap/react/menus";
import type { Editor } from "@tiptap/react";
import { motion, AnimatePresence } from "framer-motion";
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
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  TooltipProvider,
} from "@/components/ui/tooltip";
import { Kbd } from "@/components/ui/kbd";

interface FloatingToolbarProps {
  editor: Editor;
}

type Section = "main" | "turnInto" | "ai";

export function FloatingToolbar({ editor }: FloatingToolbarProps) {
  const [activeSection, setActiveSection] = useState<Section>("main");

  useEffect(() => {
    const reset = () => setActiveSection("main");
    editor.on("selectionUpdate", reset);
    editor.on("blur", reset);
    return () => {
      editor.off("selectionUpdate", reset);
      editor.off("blur", reset);
    };
  }, [editor]);

  const handleLink = useCallback(() => {
    const url = window.prompt("URL:");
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
                title="Comment (coming soon)"
                onClick={() => {}}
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
                }}
              >
                <ChevronLeft size={12} />
                AI actions
              </button>
              <div className="h-px bg-[var(--color-border)] my-0.5 mx-2" />

              <AiItem icon="✨" label="Improve writing" onClick={() => setActiveSection("main")} />
              <AiItem icon="🔍" label="Proofread" onClick={() => setActiveSection("main")} />
              <AiItem icon="💡" label="Explain" onClick={() => setActiveSection("main")} />
              <AiItem icon="📋" label="Summarize" onClick={() => setActiveSection("main")} />
              <AiItem icon="🔄" label="Reformat" onClick={() => setActiveSection("main")} />
              <AiItem icon="✂️" label="Make shorter" onClick={() => setActiveSection("main")} />
              <AiItem icon="📝" label="Make longer" onClick={() => setActiveSection("main")} />
              <AiItem icon="🌐" label="Translate..." onClick={() => setActiveSection("main")} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </BubbleMenu>
    </TooltipProvider>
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
