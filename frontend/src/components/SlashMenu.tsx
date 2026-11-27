/**
 * SlashMenu — floating popup that appears when user types "/" in the editor.
 * Renders a list of block types grouped by category with keyboard navigation
 * and hover previews showing what each block looks like.
 */
import {
  useState,
  useEffect,
  useCallback,
  useRef,
  useLayoutEffect,
  useMemo,
  forwardRef,
  useImperativeHandle,
} from "react";
import { createPortal } from "react-dom";
import {
  Type,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  CheckSquare,
  Quote,
  Minus,
  CodeXml,
  Image,
  FilePlus,
  ChevronRight,
  Megaphone,
  Table2,
  Video,
  Music,
  Link,
  Columns2,
  Columns3,
  Bookmark,
  File,
  Sigma,
  Globe,
  Square,
  Smile,
  Calendar,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { SlashCommandItem } from "@/extensions/slash-commands";

const ICON_MAP: Record<string, React.ReactNode> = {
  type: <Type size={18} />,
  heading1: <Heading1 size={18} />,
  heading2: <Heading2 size={18} />,
  heading3: <Heading3 size={18} />,
  list: <List size={18} />,
  listOrdered: <ListOrdered size={18} />,
  checkSquare: <CheckSquare size={18} />,
  quote: <Quote size={18} />,
  minus: <Minus size={18} />,
  codeXml: <CodeXml size={18} />,
  image: <Image size={18} />,
  filePlus: <FilePlus size={18} />,
  chevronRight: <ChevronRight size={18} />,
  megaphone: <Megaphone size={18} />,
  table: <Table2 size={18} />,
  video: <Video size={18} />,
  music: <Music size={18} />,
  link: <Link size={18} />,
  columns2: <Columns2 size={18} />,
  columns3: <Columns3 size={18} />,
  bookmark: <Bookmark size={18} />,
  file: <File size={18} />,
  sigma: <Sigma size={18} />,
  globe: <Globe size={18} />,
  "chevron-right": <ChevronRight size={18} />,
  square: <Square size={18} />,
  smile: <Smile size={18} />,
  calendar: <Calendar size={18} />,
};

export interface SlashMenuRef {
  onKeyDown: (event: KeyboardEvent) => boolean;
}

interface SlashMenuProps {
  items: SlashCommandItem[];
  command: (item: SlashCommandItem) => void;
  clientRect?: (() => DOMRect | null) | null;
}

export const SlashMenu = forwardRef<SlashMenuRef, SlashMenuProps>(
  ({ items, command, clientRect }, ref) => {
    // Keyboard navigation and rendering must use the same grouped sequence.
    const groups = useMemo(() => {
      const grouped: { name: string; items: (SlashCommandItem & { flatIndex: number })[] }[] = [];
      for (const item of items) {
        let group = grouped.find(group => group.name === item.group);
        if (!group) { group = { name: item.group, items: [] }; grouped.push(group); }
        group.items.push({ ...item, flatIndex: 0 });
      }
      let index = 0;
      grouped.forEach(group => group.items.forEach(item => { item.flatIndex = index++; }));
      return grouped;
    }, [items]);
    const orderedItems = useMemo(() => groups.flatMap(group => group.items), [groups]);
    const itemsKey = orderedItems.map(item => item.title).join('\0');
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [hoveredItem, setHoveredItem] = useState<SlashCommandItem | null>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const [position, setPosition] = useState<{ top: number; left: number }>({
      top: 0,
      left: 0,
    });

    // Reset selection when items change
    useEffect(() => {
      setSelectedIndex(0);
    }, [itemsKey]);

    // Track hovered item for preview
    useEffect(() => {
      if (orderedItems[selectedIndex]) {
        setHoveredItem(orderedItems[selectedIndex]);
      }
    }, [selectedIndex, orderedItems]);

    // Position the menu relative to the cursor (recalculates on scroll too)
    useLayoutEffect(() => {
      if (!clientRect) return;

      const updatePosition = () => {
        const rect = typeof clientRect === "function" ? clientRect() : clientRect;
        if (!rect) return;

        const top = rect.bottom + 8;
        const left = rect.left;

        // Clamp to viewport
        const menuWidth = 560; // wider to accommodate preview panel
        const menuHeight = 380;
        const clampedLeft = Math.min(left, window.innerWidth - menuWidth - 16);
        const clampedTop =
          top + menuHeight > window.innerHeight
            ? rect.top - menuHeight - 8
            : top;

        setPosition({ top: Math.max(8, clampedTop), left: Math.max(8, clampedLeft) });
      };

      updatePosition();

      // Re-position on scroll so the menu stays anchored to the text block
      const scrollContainer = document.querySelector(".ProseMirror")?.closest("[class*='overflow']") ?? window;
      const handleScroll = () => {
        requestAnimationFrame(updatePosition);
      };
      scrollContainer.addEventListener("scroll", handleScroll, { passive: true });
      window.addEventListener("resize", handleScroll, { passive: true });

      return () => {
        scrollContainer.removeEventListener("scroll", handleScroll);
        window.removeEventListener("resize", handleScroll);
      };
    }, [clientRect, items]);

    // Scroll selected item into view
    useEffect(() => {
      const el = menuRef.current?.querySelector(
        `[data-slash-index="${selectedIndex}"]`,
      );
      el?.scrollIntoView({ block: "nearest" });
    }, [selectedIndex]);

    const selectItem = useCallback(
      (index: number) => {
        const item = orderedItems[index];
        if (item) command(item);
      },
      [orderedItems, command],
    );

    useImperativeHandle(ref, () => ({
      onKeyDown: (event: KeyboardEvent) => {
        if (event.key === "ArrowUp") {
          event.preventDefault();
          setSelectedIndex((i) => (i <= 0 ? items.length - 1 : i - 1));
          return true;
        }
        if (event.key === "ArrowDown") {
          event.preventDefault();
          setSelectedIndex((i) => (i >= items.length - 1 ? 0 : i + 1));
          return true;
        }
        if (event.key === "Enter") {
          event.preventDefault();
          selectItem(selectedIndex);
          return true;
        }
        if (event.key === "Escape") {
          return true;
        }
        return false;
      },
    }));

    if (items.length === 0) {
      return createPortal(
        <div
          style={{ top: position.top, left: position.left }}
          className="fixed z-[9999] w-[280px] rounded-xl border border-[var(--color-border)]
                     bg-[var(--color-surface-elevated)] p-3 shadow-lg backdrop-blur-xl"
        >
          <p className="text-xs text-[var(--color-text-muted)] text-center">
            No matching commands
          </p>
        </div>,
        document.body,
      );
    }

    return createPortal(
      <div
        className="fixed z-[9999] flex gap-0"
        style={{ top: position.top, left: position.left }}
      >
        {/* Command list */}
        <div
          ref={menuRef}
          role="listbox"
          aria-label="Insert block"
          className={cn("w-[280px] max-h-[380px] overflow-y-auto overflow-x-hidden border border-[var(--color-border)] bg-[var(--color-surface-elevated)] shadow-lg py-1",
            hoveredItem?.preview ? "rounded-l-xl border-r-0" : "rounded-xl")}
        >
          {groups.map((group) => (
            <div key={group.name}>
              <div className="px-3 pt-2 pb-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  {group.name}
                </span>
              </div>
              {group.items.map((item) => (
                <button
                  key={item.title}
                  data-slash-index={item.flatIndex}
                  role="option"
                  aria-selected={item.flatIndex === selectedIndex}
                  className={cn(
                    "flex w-full items-center gap-3 px-3 py-2 text-left transition-colors duration-75 cursor-pointer",
                    item.flatIndex === selectedIndex
                      ? "bg-[var(--color-accent-muted)] text-[var(--color-text)]"
                      : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]",
                  )}
                  onMouseMove={(event) => {
                    // Scrolling rows beneath a stationary pointer must preserve keyboard selection.
                    if (event.movementX !== 0 || event.movementY !== 0) {
                      setSelectedIndex(item.flatIndex);
                    }
                  }}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    selectItem(item.flatIndex);
                  }}
                >
                  <div
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
                      item.flatIndex === selectedIndex
                        ? "border-[var(--color-accent)]/40 bg-[var(--color-accent-muted)] text-[var(--color-accent)]"
                        : "border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-tertiary)]",
                    )}
                  >
                    {ICON_MAP[item.icon] ?? <Type size={18} />}
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-medium truncate">
                      {item.title}
                    </span>
                    <span className="text-[11px] text-[var(--color-text-muted)] truncate">
                      {item.description}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          ))}
        </div>

        {/* Preview panel */}
        {hoveredItem?.preview && (
          <div
            className="w-[240px] max-h-[380px] overflow-hidden
                       rounded-r-xl border border-l border-[var(--color-border)]
                       bg-[var(--color-bg-secondary)] p-4 flex flex-col justify-center"
          >
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-3">
              Preview
            </div>
            <div
              className="text-sm text-[var(--color-text)]"
              dangerouslySetInnerHTML={{ __html: hoveredItem.preview }}
            />
          </div>
        )}
      </div>,
      document.body,
    );
  },
);

SlashMenu.displayName = "SlashMenu";
