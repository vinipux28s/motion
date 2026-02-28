import type { Editor } from '@tiptap/react';
import {
  Bold,
  Italic,
  Strikethrough,
  Code,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  CheckSquare,
  Quote,
  Minus,
  Highlighter,
  Undo,
  Redo,
} from 'lucide-react';

import styles from './EditorToolbar.module.css';

interface EditorToolbarProps {
  editor: Editor;
}

export function EditorToolbar({ editor }: EditorToolbarProps) {
  return (
    <div className={styles.toolbar}>
      <div className={styles.group}>
        <ToolbarButton
          icon={<Undo size={16} />}
          onClick={() => editor.chain().focus().undo().run()}
          disabled={!editor.can().undo()}
          tooltip="Undo"
        />
        <ToolbarButton
          icon={<Redo size={16} />}
          onClick={() => editor.chain().focus().redo().run()}
          disabled={!editor.can().redo()}
          tooltip="Redo"
        />
      </div>

      <div className={styles.divider} />

      <div className={styles.group}>
        <ToolbarButton
          icon={<Heading1 size={16} />}
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
          active={editor.isActive('heading', { level: 1 })}
          tooltip="Heading 1"
        />
        <ToolbarButton
          icon={<Heading2 size={16} />}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          active={editor.isActive('heading', { level: 2 })}
          tooltip="Heading 2"
        />
        <ToolbarButton
          icon={<Heading3 size={16} />}
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
          active={editor.isActive('heading', { level: 3 })}
          tooltip="Heading 3"
        />
      </div>

      <div className={styles.divider} />

      <div className={styles.group}>
        <ToolbarButton
          icon={<Bold size={16} />}
          onClick={() => editor.chain().focus().toggleBold().run()}
          active={editor.isActive('bold')}
          tooltip="Bold"
        />
        <ToolbarButton
          icon={<Italic size={16} />}
          onClick={() => editor.chain().focus().toggleItalic().run()}
          active={editor.isActive('italic')}
          tooltip="Italic"
        />
        <ToolbarButton
          icon={<Strikethrough size={16} />}
          onClick={() => editor.chain().focus().toggleStrike().run()}
          active={editor.isActive('strike')}
          tooltip="Strikethrough"
        />
        <ToolbarButton
          icon={<Code size={16} />}
          onClick={() => editor.chain().focus().toggleCode().run()}
          active={editor.isActive('code')}
          tooltip="Inline code"
        />
        <ToolbarButton
          icon={<Highlighter size={16} />}
          onClick={() => editor.chain().focus().toggleHighlight().run()}
          active={editor.isActive('highlight')}
          tooltip="Highlight"
        />
      </div>

      <div className={styles.divider} />

      <div className={styles.group}>
        <ToolbarButton
          icon={<List size={16} />}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          active={editor.isActive('bulletList')}
          tooltip="Bullet list"
        />
        <ToolbarButton
          icon={<ListOrdered size={16} />}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          active={editor.isActive('orderedList')}
          tooltip="Numbered list"
        />
        <ToolbarButton
          icon={<CheckSquare size={16} />}
          onClick={() => editor.chain().focus().toggleTaskList().run()}
          active={editor.isActive('taskList')}
          tooltip="Task list"
        />
      </div>

      <div className={styles.divider} />

      <div className={styles.group}>
        <ToolbarButton
          icon={<Quote size={16} />}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
          active={editor.isActive('blockquote')}
          tooltip="Quote"
        />
        <ToolbarButton
          icon={<Minus size={16} />}
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
          tooltip="Divider"
        />
      </div>
    </div>
  );
}

function ToolbarButton({
  icon,
  onClick,
  active = false,
  disabled = false,
  tooltip,
}: {
  icon: React.ReactNode;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  tooltip: string;
}) {
  return (
    <button
      className={`${styles.button} ${active ? styles.active : ''}`}
      onClick={onClick}
      disabled={disabled}
      title={tooltip}
      type="button"
    >
      {icon}
    </button>
  );
}
