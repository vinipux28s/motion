/**
 * Suggestion renderer — bridges @tiptap/suggestion with the React SlashMenu.
 * Returns the { onStart, onUpdate, onKeyDown, onExit } lifecycle that TipTap expects.
 */
import { createRoot, type Root } from "react-dom/client";
import { SlashMenu, type SlashMenuRef } from "@/components/SlashMenu";
import type { SlashCommandItem } from "@/extensions/slash-commands";

export function createSlashMenuRenderer() {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;
  let menuRef: SlashMenuRef | null = null;

  return {
    onStart(props: {
      items: SlashCommandItem[];
      command: (item: SlashCommandItem) => void;
      clientRect?: (() => DOMRect | null) | null;
    }) {
      container = document.createElement("div");
      document.body.appendChild(container);
      root = createRoot(container);

      root.render(
        <SlashMenu
          ref={(r) => {
            menuRef = r;
          }}
          items={props.items}
          command={props.command}
          clientRect={props.clientRect}
        />,
      );
    },

    onUpdate(props: {
      items: SlashCommandItem[];
      command: (item: SlashCommandItem) => void;
      clientRect?: (() => DOMRect | null) | null;
    }) {
      root?.render(
        <SlashMenu
          ref={(r) => {
            menuRef = r;
          }}
          items={props.items}
          command={props.command}
          clientRect={props.clientRect}
        />,
      );
    },

    onKeyDown(props: { event: KeyboardEvent }) {
      if (props.event.key === "Escape") {
        // Let the suggestion plugin handle dismiss
        return true;
      }
      return menuRef?.onKeyDown(props.event) ?? false;
    },

    onExit() {
      // Small delay so React can finish rendering
      setTimeout(() => {
        root?.unmount();
        root = null;
        if (container) {
          container.remove();
          container = null;
        }
        menuRef = null;
      }, 0);
    },
  };
}
