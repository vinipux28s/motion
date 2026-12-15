import { useEffect, useRef } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { Collaboration } from "@tiptap/extension-collaboration";
import { Bold, Italic, Heading2, List, ListChecks, Code, Quote, Undo2, Redo2 } from "lucide-react";
import { extensions, type Page } from "./workspace";
import type * as Y from "yjs";

export default function PageEditor({ doc, page, rename }: {
  doc: Y.Doc; page: Page; rename: (name: string) => void;
}) {
  const title = useRef<HTMLInputElement>(null);
  const editor = useEditor({
    extensions: [...extensions, Collaboration.configure({ document: doc, field: page.id })],
    shouldRerenderOnTransaction: true,
    editorProps: { attributes: { role: "textbox", "aria-label": "Page content", "aria-multiline": "true" } },
  }, [doc, page.id]);

  useEffect(() => {
    if (!page.title) title.current?.focus();
  }, [page.id]);

  const tools = editor ? [
    { label: "Bold", icon: Bold, active: editor.isActive("bold"), run: () => editor.chain().focus().toggleBold().run() },
    { label: "Italic", icon: Italic, active: editor.isActive("italic"), run: () => editor.chain().focus().toggleItalic().run() },
    { label: "Heading", icon: Heading2, active: editor.isActive("heading", { level: 2 }), run: () => editor.chain().focus().toggleHeading({ level: 2 }).run() },
    { label: "Bullet list", icon: List, active: editor.isActive("bulletList"), run: () => editor.chain().focus().toggleBulletList().run() },
    { label: "Task list", icon: ListChecks, active: editor.isActive("taskList"), run: () => editor.chain().focus().toggleTaskList().run() },
    { label: "Quote", icon: Quote, active: editor.isActive("blockquote"), run: () => editor.chain().focus().toggleBlockquote().run() },
    { label: "Code", icon: Code, active: editor.isActive("code"), run: () => editor.chain().focus().toggleCode().run() },
    { label: "Undo", icon: Undo2, disabled: !editor.can().undo(), run: () => editor.chain().focus().undo().run() },
    { label: "Redo", icon: Redo2, disabled: !editor.can().redo(), run: () => editor.chain().focus().redo().run() },
  ] : [];

  return (
    <>
      <input ref={title} aria-label="Page title" placeholder="Untitled" className="guest-title" value={page.title}
        maxLength={120} onChange={(event) => rename(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            editor?.commands.setTextSelection(1);
            editor?.view.focus();
          }
        }} />
      <div className="guest-tools" role="group" aria-label="Text formatting">
        {tools.map(({ icon: Icon, label, active, disabled, run }) => (
          <button type="button" className="guest-icon" key={label} title={label} aria-label={label}
            aria-pressed={active} disabled={disabled} onMouseDown={(event) => event.preventDefault()} onClick={run}>
            <Icon size={17} />
          </button>
        ))}
      </div>
      <EditorContent editor={editor} className="guest-editor" />
    </>
  );
}
