import { useCallback, useState, useRef, useEffect } from 'react';
import { BubbleMenu } from '@tiptap/react';
import type { Editor } from '@tiptap/react';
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
  AlignLeft,
  AlignCenter,
  AlignRight,
  Type,
  ChevronDown,
} from 'lucide-react';

import styles from './FloatingToolbar.module.css';

interface FloatingToolbarProps {
  editor: Editor;
}

type Section = 'main' | 'turnInto' | 'ai';

export function FloatingToolbar({ editor }: FloatingToolbarProps) {
  const [activeSection, setActiveSection] = useState<Section>('main');
  const menuRef = useRef<HTMLDivElement>(null);

  // Reset to main section when selection changes
  useEffect(() => {
    const reset = () => setActiveSection('main');
    editor.on('selectionUpdate', reset);
    editor.on('blur', reset);
    return () => {
      editor.off('selectionUpdate', reset);
      editor.off('blur', reset);
    };
  }, [editor]);

  const handleLink = useCallback(() => {
    const url = window.prompt('URL:');
    if (url) {
      editor.chain().focus().setLink({ href: url }).run();
    }
  }, [editor]);

  const currentBlockType = () => {
    if (editor.isActive('heading', { level: 1 })) return 'Heading 1';
    if (editor.isActive('heading', { level: 2 })) return 'Heading 2';
    if (editor.isActive('heading', { level: 3 })) return 'Heading 3';
    if (editor.isActive('bulletList')) return 'Bullet list';
    if (editor.isActive('orderedList')) return 'Numbered list';
    if (editor.isActive('taskList')) return 'Task list';
    if (editor.isActive('blockquote')) return 'Quote';
    if (editor.isActive('codeBlock')) return 'Code';
    return 'Text';
  };

  return (
    <BubbleMenu
      editor={editor}
      tippyOptions={{
        duration: 150,
        placement: 'top-start',
        offset: [0, 8],
        animation: 'shift-away',
        maxWidth: 'none',
        onHide() {
          setActiveSection('main');
        },
      }}
    >
      <div className={styles.menu} ref={menuRef}>
        {activeSection === 'main' && (
          <div className={styles.mainRow}>
            {/* Turn into */}
            <button
              className={styles.turnIntoBtn}
              onClick={() => setActiveSection('turnInto')}
              title="Turn into"
            >
              <Type size={13} />
              <span>{currentBlockType()}</span>
              <ChevronDown size={11} />
            </button>

            <div className={styles.sep} />

            {/* Marks */}
            <Btn icon={<Bold size={14} />} active={editor.isActive('bold')} title="Bold (⌘B)"
              onClick={() => editor.chain().focus().toggleBold().run()} />
            <Btn icon={<Italic size={14} />} active={editor.isActive('italic')} title="Italic (⌘I)"
              onClick={() => editor.chain().focus().toggleItalic().run()} />
            <Btn icon={<Underline size={14} />} active={editor.isActive('underline')} title="Underline (⌘U)"
              onClick={() => editor.chain().focus().toggleUnderline().run()} />
            <Btn icon={<Strikethrough size={14} />} active={editor.isActive('strike')} title="Strikethrough"
              onClick={() => editor.chain().focus().toggleStrike().run()} />
            <Btn icon={<Code size={14} />} active={editor.isActive('code')} title="Inline code"
              onClick={() => editor.chain().focus().toggleCode().run()} />
            <Btn icon={<Highlighter size={14} />} active={editor.isActive('highlight')} title="Highlight"
              onClick={() => editor.chain().focus().toggleHighlight().run()} />
            <Btn icon={<Link size={14} />} active={editor.isActive('link')} title="Link"
              onClick={handleLink} />

            <div className={styles.sep} />

            {/* Extras */}
            <Btn icon={<Eraser size={14} />} title="Clear formatting"
              onClick={() => editor.chain().focus().clearNodes().unsetAllMarks().run()} />
            <Btn icon={<MessageSquare size={14} />} title="Comment (coming soon)" onClick={() => {}} />
            <Btn
              icon={<Sparkles size={14} />}
              title="AI actions"
              onClick={() => setActiveSection('ai')}
              className={styles.aiBtn}
            />
          </div>
        )}

        {activeSection === 'turnInto' && (
          <div className={styles.turnIntoPanel}>
            <div className={styles.panelHeader}>
              <button className={styles.backBtn} onClick={() => setActiveSection('main')}>← Turn into</button>
            </div>
            <TurnIntoItem label="Text" onClick={() => { editor.chain().focus().setParagraph().run(); setActiveSection('main'); }} active={editor.isActive('paragraph')} />
            <TurnIntoItem label="Heading 1" onClick={() => { editor.chain().focus().toggleHeading({ level: 1 }).run(); setActiveSection('main'); }} active={editor.isActive('heading', { level: 1 })} />
            <TurnIntoItem label="Heading 2" onClick={() => { editor.chain().focus().toggleHeading({ level: 2 }).run(); setActiveSection('main'); }} active={editor.isActive('heading', { level: 2 })} />
            <TurnIntoItem label="Heading 3" onClick={() => { editor.chain().focus().toggleHeading({ level: 3 }).run(); setActiveSection('main'); }} active={editor.isActive('heading', { level: 3 })} />
            <TurnIntoItem label="Bullet list" onClick={() => { editor.chain().focus().toggleBulletList().run(); setActiveSection('main'); }} active={editor.isActive('bulletList')} />
            <TurnIntoItem label="Numbered list" onClick={() => { editor.chain().focus().toggleOrderedList().run(); setActiveSection('main'); }} active={editor.isActive('orderedList')} />
            <TurnIntoItem label="Task list" onClick={() => { editor.chain().focus().toggleTaskList().run(); setActiveSection('main'); }} active={editor.isActive('taskList')} />
            <TurnIntoItem label="Quote" onClick={() => { editor.chain().focus().toggleBlockquote().run(); setActiveSection('main'); }} active={editor.isActive('blockquote')} />
            <TurnIntoItem label="Code block" onClick={() => { editor.chain().focus().toggleCodeBlock().run(); setActiveSection('main'); }} active={editor.isActive('codeBlock')} />
          </div>
        )}

        {activeSection === 'ai' && (
          <div className={styles.aiPanel}>
            <div className={styles.panelHeader}>
              <button className={styles.backBtn} onClick={() => setActiveSection('main')}>← AI actions</button>
            </div>
            <AiItem icon="✨" label="Improve writing" onClick={() => setActiveSection('main')} />
            <AiItem icon="🔍" label="Proofread" onClick={() => setActiveSection('main')} />
            <AiItem icon="💡" label="Explain" onClick={() => setActiveSection('main')} />
            <AiItem icon="📋" label="Summarize" onClick={() => setActiveSection('main')} />
            <AiItem icon="🔄" label="Reformat" onClick={() => setActiveSection('main')} />
            <AiItem icon="✂️" label="Make shorter" onClick={() => setActiveSection('main')} />
            <AiItem icon="📝" label="Make longer" onClick={() => setActiveSection('main')} />
            <AiItem icon="🌐" label="Translate…" onClick={() => setActiveSection('main')} />
          </div>
        )}
      </div>
    </BubbleMenu>
  );
}

// ── Sub-components ────────────────────────────────────────────────

function Btn({
  icon,
  onClick,
  active = false,
  title,
  className = '',
}: {
  icon: React.ReactNode;
  onClick: () => void;
  active?: boolean;
  title: string;
  className?: string;
}) {
  return (
    <button
      className={`${styles.btn} ${active ? styles.active : ''} ${className}`}
      onMouseDown={(e) => { e.preventDefault(); onClick(); }}
      title={title}
      type="button"
    >
      {icon}
    </button>
  );
}

function TurnIntoItem({
  label,
  onClick,
  active,
}: {
  label: string;
  onClick: () => void;
  active: boolean;
}) {
  return (
    <button
      className={`${styles.turnIntoItem} ${active ? styles.active : ''}`}
      onMouseDown={(e) => { e.preventDefault(); onClick(); }}
      type="button"
    >
      {active && <span className={styles.checkmark}>✓</span>}
      {label}
    </button>
  );
}

function AiItem({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) {
  return (
    <button
      className={styles.aiItem}
      onMouseDown={(e) => { e.preventDefault(); onClick(); }}
      type="button"
    >
      <span className={styles.aiIcon}>{icon}</span>
      <span>{label}</span>
    </button>
  );
}
