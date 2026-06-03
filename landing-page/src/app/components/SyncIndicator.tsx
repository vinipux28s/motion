import { motion } from "motion/react";

export function SyncIndicator() {
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 bg-accent/10 rounded-lg border border-accent/20">
      <motion.div
        animate={{
          scale: [1, 1.2, 1],
          opacity: [1, 0.8, 1],
        }}
        transition={{
          duration: 2,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="size-2 rounded-full bg-accent"
      />
      <span className="text-xs font-medium text-accent">Live sync active</span>
    </div>
  );
}
