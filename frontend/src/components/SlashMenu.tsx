import { useState, useEffect, useRef } from 'react';
import {
  Heading1,
  Heading2,
  Heading3,
  Type,
  List,
  ListOrdered,
  CheckSquare,
  Quote,
  Code,
  Minus,
  Image,
  AlertCircle,
} from 'lucide-react';

import styles from './SlashMenu.module.css';

export interface SlashMenuItem {
  id: string;
  label: string;
  description: string;
  icon: React.ReactNode;
  action: () => void;
}

interface SlashMenuProps {
  items: SlashMenuItem[];
  position: { top: number; left: number };
  onClose: () => void;
}

export function SlashMenu({ items, position, onClose }: SlashMenuProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [filter, setFilter] = useState('');
  const menuRef = useRef<HTMLDivElement>(null);

  const filteredItems = items.filter(
    (item) =>
      item.label.toLowerCase().includes(filter.toLowerCase()) ||
      item.description.toLowerCase().includes(filter.toLowerCase()),
  );

  // Reset selection when filter changes
  useEffect(() => {
    setSelectedIndex(0);
  }, [filter]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setSelectedIndex((i) => (i + 1) % filteredItems.length);
          break;
        case 'ArrowUp':
          e.preventDefault();
          setSelectedIndex((i) => (i - 1 + filteredItems.length) % filteredItems.length);
          break;
        case 'Enter':
          e.preventDefault();
          if (filteredItems[selectedIndex]) {
            filteredItems[selectedIndex].action();
            onClose();
          }
          break;
        case 'Escape':
          e.preventDefault();
          onClose();
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [filteredItems, selectedIndex, onClose]);

  // Close on outside click
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    window.addEventListener('mousedown', handleClick);
    return () => window.removeEventListener('mousedown', handleClick);
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      className={styles.menu}
      style={{ top: position.top, left: position.left }}
    >
      <div className={styles.header}>
        <input
          type="text"
          className={styles.filterInput}
          placeholder="Filter…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          autoFocus
        />
      </div>
      <div className={styles.list}>
        {filteredItems.map((item, index) => (
          <button
            key={item.id}
            className={`${styles.item} ${index === selectedIndex ? styles.selected : ''}`}
            onClick={() => {
              item.action();
              onClose();
            }}
            onMouseEnter={() => setSelectedIndex(index)}
          >
            <div className={styles.icon}>{item.icon}</div>
            <div className={styles.text}>
              <span className={styles.label}>{item.label}</span>
              <span className={styles.description}>{item.description}</span>
            </div>
          </button>
        ))}
        {filteredItems.length === 0 && (
          <div className={styles.empty}>No matching blocks</div>
        )}
      </div>
    </div>
  );
}

/** Default block type menu items for the slash command */
export function useSlashMenuItems(onSelect: (blockType: string) => void): SlashMenuItem[] {
  return [
    {
      id: 'paragraph',
      label: 'Text',
      description: 'Plain text block',
      icon: <Type size={18} />,
      action: () => onSelect('paragraph'),
    },
    {
      id: 'heading_1',
      label: 'Heading 1',
      description: 'Large heading',
      icon: <Heading1 size={18} />,
      action: () => onSelect('heading_1'),
    },
    {
      id: 'heading_2',
      label: 'Heading 2',
      description: 'Medium heading',
      icon: <Heading2 size={18} />,
      action: () => onSelect('heading_2'),
    },
    {
      id: 'heading_3',
      label: 'Heading 3',
      description: 'Small heading',
      icon: <Heading3 size={18} />,
      action: () => onSelect('heading_3'),
    },
    {
      id: 'bulleted_list',
      label: 'Bullet List',
      description: 'Unordered list',
      icon: <List size={18} />,
      action: () => onSelect('bulleted_list'),
    },
    {
      id: 'numbered_list',
      label: 'Numbered List',
      description: 'Ordered list',
      icon: <ListOrdered size={18} />,
      action: () => onSelect('numbered_list'),
    },
    {
      id: 'todo',
      label: 'To-do',
      description: 'Checkbox item',
      icon: <CheckSquare size={18} />,
      action: () => onSelect('todo'),
    },
    {
      id: 'quote',
      label: 'Quote',
      description: 'Blockquote',
      icon: <Quote size={18} />,
      action: () => onSelect('quote'),
    },
    {
      id: 'code',
      label: 'Code',
      description: 'Code block',
      icon: <Code size={18} />,
      action: () => onSelect('code'),
    },
    {
      id: 'divider',
      label: 'Divider',
      description: 'Horizontal line',
      icon: <Minus size={18} />,
      action: () => onSelect('divider'),
    },
    {
      id: 'image',
      label: 'Image',
      description: 'Upload or embed an image',
      icon: <Image size={18} />,
      action: () => onSelect('image'),
    },
    {
      id: 'callout',
      label: 'Callout',
      description: 'Highlighted info box',
      icon: <AlertCircle size={18} />,
      action: () => onSelect('callout'),
    },
  ];
}
