/**
 * Slash Commands — TipTap extension that triggers a "/" command menu.
 * Uses @tiptap/suggestion under the hood.
 */
import { Extension } from "@tiptap/react";
import { Suggestion } from "@tiptap/suggestion";
import type { Editor, Range } from "@tiptap/react";
import type { SuggestionOptions } from "@tiptap/suggestion";

export interface SlashCommandItem {
  title: string;
  description: string;
  icon: string;
  group: string;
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
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setParagraph().run();
      },
    },
    {
      title: "Heading 1",
      description: "Large section heading",
      icon: "heading1",
      group: "Basic",
      command: ({ editor, range }) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .setHeading({ level: 1 })
          .run();
      },
    },
    {
      title: "Heading 2",
      description: "Medium section heading",
      icon: "heading2",
      group: "Basic",
      command: ({ editor, range }) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .setHeading({ level: 2 })
          .run();
      },
    },
    {
      title: "Heading 3",
      description: "Small section heading",
      icon: "heading3",
      group: "Basic",
      command: ({ editor, range }) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .setHeading({ level: 3 })
          .run();
      },
    },
    {
      title: "Bulleted List",
      description: "Unordered list with bullets",
      icon: "list",
      group: "Basic",
      command: ({ editor, range }) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .toggleBulletList()
          .run();
      },
    },
    {
      title: "Numbered List",
      description: "Ordered list with numbers",
      icon: "listOrdered",
      group: "Basic",
      command: ({ editor, range }) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .toggleOrderedList()
          .run();
      },
    },
    {
      title: "To-do List",
      description: "Checkboxes for tasks",
      icon: "checkSquare",
      group: "Basic",
      command: ({ editor, range }) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .toggleTaskList()
          .run();
      },
    },
    {
      title: "Quote",
      description: "Blockquote for emphasis",
      icon: "quote",
      group: "Basic",
      command: ({ editor, range }) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .setBlockquote()
          .run();
      },
    },
    {
      title: "Divider",
      description: "Horizontal separator line",
      icon: "minus",
      group: "Basic",
      command: ({ editor, range }) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .setHorizontalRule()
          .run();
      },
    },

    // ── Media ────────────────────────────────────────
    {
      title: "Code Block",
      description: "Syntax-highlighted code",
      icon: "codeXml",
      group: "Media",
      command: ({ editor, range }) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .setCodeBlock()
          .run();
      },
    },
    {
      title: "Image",
      description: "Embed an image from URL",
      icon: "image",
      group: "Media",
      command: ({ editor, range }) => {
        const url = window.prompt("Image URL:");
        if (url) {
          editor
            .chain()
            .focus()
            .deleteRange(range)
            .setImage({ src: url })
            .run();
        }
      },
    },

    // ── Advanced ─────────────────────────────────────
    {
      title: "Sub-page",
      description: "Create a nested child page",
      icon: "filePlus",
      group: "Advanced",
      command: ({ editor, range }) => {
        // This is handled specially in the SlashMenu component
        // We delete the slash command text and dispatch a custom event
        editor.chain().focus().deleteRange(range).run();
        window.dispatchEvent(new CustomEvent("motion:create-subpage"));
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
      item.group.toLowerCase().includes(q),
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
