/**
 * VirtualizedBlockList — renders only visible blocks using @tanstack/react-virtual.
 * Use this when a page has many blocks (100+) to keep the DOM light.
 */
import { useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import type { Block, BlockProperties } from '../types';

import styles from './VirtualizedBlockList.module.css';

interface VirtualizedBlockListProps {
  blocks: Block[];
  estimateSize?: number;
  onBlockClick?: (block: Block) => void;
}

export function VirtualizedBlockList({
  blocks,
  estimateSize = 40,
  onBlockClick,
}: VirtualizedBlockListProps) {
  const parentRef = useRef<HTMLDivElement>(null);

  const virtualizer = useVirtualizer({
    count: blocks.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => estimateSize,
    overscan: 10, // Render 10 extra items above/below viewport
  });

  return (
    <div ref={parentRef} className={styles.scrollContainer}>
      <div
        style={{
          height: `${virtualizer.getTotalSize()}px`,
          width: '100%',
          position: 'relative',
        }}
      >
        {virtualizer.getVirtualItems().map((virtualItem) => {
          const block = blocks[virtualItem.index];
          const props = safeParseProps(block.properties);

          return (
            <div
              key={block.id}
              className={styles.virtualItem}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: `${virtualItem.size}px`,
                transform: `translateY(${virtualItem.start}px)`,
              }}
              onClick={() => onBlockClick?.(block)}
            >
              <BlockPreview block={block} properties={props} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Lightweight read-only preview of a block (for sidebar lists, search results, etc.) */
function BlockPreview({ block, properties }: { block: Block; properties: BlockProperties }) {
  const text = properties.text ?? '';

  switch (block.type) {
    case 'heading_1':
      return <div className={`${styles.preview} ${styles.h1}`}>{text}</div>;
    case 'heading_2':
      return <div className={`${styles.preview} ${styles.h2}`}>{text}</div>;
    case 'heading_3':
      return <div className={`${styles.preview} ${styles.h3}`}>{text}</div>;
    case 'todo':
      return (
        <div className={styles.preview}>
          <input
            type="checkbox"
            checked={properties.checked ?? false}
            readOnly
            style={{ marginRight: 8 }}
          />
          <span style={{ textDecoration: properties.checked ? 'line-through' : 'none' }}>
            {text}
          </span>
        </div>
      );
    case 'divider':
      return <hr className={styles.divider} />;
    case 'image':
      return (
        <div className={styles.preview}>
          <span style={{ color: 'var(--text-tertiary)' }}>🖼 {properties.caption ?? 'Image'}</span>
        </div>
      );
    default:
      return <div className={styles.preview}>{text || '\u00A0'}</div>;
  }
}

function safeParseProps(json: string): BlockProperties {
  try {
    return JSON.parse(json);
  } catch {
    return {};
  }
}
