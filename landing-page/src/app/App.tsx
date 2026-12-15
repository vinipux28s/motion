import { useState } from "react";
import {
  ArrowRight,
  Blocks,
  Cloud,
  Code2,
  Command as CommandIcon,
  Database,
  Gitlab,
  Lock,
  Network,
  RadioTower,
  ShieldCheck,
  Timer,
  WifiOff,
  Zap,
} from "lucide-react";

import { AnimatedSection } from "./components/AnimatedSection";
import { ArchitectureDiagram } from "./components/ArchitectureDiagram";
import { CommandSpeedPalette } from "./components/CommandSpeedPalette";
import { FeatureShowcase } from "./components/FeatureShowcase";
import { ProductMockup } from "./components/ProductMockup";
import { ThemeToggle } from "./components/ThemeToggle";
import { WaitlistForm } from "./components/WaitlistForm";

export type ConnectionMode = "online" | "offline";

const architectureCards = [
  {
    icon: Database,
    title: "Local database",
    copy: "SQLite keeps document state beside the app, so reads, writes, search, and recovery do not wait on the network.",
    tags: ["SQLite", "FTS5", "Yjs blobs"],
  },
  {
    icon: Cloud,
    title: "Cloud relay",
    copy: "Hocuspocus moves compact CRDT updates between collaborators while PostgreSQL stores durable team state.",
    tags: ["Hocuspocus", "WebSockets", "Postgres"],
  },
  {
    icon: Blocks,
    title: "Block engine",
    copy: "Fractional indexing keeps pages reorderable and multiplayer-safe even when several people edit the same workspace.",
    tags: ["Blocks", "Presence", "Ordering"],
  },
  {
    icon: Lock,
    title: "Service boundary",
    copy: "The .NET API handles waitlist, storage, export, and future integrations without becoming the source of truth for editing.",
    tags: [".NET", "API", "Resend"],
  },
];

