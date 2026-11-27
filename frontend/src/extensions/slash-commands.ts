/**
 * Slash Commands — TipTap extension that triggers a "/" command menu.
 * Uses @tiptap/suggestion under the hood.
 */
import { Extension } from "@tiptap/react";
import { Suggestion } from "@tiptap/suggestion";
import type { Editor, Range } from "@tiptap/react";
import type { SuggestionOptions } from "@tiptap/suggestion";
import { motionPrompt } from "@/components/ui/modal";
import { isS3Configured, pickAndUpload } from "@/lib/s3-upload";

export interface SlashCommandItem {
  title: string;
  description: string;
  icon: string;
  group: string;
  /** HTML preview shown on hover in slash menu */
  preview?: string;
  keywords?: string[];
  command: (props: { editor: Editor; range: Range }) => void;
}

/** Available slash command items */
export function getSlashCommandItems(): SlashCommandItem[] {
  return [
    // ── Basic ────────────────────────────────────────
    {
      title: "Text",
      description: "Plain text paragraph",
      icon: "type",
      group: "Basic",
      preview: `<p style="color:var(--color-text-secondary)">Start writing with plain text...</p>`,
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setParagraph().run();
      },
    },
    {
      title: "Heading 1",
      description: "Large section heading",
      icon: "heading1",
      group: "Basic",
      preview: `<h1 style="font-size:1.875rem;font-weight:700;margin:0">Heading 1</h1>`,
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setHeading({ level: 1 }).run();
      },
    },
    {
      title: "Heading 2",
      description: "Medium section heading",
      icon: "heading2",
      group: "Basic",
      preview: `<h2 style="font-size:1.5rem;font-weight:600;margin:0">Heading 2</h2>`,
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setHeading({ level: 2 }).run();
      },
    },
    {
      title: "Heading 3",
      description: "Small section heading",
      icon: "heading3",
      group: "Basic",
      preview: `<h3 style="font-size:1.125rem;font-weight:600;margin:0">Heading 3</h3>`,
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setHeading({ level: 3 }).run();
      },
    },

    // ── Lists ────────────────────────────────────────
    {
      title: "Bulleted List",
      description: "Unordered list with bullets",
      icon: "list",
      group: "Lists",
      preview: `<ul style="padding-left:1.25rem;margin:0"><li>First item</li><li>Second item</li><li>Third item</li></ul>`,
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).toggleBulletList().run();
      },
    },
    {
      title: "Numbered List",
      description: "Ordered list with numbers",
      icon: "listOrdered",
      group: "Lists",
      preview: `<ol style="padding-left:1.25rem;margin:0"><li>First item</li><li>Second item</li><li>Third item</li></ol>`,
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).toggleOrderedList().run();
      },
    },
    {
      title: "To-do List",
      description: "Checkboxes for tasks",
      icon: "checkSquare",
      group: "Lists",
      preview: `<div style="display:flex;flex-direction:column;gap:4px"><label style="display:flex;align-items:center;gap:8px"><input type="checkbox" checked disabled style="accent-color:var(--color-accent)"/>Done task</label><label style="display:flex;align-items:center;gap:8px"><input type="checkbox" disabled/>Pending task</label></div>`,
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).toggleTaskList().run();
      },
    },
    {
      title: "Toggle List",
      description: "Collapsible toggle block",
      icon: "chevronRight",
      group: "Lists",
      preview: `<details open style="border:1px solid var(--color-border);border-radius:6px;padding:8px"><summary style="cursor:pointer;font-weight:500">Toggle heading</summary><p style="margin:4px 0 0;opacity:0.7">Hidden content revealed on click</p></details>`,
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setDetails().run();
      },
    },

    // ── Blocks ───────────────────────────────────────
    {
      title: "Quote",
      description: "Blockquote for emphasis",
      icon: "quote",
      group: "Blocks",
      preview: `<blockquote style="border-left:3px solid var(--color-accent);padding-left:12px;margin:0;font-style:italic;opacity:0.8">"The best way to predict the future is to create it."</blockquote>`,
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setBlockquote().run();
      },
    },
    {
      title: "Callout",
      description: "Highlighted info with emoji",
      icon: "megaphone",
      group: "Blocks",
      preview: `<div style="display:flex;gap:8px;padding:10px;border-radius:6px;background:var(--color-surface);border:1px solid var(--color-border)"><span style="font-size:1.25rem">💡</span><span style="opacity:0.8">Highlight important information</span></div>`,
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setCallout({ emoji: "💡" }).run();
      },
    },
    {
      title: "Divider",
      description: "Horizontal separator line",
      icon: "minus",
      group: "Blocks",
      preview: `<hr style="border:none;border-top:1px solid var(--color-border);margin:8px 0"/>`,
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setHorizontalRule().run();
      },
    },
    {
      title: "Table",
      description: "Add a table with rows and columns",
      icon: "table",
      group: "Blocks",
      preview: `<table style="border-collapse:collapse;width:100%"><tr><th style="border:1px solid var(--color-border);padding:4px 8px;background:var(--color-surface);text-align:left;font-size:12px">Header</th><th style="border:1px solid var(--color-border);padding:4px 8px;background:var(--color-surface);text-align:left;font-size:12px">Header</th></tr><tr><td style="border:1px solid var(--color-border);padding:4px 8px;font-size:12px">Cell</td><td style="border:1px solid var(--color-border);padding:4px 8px;font-size:12px">Cell</td></tr></table>`,
      command: ({ editor, range }) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
          .run();
      },
    },

    // ── Media ────────────────────────────────────────
    {
      title: "Code Block",
      description: "Syntax-highlighted code",
      icon: "codeXml",
      group: "Media",
      preview: `<pre style="background:var(--color-bg-secondary);border-radius:6px;padding:8px;font-size:12px;font-family:monospace;margin:0;border:1px solid var(--color-border)"><code>function hello() {\n  return "world";\n}</code></pre>`,
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setCodeBlock().run();
      },
    },
    {
      title: "Image",
      description: "Upload or embed an image",
      icon: "image",
      group: "Media",
      preview: `<div style="display:flex;align-items:center;justify-content:center;height:60px;border-radius:6px;background:var(--color-surface);border:1px dashed var(--color-border)"><span style="opacity:0.5;font-size:12px">🖼️ Image preview</span></div>`,
      command: async ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).run();
        if (isS3Configured()) {
          try {
            const url = await pickAndUpload("image/*", { prefix: "images" });
            editor.chain().focus().setImage({ src: url }).run();
            return;
          } catch { /* user cancelled or error — fall through to URL */ }
        }
        const url = await motionPrompt("Enter the image URL", { placeholder: "https://..." });
        if (url) {
          editor.chain().focus().setImage({ src: url }).run();
        }
      },
    },
    {
      title: "Video",
      description: "Upload or embed a video (max 10 MB)",
      icon: "video",
      group: "Media",
      preview: `<div style="display:flex;align-items:center;justify-content:center;height:60px;border-radius:6px;background:var(--color-surface);border:1px dashed var(--color-border)"><span style="opacity:0.5;font-size:12px">▶️ Video embed</span></div>`,
      command: async ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).run();
        if (isS3Configured()) {
          try {
            const url = await pickAndUpload("video/*", { prefix: "videos", maxSizeBytes: 10 * 1024 * 1024 });
            editor.chain().focus().insertContent(
              `<div data-type="video"><video src="${url}" controls style="width:100%;border-radius:8px"></video></div>`,
            ).run();
            return;
          } catch { /* fall through */ }
        }
        const url = await motionPrompt("Enter video URL (YouTube, Vimeo, etc.)", { placeholder: "https://..." });
        if (url) {
          editor
            .chain()
            .focus()
            .insertContent(
              `<div data-type="video"><iframe src="${url}" frameborder="0" allowfullscreen style="width:100%;aspect-ratio:16/9;border-radius:8px"></iframe></div>`,
            )
            .run();
        }
      },
    },
    {
      title: "Audio",
      description: "Upload or embed an audio file",
      icon: "music",
      group: "Media",
      preview: `<div style="display:flex;align-items:center;justify-content:center;height:40px;border-radius:6px;background:var(--color-surface);border:1px dashed var(--color-border)"><span style="opacity:0.5;font-size:12px">🎵 Audio player</span></div>`,
      command: async ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).run();
        if (isS3Configured()) {
          try {
            const url = await pickAndUpload("audio/*", { prefix: "audio" });
            editor.chain().focus().setAudio({ src: url, title: "Uploaded audio" }).run();
            return;
          } catch { /* fall through */ }
        }
        const url = await motionPrompt("Enter audio file URL", { placeholder: "https://..." });
        if (url) {
          editor.chain().focus().setAudio({ src: url, title: url.split("/").pop() || "Audio" }).run();
        }
      },
    },
    {
      title: "Web Bookmark",
      description: "Save a link with preview",
      icon: "bookmark",
      group: "Media",
      preview: `<div style="display:flex;align-items:center;gap:8px;padding:8px;border-radius:6px;background:var(--color-surface);border:1px solid var(--color-border)"><span>🔗</span><span style="font-size:12px">example.com — Link preview</span></div>`,
      command: async ({ editor, range }) => {
        const url = await motionPrompt("Enter bookmark URL", { placeholder: "https://..." });
        if (url) {
          const domain = url.replace(/^https?:\/\//, "").split("/")[0];
          editor.chain().focus().deleteRange(range).setWebBookmark({ url, title: domain }).run();
        }
      },
    },
    {
      title: "File",
      description: "Upload or attach a file",
      icon: "file",
      group: "Media",
      preview: `<div style="display:flex;align-items:center;gap:8px;padding:8px;border-radius:6px;background:var(--color-surface);border:1px solid var(--color-border)"><span>📎</span><span style="font-size:12px">document.pdf</span></div>`,
      command: async ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).run();
        if (isS3Configured()) {
          try {
            const url = await pickAndUpload("*/*", { prefix: "files" });
            const name = url.split("/").pop() || "file";
            editor.chain().focus().setFileBlock({ src: url, name }).run();
            return;
          } catch { /* fall through */ }
        }
        const url = await motionPrompt("Enter file URL", { placeholder: "https://..." });
        if (url) {
          const name = url.split("/").pop() || "file";
          editor.chain().focus().deleteRange(range).setFileBlock({ src: url, name }).run();
        }
      },
    },

    // ── Layout ───────────────────────────────────────
    {
      title: "2 Columns",
      description: "Side-by-side column layout",
      icon: "columns2",
      group: "Layout",
      preview: `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><div style="border:1px dashed var(--color-border);border-radius:4px;padding:8px;font-size:11px;text-align:center;opacity:0.5">Column 1</div><div style="border:1px dashed var(--color-border);border-radius:4px;padding:8px;font-size:11px;text-align:center;opacity:0.5">Column 2</div></div>`,
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setColumns(2).run();
      },
    },
    {
      title: "3 Columns",
      description: "Three-column layout",
      icon: "columns3",
      group: "Layout",
      preview: `<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px"><div style="border:1px dashed var(--color-border);border-radius:4px;padding:6px;font-size:10px;text-align:center;opacity:0.5">Col 1</div><div style="border:1px dashed var(--color-border);border-radius:4px;padding:6px;font-size:10px;text-align:center;opacity:0.5">Col 2</div><div style="border:1px dashed var(--color-border);border-radius:4px;padding:6px;font-size:10px;text-align:center;opacity:0.5">Col 3</div></div>`,
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setColumns(3).run();
      },
    },

    // ── Advanced ─────────────────────────────────────
    {
      title: "Equation",
      description: "Block math equation (LaTeX)",
      icon: "sigma",
      group: "Advanced",
      preview: `<div style="text-align:center;padding:12px;border-radius:6px;background:var(--color-surface);border:1px solid var(--color-border);font-family:serif;font-size:16px;font-style:italic">E = mc²</div>`,
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setMathBlock().run();
      },
    },
    {
      title: "Embed",
      description: "Embed a website or widget",
      icon: "globe",
      group: "Advanced",
      preview: `<div style="display:flex;align-items:center;justify-content:center;height:60px;border-radius:6px;background:var(--color-surface);border:1px dashed var(--color-border)"><span style="opacity:0.5;font-size:12px">🌐 Website embed</span></div>`,
      command: async ({ editor, range }) => {
        const url = await motionPrompt("Enter embed URL", { placeholder: "https://..." });
        if (url) {
          editor.chain().focus().deleteRange(range).setEmbed({ src: url }).run();
        }
      },
    },
    {
      title: "Sub-page",
      description: "Create a nested child page",
      icon: "filePlus",
      group: "Advanced",
      preview: `<div style="display:flex;align-items:center;gap:8px;padding:8px;border-radius:6px;background:var(--color-surface);border:1px solid var(--color-border)"><span>📄</span><span style="font-size:13px">Untitled page</span></div>`,
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).run();
        window.dispatchEvent(new CustomEvent("motion:create-subpage"));
      },
    },
    {
      title: "Link to Page",
      description: "Link to an existing page",
      icon: "link",
      group: "Advanced",
      preview: `<div style="display:flex;align-items:center;gap:8px;padding:8px;border-radius:6px;background:var(--color-surface);border:1px solid var(--color-border)"><span>🔗</span><span style="font-size:13px;text-decoration:underline">Linked page</span></div>`,
      command: async ({ editor, range }) => {
        const url = await motionPrompt("Enter page link URL", { placeholder: "https://..." });
        if (url) {
          editor
            .chain()
            .focus()
            .deleteRange(range)
            .insertContent(`<a href="${url}">${url}</a>`)
            .run();
        }
      },
    },

    // ── Components ───────────────────────────────────────────
    {
      title: "Breadcrumb",
      description: "Show page hierarchy path",
      icon: "chevron-right",
      group: "Components",
      preview: `<div style="display:flex;align-items:center;gap:4px;font-size:12px;color:var(--color-text-tertiary)"><span>Home</span><span>›</span><span>Page</span><span>›</span><span style="color:var(--color-text-secondary);font-weight:500">Current</span></div>`,
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setBreadcrumb().run();
      },
    },
    {
      title: "Button",
      description: "Clickable button with advanced actions",
      icon: "square",
      group: "Components",
      preview: `<div style="display:inline-flex;align-items:center;gap:4px;padding:6px 14px;border-radius:6px;background:var(--color-accent);color:white;font-size:13px;font-weight:500">Button</div>`,
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setButtonBlock().run();
      },
    },
    {
      title: "Form",
      description: "Insert a data collection form",
      icon: "fileText",
      group: "Components",
      preview: `<div style="padding:8px;border-radius:6px;border:1px solid var(--color-border);background:var(--color-surface)">Form</div>`,
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setFormBlock().run();
      },
    },
    {
      title: "Synced Block",
      description: "Syncs content from another block",
      icon: "refreshCw",
      group: "Components",
      preview: `<div style="padding:8px;border-radius:6px;border:1px dashed var(--color-border);background:var(--color-surface)">Synced Block</div>`,
      command: async ({ editor, range }) => {
        const id = await motionPrompt("Enter source block ID to sync", { placeholder: "Block ID" });
        if (id) {
          editor.chain().focus().deleteRange(range).setSyncedBlock({ sourceBlockId: id }).run();
        } else {
          editor.chain().focus().deleteRange(range).run();
        }
      },
    },
    {
      title: "Emoji",
      description: "Insert an emoji",
      icon: "smile",
      group: "Components",
      preview: `<div style="font-size:24px;text-align:center;padding:8px">😀</div>`,
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setEmoji("😀").run();
      },
    },
    {
      title: "Date",
      description: "Insert a date with optional reminder",
      icon: "calendar",
      group: "Components",
      preview: `<div style="display:inline-flex;align-items:center;gap:4px;padding:4px 10px;border-radius:6px;background:var(--color-accent);opacity:0.15;font-size:13px"><span>📅</span><span style="font-weight:500;color:var(--color-accent)">Today</span></div>`,
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setDateBlock().run();
      },
    },
  ];
}

/** Filter items by query string */
export function filterSlashItems(
  items: SlashCommandItem[],
  query: string,
): SlashCommandItem[] {
  const q = query.toLowerCase();
  if (!q) return items;
  return items.filter(
    (item) =>
      item.title.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.group.toLowerCase().includes(q) ||
      item.keywords?.some((keyword) => keyword.includes(q)),
  );
}

/**
 * The TipTap extension – wire this into useEditor({ extensions: [...] })
 */
export const SlashCommands = Extension.create({
  name: "slashCommands",

  addOptions() {
    return {
      suggestion: {
        char: "/",
        startOfLine: false,
        command: ({
          editor,
          range,
          props,
        }: {
          editor: Editor;
          range: Range;
          props: SlashCommandItem;
        }) => {
          props.command({ editor, range });
        },
      } as Partial<SuggestionOptions>,
    };
  },

  addProseMirrorPlugins() {
    return [
      Suggestion({
        editor: this.editor,
        ...this.options.suggestion,
      }),
    ];
  },
});
