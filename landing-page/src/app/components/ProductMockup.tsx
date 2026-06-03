import { useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronRight,
  Command as CommandIcon,
  FileText,
  Menu,
  MessageSquare,
  Plus,
  RadioTower,
  Search,
  Timer,
  WifiOff,
} from "lucide-react";
import { motion } from "motion/react";

import type { ConnectionMode } from "../App";

type ProductMockupProps = {
  mode: ConnectionMode;
  onOpenCommandPalette: () => void;
};

const liveSentence = "Local edits commit instantly, then Motion syncs the CRDT update when the relay is reachable.";

export function ProductMockup({ mode, onOpenCommandPalette }: ProductMockupProps) {
  const [typedLength, setTypedLength] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTypedLength((current) => (current >= liveSentence.length ? 0 : current + 1));
    }, 34);

    return () => window.clearInterval(timer);
  }, []);

  const typedText = useMemo(() => liveSentence.slice(0, typedLength), [typedLength]);
  const isOffline = mode === "offline";

  return (
    <div className="relative mx-auto max-w-6xl">
      <div className="beam-border rounded-[8px] border border-border bg-card/80 shadow-2xl shadow-black/20 backdrop-blur-xl">
        <div className="flex items-center justify-between gap-3 border-b border-border px-3 py-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <div className="hidden items-center gap-1.5 pr-2 sm:flex" aria-hidden="true">
              <span className="size-3 rounded-full bg-[#ff5f57]" />
              <span className="size-3 rounded-full bg-[#febc2e]" />
              <span className="size-3 rounded-full bg-[#28c840]" />
            </div>
            <button
              type="button"
              aria-label="Open navigation"
              className="flex size-9 shrink-0 items-center justify-center rounded-[8px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <Menu className="size-4" />
            </button>
            <div className="hidden h-9 min-w-0 items-center gap-2 rounded-[8px] border border-border bg-background/70 px-3 text-sm text-muted-foreground sm:flex sm:w-64">
              <Search className="size-4 shrink-0" />
              <span className="truncate">Search pages, blocks, comments</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center -space-x-2">
              {["A", "B", "M"].map((initial, index) => (
                <motion.div
                  key={initial}
                  initial={{ scale: 0, y: 6 }}
                  animate={{ scale: 1, y: 0 }}
                  transition={{ delay: 0.3 + index * 0.08 }}
                  className="flex size-7 items-center justify-center rounded-full border-2 border-card bg-secondary text-xs font-semibold"
                >
                  {initial}
                </motion.div>
              ))}
            </div>
            <div
              className={`hidden h-9 items-center gap-2 rounded-[8px] border px-3 text-xs font-medium sm:flex ${
                isOffline
                  ? "border-amber-400/30 bg-amber-400/10 text-amber-200 dark:text-amber-200"
                  : "border-accent/30 bg-accent/10 text-accent"
              }`}
            >
              {isOffline ? <WifiOff className="size-4" /> : <RadioTower className="size-4" />}
              <span>{isOffline ? "Offline Queue Active (3)" : "Connected"}</span>
            </div>
          </div>
        </div>

        <div className="grid min-h-[560px] grid-cols-1 md:grid-cols-[15rem_1fr]">
          <aside className="hidden border-r border-border bg-background/40 p-3 md:block">
            <div className="mb-3 flex items-center justify-between px-2 py-1">
              <span className="text-xs font-medium uppercase text-muted-foreground">Workspace</span>
              <button
                type="button"
                aria-label="Create page"
                className="flex size-7 items-center justify-center rounded-[8px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                <Plus className="size-4" />
              </button>
            </div>

            <div className="space-y-1">
              {[
                ["Launch plan", true],
                ["Engineering notes", false],
                ["Customer calls", false],
                ["Sprint archive", false],
              ].map(([label, active]) => (
                <div
                  key={label as string}
                  className={`flex items-center gap-2 rounded-[8px] px-3 py-2 text-sm ${
                    active
                      ? "border border-accent/30 bg-accent/10 text-foreground"
                      : "text-muted-foreground hover:bg-secondary/60"
                  }`}
                >
                  <FileText className="size-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </div>
              ))}
            </div>

          </aside>

          <div className="min-w-0 bg-card p-4 sm:p-6 md:p-8">
            <div className="mx-auto max-w-3xl">
              <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <span>Launch plan</span>
                    <ChevronRight className="size-4" />
                    <span>Q2 workspace</span>
                  </div>
                  <h2 className="mt-3 text-3xl font-semibold leading-tight sm:text-4xl">
                    Ship a local-first workspace
                  </h2>
                </div>
                <div className="rounded-[8px] border border-border bg-background/70 px-3 py-2 text-sm">
                  <span className="text-muted-foreground">Mode: </span>
                  <span className="font-medium">{isOffline ? "offline" : "online"}</span>
                </div>
              </div>

              <div className="space-y-3">
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 }}
                  className="rounded-[8px] border border-border bg-background/60 p-4"
                >
                  <div className="mb-3 flex items-center gap-2 text-sm font-medium">
                    <span className="flex size-5 items-center justify-center rounded-[6px] bg-accent text-accent-foreground">
                      <Check className="size-3" />
                    </span>
                    Instant local commit
                  </div>
                  <p className="min-h-14 text-base leading-7 text-foreground">
                    {typedText}
                    <span className="typing-caret" aria-hidden="true" />
                  </p>
                </motion.div>

                <div className="grid gap-3 lg:grid-cols-[1.1fr_0.9fr]">
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.35 }}
                    className="rounded-[8px] border border-border bg-background/60 p-4"
                  >
                    <div className="mb-4 flex items-center justify-between gap-3">
                      <h3 className="text-base font-semibold">Conflict-free line edit</h3>
                      <span className="text-xs text-muted-foreground">Yjs merge</span>
                    </div>
                    <div className="relative overflow-hidden rounded-[8px] border border-border bg-card p-4">
                      <div className="space-y-2 font-mono text-sm">
                        <div className="text-muted-foreground">01 const workspace = localFirst();</div>
                        <div className="text-foreground">02 workspace.sync("relay");</div>
                        <div className="text-muted-foreground">03 await team.merge();</div>
                      </div>
                      <motion.div
                        className="absolute left-28 top-9 rounded-[6px] bg-cyan-400 px-2 py-1 text-xs font-medium text-black"
                        animate={{ x: [0, 52, 16, 76], y: [0, 0, 28, 28] }}
                        transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
                      >
                        Ava
                      </motion.div>
                      <motion.div
                        className="absolute left-52 top-16 rounded-[6px] bg-amber-300 px-2 py-1 text-xs font-medium text-black"
                        animate={{ x: [0, -46, -12, -74], y: [0, 0, -28, -28] }}
                        transition={{ duration: 4.2, repeat: Infinity, ease: "easeInOut" }}
                      >
                        Ben
                      </motion.div>
                    </div>
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.45 }}
                    className="rounded-[8px] border border-border bg-background/60 p-4"
                  >
                    <div className="mb-4 flex items-center gap-2">
                      <MessageSquare className="size-4 text-accent" />
                      <h3 className="text-base font-semibold">Presence</h3>
                    </div>
                    <div className="space-y-3 text-sm">
                      <div className="rounded-[8px] border border-border bg-card p-3">
                        <p className="font-medium">Mira is editing</p>
                        <p className="mt-1 text-muted-foreground">Launch checklist</p>
                      </div>
                      <div className="rounded-[8px] border border-border bg-card p-3">
                        <p className="font-medium">Ava resolved a comment</p>
                        <p className="mt-1 text-muted-foreground">Sync status copy</p>
                      </div>
                    </div>
                  </motion.div>
                </div>

                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.55 }}
                  className="flex flex-col gap-3 rounded-[8px] border border-border bg-background/60 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <h3 className="text-base font-semibold">
                      {isOffline ? "Relay paused, editor still active" : "Relay active, local writes still first"}
                    </h3>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {isOffline
                        ? "Changes are queued locally and merge once the relay returns."
                        : "The cloud moves updates between clients after the local commit."}
                    </p>
                  </div>
                  <div className={`flex items-center gap-2 text-sm font-medium ${isOffline ? "text-amber-200" : "text-accent"}`}>
                    <span className={`size-2 rounded-full ${isOffline ? "bg-amber-300" : "bg-accent animate-pulse"}`} />
                    <span>{isOffline ? "Queueing updates" : "Broadcasting updates"}</span>
                  </div>
                </motion.div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
