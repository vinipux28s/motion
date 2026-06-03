import { CheckCircle2 } from "lucide-react";
import { motion } from "motion/react";

export function FeatureShowcase() {
  const features = [
    "Instant response time",
    "Offline-capable",
    "Real-time sync",
    "Conflict-free merging"
  ];

  return (
    <div className="flex flex-wrap items-center justify-center gap-4 mt-12">
      {features.map((feature, index) => (
        <motion.div
          key={feature}
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.8 + index * 0.1, duration: 0.4 }}
          className="flex items-center gap-2 px-4 py-2 bg-card border border-border rounded-full"
        >
          <CheckCircle2 className="size-4 text-accent" />
          <span className="text-sm text-foreground">{feature}</span>
        </motion.div>
      ))}
    </div>
  );
}
