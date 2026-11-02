/**
 * CommentsPanel — sidebar panel showing all comment threads for the current page.
 * Supports adding comments, replying, resolving, and deleting threads.
 */
import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  MessageSquare,
  X,
  Check,
  Trash2,
  Send,
  MessageCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  useCommentStore,
  type CommentThread,
} from "@/extensions/comment";

interface CommentsPanelProps {
  pageId: string;
  open: boolean;
  onClose: () => void;
}

export function CommentsPanel({
  pageId,
  open,
  onClose,
}: CommentsPanelProps) {
  const threadsMap = useCommentStore((s) => s.threads);
  const activeThreadId = useCommentStore((s) => s.activeThreadId);
  const setActiveThread = useCommentStore((s) => s.setActiveThread);

  const threads = Array.from(threadsMap.values())
    .filter((t) => t.pageId === pageId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const openThreads = threads.filter((t) => !t.resolved);
  const resolvedThreads = threads.filter((t) => t.resolved);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="region" aria-label="Page comments"
          initial={{ width: 0, opacity: 0 }}
          animate={{ width: 320, opacity: 1 }}
          exit={{ width: 0, opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="shrink-0 border-l border-[var(--color-border)] bg-[var(--color-surface-elevated)] overflow-hidden"
        >
          <div className="w-80 h-full flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--color-border)]">
              <div className="flex items-center gap-2">
                <MessageSquare size={16} className="text-[var(--color-text-secondary)]" />
                <span className="text-sm font-medium text-[var(--color-text)]">
                  Comments
                </span>
                {openThreads.length > 0 && (
                  <span className="text-xs bg-[var(--color-accent)]/20 text-[var(--color-accent)] px-1.5 py-0.5 rounded-full">
                    {openThreads.length}
                  </span>
                )}
              </div>
              <button
                aria-label="Close comments"
                onClick={onClose}
                className="rounded p-1 text-[var(--color-text-muted)] hover:bg-[var(--color-surface)] transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Threads */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {threads.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 pt-16 text-center">
                  <MessageCircle size={32} className="text-[var(--color-text-muted)]" />
                  <div>
                    <p className="text-sm text-[var(--color-text-secondary)]">
                      No comments yet
                    </p>
                    <p className="text-xs text-[var(--color-text-muted)] mt-1">
                      Select text and use the comment button to add one.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {openThreads.map((thread) => (
                    <ThreadCard
                      key={thread.id}
                      thread={thread}
                      isActive={thread.id === activeThreadId}
                      onClick={() =>
                        setActiveThread(
                          thread.id === activeThreadId ? null : thread.id
                        )
                      }
                    />
                  ))}

                  {resolvedThreads.length > 0 && (
                    <>
                      <div className="flex items-center gap-2 mt-4 mb-1 px-1">
                        <div className="h-px flex-1 bg-[var(--color-border)]" />
                        <span className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                          Resolved ({resolvedThreads.length})
                        </span>
                        <div className="h-px flex-1 bg-[var(--color-border)]" />
                      </div>
                      {resolvedThreads.map((thread) => (
                        <ThreadCard
                          key={thread.id}
                          thread={thread}
                          isActive={thread.id === activeThreadId}
                          onClick={() =>
                            setActiveThread(
                              thread.id === activeThreadId ? null : thread.id
                            )
                          }
                        />
                      ))}
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function ThreadCard({
  thread,
  isActive,
  onClick,
}: {
  thread: CommentThread;
  isActive: boolean;
  onClick: () => void;
}) {
  const { addReply, resolveThread, deleteThread } = useCommentStore();
  const [replyText, setReplyText] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isActive && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isActive]);

  const handleReply = () => {
    if (!replyText.trim()) return;
    addReply(thread.id, replyText.trim());
    setReplyText("");
  };

  const relativeTime = (dateStr: string) => {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "now";
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h`;
    return `${Math.floor(hrs / 24)}d`;
  };

  return (
    <div
      onClick={onClick}
      className={cn(
        "rounded-lg border p-3 cursor-pointer transition-all",
        thread.resolved && "opacity-60",
        isActive
          ? "border-[var(--color-accent)]/50 bg-[var(--color-accent)]/5"
          : "border-[var(--color-border)] hover:border-[var(--color-border-hover)] bg-[var(--color-bg-secondary)]"
      )}
    >
      {/* Quoted text */}
      <div className="text-xs text-[var(--color-text-muted)] italic border-l-2 border-[var(--color-accent)]/40 pl-2 mb-2 line-clamp-2">
        "{thread.selectedText}"
      </div>

      {/* Comments */}
      <div className="space-y-2">
        {thread.comments.map((comment) => (
          <div key={comment.id}>
            <div className="flex items-center gap-1.5 mb-0.5">
              <span className="text-xs font-medium text-[var(--color-text)]">
                {comment.author}
              </span>
              <span className="text-[10px] text-[var(--color-text-muted)]">
                {relativeTime(comment.createdAt)}
              </span>
            </div>
            <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
              {comment.text}
            </p>
          </div>
        ))}
      </div>

      {/* Actions + Reply (only when active) */}
      {isActive && !thread.resolved && (
        <div className="mt-3 space-y-2" onClick={(e) => e.stopPropagation()}>
          <div className="flex gap-1.5">
            <input
              ref={inputRef}
              type="text"
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Enter") handleReply();
              }}
              onKeyUp={(e) => e.stopPropagation()}
              onKeyPress={(e) => e.stopPropagation()}
              placeholder="Reply..."
              className="flex-1 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)]
                         px-2 py-1 text-xs text-[var(--color-text)] outline-none
                         focus:ring-1 focus:ring-[var(--color-accent)]/50
                         placeholder:text-[var(--color-text-muted)]"
            />
            <button
              onClick={handleReply}
              disabled={!replyText.trim()}
              className="rounded-md p-1.5 text-[var(--color-accent)] hover:bg-[var(--color-accent)]/10
                         disabled:opacity-30 transition-colors cursor-pointer"
            >
              <Send size={12} />
            </button>
          </div>

          <div className="flex gap-1">
            <button
              onClick={() => resolveThread(thread.id)}
              className="flex items-center gap-1 rounded px-2 py-1 text-[10px]
                         text-green-400 hover:bg-green-500/10 transition-colors cursor-pointer"
            >
              <Check size={10} /> Resolve
            </button>
            <button
              onClick={() => deleteThread(thread.id)}
              className="flex items-center gap-1 rounded px-2 py-1 text-[10px]
                         text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
            >
              <Trash2 size={10} /> Delete
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
