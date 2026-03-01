/**
 * BlockHandle — Notion-style drag handle that appears on hover
 * to the left of each top-level block in the editor.
 *
 * Shows a ⋮⋮ grip icon and opens an action menu on click.
 */
import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";

export const blockHandlePluginKey = new PluginKey("blockHandle");

export const BlockHandle = Extension.create({
  name: "blockHandle",

  addProseMirrorPlugins() {
    const editor = this.editor;

    return [
      new Plugin({
        key: blockHandlePluginKey,
        view() {
          // Create the handle DOM element
          const handle = document.createElement("div");
          handle.className = "block-handle";
          handle.innerHTML = `<svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor">
            <circle cx="4" cy="3" r="1.2"/>
            <circle cx="4" cy="7" r="1.2"/>
            <circle cx="4" cy="11" r="1.2"/>
            <circle cx="10" cy="3" r="1.2"/>
            <circle cx="10" cy="7" r="1.2"/>
            <circle cx="10" cy="11" r="1.2"/>
          </svg>`;
          handle.style.display = "none";

          // Create the action menu
          const menu = document.createElement("div");
          menu.className = "block-handle-menu";
          menu.style.display = "none";

          let currentBlockPos: number | null = null;

          function buildMenu() {
            menu.innerHTML = "";
            const actions = [
              { label: "Delete", icon: "🗑️", action: "delete" },
              { label: "Duplicate", icon: "📋", action: "duplicate" },
              { label: "Turn into…", icon: "↻", action: "turninto", disabled: true },
              { separator: true },
              { label: "Move up", icon: "↑", action: "moveup" },
              { label: "Move down", icon: "↓", action: "movedown" },
              { separator: true },
              { label: "Copy block", icon: "📄", action: "copy" },
            ];

            for (const item of actions) {
              if ("separator" in item && item.separator) {
                const sep = document.createElement("div");
                sep.className = "block-handle-menu-separator";
                menu.appendChild(sep);
                continue;
              }
              const btn = document.createElement("button");
              btn.className = "block-handle-menu-item";
              if (item.disabled) btn.classList.add("disabled");
              btn.innerHTML = `<span class="icon">${item.icon}</span><span>${item.label}</span>`;
              btn.addEventListener("mousedown", (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (item.disabled) return;
                handleAction(item.action!);
                hideMenu();
              });
              menu.appendChild(btn);
            }
          }

          function handleAction(action: string) {
            if (currentBlockPos === null) return;
            const { state } = editor;
            const resolvedPos = state.doc.resolve(currentBlockPos);
            const node = resolvedPos.nodeAfter;
            if (!node) return;

            switch (action) {
              case "delete": {
                editor
                  .chain()
                  .focus()
                  .deleteRange({
                    from: currentBlockPos,
                    to: currentBlockPos + node.nodeSize,
                  })
                  .run();
                break;
              }
              case "duplicate": {
                const copy = node.copy(node.content);
                const insertPos = currentBlockPos + node.nodeSize;
                editor.view.dispatch(
                  state.tr.insert(insertPos, copy),
                );
                break;
              }
              case "moveup": {
                if (currentBlockPos <= 0) return;
                const before = state.doc.resolve(currentBlockPos);
                // Find the previous sibling
                const prevPos = before.before(before.depth);
                if (prevPos >= 0) {
                  const tr = state.tr;
                  const nodeToMove = node;
                  tr.delete(currentBlockPos, currentBlockPos + node.nodeSize);
                  // Insert before previous block
                  const target = Math.max(0, prevPos - 1);
                  tr.insert(Math.min(target, tr.doc.content.size), nodeToMove);
                  editor.view.dispatch(tr);
                }
                break;
              }
              case "movedown": {
                const endPos = currentBlockPos + node.nodeSize;
                if (endPos >= state.doc.content.size) return;
                const tr = state.tr;
                const nextNode = state.doc.nodeAt(endPos);
                if (nextNode) {
                  const nodeToMove = node;
                  tr.delete(currentBlockPos, currentBlockPos + node.nodeSize);
                  const insertAt = Math.min(
                    currentBlockPos + nextNode.nodeSize,
                    tr.doc.content.size,
                  );
                  tr.insert(insertAt, nodeToMove);
                  editor.view.dispatch(tr);
                }
                break;
              }
              case "copy": {
                const html = editor.view.dom.querySelector(".ProseMirror")?.innerHTML;
                if (html) {
                  // Simple: copy the text content
                  const text = node.textContent;
                  navigator.clipboard.writeText(text);
                }
                break;
              }
            }
          }

          function hideMenu() {
            menu.style.display = "none";
          }

          // Append elements to the editor container
          function getEditorContainer() {
            if (editor.isDestroyed || !editor.view) return null;
            return editor.view.dom.parentElement;
          }

          buildMenu();

          // Append to editor wrapper
          setTimeout(() => {
            const container = getEditorContainer();
            if (container) {
              container.style.position = "relative";
              container.appendChild(handle);
              container.appendChild(menu);
            }
          }, 100);

          // Track mouse movement to show/hide handle
          const handleMouseMove = (event: MouseEvent) => {
            if (editor.isDestroyed || !editor.view) return;
            const { view } = editor;
            const editorRect = view.dom.getBoundingClientRect();
            const pos = view.posAtCoords({ left: editorRect.left + 10, top: event.clientY });
            if (!pos) {
              handle.style.display = "none";
              return;
            }

            try {
              const resolvedPos = view.state.doc.resolve(pos.pos);
              const blockPos = resolvedPos.before(1);
              const blockNode = view.state.doc.nodeAt(blockPos);

              if (!blockNode) {
                handle.style.display = "none";
                return;
              }

              currentBlockPos = blockPos;

              // Get DOM position of the block
              const domNode = view.nodeDOM(blockPos);
              if (domNode && domNode instanceof HTMLElement) {
                const nodeRect = domNode.getBoundingClientRect();
                const containerRect = view.dom.parentElement!.getBoundingClientRect();

                handle.style.display = "flex";
                handle.style.top = `${nodeRect.top - containerRect.top + 2}px`;
                handle.style.left = "-28px";
              }
            } catch {
              handle.style.display = "none";
            }
          };

          const handleMouseLeave = () => {
            // Small delay so the user can click the handle
            setTimeout(() => {
              if (!handle.matches(":hover") && !menu.matches(":hover")) {
                handle.style.display = "none";
              }
            }, 200);
          };

          handle.addEventListener("click", (e) => {
            if (editor.isDestroyed || !editor.view) return;
            e.preventDefault();
            e.stopPropagation();
            const rect = handle.getBoundingClientRect();
            const containerRect = editor.view.dom.parentElement!.getBoundingClientRect();
            menu.style.display = "block";
            menu.style.top = `${rect.top - containerRect.top}px`;
            menu.style.left = `${rect.left - containerRect.left - 4}px`;
          });

          // Close menu on click outside
          const handleDocClick = (e: MouseEvent) => {
            if (!menu.contains(e.target as Node) && !handle.contains(e.target as Node)) {
              hideMenu();
            }
          };

          const viewDom = editor.view ? editor.view.dom : null;
          if (viewDom) {
            viewDom.addEventListener("mousemove", handleMouseMove);
            viewDom.addEventListener("mouseleave", handleMouseLeave);
          }
          document.addEventListener("mousedown", handleDocClick);

          return {
            destroy() {
              if (viewDom) {
                viewDom.removeEventListener("mousemove", handleMouseMove);
                viewDom.removeEventListener("mouseleave", handleMouseLeave);
              }
              document.removeEventListener("mousedown", handleDocClick);
              handle.remove();
              menu.remove();
            },
          };
        },
      }),
    ];
  },
});
