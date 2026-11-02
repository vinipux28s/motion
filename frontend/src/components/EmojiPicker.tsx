/**
 * EmojiPicker — Extended emoji picker with categories, search, and 200+ emojis.
 * Replaces the basic 60-emoji grid in PageHeader.
 */
import { useState, useMemo, useRef, useEffect } from "react";
import { motion } from "framer-motion";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface EmojiPickerProps {
  onSelect: (emoji: string) => void;
  onRemove?: () => void;
  onClose: () => void;
}

interface EmojiCategory {
  id: string;
  label: string;
  icon: string;
  emojis: string[];
}

/** Keyword map for search — not exhaustive but covers common terms */
const EMOJI_KEYWORDS: Record<string, string[]> = {
  "😀": ["smile", "happy", "grin"], "😃": ["happy", "joy"], "😄": ["laugh", "happy"],
  "😁": ["grin", "beam"], "😆": ["laugh"], "😅": ["sweat", "relief"], "🤣": ["rofl", "laugh"],
  "😂": ["cry", "laugh", "joy"], "🙂": ["slight", "smile"], "😊": ["blush", "happy"],
  "😇": ["angel", "innocent"], "🥰": ["love", "hearts"], "😍": ["heart", "eyes", "love"],
  "🤩": ["star", "eyes", "excited"], "😘": ["kiss", "love"], "😎": ["cool", "sunglasses"],
  "🤔": ["think", "hmm"], "😴": ["sleep", "zzz"], "😷": ["sick", "mask"],
  "🤯": ["mind", "blown", "explode"], "🥳": ["party", "celebrate"], "😭": ["cry", "sad"],
  "😱": ["scream", "shock"], "😡": ["angry", "mad"], "🥺": ["pleading", "please"],
  "🐶": ["dog", "puppy"], "🐱": ["cat", "kitten"], "🐭": ["mouse"], "🐹": ["hamster"],
  "🐰": ["rabbit", "bunny"], "🦊": ["fox"], "🐻": ["bear"], "🐼": ["panda"],
  "🐨": ["koala"], "🐯": ["tiger"], "🦁": ["lion"], "🐮": ["cow"],
  "🐷": ["pig"], "🐸": ["frog"], "🐵": ["monkey"], "🦋": ["butterfly"],
  "🌻": ["sunflower", "flower"], "🌹": ["rose", "flower"], "🌸": ["cherry", "blossom"],
  "🌲": ["tree", "pine"], "🌴": ["palm", "tree"], "🍀": ["clover", "luck"],
  "🍎": ["apple", "red"], "🍕": ["pizza", "food"], "🍔": ["burger", "food"],
  "🍟": ["fries", "food"], "☕": ["coffee", "drink"], "🍺": ["beer", "drink"],
  "📄": ["page", "document"], "📝": ["note", "memo", "write"], "📋": ["clipboard"],
  "📌": ["pin", "pushpin"], "📎": ["paperclip", "clip"], "🔖": ["bookmark"],
  "📚": ["books", "library"], "📁": ["folder", "file"], "💼": ["briefcase", "work"],
  "🎯": ["target", "bullseye", "goal"], "🚀": ["rocket", "launch", "fast"],
  "💡": ["idea", "bulb", "light"], "⭐": ["star", "favorite"], "🔥": ["fire", "hot"],
  "✨": ["sparkle", "magic"], "💎": ["gem", "diamond"], "💻": ["computer", "laptop"],
  "📱": ["phone", "mobile"], "⚙️": ["gear", "settings"], "🔧": ["wrench", "tool"],
  "🧩": ["puzzle", "piece"], "🧪": ["test", "tube", "experiment"],
  "🎨": ["art", "palette", "paint"], "🎬": ["movie", "film"], "🎵": ["music", "note"],
  "🎮": ["game", "controller"], "🏆": ["trophy", "winner"], "🎉": ["party", "celebrate"],
  "🎁": ["gift", "present"], "🔐": ["lock", "secure"], "🔑": ["key"],
  "❤️": ["heart", "love", "red"], "💚": ["green", "heart"], "💙": ["blue", "heart"],
  "💜": ["purple", "heart"], "✅": ["check", "done", "yes"], "❌": ["cross", "no", "wrong"],
  "💯": ["hundred", "perfect"], "🏠": ["house", "home"], "✈️": ["plane", "travel"],
  "🚗": ["car", "drive"], "🌍": ["earth", "world", "globe"], "🌈": ["rainbow"],
  "☀️": ["sun", "weather"], "🌙": ["moon", "night"], "❄️": ["snow", "cold", "winter"],
  "🏁": ["flag", "finish", "race"],
};

