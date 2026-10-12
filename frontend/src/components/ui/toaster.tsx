import { useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Undo2, X } from "lucide-react";

interface Toast {
  id: string;
  message: string;
  action?: {
    label: string;
    onClick: () => void;
  };
  duration?: number;
}

let addToastFn: ((toast: Omit<Toast, "id">) => void) | null = null;

export function toast(t: Omit<Toast, "id">) {
  addToastFn?.(t);
}

export function Toaster() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const addToast = useCallback((t: Omit<Toast, "id">) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((prev) => [...prev, { ...t, id }]);

    setTimeout(
      () => {
        setToasts((prev) => prev.filter((toast) => toast.id !== id));
      },
      t.duration ?? 4000
    );
  }, []);

  useEffect(() => {
    addToastFn = addToast;
    return () => {
      addToastFn = null;
    };
  }, [addToast]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <div role="status" aria-live="polite" className="fixed bottom-12 right-4 z-[100] flex flex-col gap-2 pointer-events-none">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.95 }}
            transition={{ duration: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
            className="pointer-events-auto flex items-center gap-3 rounded-md
                       border border-[var(--color-border)] bg-[var(--color-surface-elevated)]
                       px-4 py-3 shadow-lg  min-w-[280px] max-w-[420px]"
          >
            <span className="text-sm text-[var(--color-text-secondary)] flex-1">
              {t.message}
            </span>

            {t.action && (
              <button
                onClick={() => {
                  t.action!.onClick();
                  dismiss(t.id);
                }}
                className="flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium
                           text-[var(--color-accent)] hover:bg-[var(--color-accent-muted)]
                           transition-colors duration-100"
              >
                <Undo2 size={12} />
                {t.action.label}
              </button>
            )}

            <button
              aria-label="Dismiss notification"
              onClick={() => dismiss(t.id)}
              className="rounded-md p-1 text-[var(--color-text-muted)]
                         hover:text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]
                         transition-colors duration-100"
            >
              <X size={14} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
