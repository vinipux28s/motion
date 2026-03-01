/**
 * Audio — TipTap extension for embedding audio files with a native player.
 * Renders a styled HTML5 <audio> element with controls.
 */
import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer, NodeViewWrapper } from "@tiptap/react";
import { Volume2, Trash2 } from "lucide-react";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    audio: {
      setAudio: (options: { src: string; title?: string }) => ReturnType;
    };
  }
}

export const Audio = Node.create({
  name: "audio",
  group: "block",
  atom: true,

  addAttributes() {
    return {
      src: { default: null },
      title: { default: "" },
    };
  },

  parseHTML() {
    return [
      { tag: "audio[src]" },
      {
        tag: "div[data-type='audio']",
        getAttrs: (el) => ({
          src: (el as HTMLElement).getAttribute("data-src"),
          title: (el as HTMLElement).getAttribute("data-title"),
        }),
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes({ "data-type": "audio" }, {
        "data-src": HTMLAttributes.src,
        "data-title": HTMLAttributes.title,
      }),
      [
        "audio",
        {
          src: HTMLAttributes.src,
          controls: "true",
          preload: "metadata",
          style: "width: 100%",
        },
      ],
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(AudioNodeView);
  },

  addCommands() {
    return {
      setAudio:
        (options) =>
        ({ commands }) => {
          return commands.insertContent({
            type: this.name,
            attrs: options,
          });
        },
    };
  },
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function AudioNodeView(props: any) {
  const { src, title } = props.node.attrs;
  const deleteNode = props.deleteNode;

  return (
    <NodeViewWrapper>
      <div
        className="group relative flex items-center gap-3 rounded-lg border border-[var(--color-border)]
                   bg-[var(--color-bg-secondary)] p-3 my-2"
        data-type="audio"
      >
        <div className="shrink-0 flex items-center justify-center w-10 h-10 rounded-lg bg-[var(--color-accent)]/20">
          <Volume2 size={18} className="text-[var(--color-accent)]" />
        </div>

        <div className="flex-1 min-w-0">
          {title && (
            <div className="text-sm font-medium text-[var(--color-text)] mb-1 truncate">
              {title}
            </div>
          )}
          <audio
            src={src}
            controls
            preload="metadata"
            className="w-full h-8"
            style={{ colorScheme: "dark" }}
          />
        </div>

        <button
          contentEditable={false}
          onClick={deleteNode}
          className="absolute top-2 right-2 rounded p-1 opacity-0 group-hover:opacity-100
                     text-[var(--color-text-muted)] hover:bg-red-500/20 hover:text-red-400
                     transition-all cursor-pointer"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </NodeViewWrapper>
  );
}