const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: "recent",
    label: "Recently Used",
    icon: "🕐",
    emojis: [], // dynamically populated
  },
  {
    id: "smileys",
    label: "Smileys & People",
    icon: "😀",
    emojis: [
      "😀", "😃", "😄", "😁", "😆", "😅", "🤣", "😂", "🙂", "😊",
      "😇", "🥰", "😍", "🤩", "😘", "😗", "😚", "😙", "🥲", "😋",
      "😛", "😜", "🤪", "😝", "🤑", "🤗", "🤭", "🤫", "🤔", "🫡",
      "🤐", "🤨", "😐", "😑", "😶", "🫠", "😏", "😒", "🙄", "😬",
      "😮‍💨", "🤥", "😌", "😔", "😪", "🤤", "😴", "😷", "🤒", "🤕",
      "🤧", "🥵", "🥶", "🥴", "😵", "🤯", "🤠", "🥳", "🥸", "😎",
      "🤓", "🧐", "😕", "🫤", "😟", "🙁", "😮", "😯", "😲", "😳",
      "🥺", "🥹", "😦", "😧", "😨", "😰", "😥", "😢", "😭", "😱",
    ],
  },
  {
    id: "nature",
    label: "Animals & Nature",
    icon: "🌿",
    emojis: [
      "🐶", "🐱", "🐭", "🐹", "🐰", "🦊", "🐻", "🐼", "🐨", "🐯",
      "🦁", "🐮", "🐷", "🐸", "🐵", "🐔", "🐧", "🐦", "🐤", "🦆",
      "🦅", "🦉", "🦇", "🐺", "🐗", "🐴", "🦄", "🐝", "🪱", "🐛",
      "🦋", "🐌", "🐞", "🐜", "🪰", "🪲", "🪳", "🦟", "🦗", "🕷️",
      "🌻", "🌹", "🌺", "🌸", "🌼", "🌷", "💐", "🌵", "🌲", "🌳",
      "🌴", "🪴", "🌱", "🌿", "☘️", "🍀", "🍃", "🍂", "🍁", "🪺",
    ],
  },
  {
    id: "food",
    label: "Food & Drink",
    icon: "🍕",
    emojis: [
      "🍎", "🍐", "🍊", "🍋", "🍌", "🍉", "🍇", "🍓", "🫐", "🍈",
      "🍒", "🍑", "🥭", "🍍", "🥥", "🥝", "🍅", "🥑", "🍆", "🥔",
      "🍕", "🍔", "🍟", "🌭", "🍿", "🧈", "🥞", "🧇", "🥓", "🥩",
      "☕", "🍵", "🧃", "🥤", "🍶", "🍺", "🍷", "🥂", "🍹", "🧋",
    ],
  },
  {
    id: "objects",
    label: "Objects",
    icon: "💡",
    emojis: [
      "📄", "📝", "📋", "📌", "📎", "🔖", "📚", "📓", "📔", "📒",
      "🗂️", "📁", "💼", "🎯", "🚀", "💡", "⭐", "🔥", "✨", "💎",
      "💻", "📱", "⌨️", "🖥️", "🖨️", "💾", "💿", "📀", "🧮", "🎮",
      "🔬", "🔭", "📐", "📏", "✂️", "🖊️", "🖋️", "✒️", "📝", "🔧",
      "⚙️", "🛠️", "⛏️", "🔩", "🧲", "🔪", "🗡️", "🔫", "🧩", "🧪",
      "🎁", "🎈", "🎉", "🎊", "🛒", "🏷️", "📦", "📫", "📬", "📮",
      "🔐", "🔑", "🗝️", "🔓", "🔒", "🔔", "🔕", "📣", "📢", "💰",
    ],
  },
  {
    id: "activities",
    label: "Activities",
    icon: "🎨",
    emojis: [
      "🎨", "🎭", "🎬", "🎵", "🎶", "🎤", "🎧", "🎸", "🎹", "🥁",
      "🎪", "🎰", "🎲", "🧩", "🎳", "🎯", "⚽", "🏀", "🏈", "⚾",
      "🎾", "🏐", "🏉", "🥏", "🎱", "🏓", "🏸", "🏒", "🥊", "🥋",
      "🏆", "🥇", "🥈", "🥉", "🏅", "🎖️", "🏵️", "🎗️", "🎫", "🎟️",
    ],
  },
  {
    id: "travel",
    label: "Travel & Places",
    icon: "✈️",
    emojis: [
      "🏠", "🏢", "🏫", "🏥", "🏪", "🏛️", "⛪", "🕌", "🕍", "⛩️",
      "✈️", "🚗", "🚂", "⛵", "🏔️", "🌋", "🏕️", "🏖️", "🏝️", "🌍",
      "🌎", "🌏", "🌙", "🌈", "☀️", "⛅", "☁️", "🌧️", "⚡", "❄️",
      "🚀", "🛸", "🚁", "🚆", "🚌", "🏎️", "🚲", "🛴", "🚢", "⛽",
    ],
  },
  {
    id: "symbols",
    label: "Symbols",
    icon: "❤️",
    emojis: [
      "❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "🤎", "💖",
      "💝", "💘", "💕", "💞", "💓", "💗", "❣️", "❤️‍🔥", "💔", "🩷",
      "✅", "❌", "⭕", "❓", "❗", "‼️", "⁉️", "💯", "🔴", "🟠",
      "🟡", "🟢", "🔵", "🟣", "⚫", "⚪", "🟤", "🔶", "🔷", "🎵",
      "➡️", "⬅️", "⬆️", "⬇️", "↗️", "↘️", "↙️", "↖️", "↕️", "↔️",
    ],
  },
  {
    id: "flags",
    label: "Flags",
    icon: "🏁",
    emojis: [
      "🏁", "🚩", "🎌", "🏴", "🏳️", "🏳️‍🌈", "🏳️‍⚧️", "🏴‍☠️",
      "🇺🇸", "🇬🇧", "🇫🇷", "🇩🇪", "🇯🇵", "🇰🇷", "🇨🇳", "🇧🇷",
      "🇮🇳", "🇮🇹", "🇪🇸", "🇷🇺", "🇨🇦", "🇦🇺", "🇲🇽", "🇵🇹",
    ],
  },
];

