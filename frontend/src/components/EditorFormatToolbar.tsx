import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bold, Italic, Underline, Strikethrough, Code2, Link2, Type, ChevronRight, RemoveFormatting, Check, Copy } from 'lucide-react';

export type InlineMark = 'strong' | 'em' | 'underline' | 'strike' | 'code';
export type TextBlockType = 'paragraph' | 'heading_1' | 'heading_2' | 'heading_3' | 'bulleted_list' | 'numbered_list' | 'todo' | 'quote' | 'code';
export interface FormatState {
  visible: boolean; top: number; left: number;
  active: Record<InlineMark, boolean>;
  textColor: string | null; highlightColor: string | null;
  blockType: string; link: string | null;
}

const BLOCK_TYPES: { type: TextBlockType; label: string; symbol: string }[] = [
  { type: 'paragraph', label: 'Normal Text', symbol: 'T' },
  { type: 'heading_1', label: 'Heading 1', symbol: 'H₁' },
  { type: 'heading_2', label: 'Heading 2', symbol: 'H₂' },
  { type: 'heading_3', label: 'Heading 3', symbol: 'H₃' },
  { type: 'bulleted_list', label: 'Bulleted List', symbol: '•' },
  { type: 'numbered_list', label: 'Numbered List', symbol: '1.' },
  { type: 'todo', label: 'To-do', symbol: '☑' },
  { type: 'quote', label: 'Quote', symbol: '❞' },
  { type: 'code', label: 'Code Block', symbol: '</>' },
];
export const COLORS = [
  { name: 'Default', color: null }, { name: 'Gray', color: '#999995' },
  { name: 'Brown', color: '#b58a6b' }, { name: 'Orange', color: '#df9455' },
  { name: 'Yellow', color: '#c5a351' }, { name: 'Green', color: '#5caa83' },
  { name: 'Blue', color: '#579bd7' }, { name: 'Purple', color: '#aa7dc2' },
  { name: 'Pink', color: '#cb7fa1' }, { name: 'Red', color: '#da7772' },
];
type ColorKind = 'text_color' | 'highlight';
type RecentColor = { kind: ColorKind; name: string; color: string };

