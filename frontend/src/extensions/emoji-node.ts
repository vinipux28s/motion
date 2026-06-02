/**
 * EmojiNode — Inline emoji that can be inserted via the slash menu or picker.
 * Renders as an inline span with the emoji character.
 */
import { Node, mergeAttributes } from "@tiptap/core";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    emojiNode: {
      setEmoji: (emoji: string) => ReturnType;
    };
  }
}

export const EmojiNode = Node.create({
  name: "emojiNode",
  group: "inline",
  inline: true,
  atom: true,

  addAttributes() {
    return {
      emoji: { default: "😀" },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-type='emoji']" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        "data-type": "emoji",
        class: "emoji-inline",
        style: "font-size: 1.2em; vertical-align: middle; line-height: 1;",
      }),
      HTMLAttributes.emoji || "😀",
    ];
  },

  addCommands() {
    return {
      setEmoji:
        (emoji) =>
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            attrs: { emoji },
          }),
    };
  },
});