const RECENTS_KEY = "motion-recent-emojis";
const MAX_RECENTS = 20;

function getRecentEmojis(): string[] {
  try {
    const saved = localStorage.getItem(RECENTS_KEY);
    return saved ? JSON.parse(saved) : [];
  } catch {
    return [];
  }
}

function addRecentEmoji(emoji: string) {
  const recents = getRecentEmojis().filter((e) => e !== emoji);
  recents.unshift(emoji);
  localStorage.setItem(RECENTS_KEY, JSON.stringify(recents.slice(0, MAX_RECENTS)));
}

export function EmojiPicker({ onSelect, onRemove, onClose }: EmojiPickerProps) {
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("smileys");
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    searchRef.current?.focus();
  }, []);

  const recentEmojis = getRecentEmojis();

  const categories = useMemo(() => {
    return EMOJI_CATEGORIES.map((cat) =>
      cat.id === "recent" ? { ...cat, emojis: recentEmojis } : cat,
    ).filter((cat) => cat.emojis.length > 0);
  }, [recentEmojis]);

  const filteredEmojis = useMemo(() => {
    if (!search.trim()) return null;
    const q = search.toLowerCase();
    const all = EMOJI_CATEGORIES.flatMap((cat) => cat.emojis);
    const unique = [...new Set(all)];
    return unique.filter((emoji) => {
      const kw = EMOJI_KEYWORDS[emoji];
      return kw?.some((k) => k.includes(q));
    });
  }, [search]);

  const handleSelect = (emoji: string) => {
    addRecentEmoji(emoji);
    onSelect(emoji);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: -4, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -4, scale: 0.97 }}
      transition={{ duration: 0.12 }}
      className="absolute z-50 mt-1 rounded-[10px] border border-[var(--color-border)]
                 bg-[var(--color-surface-elevated)] shadow-lg  w-[352px] max-w-[calc(100vw-32px)]"
    >
      {/* Search */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-[var(--color-border)]">
        <Search size={14} className="text-[var(--color-text-muted)] shrink-0" />
        <input
          ref={searchRef}
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search emoji..."
          className="flex-1 bg-transparent text-sm text-[var(--color-text)] outline-none
                     placeholder:text-[var(--color-text-muted)]"
        />
        {search && (
          <button
            onClick={() => setSearch("")}
            className="text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
          >
            <X size={12} />
          </button>
        )}
      </div>

      {/* Category tabs */}
      {!search && (
        <div className="flex items-center gap-0.5 px-2 py-1 border-b border-[var(--color-border)] overflow-x-auto">
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={cn(
                "shrink-0 w-7 h-7 flex items-center justify-center rounded-md text-sm transition-colors cursor-pointer",
                activeCategory === cat.id
                  ? "bg-[var(--color-accent)]/15"
                  : "hover:bg-[var(--color-surface-hover)]",
              )}
              title={cat.label}
            >
              {cat.icon}
            </button>
          ))}
        </div>
      )}

      {/* Emoji grid */}
      <div className="h-[260px] overflow-y-auto p-2">
        {search ? (
          <div className="grid grid-cols-8 gap-0.5">
            {(filteredEmojis ?? []).map((e, i) => (
              <button
                key={`${e}-${i}`}
                className="w-9 h-9 flex items-center justify-center rounded-md
                           hover:bg-[var(--color-surface-hover)] transition-colors cursor-pointer text-xl"
                onClick={() => handleSelect(e)}
              >
                {e}
              </button>
            ))}
          </div>
        ) : (
          categories
            .filter((cat) => cat.id === activeCategory)
            .map((cat) => (
              <div key={cat.id}>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] px-1 mb-1">
                  {cat.label}
                </div>
                <div className="grid grid-cols-8 gap-0.5">
                  {cat.emojis.map((e, i) => (
                    <button
                      key={`${e}-${i}`}
                      className="w-9 h-9 flex items-center justify-center rounded-md
                                 hover:bg-[var(--color-surface-hover)] transition-colors cursor-pointer text-xl"
                      onClick={() => handleSelect(e)}
                    >
                      {e}
                    </button>
                  ))}
                </div>
              </div>
            ))
        )}
      </div>

      {/* Footer actions */}
      <div className="flex items-center justify-between px-3 py-2 border-t border-[var(--color-border)]">
        {onRemove && (
          <button
            onClick={() => {
              onRemove();
              onClose();
            }}
            className="text-xs text-[var(--color-text-tertiary)] hover:text-[var(--color-danger)] transition-colors cursor-pointer"
          >
            Remove icon
          </button>
        )}
        <button
          onClick={onClose}
          className="text-xs text-[var(--color-text-tertiary)] hover:text-[var(--color-text)] transition-colors cursor-pointer ml-auto"
        >
          Close
        </button>
      </div>
    </motion.div>
  );
}