export default function App() {
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>("online");
  const [commandOpen, setCommandOpen] = useState(false);
  const isOffline = connectionMode === "offline";
  const SyncIcon = isOffline ? WifiOff : RadioTower;
  const heroStats = isOffline
    ? [
        ["0 ms", "local write path"],
        ["3 cached", "offline queue"],
        ["Paused", "relay transport"],
      ]
    : [
        ["0 ms", "local write path"],
        ["Connected", "relay active"],
        ["Live", "CRDT stream"],
      ];

  return (
    <div className="min-h-screen overflow-hidden bg-background text-foreground">
      <CommandSpeedPalette
        mode={connectionMode}
        onModeChange={setConnectionMode}
        open={commandOpen}
        onOpenChange={setCommandOpen}
      />

      <div className="pointer-events-none fixed inset-0 motion-grid" />
      <div className="pointer-events-none fixed inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.06),rgba(255,255,255,0)_34rem),linear-gradient(110deg,rgba(16,185,129,0.12),rgba(20,184,166,0.04)_38%,rgba(255,255,255,0)_68%)] dark:bg-[linear-gradient(180deg,rgba(255,255,255,0.08),rgba(255,255,255,0)_34rem),linear-gradient(110deg,rgba(16,185,129,0.18),rgba(20,184,166,0.06)_38%,rgba(255,255,255,0)_68%)]" />

      <div className="relative z-10">
        <nav className="fixed top-0 z-50 w-full border-b border-border/80 bg-background/80 backdrop-blur-xl">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
            <a href="#" className="flex items-center gap-3" title="Motion home">
              <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-[8px] border border-border bg-foreground text-sm font-semibold text-background">
                M
              </span>
              <span className="text-sm font-semibold">Motion</span>
            </a>

            <div className="hidden items-center gap-7 md:flex">
              <a href="#features" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                Features
              </a>
              <a href="#architecture" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                Architecture
              </a>
              <a href="#waitlist" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                Waitlist
              </a>
            </div>

            <div className="flex items-center gap-2">
              <ThemeToggle />
              <a
                href="/?guest=1"
                className="inline-flex h-9 items-center justify-center rounded-[8px] bg-primary px-4 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
              >
                Try Motion
              </a>
            </div>
          </div>
        </nav>

        <main>
          <section className="relative px-4 pb-16 pt-28 sm:px-6 sm:pb-20 sm:pt-32">
            <div className="mx-auto max-w-7xl">
              <AnimatedSection>
                <div className="mx-auto max-w-4xl text-center">
                  <div className="mx-auto inline-flex items-center gap-2 rounded-[8px] border border-border bg-card/70 px-3 py-1.5 text-sm text-muted-foreground backdrop-blur">
                    <Zap className="size-4 text-accent" />
                    <span>Local-first collaborative workspace</span>
                  </div>

                  <h1 className="mt-7 text-7xl font-semibold leading-none md:text-8xl lg:text-9xl">
                    Motion
                  </h1>

                  <p className="mx-auto mt-7 max-w-2xl text-lg leading-8 text-muted-foreground md:text-xl">
                    Native-speed writing, planning, and team editing. Motion keeps work local first, then syncs it through a compact CRDT relay when collaboration needs the cloud.
                  </p>

                  <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                    <a
                      href="/?guest=1"
                      className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[8px] bg-primary px-5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 sm:w-auto"
                    >
                      Open guest workspace
                      <ArrowRight className="size-4" />
                    </a>
            
                    <a
                      href="https://gitlab.com/vinipux28/motion"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[8px] border border-border bg-card/70 px-5 text-sm font-medium text-foreground backdrop-blur transition-colors hover:bg-secondary/70 sm:w-auto"
                    >
                      <Gitlab className="size-4" />
                      GitLab
                    </a>
                  </div>

                  <dl className="mx-auto mt-9 grid max-w-3xl grid-cols-1 gap-3 text-left sm:grid-cols-3">
                    {heroStats.map(([value, label]) => (
                      <div key={label} className="rounded-[8px] border border-border bg-card/60 p-4 backdrop-blur">
                        <dt className="text-2xl font-semibold">{value}</dt>
                        <dd className="mt-1 text-sm text-muted-foreground">{label}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </AnimatedSection>

              <AnimatedSection delay={0.12} className="mt-12">
                <ProductMockup mode={connectionMode} onOpenCommandPalette={() => setCommandOpen(true)} />
              </AnimatedSection>
            </div>
          </section>

          <section id="features" className="px-4 py-20 sm:px-6">
            <div className="mx-auto max-w-7xl">
              <AnimatedSection>
                <div className="mb-10 max-w-3xl">
                  <p className="text-sm font-medium text-accent">Product layer</p>
                  <h2 className="mt-3 text-4xl font-semibold leading-tight md:text-5xl">
                    Feels instant before the network gets involved.
                  </h2>
                  <p className="mt-5 text-lg leading-8 text-muted-foreground">
                    Every interaction starts locally, then syncs through the relay when collaboration needs it.
                  </p>
                </div>
              </AnimatedSection>

              <FeatureShowcase mode={connectionMode} onModeChange={setConnectionMode} />
            </div>
          </section>

          <section id="architecture" className="px-4 py-20 sm:px-6">
            <div className="mx-auto max-w-7xl">
              <AnimatedSection>
                <div className="mb-10 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
                  <div className="max-w-3xl">
                    <p className="text-sm font-medium text-accent">Architecture</p>
                    <h2 className="mt-3 text-4xl font-semibold leading-tight md:text-5xl">
                      Local client first. Cloud relay second.
                    </h2>
                  </div>
                  <p className="max-w-md text-base leading-7 text-muted-foreground">
                    Hover the nodes to shift the animated flow between instant local loops and team sync.
                  </p>
                </div>
              </AnimatedSection>

              <ArchitectureDiagram />

              <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                {architectureCards.map((card, index) => {
                  const Icon = card.icon;
                  return (
                    <AnimatedSection delay={index * 0.06} key={card.title}>
                      <div className="h-full rounded-[8px] border border-border bg-card/70 p-5 backdrop-blur">
                        <div className="flex size-10 items-center justify-center rounded-[8px] border border-border bg-secondary/60">
                          <Icon className="size-5 text-accent" />
                        </div>
                        <h3 className="mt-5 text-lg font-semibold">{card.title}</h3>
                        <p className="mt-3 text-sm leading-6 text-muted-foreground">{card.copy}</p>
                        <div className="mt-5 flex flex-wrap gap-2">
                          {card.tags.map((tag) => (
                            <span key={tag} className="rounded-[6px] border border-border bg-background/60 px-2 py-1 text-xs text-muted-foreground">
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    </AnimatedSection>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="px-4 py-20 sm:px-6">
            <div className="mx-auto max-w-7xl">
              <WaitlistForm />
            </div>
          </section>
        </main>

        <footer className="border-t border-border px-4 py-10 sm:px-6">
          <div className="mx-auto flex max-w-7xl flex-col gap-6 text-sm text-muted-foreground md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-3">
              <span className="flex size-7 items-center justify-center rounded-[8px] border border-border bg-foreground text-xs font-semibold text-background">
                M
              </span>
              <span>Motion, local-first workspace.</span>
            </div>
            <div className="flex flex-wrap items-center gap-5">
              <span className="inline-flex items-center gap-2">
                <ShieldCheck className="size-4 text-accent" />
                MIT licensed
              </span>
              <span className="inline-flex items-center gap-2">
                <Network className="size-4 text-accent" />
                CRDT powered
              </span>
              <span className="inline-flex items-center gap-2">
                <Code2 className="size-4 text-accent" />
                Tauri and .NET
              </span>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
