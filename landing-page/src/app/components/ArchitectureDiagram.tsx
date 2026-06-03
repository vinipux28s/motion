import { motion } from "motion/react";
import { Database, Cloud, Zap } from "lucide-react";

export function ArchitectureDiagram() {
  return (
    <div className="relative py-12">
      <div className="flex items-center justify-center gap-8 max-w-4xl mx-auto">
        {/* Local Client */}
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.1 }}
          className="flex-1"
        >
          <div className="bg-card border-2 border-accent/30 rounded-xl p-6 relative">
            <div className="absolute -top-3 -left-3 size-12 bg-accent/20 rounded-full blur-lg" />
            <div className="size-12 bg-accent/10 rounded-lg flex items-center justify-center mb-4 relative">
              <Zap className="size-6 text-accent" />
            </div>
            <h4 className="font-semibold mb-2">Local Client</h4>
            <p className="text-sm text-muted-foreground mb-3">Tauri + SQLite</p>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <div className="size-1.5 rounded-full bg-accent" />
                <span className="text-xs text-muted-foreground">Instant writes</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="size-1.5 rounded-full bg-accent" />
                <span className="text-xs text-muted-foreground">Offline-capable</span>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Sync arrow */}
        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ delay: 0.3 }}
          className="flex flex-col items-center gap-2"
        >
          <div className="flex items-center gap-2">
            <motion.div
              animate={{ x: [0, 8, 0] }}
              transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
              className="flex items-center gap-1"
            >
              <div className="h-px w-8 bg-gradient-to-r from-accent/50 to-accent" />
              <svg className="size-3 text-accent" fill="currentColor" viewBox="0 0 20 20">
                <path d="M10.293 3.293a1 1 0 011.414 0l6 6a1 1 0 010 1.414l-6 6a1 1 0 01-1.414-1.414L14.586 11H3a1 1 0 110-2h11.586l-4.293-4.293a1 1 0 010-1.414z" />
              </svg>
            </motion.div>
          </div>
          <span className="text-xs text-muted-foreground font-medium">CRDT sync</span>
          <div className="flex items-center gap-2">
            <motion.div
              animate={{ x: [0, -8, 0] }}
              transition={{ duration: 2, repeat: Infinity, ease: "easeInOut", delay: 1 }}
              className="flex items-center gap-1"
            >
              <svg className="size-3 text-accent rotate-180" fill="currentColor" viewBox="0 0 20 20">
                <path d="M10.293 3.293a1 1 0 011.414 0l6 6a1 1 0 010 1.414l-6 6a1 1 0 01-1.414-1.414L14.586 11H3a1 1 0 110-2h11.586l-4.293-4.293a1 1 0 010-1.414z" />
              </svg>
              <div className="h-px w-8 bg-gradient-to-l from-accent/50 to-accent" />
            </motion.div>
          </div>
        </motion.div>

        {/* Cloud Relay */}
        <motion.div
          initial={{ opacity: 0, x: 20 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.2 }}
          className="flex-1"
        >
          <div className="bg-card border-2 border-primary/30 rounded-xl p-6 relative">
            <div className="absolute -top-3 -right-3 size-12 bg-primary/10 rounded-full blur-lg" />
            <div className="size-12 bg-primary/10 rounded-lg flex items-center justify-center mb-4 relative">
              <Cloud className="size-6 text-primary" />
            </div>
            <h4 className="font-semibold mb-2">Cloud Relay</h4>
            <p className="text-sm text-muted-foreground mb-3">Hocuspocus + PostgreSQL</p>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <div className="size-1.5 rounded-full bg-primary" />
                <span className="text-xs text-muted-foreground">Real-time merge</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="size-1.5 rounded-full bg-primary" />
                <span className="text-xs text-muted-foreground">Backup store</span>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Bottom services */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ delay: 0.4 }}
        className="mt-8 max-w-md mx-auto"
      >
        <div className="bg-card border border-border rounded-xl p-5 text-center">
          <div className="flex items-center justify-center gap-2 mb-2">
            <Database className="size-5 text-muted-foreground" />
            <h4 className="text-sm font-semibold">Enterprise Services</h4>
          </div>
          <p className="text-xs text-muted-foreground mb-3">.NET Core microservices</p>
          <div className="flex items-center justify-center gap-3 text-xs text-muted-foreground">
            <span>AI · Export · Integrations</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
