import { useState } from "react";
import { Cloud, Database, HardDrive, RadioTower, Server } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

type FlowTarget = "local" | "relay" | "cloud" | "services";

const nodes: Array<{
  id: FlowTarget;
  title: string;
  subtitle: string;
  icon: typeof HardDrive;
  accent: string;
}> = [
  {
    id: "local",
    title: "Local client",
    subtitle: "Tauri shell, React UI",
    icon: HardDrive,
    accent: "text-accent",
  },
  {
    id: "relay",
    title: "Sync relay",
    subtitle: "Hocuspocus WebSocket",
    icon: RadioTower,
    accent: "text-cyan-300",
  },
  {
    id: "cloud",
    title: "Cloud store",
    subtitle: "PostgreSQL backup",
    icon: Cloud,
    accent: "text-amber-300",
  },
  {
    id: "services",
    title: "API services",
    subtitle: ".NET waitlist and exports",
    icon: Server,
    accent: "text-accent",
  },
];

export function ArchitectureDiagram() {
  const reducedMotion = useReducedMotion();
  const [activeTarget, setActiveTarget] = useState<FlowTarget>("relay");

  return (
    <div
      className="relative overflow-hidden rounded-[8px] border border-border bg-card/70 p-4 backdrop-blur sm:p-6 lg:p-8"
      onMouseLeave={() => setActiveTarget("relay")}
    >
      {!reducedMotion && <svg
        className="pointer-events-none absolute inset-0 hidden h-full w-full lg:block"
        viewBox="0 0 1100 420"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="motion-flow-line" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0%" stopColor="rgb(16 185 129)" stopOpacity="0.15" />
            <stop offset="50%" stopColor="rgb(34 211 238)" stopOpacity="0.55" />
            <stop offset="100%" stopColor="rgb(251 191 36)" stopOpacity="0.15" />
          </linearGradient>
        </defs>
        <motion.path
          d="M170 210 C330 120 460 120 550 210 C640 300 770 300 930 210"
          fill="none"
          stroke="url(#motion-flow-line)"
          strokeWidth="2"
          strokeDasharray="10 14"
          animate={{ strokeDashoffset: [0, -96] }}
          transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
        />
        <motion.path
          d="M550 210 C610 125 675 92 760 106"
          fill="none"
          stroke="url(#motion-flow-line)"
          strokeWidth="2"
          strokeDasharray="8 12"
          animate={{ strokeDashoffset: [0, -80] }}
          transition={{ duration: 3.5, repeat: Infinity, ease: "linear" }}
        />
        <motion.path
          d="M550 210 C610 315 675 350 760 336"
          fill="none"
          stroke="url(#motion-flow-line)"
          strokeWidth="2"
          strokeDasharray="8 12"
          animate={{ strokeDashoffset: [0, -80] }}
          transition={{ duration: 3.5, repeat: Infinity, ease: "linear" }}
        />

        <motion.circle
          initial={{ x: 170, y: 210 }}
          r="5"
          fill="rgb(16 185 129)"
          animate={
            activeTarget === "local"
              ? { x: [138, 190, 190, 138, 138], y: [210, 178, 242, 242, 210], opacity: [0.35, 1, 1, 0.8, 0.35] }
              : { x: [170, 365, 550, 735, 930], y: [210, 145, 210, 285, 210], opacity: [0.2, 1, 1, 1, 0.2] }
          }
          transition={{ duration: activeTarget === "local" ? 1.8 : 3.2, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.circle
          initial={{ x: 930, y: 210 }}
          r="5"
          fill="rgb(34 211 238)"
          animate={
            activeTarget === "cloud"
              ? { x: [550, 625, 760], y: [210, 124, 106], opacity: [0.2, 1, 0.2] }
              : { x: [930, 735, 550, 365, 170], y: [210, 285, 210, 145, 210], opacity: [0.2, 1, 1, 1, 0.2] }
          }
          transition={{ duration: activeTarget === "cloud" ? 2 : 3.5, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.circle
          initial={{ x: 170, y: 210 }}
          r="5"
          fill="rgb(251 191 36)"
          animate={
            activeTarget === "services"
              ? { x: [550, 625, 760], y: [210, 316, 336], opacity: [0.2, 1, 0.2] }
              : { x: [170, 365, 550, 735, 930], y: [210, 145, 210, 285, 210], opacity: [0.1, 0.7, 1, 0.7, 0.1] }
          }
          transition={{ duration: activeTarget === "services" ? 2 : 3.8, repeat: Infinity, ease: "easeInOut", delay: 0.35 }}
        />
      </svg>}

      <div className="relative z-10 grid gap-4 lg:grid-cols-4">
        {nodes.map((node, index) => {
          const Icon = node.icon;
          const isActive = activeTarget === node.id;

          return (
            <button
              key={node.id}
              type="button"
              className={`min-h-44 rounded-[8px] border p-5 text-left transition-colors ${
                isActive
                  ? "border-accent/50 bg-background/90"
                  : "border-border bg-background/65 hover:border-accent/30"
              } ${index === 1 ? "lg:mt-24" : index === 2 ? "lg:mt-10" : index === 3 ? "lg:mt-24" : ""}`}
              onMouseEnter={() => setActiveTarget(node.id)}
              aria-pressed={isActive}
              onClick={() => setActiveTarget(node.id)}
              onFocus={() => setActiveTarget(node.id)}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex size-11 items-center justify-center rounded-[8px] border border-border bg-card">
                  <Icon className={`size-5 ${node.accent}`} />
                </div>
                <span className="font-mono text-xs text-muted-foreground">0{index + 1}</span>
              </div>
              <h3 className="mt-6 text-xl font-semibold">{node.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{node.subtitle}</p>
              <div className="mt-6 flex items-center gap-2 text-sm">
                <span className={`size-2 rounded-full ${isActive ? "bg-accent" : "bg-muted-foreground/40"}`} />
                <span className={isActive ? "text-foreground" : "text-muted-foreground"}>
                  {isActive ? "Inspecting flow" : "Available"}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <div className="relative z-10 mt-4 grid gap-4 md:grid-cols-3">
        {[
          ["Local loop", "Immediate reads and writes inside the desktop app."],
          ["Relay path", "Compact CRDT updates move between collaborators."],
          ["Service path", "Waitlist, export, and future integrations stay behind API boundaries."],
        ].map(([title, copy]) => (
          <div key={title} className="rounded-[8px] border border-border bg-background/60 p-4">
            <div className="mb-3 flex items-center gap-2">
              <Database className="size-4 text-accent" />
              <h4 className="text-sm font-semibold">{title}</h4>
            </div>
            <p className="text-sm leading-6 text-muted-foreground">{copy}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