export function EditorFormatToolbar({ state, onToggle, onColor, onBlockType, onClear, onLink, onCopy, onRefocus }: {
  state: FormatState;
  onToggle: (mark: InlineMark) => void;
  onColor: (kind: ColorKind, color: string | null) => void;
  onBlockType: (type: TextBlockType) => void;
  onClear: () => void;
  onLink: (href: string | null) => void;
  onCopy: () => void;
  onRefocus: () => void;
}) {
  const [menu, setMenu] = useState<'colors' | 'types' | 'link' | null>(null);
  const [palettePosition, setPalettePosition] = useState({ left: 0, top: 0 });
  const [href, setHref] = useState('');
  const [linkError, setLinkError] = useState('');
  const [recent, setRecent] = useState<RecentColor[]>(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem('motion-recent-colors') ?? '[]');
      return Array.isArray(saved) ? saved.filter(item => item && ['text_color', 'highlight'].includes(item.kind) && COLORS.some(c => c.name === item.name && c.color === item.color)).slice(0, 5) : [];
    } catch { return []; }
  });
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => { if (!state.visible) setMenu(null); }, [state.visible]);
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setMenu(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && menu) {
        event.preventDefault(); event.stopPropagation(); setMenu(null); onRefocus();
      }
    };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('keydown', escape, true);
    return () => { document.removeEventListener('pointerdown', outside); window.removeEventListener('keydown', escape, true); };
  }, [menu, onRefocus]);

  if (!state.visible) return null;
  const block = BLOCK_TYPES.find(item => item.type === state.blockType) ?? BLOCK_TYPES[0];
  const chooseColor = (kind: ColorKind, name: string, color: string | null) => {
    onColor(kind, color);
    if (color) {
      const next = [{ kind, name, color }, ...recent.filter(item => item.kind !== kind || item.color !== color)].slice(0, 5);
      setRecent(next);
      localStorage.setItem('motion-recent-colors', JSON.stringify(next));
    }
  };
  const swatch = (kind: ColorKind, name: string, color: string | null) => (
    <button type="button" key={`${kind}-${name}`} className={`motion-format-swatch ${kind === 'highlight' ? 'is-background' : ''}`}
      aria-label={`${name} ${kind === 'highlight' ? 'background' : 'text'}`} title={`${name} ${kind === 'highlight' ? 'background' : 'text'}`}
      aria-pressed={(kind === 'text_color' ? state.textColor : state.highlightColor) === color}
      onClick={() => chooseColor(kind, name, color)}
      style={{ color: color ?? 'var(--color-text)', borderColor: color ? `${color}70` : undefined, background: kind === 'highlight' && color ? `${color}40` : undefined }}>
      {kind === 'text_color' ? 'A' : null}
    </button>
  );
  const markButton = (mark: InlineMark, label: string, Icon: typeof Bold) => (
    <button type="button" className="motion-format-button" aria-label={label} title={label} aria-pressed={state.active[mark]} onClick={() => onToggle(mark)}>
      <Icon size={19} strokeWidth={1.8} />
    </button>
  );

  return createPortal(
    <div ref={root} className="motion-format-toolbar" style={{ top: state.top, left: state.left }} role="toolbar" aria-label="Text formatting"
      onMouseDown={event => { if (!(event.target as Element).closest('input')) event.preventDefault(); }}>
      <button type="button" className="motion-format-type" aria-label="Change block type" disabled={state.blockType === "toggle_title"} aria-expanded={menu === 'types'} onClick={() => setMenu(menu === 'types' ? null : 'types')}>
        <Type size={18} /><span>{block.label}</span><ChevronRight size={16} />
      </button>
      {menu === 'types' && <div className="motion-format-type-menu" role="menu" aria-label="Block types">
        {BLOCK_TYPES.map(item => <button type="button" role="menuitemradio" aria-checked={item.type === state.blockType} key={item.type} onClick={() => { onBlockType(item.type); setMenu(null); }}>
          <span>{item.symbol}</span>{item.label}{item.type === state.blockType && <Check size={14} />}
        </button>)}
      </div>}
      <div className="motion-format-divider" />
      <div className="motion-format-row">
        <button type="button" className="motion-format-button motion-format-color-trigger" aria-label="Text and background colors" title="Text and background colors" aria-expanded={menu === 'colors'}
          onClick={event => {
            const rect = event.currentTarget.getBoundingClientRect();
            setPalettePosition({ left: Math.max(8, Math.min(window.innerWidth - 256, rect.left)), top: Math.max(8, Math.min(window.innerHeight - 340, rect.bottom + 8)) });
            setMenu(menu === 'colors' ? null : 'colors');
          }}><span style={{ color: state.textColor ?? undefined }}>A</span></button>
        {markButton('strong', 'Bold', Bold)}{markButton('em', 'Italic', Italic)}{markButton('underline', 'Underline', Underline)}
        <button type="button" className="motion-format-button" aria-label="Clear formatting" title="Clear formatting" onClick={onClear}><RemoveFormatting size={19} strokeWidth={1.8} /></button>
      </div>
      <div className="motion-format-row">
        <button type="button" className="motion-format-button" aria-label="Edit link" title="Edit link" aria-pressed={!!state.link} onClick={() => { setHref(state.link ?? ''); setLinkError(''); setMenu(menu === 'link' ? null : 'link'); }}><Link2 size={19} strokeWidth={1.8} /></button>
        {markButton('strike', 'Strikethrough', Strikethrough)}{markButton('code', 'Inline code', Code2)}
        <button type="button" className="motion-format-button" aria-label="Copy selected text" title="Copy selected text" onClick={onCopy}><Copy size={18} strokeWidth={1.8} /></button>
      </div>
      {menu === 'link' && <form className="motion-format-link" onSubmit={event => {
        event.preventDefault();
        const input = href.trim();
        if (!input) { onLink(null); setMenu(null); return; }
        try {
          const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(input) ? input : `https://${input}`);
          if (!['https:', 'http:', 'mailto:'].includes(url.protocol)) throw new Error('Invalid protocol');
          onLink(url.href); setMenu(null);
        } catch { setLinkError('Enter a valid web or email link.'); }
      }}>
        <input aria-label="Link URL" placeholder="https://example.com" value={href} onChange={event => setHref(event.target.value)} autoFocus />
        <button type="submit" aria-label="Apply link"><Check size={17} /></button>
        {linkError && <span role="alert">{linkError}</span>}
      </form>}
      {menu === 'colors' && <div className="motion-format-palette" role="group" aria-label="Colors" style={palettePosition}>
        {recent.length > 0 && <><p>Recently used</p><div className="motion-format-swatches">{recent.map(item => swatch(item.kind, item.name, item.color))}</div></>}
        <p>Text color</p><div className="motion-format-swatches">{COLORS.map(color => swatch('text_color', color.name, color.color))}</div>
        <p>Background color</p><div className="motion-format-swatches">{COLORS.map(color => swatch('highlight', color.name, color.color))}</div>
      </div>}
    </div>, document.body,
  );
}
