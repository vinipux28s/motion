import * as React from "react";
import { cn } from "@/lib/utils";

interface KbdProps extends React.HTMLAttributes<HTMLElement> {
  children: React.ReactNode;
}

export function Kbd({ className, children, ...props }: KbdProps) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-1 font-mono text-[10px] font-medium text-[var(--color-text-tertiary)]",
        className
      )}
      {...props}
    >
      {children}
    </kbd>
  );
}
