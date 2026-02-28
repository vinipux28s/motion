import { useEffect, useRef } from "react";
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

import { useBlockStore } from "@/stores/block-store";
import type { BlockProperties } from "@/types";
import { FloatingToolbar } from "./FloatingToolbar";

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

export function BlockEditor({ pageId }: BlockEditorProps) {
  const { blocks, updateBlock } = useBlockStore();
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const page = blocks.get(pageId);
  const pageProps = page ? safeParseProps(page.properties) : {};

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({
          heading: { levels: [1, 2, 3] },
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
        Highlight.configure({ multicolor: false }),
        Typography,
      ],
      content: (pageProps.content as string) || "<p></p>",
      editorProps: {
        attributes: {
          class: "tiptap-editor",
          spellcheck: "true",
        },
      },
      onUpdate: ({ editor }) => {
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        saveTimerRef.current = setTimeout(() => {
          const html = editor.getHTML();
          const currentProps = safeParseProps(
            useBlockStore.getState().blocks.get(pageId)?.properties ?? "{}"
          );
          useBlockStore
            .getState()
            .updateBlock(pageId, {
              properties: { ...currentProps, content: html },
            })
            .catch((err: unknown) =>
              console.error("Failed to save content:", err)
            );
        }, SAVE_DEBOUNCE_MS);
      },
    },
    [pageId]
  );

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [pageId]);

  if (!page) return null;

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Page title */}
      <div className="pt-10 pb-4 px-8 w-full max-w-[720px] mx-auto shrink-0">
        <input
          type="text"
          value={(pageProps.text as string) ?? "Untitled"}
          onChange={(e) => {
            const current = safeParseProps(page.properties);
            updateBlock(pageId, {
              properties: { ...current, text: e.target.value },
            });
          }}
          className="w-full text-[2.2rem] font-bold bg-transparent border-none outline-none
                     text-[var(--color-text)] placeholder:text-[var(--color-text-muted)]
                     caret-[var(--color-accent)] leading-tight"
          placeholder="Untitled"
          spellCheck={false}
        />
      </div>

      {/* Floating selection toolbar */}
      {editor && <FloatingToolbar editor={editor} />}

      {/* Editor body */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
