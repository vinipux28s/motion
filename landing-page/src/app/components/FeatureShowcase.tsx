import { ReactNode } from "react";
import {
  Blocks,
  Check,
  Database,
  Gauge,
  RadioTower,
  ShieldCheck,
  Wifi,
  WifiOff,
} from "lucide-react";
import { motion } from "motion/react";

import type { ConnectionMode } from "../App";
import { Switch } from "./ui/switch";

function GlowCard({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`glow-card rounded-[8px] border border-border bg-card/70 p-5 backdrop-blur ${className}`}
      onMouseMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        event.currentTarget.style.setProperty("--mouse-x", `${event.clientX - rect.left}px`);
        event.currentTarget.style.setProperty("--mouse-y", `${event.clientY - rect.top}px`);
      }}
    >
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}

type FeatureShowcaseProps = {
  mode: ConnectionMode;
  onModeChange: (mode: ConnectionMode) => void;
};

export function FeatureShowcase({ mode, onModeChange }: FeatureShowcaseProps) {
  const offlineEnabled = mode === "offline";

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <GlowCard className="lg:col-span-7">
        <div className="flex h-full flex-col">
          <div className="flex items-start justify-between gap-4">
            <div className="flex size-10 items-center justify-center rounded-[8px] border border-border bg-background/70">
              <Gauge className="size-5 text-accent" />
            </div>
            <div className="rounded-[8px] border border-accent/30 bg-accent/10 px-3 py-1 text-sm font-medium text-accent">
              0 ms local path
            </div>
          </div>
          <div className="mt-8 max-w-xl">
            <h3 className="text-2xl font-semibold">Instant response time</h3>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Keystrokes land in SQLite first. Network sync is a follow-up event, not a dependency for editing.
            </p>
          </div>
          <div className="mt-8 grid gap-3 sm:grid-cols-3">
            {["type", "persist", "sync"].map((step, index) => (
              <div key={step} className="rounded-[8px] border border-border bg-background/60 p-3">
                <div className="mb-3 flex items-center justify-between">
                  <span className="font-mono text-xs text-muted-foreground">0{index + 1}</span>
                  <motion.span
                    className="size-2 rounded-full bg-accent"
                    animate={{ opacity: [0.35, 1, 0.35] }}
                    transition={{ duration: 1.8, repeat: Infinity, delay: index * 0.2 }}
                  />
                </div>
                <p className="text-sm font-medium capitalize">{step}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {index === 0 ? "Input captured" : index === 1 ? "Stored locally" : "Merged later"}
                </p>
              </div>
            ))}
          </div>
        </div>
      </GlowCard>

      <GlowCard className="lg:col-span-5">
        <div className="flex h-full flex-col justify-between gap-8">
          <div className="flex items-start justify-between gap-4">
            <div className="flex size-10 items-center justify-center rounded-[8px] border border-border bg-background/70">
              {offlineEnabled ? <WifiOff className="size-5 text-amber-300" /> : <Wifi className="size-5 text-accent" />}
            </div>
            <Switch
              checked={offlineEnabled}
              onCheckedChange={(checked) => onModeChange(checked ? "offline" : "online")}
              aria-label="Toggle offline simulation"
            />
          </div>
          <div>
            <h3 className="text-2xl font-semibold">Offline-capable</h3>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Drop the connection in the demo and the write queue keeps accepting edits.
            </p>
          </div>
          <div className="rounded-[8px] border border-border bg-background/60 p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-medium">
              <span className={`size-2 rounded-full ${offlineEnabled ? "bg-amber-300" : "bg-accent"}`} />
              {offlineEnabled ? "Offline queue active" : "Relay connected"}
            </div>
            <div className="space-y-2 text-sm text-muted-foreground">
              <div className="flex items-center justify-between">
                <span>Local edits</span>
                <span className="text-foreground">accepted</span>
              </div>
              <div className="flex items-center justify-between">
                <span>CRDT updates</span>
                <span className="text-foreground">{offlineEnabled ? "queued" : "sent"}</span>
              </div>
            </div>
          </div>
        </div>
      </GlowCard>

      <GlowCard className="lg:col-span-5">
        <div className="flex size-10 items-center justify-center rounded-[8px] border border-border bg-background/70">
          <Blocks className="size-5 text-cyan-300" />
        </div>
        <h3 className="mt-8 text-2xl font-semibold">Conflict-free merging</h3>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          Two cursors can touch the same block without creating a manual merge step.
        </p>
        <div className="relative mt-8 overflow-hidden rounded-[8px] border border-border bg-background/60 p-4">
          <div className="font-mono text-sm">
            <span className="text-muted-foreground">block.</span>
            <span className="text-foreground">insert</span>
            <span className="text-muted-foreground">("local-first")</span>
          </div>
          <motion.div
            className="absolute left-8 top-11 rounded-[6px] bg-cyan-400 px-2 py-1 text-xs font-medium text-black"
            animate={{ x: [0, 70, 24, 112] }}
            transition={{ duration: 3.5, repeat: Infinity, ease: "easeInOut" }}
          >
            Ava
          </motion.div>
          <motion.div
            className="absolute right-10 top-20 rounded-[6px] bg-amber-300 px-2 py-1 text-xs font-medium text-black"
            animate={{ x: [0, -60, -18, -96] }}
            transition={{ duration: 3.8, repeat: Infinity, ease: "easeInOut" }}
          >
            Ben
          </motion.div>
          <div className="mt-20 flex items-center gap-2 text-sm text-muted-foreground">
            <Check className="size-4 text-accent" />
            <span>Both edits merged</span>
          </div>
        </div>
      </GlowCard>

      <GlowCard className="lg:col-span-4">
        <div className="flex size-10 items-center justify-center rounded-[8px] border border-border bg-background/70">
          <RadioTower className="size-5 text-accent" />
        </div>
        <h3 className="mt-8 text-2xl font-semibold">Real-time sync</h3>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          A thin Hocuspocus relay carries only the update stream needed for shared work.
        </p>
        <div className="mt-8 space-y-2">
          {["client A", "relay", "client B"].map((item, index) => (
            <div key={item} className="flex items-center gap-3 text-sm">
              <motion.span
                className="size-2 rounded-full bg-accent"
                animate={{ opacity: [0.3, 1, 0.3] }}
                transition={{ duration: 1.5, repeat: Infinity, delay: index * 0.18 }}
              />
              <span className="text-muted-foreground">{item}</span>
            </div>
          ))}
        </div>
      </GlowCard>

      <GlowCard className="lg:col-span-3">
        <div className="flex size-10 items-center justify-center rounded-[8px] border border-border bg-background/70">
          <Database className="size-5 text-amber-300" />
        </div>
        <h3 className="mt-8 text-2xl font-semibold">Fast search</h3>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          FTS5 indexes live next to your content for local workspace retrieval.
        </p>
      </GlowCard>

      <GlowCard className="lg:col-span-4">
        <div className="flex size-10 items-center justify-center rounded-[8px] border border-border bg-background/70">
          <ShieldCheck className="size-5 text-accent" />
        </div>
        <h3 className="mt-8 text-2xl font-semibold">Owned data</h3>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          The cloud supports teamwork and backup, while the local app remains the editing source of truth.
        </p>
      </GlowCard>
    </div>
  );
}
