/**
 * Comment — inline TipTap mark for highlighting commented text,
 * plus a Zustand store for managing comment threads.
 */
import { Mark, mergeAttributes } from "@tiptap/core";
import { create } from "zustand";

function generateId(): string {
  return crypto.randomUUID?.() ?? (Math.random().toString(36).substring(2, 15) + Date.now().toString(36));
}

// ── Comment Mark Extension ─────────────────────────────────────

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    comment: {
      /** Set a comment mark on the current selection */
      setComment: (commentId: string) => ReturnType;
      /** Remove comment mark */
      unsetComment: () => ReturnType;
    };
  }
}

export const Comment = Mark.create({
  name: "comment",
  priority: 1000,
  keepOnSplit: false,

  addAttributes() {
    return {
      commentId: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-comment-id"),
        renderHTML: (attrs) => {
          if (!attrs.commentId) return {};
          return { "data-comment-id": attrs.commentId };
        },
      },
    };
  },

  parseHTML() {
    return [{ tag: "mark[data-comment-id]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "mark",
      mergeAttributes(HTMLAttributes, {
        class: "comment-highlight",
      }),
      0,
    ];
  },

  addCommands() {
    return {
      setComment:
        (commentId: string) =>
        ({ commands }) => {
          return commands.setMark(this.name, { commentId });
        },
      unsetComment:
        () =>
        ({ commands }) => {
          return commands.unsetMark(this.name);
        },
    };
  },
});

// ── Comment Store ──────────────────────────────────────────────

export interface CommentThread {
  id: string;
  pageId: string;
  selectedText: string;
  comments: CommentEntry[];
  resolved: boolean;
  createdAt: string;
}

export interface CommentEntry {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

interface CommentState {
  threads: Map<string, CommentThread>;
  activeThreadId: string | null;
  setActiveThread: (id: string | null) => void;
  addThread: (pageId: string, selectedText: string, commentText: string) => string;
  addReply: (threadId: string, text: string) => void;
  resolveThread: (threadId: string) => void;
  deleteThread: (threadId: string) => void;
  getThreadsForPage: (pageId: string) => CommentThread[];
}

// Persist comments in localStorage
function loadComments(): Map<string, CommentThread> {
  try {
    const saved = localStorage.getItem("motion-comments");
    if (saved) {
      const arr: CommentThread[] = JSON.parse(saved);
      return new Map(arr.map((t) => [t.id, t]));
    }
  } catch { /* ignore */ }
  return new Map();
}

function persistComments(threads: Map<string, CommentThread>) {
  localStorage.setItem(
    "motion-comments",
    JSON.stringify(Array.from(threads.values())),
  );
}

export const useCommentStore = create<CommentState>((set, get) => ({
  threads: loadComments(),
  activeThreadId: null,

  setActiveThread: (id) => set({ activeThreadId: id }),

  addThread: (pageId, selectedText, commentText) => {
    const threadId = generateId();
    const now = new Date().toISOString();
    const thread: CommentThread = {
      id: threadId,
      pageId,
      selectedText,
      comments: [
        {
          id: generateId(),
          author: "You",
          text: commentText,
          createdAt: now,
        },
      ],
      resolved: false,
      createdAt: now,
    };
    set((state) => {
      const threads = new Map(state.threads);
      threads.set(threadId, thread);
      persistComments(threads);
      return { threads, activeThreadId: threadId };
    });
    return threadId;
  },

  addReply: (threadId, text) => {
    set((state) => {
      const threads = new Map(state.threads);
      const thread = threads.get(threadId);
      if (!thread) return state;
      const updated = {
        ...thread,
        comments: [
          ...thread.comments,
          {
            id: generateId(),
            author: "You",
            text,
            createdAt: new Date().toISOString(),
          },
        ],
      };
      threads.set(threadId, updated);
      persistComments(threads);
      return { threads };
    });
  },

  resolveThread: (threadId) => {
    set((state) => {
      const threads = new Map(state.threads);
      const thread = threads.get(threadId);
      if (!thread) return state;
      threads.set(threadId, { ...thread, resolved: true });
      persistComments(threads);
      return { threads };
    });
  },

  deleteThread: (threadId) => {
    set((state) => {
      const threads = new Map(state.threads);
      threads.delete(threadId);
      persistComments(threads);
      return {
        threads,
        activeThreadId: state.activeThreadId === threadId ? null : state.activeThreadId,
      };
    });
  },

  getThreadsForPage: (pageId) => {
    return Array.from(get().threads.values())
      .filter((t) => t.pageId === pageId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },
}));
