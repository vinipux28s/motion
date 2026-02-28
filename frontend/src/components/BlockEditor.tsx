import { useEffect, useCallback, useRef } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Image from '@tiptap/extension-image';
import Highlight from '@tiptap/extension-highlight';
import Typography from '@tiptap/extension-typography';

import { useBlockStore } from '../stores/block-store';
import { useWorkspaceStore } from '../stores/workspace-store';
import type { Block, BlockProperties } from '../types';
import { EditorToolbar } from './EditorToolbar';

import '../styles/editor.css';

/** Debounce timer for auto-saving content back to the local DB */
const SAVE_DEBOUNCE_MS = 300;

interface BlockEditorProps {
  pageId: string;
}

export function BlockEditor({ pageId }: BlockEditorProps) {
  const { blocks, getChildren, updateBlock, createBlock } = useBlockStore();
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Get the page block
  const page = blocks.get(pageId);
  const children = getChildren(pageId);

  // Build initial content from child blocks
  const buildInitialContent = useCallback(() => {
    if (children.length === 0) {
      return '<p></p>';
    }

    return children
      .map((block) => {
        const props = safeParseProps(block.properties);
        const text = props.text ?? '';

        switch (block.type) {
          case 'heading_1':
            return `<h1>${text}</h1>`;
          case 'heading_2':
            return `<h2>${text}</h2>`;
          case 'heading_3':
            return `<h3>${text}</h3>`;
          case 'paragraph':
            return `<p>${text}</p>`;
          case 'todo':
            return `<ul data-type="taskList"><li data-type="taskItem" data-checked="${props.checked ?? false}"><p>${text}</p></li></ul>`;
          case 'bulleted_list':
            return `<ul><li><p>${text}</p></li></ul>`;
          case 'numbered_list':
            return `<ol><li><p>${text}</p></li></ol>`;
          case 'quote':
            return `<blockquote><p>${text}</p></blockquote>`;
          case 'code':
            return `<pre><code>${text}</code></pre>`;
          case 'divider':
            return `<hr>`;
          case 'image':
            return `<img src="${props.url ?? ''}" alt="${props.caption ?? ''}">`;
          default:
            return `<p>${text}</p>`;
        }
      })
      .join('');
  }, [children]);

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({
          heading: { levels: [1, 2, 3] },
        }),
        Placeholder.configure({
          placeholder: ({ node }) => {
            if (node.type.name === 'heading') {
              return 'Heading';
            }
            return "Type '/' for commands…";
          },
        }),
        TaskList,
        TaskItem.configure({ nested: true }),
        Image.configure({ inline: false, allowBase64: false }),
        Highlight,
        Typography,
      ],
      content: buildInitialContent(),
      editorProps: {
        attributes: {
          class: 'tiptap-editor',
        },
      },
      onUpdate: ({ editor }) => {
        // Debounced save to local SQLite
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        saveTimerRef.current = setTimeout(() => {
          persistContent(editor.getJSON());
        }, SAVE_DEBOUNCE_MS);
      },
    },
    [pageId], // Re-create editor when page changes
  );

  // Persist the editor content back to local blocks
  const persistContent = useCallback(
    async (json: Record<string, unknown>) => {
      if (!activeWorkspaceId) return;

      const content = json.content as Array<{
        type: string;
        content?: Array<{ type: string; text?: string; content?: unknown[] }>;
        attrs?: Record<string, unknown>;
      }>;
      if (!content) return;

      // Convert TipTap JSON nodes back to Motion blocks
      let position = 0;
      for (const node of content) {
        const existing = children[position];
        const blockData = tiptapNodeToBlockData(node);

        if (existing) {
          // Update existing block
          await updateBlock(existing.id, {
            type: blockData.type,
            properties: blockData.properties,
            position,
          });
        } else {
          // Create new block
          await createBlock({
            parentId: pageId,
            type: blockData.type,
            properties: blockData.properties,
            position,
            workspaceId: activeWorkspaceId,
          });
        }
        position++;
      }
    },
    [activeWorkspaceId, pageId, children, updateBlock, createBlock],
  );

  // Cleanup save timer
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  if (!page) return null;

  const pageProps = safeParseProps(page.properties);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Page title */}
      <div style={{ padding: 'var(--space-lg) var(--space-xl)', maxWidth: 'var(--content-max-width)', margin: '0 auto', width: '100%' }}>
        <input
          type="text"
          value={pageProps.text ?? 'Untitled'}
          onChange={(e) => {
            updateBlock(pageId, {
              properties: { ...pageProps, text: e.target.value },
            });
          }}
          style={{
            width: '100%',
            fontSize: 'var(--text-2xl)',
            fontWeight: 700,
            background: 'transparent',
            border: 'none',
            outline: 'none',
            color: 'var(--text-primary)',
            padding: 0,
          }}
          placeholder="Untitled"
        />
      </div>

      {/* Toolbar */}
      {editor && <EditorToolbar editor={editor} />}

      {/* Editor */}
      <div style={{ flex: 1, overflow: 'auto' }}>
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}

// ── Helpers ─────────────────────────────────────────────────────

function safeParseProps(json: string): BlockProperties {
  try {
    return JSON.parse(json);
  } catch {
    return {};
  }
}

function tiptapNodeToBlockData(node: {
  type: string;
  content?: Array<{ type: string; text?: string; content?: unknown[] }>;
  attrs?: Record<string, unknown>;
}): { type: Block['type']; properties: BlockProperties } {
  const textContent = extractTextFromNode(node);

  switch (node.type) {
    case 'heading': {
      const level = (node.attrs?.level ?? 1) as number;
      const type = `heading_${level}` as Block['type'];
      return { type, properties: { text: textContent } };
    }
    case 'paragraph':
      return { type: 'paragraph', properties: { text: textContent } };
    case 'taskList':
      return {
        type: 'todo',
        properties: {
          text: textContent,
          checked: (node.attrs?.checked as boolean) ?? false,
        },
      };
    case 'bulletList':
      return { type: 'bulleted_list', properties: { text: textContent } };
    case 'orderedList':
      return { type: 'numbered_list', properties: { text: textContent } };
    case 'blockquote':
      return { type: 'quote', properties: { text: textContent } };
    case 'codeBlock':
      return {
        type: 'code',
        properties: { text: textContent, language: (node.attrs?.language as string) ?? '' },
      };
    case 'horizontalRule':
      return { type: 'divider', properties: {} };
    case 'image':
      return {
        type: 'image',
        properties: { url: (node.attrs?.src as string) ?? '', caption: (node.attrs?.alt as string) ?? '' },
      };
    default:
      return { type: 'paragraph', properties: { text: textContent } };
  }
}

function extractTextFromNode(node: {
  type: string;
  text?: string;
  content?: Array<{ type: string; text?: string; content?: unknown[] }>;
}): string {
  if (node.text) return node.text;
  if (!node.content) return '';
  return node.content.map((child) => extractTextFromNode(child as typeof node)).join('');
}
