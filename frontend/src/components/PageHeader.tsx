/**
 * PageHeader — Cover image + emoji picker for pages (Notion-style).
 * Shows above the page title in the BlockEditor.
 */
import { useState, useCallback, useRef, useEffect } from "react";
import * as Popover from "@radix-ui/react-popover";
import { motion, AnimatePresence } from "framer-motion";
import { ImagePlus, Smile, X, Trash2, GripHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { EmojiPicker } from "@/components/EmojiPicker";
import { motionPrompt } from "@/components/ui/modal";
import { isS3Configured, pickAndUpload } from "@/lib/s3-upload";

interface PageHeaderProps {
  disabled?: boolean;
  emoji?: string;
  cover?: string;
  coverYPosition?: number;
  onEmojiChange: (emoji: string | undefined) => void;
  onCoverChange: (cover: string | undefined) => void;
  onCoverYPositionChange?: (y: number) => void;
}

const COVER_GRADIENTS = [
  "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
  "linear-gradient(135deg, #f093fb 0%, #f5576c 100%)",
  "linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)",
  "linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)",
  "linear-gradient(135deg, #fa709a 0%, #fee140 100%)",
  "linear-gradient(135deg, #a18cd1 0%, #fbc2eb 100%)",
  "linear-gradient(135deg, #fccb90 0%, #d57eeb 100%)",
  "linear-gradient(135deg, #e0c3fc 0%, #8ec5fc 100%)",
  "linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%)",
  "linear-gradient(135deg, #1a1a2e 0%, #16213e 100%)",
];

const COVER_COLORS = [
  "#ef4444", "#f97316", "#eab308", "#22c55e", "#3b82f6",
  "#8b5cf6", "#ec4899", "#6366f1", "#14b8a6", "#78716c",
];

export function PageHeader({ disabled = false, emoji, cover, coverYPosition = 50, onEmojiChange, onCoverChange, onCoverYPositionChange }: PageHeaderProps) {
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showCoverPicker, setShowCoverPicker] = useState(false);
  const [isDraggingCover, setIsDraggingCover] = useState(false);
  const [localCoverY, setLocalCoverY] = useState(coverYPosition);
  const dragStartRef = useRef<{ y: number; startPos: number } | null>(null);
  const coverRef = useRef<HTMLDivElement>(null);
  const coverYRef = useRef(localCoverY);
  useEffect(() => { setLocalCoverY(coverYPosition); coverYRef.current = coverYPosition; }, [coverYPosition]);

  const handleEmojiSelect = useCallback(
    (e: string) => {
      onEmojiChange(e);
      setShowEmojiPicker(false);
    },
    [onEmojiChange],
  );

  const handleCoverUrl = useCallback(async () => {
    const url = await motionPrompt("Enter cover image URL", { placeholder: "https://..." });
    if (url) {
      onCoverChange(url);
      setShowCoverPicker(false);
    }
  }, [onCoverChange]);

  const handleCoverUpload = useCallback(async () => {
    if (!isS3Configured()) return;
    try {
      const url = await pickAndUpload("image/*", { prefix: "covers" });
      onCoverChange(url);
      setShowCoverPicker(false);
    } catch { /* cancelled */ }
  }, [onCoverChange]);

  // Cover reposition drag handlers
  const handleCoverDragStart = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      setIsDraggingCover(true);
      dragStartRef.current = { y: e.clientY, startPos: localCoverY };

      const handleMove = (ev: MouseEvent) => {
        if (!dragStartRef.current || !coverRef.current) return;
        const delta = ev.clientY - dragStartRef.current.y;
        const containerH = coverRef.current.clientHeight;
        // Convert pixel delta to percentage (inverted: drag down = lower %)
        const percentDelta = (delta / containerH) * 100;
        const newY = Math.max(0, Math.min(100, dragStartRef.current.startPos - percentDelta));
        setLocalCoverY(newY);
        coverYRef.current = newY;
      };

      const handleUp = () => {
        setIsDraggingCover(false);
        dragStartRef.current = null;
        onCoverYPositionChange?.(coverYRef.current);
        window.removeEventListener("mousemove", handleMove);
        window.removeEventListener("mouseup", handleUp);
      };

      window.addEventListener("mousemove", handleMove);
      window.addEventListener("mouseup", handleUp);
    },
    [localCoverY, onCoverYPositionChange],
  );

  return (
    <div className="studio-page-header relative" inert={disabled}>
      {/* Cover Image */}
      <AnimatePresence>
        {cover && (
          <motion.div
            initial={false}
            animate={{ height: 200, opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="relative w-full overflow-hidden group"
            ref={coverRef}
          >
            {cover.startsWith("linear-gradient") || cover.startsWith("#") ? (
              <div
                className="w-full h-full"
                style={{ background: cover.startsWith("#") ? cover : cover }}
              />
            ) : (
              <img
                src={cover}
                alt="Page cover"
                className="w-full h-full object-cover select-none"
                style={{ objectPosition: `center ${localCoverY}%` }}
                draggable={false}
              />
            )}

            {/* Drag hint overlay */}
            {isDraggingCover && (
              <div className="absolute inset-0 bg-black/20 flex items-center justify-center">
                <span className="text-xs text-white/80 bg-black/50 px-2 py-1 rounded">
                  Drag to reposition
                </span>
              </div>
            )}

            {/* Cover actions (show on hover) */}
            <div className="absolute bottom-2 right-2 flex gap-1.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
              {/* Reposition handle (only for images, not gradients/colors) */}
              {!cover.startsWith("linear-gradient") && !cover.startsWith("#") && (
                <button
                  onMouseDown={handleCoverDragStart}
                  className="rounded-md bg-black/50 backdrop-blur-sm px-2 py-1 text-xs text-white
                             hover:bg-black/70 transition-colors cursor-grab active:cursor-grabbing
                             flex items-center gap-1"
                >
                  <GripHorizontal size={12} />
                  Reposition
                </button>
              )}
              <button
                onClick={() => setShowCoverPicker(true)}
                className="rounded-md bg-black/50 backdrop-blur-sm px-2 py-1 text-xs text-white
                           hover:bg-black/70 transition-colors cursor-pointer"
              >
                Change cover
              </button>
              <button
                aria-label="Remove cover"
                onClick={() => onCoverChange(undefined)}
                className="rounded-md bg-black/50 backdrop-blur-sm p-1 text-white
                           hover:bg-red-500/70 transition-colors cursor-pointer"
              >
                <Trash2 size={12} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Emoji + Action buttons */}
      <div className="studio-document-column mx-auto px-8 relative">
        {/* Emoji display */}
        {emoji && (
          <div className={cn("relative mb-2 group inline-block", cover ? "-mt-8" : "mt-3")}>
            <button
              aria-label="Change page icon"
              onClick={() => setShowEmojiPicker(!showEmojiPicker)}
              className="page-emoji hover:opacity-80 transition-opacity cursor-pointer"
            >
              {emoji}
            </button>
            <button
              aria-label="Remove page icon"
              onClick={() => onEmojiChange(undefined)}
              className="absolute -top-1 -right-1 p-0.5 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)]
                         opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity cursor-pointer
                         hover:bg-[var(--color-danger)] hover:text-white hover:border-transparent"
            >
              <X size={10} />
            </button>
          </div>
        )}

        {/* Add buttons (show when no emoji/cover) */}
        <div className={cn("studio-page-options flex gap-2 mt-4 mb-1", emoji && !cover && "mt-1")}>
          {!emoji && (
            <button
              onClick={() => setShowEmojiPicker(!showEmojiPicker)}
              className="flex items-center gap-1.5 text-xs text-[var(--color-text-tertiary)]
                         hover:bg-[var(--color-surface)] px-2 py-1 rounded-md transition-colors cursor-pointer"
            >
              <Smile size={14} />
              Add icon
            </button>
          )}
          {!cover && (
            <button
              onClick={() => setShowCoverPicker(!showCoverPicker)}
              className="flex items-center gap-1.5 text-xs text-[var(--color-text-tertiary)]
                         hover:bg-[var(--color-surface)] px-2 py-1 rounded-md transition-colors cursor-pointer"
            >
              <ImagePlus size={14} />
              Add cover
            </button>
          )}
        </div>

        <Popover.Root open={showEmojiPicker} onOpenChange={setShowEmojiPicker}>
          <Popover.Anchor asChild><span className="block h-0" /></Popover.Anchor>
          <Popover.Portal><Popover.Content side="bottom" align="start" collisionPadding={16} className="studio-emoji-popover z-[100]" aria-label="Choose page icon">
            <EmojiPicker onSelect={handleEmojiSelect} onRemove={() => { onEmojiChange(undefined); setShowEmojiPicker(false); }} onClose={() => setShowEmojiPicker(false)} />
          </Popover.Content></Popover.Portal>
        </Popover.Root>

        {/* Cover Picker Dropdown */}
        <Popover.Root open={showCoverPicker} onOpenChange={setShowCoverPicker}>
          <Popover.Anchor asChild><span className="block h-0" /></Popover.Anchor>
          <Popover.Portal><Popover.Content side="bottom" align="start" collisionPadding={16} className="z-[100]" aria-label="Choose cover">
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.12 }}
              className="p-4 rounded-[10px] border border-[var(--color-border)]
                         bg-[var(--color-surface-elevated)] shadow-lg w-[340px] max-w-[calc(100vw-32px)]"
            >
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-2">
                Gradients
              </div>
              <div className="grid grid-cols-5 gap-2 mb-3">
                {COVER_GRADIENTS.map((g, i) => (
                  <button
                    key={i}
                    aria-label={`Cover gradient ${i + 1}`}
                    className="h-10 rounded-lg cursor-pointer hover:ring-2 hover:ring-[var(--color-accent)] transition-all"
                    style={{ background: g }}
                    onClick={() => {
                      onCoverChange(g);
                      setShowCoverPicker(false);
                    }}
                  />
                ))}
              </div>

              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-2">
                Solid colors
              </div>
              <div className="grid grid-cols-5 gap-2 mb-3">
                {COVER_COLORS.map((c) => (
                  <button
                    key={c}
                    aria-label={`Cover color ${c}`}
                    className="h-10 rounded-lg cursor-pointer hover:ring-2 hover:ring-[var(--color-accent)] transition-all"
                    style={{ background: c }}
                    onClick={() => {
                      onCoverChange(c);
                      setShowCoverPicker(false);
                    }}
                  />
                ))}
              </div>

              <button
                onClick={handleCoverUrl}
                className="w-full text-xs text-[var(--color-text-secondary)]
                           hover:text-[var(--color-text)] py-1.5 rounded-md
                           border border-[var(--color-border)] hover:bg-[var(--color-surface)]
                           transition-colors cursor-pointer"
              >
                Use image URL
              </button>
              {isS3Configured() && (
                <button
                  onClick={handleCoverUpload}
                  className="w-full text-xs text-[var(--color-text-secondary)]
                             hover:text-[var(--color-text)] py-1.5 rounded-md mt-1.5
                             border border-[var(--color-border)] hover:bg-[var(--color-surface)]
                             transition-colors cursor-pointer"
                >
                  Upload image
                </button>
              )}
            </motion.div>
          </Popover.Content></Popover.Portal>
        </Popover.Root>
      </div>
    </div>
  );
}
