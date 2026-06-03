import { Zap, Cloud, Blocks, Database, Wifi, Lock } from "lucide-react";
import { AnimatedSection } from "./components/AnimatedSection";
import { FeatureShowcase } from "./components/FeatureShowcase";
import { ProductMockup } from "./components/ProductMockup";
import { ArchitectureDiagram } from "./components/ArchitectureDiagram";
import { ThemeToggle } from "./components/ThemeToggle";
import { WaitlistForm } from "./components/WaitlistForm";

export default function App() {
  return (
    <div className="min-h-screen bg-background relative">
      {/* Subtle texture overlay */}
      <div className="fixed inset-0 pointer-events-none opacity-[0.015]" style={{
        backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 400 400' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")`,
      }} />

      <div className="relative z-10">
        {/* Navigation */}
        <nav className="border-b border-border bg-background/95 backdrop-blur-md fixed top-0 w-full z-50">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <a href="#" className="flex items-center gap-2.5 group">
            <div className="size-8 bg-primary rounded-lg flex items-center justify-center shadow-sm group-hover:shadow-md transition-shadow">
              <span className="text-primary-foreground font-semibold text-sm">M</span>
            </div>
            <span className="text-lg font-semibold tracking-tight">Motion</span>
          </a>
          <div className="hidden md:flex items-center gap-8">
            <a href="#features" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
              Features
            </a>
            <a href="#how-it-works" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
              How it works
            </a>
            <a href="#architecture" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
              Architecture
            </a>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <a
              href="#waitlist"
              className="px-5 py-2 bg-accent text-accent-foreground rounded-lg text-sm font-medium hover:opacity-90 transition-opacity shadow-sm"
            >
              Join waitlist
            </a>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="pt-32 pb-20 px-6 relative overflow-hidden">
        {/* Gradient overlay */}
        <div className="absolute inset-0 bg-gradient-to-b from-accent/5 via-transparent to-transparent pointer-events-none" />
        <div className="max-w-7xl mx-auto relative">
          <AnimatedSection>
            <div className="max-w-3xl mx-auto text-center mb-16">
              <h1 className="text-5xl md:text-6xl font-semibold tracking-tight mb-6 leading-tight">
                Your workspace, local-first.
              </h1>
              <p className="text-lg md:text-xl text-muted-foreground leading-relaxed mb-8 max-w-2xl mx-auto">
                Fast like a native app, collaborative like the cloud. Motion delivers zero-latency editing with seamless real-time sync.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                <a
                  href="#waitlist"
                  className="px-6 py-3 bg-primary text-primary-foreground rounded-lg font-medium hover:opacity-90 transition-all hover:shadow-lg shadow-primary/20"
                >
                  Join the waitlist
                </a>
                <a
                  href="#architecture"
                  className="px-6 py-3 border border-border rounded-lg font-medium hover:bg-secondary transition-all hover:shadow-md"
                >
                  See the stack
                </a>
                <a
                  href="https://github.com/vinipux28/motion"
                  target="_blank"
                  rel="noreferrer"
                  className="px-6 py-3 border border-border rounded-lg font-medium hover:bg-secondary transition-all hover:shadow-md"
                >
                  View on GitHub
                </a>
              </div>
              <WaitlistForm />
              <FeatureShowcase />
            </div>
          </AnimatedSection>

          {/* Product mockup */}
          <AnimatedSection delay={0.2}>
            <ProductMockup />
          </AnimatedSection>
        </div>
      </section>

      {/* Core Value Blocks */}
      <section id="features" className="py-20 px-6 bg-secondary/30">
        <div className="max-w-7xl mx-auto">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8">
            <AnimatedSection delay={0}>
              <div className="bg-card border border-border rounded-xl p-8 h-full hover:shadow-lg hover:border-accent/20 transition-all duration-300 group">
                <div className="size-12 bg-accent/10 rounded-lg flex items-center justify-center mb-6 group-hover:bg-accent/20 transition-colors">
                  <Zap className="size-6 text-accent" />
                </div>
                <h3 className="text-xl font-semibold mb-3">Zero-latency editing</h3>
                <p className="text-muted-foreground leading-relaxed">
                  Every keystroke responds instantly. Your local SQLite database is the source of truth, eliminating cloud round-trips.
                </p>
              </div>
            </AnimatedSection>

            <AnimatedSection delay={0.1}>
              <div className="bg-card border border-border rounded-xl p-8 h-full hover:shadow-lg hover:border-accent/20 transition-all duration-300 group">
                <div className="size-12 bg-accent/10 rounded-lg flex items-center justify-center mb-6 group-hover:bg-accent/20 transition-colors">
                  <Wifi className="size-6 text-accent" />
                </div>
                <h3 className="text-xl font-semibold mb-3">Offline-first sync</h3>
                <p className="text-muted-foreground leading-relaxed">
                  Work anywhere, even without internet. CRDTs ensure conflict-free merging when you reconnect.
                </p>
              </div>
            </AnimatedSection>

            <AnimatedSection delay={0.2}>
              <div className="bg-card border border-border rounded-xl p-8 h-full hover:shadow-lg hover:border-accent/20 transition-all duration-300 group">
                <div className="size-12 bg-accent/10 rounded-lg flex items-center justify-center mb-6 group-hover:bg-accent/20 transition-colors">
                  <Blocks className="size-6 text-accent" />
                </div>
                <h3 className="text-xl font-semibold mb-3">Block-based collaboration</h3>
                <p className="text-muted-foreground leading-relaxed">
                  Real-time presence and editing with fractional indexing. Multiple users can reorder and edit simultaneously.
                </p>
              </div>
            </AnimatedSection>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="py-24 px-6">
        <div className="max-w-5xl mx-auto">
          <AnimatedSection>
            <div className="text-center mb-8">
              <h2 className="text-4xl font-semibold tracking-tight mb-4">How it works</h2>
              <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
                A hybrid architecture that combines the best of local and cloud.
              </p>
            </div>
          </AnimatedSection>

          <ArchitectureDiagram />

          <div className="space-y-12 mt-16">
            <AnimatedSection>
              <div className="flex gap-8 items-start">
                <div className="size-12 bg-accent/10 rounded-lg flex items-center justify-center shrink-0">
                  <Database className="size-6 text-accent" />
                </div>
                <div>
                  <h3 className="text-xl font-semibold mb-2">Local database = instant response</h3>
                  <p className="text-muted-foreground leading-relaxed">
                    SQLite stores your documents locally as Yjs binary blobs. Every action happens immediately on your machine, with no network latency.
                  </p>
                </div>
              </div>
            </AnimatedSection>

            <AnimatedSection delay={0.1}>
              <div className="flex gap-8 items-start">
                <div className="size-12 bg-accent/10 rounded-lg flex items-center justify-center shrink-0">
                  <Cloud className="size-6 text-accent" />
                </div>
                <div>
                  <h3 className="text-xl font-semibold mb-2">CRDT sync = conflict-free collaboration</h3>
                  <p className="text-muted-foreground leading-relaxed">
                    Changes propagate through a lightweight WebSocket relay powered by Hocuspocus. CRDTs automatically merge edits from multiple users without conflicts.
                  </p>
                </div>
              </div>
            </AnimatedSection>

            <AnimatedSection delay={0.2}>
              <div className="flex gap-8 items-start">
                <div className="size-12 bg-accent/10 rounded-lg flex items-center justify-center shrink-0">
                  <Lock className="size-6 text-accent" />
                </div>
                <div>
                  <h3 className="text-xl font-semibold mb-2">Cloud relay = seamless teamwork</h3>
                  <p className="text-muted-foreground leading-relaxed">
                    The cloud acts as a sync relay and backup, not the primary data store. Your work is always yours, backed by PostgreSQL for team synchronization.
                  </p>
                </div>
              </div>
            </AnimatedSection>
          </div>
        </div>
      </section>

      {/* Architecture / Trust Section */}
      <section id="architecture" className="py-24 px-6 bg-secondary/30">
        <div className="max-w-6xl mx-auto">
          <AnimatedSection>
            <div className="text-center mb-16">
              <h2 className="text-4xl font-semibold tracking-tight mb-4">Built for resilience</h2>
              <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
                A modern stack designed for speed, reliability, and scale.
              </p>
            </div>
          </AnimatedSection>

          <div className="grid sm:grid-cols-2 gap-6 md:gap-8">
            <AnimatedSection>
              <div className="bg-card border border-border rounded-xl p-8 h-full">
                <h3 className="text-lg font-semibold mb-4">Local-first</h3>
                <p className="text-muted-foreground mb-4">
                  Tauri 2.0 shell with React frontend. SQLite for persistence with FTS5 for instant search across all documents.
                </p>
                <div className="flex flex-wrap gap-2">
                  <span className="px-3 py-1 bg-secondary rounded-full text-sm">Tauri</span>
                  <span className="px-3 py-1 bg-secondary rounded-full text-sm">SQLite</span>
                  <span className="px-3 py-1 bg-secondary rounded-full text-sm">Yjs</span>
                </div>
              </div>
            </AnimatedSection>

            <AnimatedSection delay={0.1}>
              <div className="bg-card border border-border rounded-xl p-8 h-full">
                <h3 className="text-lg font-semibold mb-4">CRDT-powered</h3>
                <p className="text-muted-foreground mb-4">
                  Real-time WebSocket relay routes CRDT updates between clients. Conflict-free by design, built on battle-tested protocols.
                </p>
                <div className="flex flex-wrap gap-2">
                  <span className="px-3 py-1 bg-secondary rounded-full text-sm">Hocuspocus</span>
                  <span className="px-3 py-1 bg-secondary rounded-full text-sm">Node.js</span>
                  <span className="px-3 py-1 bg-secondary rounded-full text-sm">PostgreSQL</span>
                </div>
              </div>
            </AnimatedSection>

            <AnimatedSection delay={0.2}>
              <div className="bg-card border border-border rounded-xl p-8 h-full">
                <h3 className="text-lg font-semibold mb-4">Resilient sync</h3>
                <p className="text-muted-foreground mb-4">
                  Fractional indexing for sub-millisecond sorting. Dual-storage strategy: binary blobs for sync, FTS for search.
                </p>
                <div className="flex flex-wrap gap-2">
                  <span className="px-3 py-1 bg-secondary rounded-full text-sm">Fractional indexing</span>
                  <span className="px-3 py-1 bg-secondary rounded-full text-sm">FTS5</span>
                </div>
              </div>
            </AnimatedSection>

            <AnimatedSection delay={0.3}>
              <div className="bg-card border border-border rounded-xl p-8 h-full">
                <h3 className="text-lg font-semibold mb-4">Secure by design</h3>
                <p className="text-muted-foreground mb-4">
                  Enterprise-grade .NET microservices for AI, export, and integrations. Keys managed via Azure Key Vault.
                </p>
                <div className="flex flex-wrap gap-2">
                  <span className="px-3 py-1 bg-secondary rounded-full text-sm">.NET Core</span>
                  <span className="px-3 py-1 bg-secondary rounded-full text-sm">Semantic Kernel</span>
                  <span className="px-3 py-1 bg-secondary rounded-full text-sm">RabbitMQ</span>
                </div>
              </div>
            </AnimatedSection>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-24 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <AnimatedSection>
            <h2 className="text-4xl font-semibold tracking-tight mb-6">
              Experience local-first performance
            </h2>
            <p className="text-xl text-muted-foreground mb-8 max-w-2xl mx-auto">
              Join developers building with Motion's hybrid architecture. Native speed meets cloud collaboration.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <a
                href="#waitlist"
                className="px-7 py-3.5 bg-primary text-primary-foreground rounded-lg font-medium hover:opacity-90 transition-all hover:shadow-lg w-full sm:w-auto"
              >
                Join the waitlist
              </a>
              <a
                href="https://github.com/vinipux28/motion"
                target="_blank"
                rel="noreferrer"
                className="px-7 py-3.5 bg-accent text-accent-foreground rounded-lg font-medium hover:opacity-90 transition-all hover:shadow-lg w-full sm:w-auto"
              >
                View documentation
              </a>
            </div>
          </AnimatedSection>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border py-16 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex flex-col md:flex-row items-center gap-3">
              <div className="flex items-center gap-2">
                <div className="size-7 bg-primary rounded-lg flex items-center justify-center">
                  <span className="text-primary-foreground font-semibold text-xs">M</span>
                </div>
                <span className="font-medium text-sm">Motion</span>
              </div>
              <div className="hidden md:block h-4 w-px bg-border" />
              <span className="text-sm text-muted-foreground">Local-first workspace - CRDT-powered collaboration</span>
            </div>
            <div className="flex items-center gap-8">
              <a href="#" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
                Docs
              </a>
              <a href="#" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
                GitHub
              </a>
              <a href="#" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
                Discord
              </a>
              <a href="#" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
                Twitter
              </a>
            </div>
          </div>
          <div className="mt-8 pt-8 border-t border-border text-center">
            <p className="text-xs text-muted-foreground">
              Built with Tauri, Hocuspocus, and .NET Core - Open source under MIT License
            </p>
          </div>
        </div>
      </footer>
      </div>
    </div>
  );
}
