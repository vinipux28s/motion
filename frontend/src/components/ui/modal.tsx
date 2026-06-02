/**
 * MotionModal — Styled replacements for window.prompt / window.alert / window.confirm.
 * Provides a global modal system via a zustand store + React component.
 */
import { create } from "zustand";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X, AlertCircle, HelpCircle, MessageSquare } from "lucide-react";
import { cn } from "@/lib/utils";

// ── Store ──────────────────────────────────────────────────────

interface ModalRequest {
  id: number;
  type: "alert" | "confirm" | "prompt";
  title?: string;
  message: string;
  defaultValue?: string;
  placeholder?: string;
  resolve: (value: string | boolean | null) => void;
}

interface ModalStore {
  queue: ModalRequest[];
  push: (req: Omit<ModalRequest, "id">) => void;
  shift: () => void;
}

let _nextId = 1;

export const useModalStore = create<ModalStore>((set) => ({
  queue: [],
  push: (req) =>
    set((s) => ({ queue: [...s.queue, { ...req, id: _nextId++ }] })),
  shift: () => set((s) => ({ queue: s.queue.slice(1) })),
}));

// ── Public API (drop-in replacements) ──────────────────────────

export function motionAlert(message: string, title?: string): Promise<void> {
  return new Promise((resolve) => {
    useModalStore.getState().push({
      type: "alert",
      message,
      title,
      resolve: () => resolve(),
    });
  });
}

export function motionConfirm(
  message: string,
  title?: string,
): Promise<boolean> {
  return new Promise((resolve) => {
    useModalStore.getState().push({
      type: "confirm",
      message,
      title,
      resolve: (v) => resolve(v as boolean),
    });
  });
}

export function motionPrompt(
  message: string,
  options?: { title?: string; defaultValue?: string; placeholder?: string },
): Promise<string | null> {
  return new Promise((resolve) => {
    useModalStore.getState().push({
      type: "prompt",
      message,
      title: options?.title,
      defaultValue: options?.defaultValue,
      placeholder: options?.placeholder,
      resolve: (v) => resolve(v as string | null),
    });
  });
}

// ── React component (mount once at app root) ──────────────────

export function MotionModalProvider() {
  const { queue, shift } = useModalStore();
  const current = queue[0] ?? null;

  const handleResolve = useCallback(
    (value: string | boolean | null) => {
      current?.resolve(value);
      shift();
    },
    [current, shift],
  );

  return (
    <AnimatePresence>
      {current && (
        <ModalDialog key={current.id} req={current} onResolve={handleResolve} />
      )}
    </AnimatePresence>
  );
}

function ModalDialog({
  req,
  onResolve,
}: {
  req: ModalRequest;
  onResolve: (v: string | boolean | null) => void;
}) {
  const [inputValue, setInputValue] = useState(req.defaultValue ?? "");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (req.type === "prompt") {
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [req.type]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onResolve(req.type === "prompt" ? null : req.type === "confirm" ? false : null);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onResolve, req.type]);

  const icon =
    req.type === "alert" ? (
      <AlertCircle size={20} className="text-[var(--color-accent)]" />
    ) : req.type === "confirm" ? (
      <HelpCircle size={20} className="text-amber-400" />
    ) : (
      <MessageSquare size={20} className="text-[var(--color-accent)]" />
    );

  const handleSubmit = () => {
    if (req.type === "prompt") onResolve(inputValue);
    else if (req.type === "confirm") onResolve(true);
    else onResolve(null);
  };

  return (
    <>
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm"
        onClick={() =>
          onResolve(
            req.type === "prompt" ? null : req.type === "confirm" ? false : null,
          )
        }
      />
      {/* Dialog */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: -8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: -8 }}
        transition={{ duration: 0.15 }}
        className="fixed left-1/2 top-1/2 z-[101] w-full max-w-md -translate-x-1/2 -translate-y-1/2
                   rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-2xl"
      >
        {/* Close */}
        <button
          onClick={() =>
            onResolve(
              req.type === "prompt"
                ? null
                : req.type === "confirm"
                  ? false
                  : null,
            )
          }
          className="absolute right-3 top-3 rounded-md p-1 text-[var(--color-text-tertiary)]
                     hover:bg-[var(--color-surface-hover)] transition-colors cursor-pointer"
        >
          <X size={16} />
        </button>

        {/* Header */}
        <div className="flex items-center gap-2.5 mb-3">
          {icon}
          <h3 className="text-sm font-semibold text-[var(--color-text)]">
            {req.title ||
              (req.type === "alert"
                ? "Notice"
                : req.type === "confirm"
                  ? "Confirm"
                  : "Input")}
          </h3>
        </div>

        {/* Message */}
        <p className="text-sm text-[var(--color-text-secondary)] mb-4">
          {req.message}
        </p>

        {/* Input for prompt */}
        {req.type === "prompt" && (
          <input
            ref={inputRef}
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder={req.placeholder ?? ""}
            className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-secondary)]
                       px-3 py-2 text-sm text-[var(--color-text)] outline-none mb-4
                       focus:ring-2 focus:ring-[var(--color-accent)]/50"
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") handleSubmit();
            }}
          />
        )}

        {/* Actions */}
        <div className="flex justify-end gap-2">
          {(req.type === "confirm" || req.type === "prompt") && (
            <button
              onClick={() =>
                onResolve(req.type === "prompt" ? null : false)
              }
              className={cn(
                "rounded-lg px-4 py-1.5 text-sm font-medium transition-colors cursor-pointer",
                "border border-[var(--color-border)] text-[var(--color-text-secondary)]",
                "hover:bg-[var(--color-surface-hover)]",
              )}
            >
              Cancel
            </button>
          )}
          <button
            onClick={handleSubmit}
            className="rounded-lg bg-[var(--color-accent)] px-4 py-1.5 text-sm font-medium text-white
                       hover:opacity-90 transition-opacity cursor-pointer"
          >
            {req.type === "confirm" ? "Confirm" : "OK"}
          </button>
        </div>
      </motion.div>
    </>
  );
}
