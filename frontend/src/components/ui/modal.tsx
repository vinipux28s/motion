/**
 * MotionModal — Styled replacements for window.prompt / window.alert / window.confirm.
 * Provides a global modal system via a zustand store + React component.
 */
import { create } from "zustand";
import { useCallback, useState } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "./dialog";
import { Button } from "./button";

// ── Store ──────────────────────────────────────────────────────

interface ModalRequest {
  id: number;
  type: "alert" | "confirm" | "prompt";
  title?: string;
  confirmLabel?: string;
  destructive?: boolean;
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
  options?: { confirmLabel?: string; destructive?: boolean },
): Promise<boolean> {
  return new Promise((resolve) => {
    useModalStore.getState().push({
      type: "confirm",
      ...options,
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
    <>
      {current && (
        <ModalDialog key={current.id} req={current} onResolve={handleResolve} />
      )}
    </>
  );
}

function ModalDialog({ req, onResolve }: { req: ModalRequest; onResolve: (value: string | boolean | null) => void }) {
  const [value, setValue] = useState(req.defaultValue ?? "");
  const cancel = () => onResolve(req.type === "confirm" ? false : null);
  const confirm = () => onResolve(req.type === "prompt" ? value : req.type === "confirm" ? true : null);
  return (
    <Dialog open onOpenChange={open => { if (!open) cancel(); }}>
      <DialogContent className="max-w-md">
        <DialogTitle>{req.title ?? (req.type === "alert" ? "Notice" : req.type === "confirm" ? "Confirm" : "Input")}</DialogTitle>
        <DialogDescription>{req.message}</DialogDescription>
        <form noValidate onSubmit={event => { event.preventDefault(); confirm(); }} className="space-y-5">
          {req.type === "prompt" && <input autoFocus aria-label={req.message} placeholder={req.placeholder} value={value} onChange={event => setValue(event.target.value)} className="studio-input w-full" />}
          <div className="flex justify-end gap-2">
            {req.type !== "alert" && <Button type="button" variant="outline" onClick={cancel}>Cancel</Button>}
            <Button type="submit" variant={req.destructive ? "destructive" : "default"}>{req.confirmLabel ?? (req.type === "confirm" ? "Confirm" : "OK")}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
