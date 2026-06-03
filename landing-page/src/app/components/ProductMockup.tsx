import { Search, Plus, Menu, User, Clock, CheckSquare, Type, Image as ImageIcon } from "lucide-react";
import { motion } from "motion/react";

export function ProductMockup() {
  return (
    <div className="relative max-w-6xl mx-auto">
      {/* Main mockup container */}
      <div className="rounded-xl border border-border overflow-hidden shadow-2xl shadow-black/10 bg-card">
        {/* Top bar */}
        <div className="border-b border-border bg-background/50 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button className="size-8 hover:bg-secondary rounded flex items-center justify-center">
              <Menu className="size-4 text-muted-foreground" />
            </button>
            <div className="flex items-center gap-2 px-3 py-1.5 bg-secondary/50 rounded-lg">
              <Search className="size-4 text-muted-foreground" />
              <span className="text-sm text-muted-foreground">Search or type /</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {/* Collaboration avatars */}
            <div className="flex items-center -space-x-2">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.6 }}
                className="size-7 rounded-full bg-accent flex items-center justify-center ring-2 ring-card"
              >
                <span className="text-xs text-white font-medium">A</span>
              </motion.div>
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.7 }}
                className="size-7 rounded-full bg-primary flex items-center justify-center ring-2 ring-card"
              >
                <span className="text-xs text-white font-medium">B</span>
              </motion.div>
            </div>
            <div className="h-4 w-px bg-border" />
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-accent/10 rounded-md">
              <div className="size-2 rounded-full bg-accent animate-pulse" />
              <span className="text-xs text-accent font-medium">Synced</span>
            </div>
          </div>
        </div>

        <div className="flex">
          {/* Sidebar */}
          <div className="w-64 border-r border-border bg-secondary/20 p-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-secondary/50 cursor-pointer">
                <User className="size-4 text-muted-foreground" />
                <span className="text-sm">Personal Space</span>
              </div>
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-accent/10 border border-accent/20">
                <Type className="size-4 text-accent" />
                <span className="text-sm font-medium">Product Roadmap</span>
              </div>
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-secondary/50 cursor-pointer">
                <Clock className="size-4 text-muted-foreground" />
                <span className="text-sm text-muted-foreground">Meeting Notes</span>
              </div>
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-secondary/50 cursor-pointer">
                <CheckSquare className="size-4 text-muted-foreground" />
                <span className="text-sm text-muted-foreground">Sprint Tasks</span>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-border">
              <button className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:text-foreground w-full">
                <Plus className="size-4" />
                New page
              </button>
            </div>
          </div>

          {/* Editor canvas */}
          <div className="flex-1 p-8 bg-card">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
            >
              <div className="max-w-3xl">
                {/* Title */}
                <h1 className="text-3xl font-semibold mb-6 text-foreground">Product Roadmap Q2 2026</h1>

                {/* Blocks */}
                <div className="space-y-3">
                  <motion.div
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.4 }}
                    className="group hover:bg-secondary/30 -mx-2 px-2 py-1 rounded cursor-text"
                  >
                    <p className="text-foreground leading-relaxed">
                      Motion's hybrid architecture enables instant editing with zero server round-trips. Every keystroke is processed locally first.
                    </p>
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.5 }}
                    className="group hover:bg-secondary/30 -mx-2 px-2 py-1.5 rounded"
                  >
                    <h3 className="text-lg font-semibold mb-2 text-foreground">Core Features</h3>
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.6 }}
                    className="group hover:bg-secondary/30 -mx-2 px-2 py-1 rounded flex items-start gap-3"
                  >
                    <div className="size-5 rounded border-2 border-accent bg-accent/10 flex items-center justify-center mt-0.5">
                      <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ delay: 0.8 }}
                      >
                        <svg className="size-3 text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                        </svg>
                      </motion.div>
                    </div>
                    <span className="text-foreground">Real-time CRDT synchronization</span>
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.7 }}
                    className="group hover:bg-secondary/30 -mx-2 px-2 py-1 rounded flex items-start gap-3"
                  >
                    <div className="size-5 rounded border-2 border-border mt-0.5" />
                    <span className="text-muted-foreground">Offline-first persistence with SQLite</span>
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.8 }}
                    className="group hover:bg-secondary/30 -mx-2 px-2 py-1 rounded flex items-start gap-3"
                  >
                    <div className="size-5 rounded border-2 border-border mt-0.5" />
                    <span className="text-muted-foreground">Full-text search with FTS5</span>
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.9 }}
                    className="group hover:bg-secondary/30 -mx-2 px-2 py-2 rounded border border-border bg-secondary/30 mt-4"
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <ImageIcon className="size-4 text-muted-foreground" />
                      <span className="text-sm font-medium text-foreground">Architecture Diagram</span>
                    </div>
                    <div className="h-32 bg-muted/30 rounded flex items-center justify-center">
                      <span className="text-xs text-muted-foreground">Tauri + Hocuspocus + .NET Core</span>
                    </div>
                  </motion.div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </div>

      {/* Subtle glow effects */}
      <div className="absolute -top-6 -right-6 size-40 bg-accent/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-6 -left-6 size-40 bg-primary/10 rounded-full blur-3xl pointer-events-none" />
    </div>
  );
}
