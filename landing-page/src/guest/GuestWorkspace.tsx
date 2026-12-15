import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight, BookOpen, Check, ChevronRight, ClipboardList, Code2, Download, FileText,
  Gitlab, HardDrive, PanelLeft, Plus, RotateCcw, Search, Star, Trash2, X,
} from "lucide-react";
import { ThemeToggle } from "../app/components/ThemeToggle";
import PageEditor from "./PageEditor";
import { applySnapshot, bodyText, createPage, loadWorkspace, persist, resetPages, snapshotKey, type Page } from "./workspace";
import "./guest.css";

const icons = { book: BookOpen, plan: ClipboardList, code: Code2, note: FileText };
const activeKey = "motion.guest.active";
const name = (page: Page) => page.title.trim() || "Untitled";

export default function GuestWorkspace() {
  const [{ doc, failed }] = useState(loadWorkspace);
  const pages = doc.getMap<Page>("pages");
  const [all, setAll] = useState(() => Array.from(pages.values()));
  const [selected, setSelected] = useState(() => {
    try { return sessionStorage.getItem(activeKey); } catch { return null; }
  });
  const [status, setStatus] = useState<"saved" | "saving" | "memory">(failed ? "memory" : "saving");
  const [query, setQuery] = useState("");
  const [compact, setCompact] = useState(() => matchMedia("(max-width: 999px)").matches);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [prompt, setPrompt] = useState<"reset" | "delete">();
  const search = useRef<HTMLInputElement>(null);
  const confirm = useRef<HTMLDialogElement>(null);
  const menu = useRef<HTMLDialogElement>(null);
  const main = useRef<HTMLElement>(null);
  const writable = useRef(!failed);
  const page = all.find((item) => item.id === selected) ?? all[0];

  useEffect(() => {
    const media = matchMedia("(max-width: 999px)");
    const change = () => { setCompact(media.matches); setMobileOpen(false); };
    const shortcuts = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k" && !confirm.current?.open) {
        event.preventDefault();
        if (media.matches) setMobileOpen(true);
        else setCollapsed(false);
        requestAnimationFrame(() => search.current?.focus());
      }
    };
    media.addEventListener("change", change);
    window.addEventListener("keydown", shortcuts);
    return () => {
      media.removeEventListener("change", change);
      window.removeEventListener("keydown", shortcuts);
    };
  }, []);

  useEffect(() => {
    if (!page) return;
    document.title = name(page) + " · Motion";
    try { sessionStorage.setItem(activeKey, page.id); } catch { /* Optional tab preference. */ }
  }, [page]);
  useEffect(() => { main.current?.scrollTo(0, 0); }, [page?.id]);
  useEffect(() => {
    if (!compact || !mobileOpen) menu.current?.close();
    else menu.current?.showModal();
  }, [compact, mobileOpen]);
  useEffect(() => { if (prompt) confirm.current?.showModal(); }, [prompt]);

  useEffect(() => {
    let saveTimer: number | undefined;
    function save() {
      window.clearTimeout(saveTimer);
      if (!writable.current) return;
      try {
        persist(doc);
        setStatus("saved");
      } catch {
        setStatus("memory");
      }
    }
    function onUpdate() {
      setAll(Array.from(pages.values()));
      if (!writable.current) return;
      setStatus("saving");
      window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(save, 120);
    }
    function onStorage(event: StorageEvent) {
      if (event.key !== snapshotKey || !event.newValue || !writable.current) return;
      try { applySnapshot(doc, event.newValue); } catch { setStatus("memory"); }
    }
    // Persist the starter state before a second tab can create its own copy.
    save();
    doc.on("update", onUpdate);
    window.addEventListener("storage", onStorage);
    window.addEventListener("pagehide", save);
    return () => {
      doc.off("update", onUpdate);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pagehide", save);
      window.clearTimeout(saveTimer);
    };
  }, [doc, pages]);

  const openPage = (id: string) => {
    setSelected(id);
    setQuery("");
    setMobileOpen(false);
  };

  function update(patch: Partial<Pick<Page, "title" | "favorite">>) {
    if (page && pages.has(page.id)) pages.set(page.id, { ...page, ...patch });
  }

  function confirmAction() {
    confirm.current?.close();
    if (prompt === "reset") {
      writable.current = true;
      openPage(resetPages(doc));
    } else if (page) {
      doc.transact(() => {
        pages.delete(page.id);
        const fragment = doc.getXmlFragment(page.id);
        fragment.delete(0, fragment.length);
        if (!pages.size) createPage(doc);
      });
      openPage(pages.keys().next().value!);
    }
    setPrompt(undefined);
  }

  function download() {
    const text = name(page) + "\n\n" + bodyText(doc, page.id);
    const href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.download = name(page).replace(/[^\p{L}\p{N} ._-]/gu, "-") + ".txt";
    anchor.href = href;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(href), 1000);
  }

  const needle = query.trim().toLowerCase();
  const matches = needle ? all.filter((item) =>
    name(item).toLowerCase().includes(needle) || bodyText(doc, item.id).toLowerCase().includes(needle)
  ) : all;
  function pageGroup(label: string, items: Page[]) {
    if (!items.length) return null;
    return (
      <section>
        <h2>{label}</h2>
        {items.map((item) => {
          const Icon = icons[item.icon];
          return (
            <button type="button" className="guest-page-link" key={item.id} aria-current={page?.id === item.id ? "page" : undefined}
              onClick={() => openPage(item.id)}>
              <Icon size={16} /><span>{name(item)}</span>
            </button>
          );
        })}
      </section>
    );
  }

  const sidebar = (
    <nav className="guest-sidebar" aria-label="Workspace pages">
      <div className="guest-brand">
        <a href="/" title="Motion home"><b aria-hidden="true">M</b> Motion</a>
        <span>Guest</span>
        {compact && <button className="guest-icon" aria-label="Close pages" onClick={() => setMobileOpen(false)}><X size={18} /></button>}
      </div>
      <label className="guest-search">
        <Search size={16} />
        <input ref={search} type="search" aria-label="Search pages" placeholder="Search pages" value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
          onKeyDown={(event) => { if (event.key === "Enter" && matches.length) openPage(matches[0].id); }} />
        {!query && !compact && <kbd>{navigator.platform.includes("Mac") ? "⌘ K" : "Ctrl K"}</kbd>}
      </label>
      <button type="button" className="guest-new" onClick={() => openPage(createPage(doc).id)}><Plus size={17} /> New page</button>
      <div className="guest-pages">
        {needle ? pageGroup("Search results", matches) ?? <p>No matching pages</p> : <>
          {pageGroup("Favorites", all.filter(item => item.favorite))}
          {pageGroup("Pages", all.filter(item => !item.favorite))}
        </>}
      </div>
      <div className="guest-sidebar-bottom">
        <a href="https://gitlab.com/vinipux28/motion" target="_blank" rel="noopener noreferrer">
          <Gitlab size={16} /> View source <ArrowUpRight size={14} />
        </a>
        <button type="button" onClick={() => setPrompt("reset")}><RotateCcw size={16} /> Reset workspace</button>
      </div>
    </nav>
  );

  const Icon = page ? icons[page.icon] : FileText;
  return (
    <div className="guest-workspace">
      {compact ? <dialog className="guest-drawer" aria-label="Pages" ref={menu} onCancel={() => setMobileOpen(false)}
        onClick={(event) => { if (event.target === event.currentTarget) setMobileOpen(false); }}>
        {sidebar}
      </dialog> : !collapsed && sidebar}
      <div className="guest-content">
        <header className="guest-header">
          <button type="button" className="guest-icon" aria-label="Toggle pages" aria-expanded={compact ? mobileOpen : !collapsed}
            onClick={() => compact ? setMobileOpen(!mobileOpen) : setCollapsed(!collapsed)}><PanelLeft size={18} /></button>
          <div className="guest-breadcrumb"><span>Guest workspace</span><ChevronRight size={14} /><strong>{page && name(page)}</strong></div>
          <span className="guest-save" role="status">
            {status === "saved" ? <Check size={16} /> : <HardDrive size={16} />}
            {status === "saved" ? "Saved locally" : status === "memory" ? "In memory" : "Saving…"}
          </span>
          {page && <>
            <button className="guest-icon" aria-label="Favorite page" aria-pressed={page.favorite}
              title="Favorite page" onClick={() => update({ favorite: !page.favorite })}>
              <Star size={17} fill={page.favorite ? "currentColor" : "none"} />
            </button>
            <button className="guest-icon" aria-label="Download text" title="Download text" onClick={download}><Download size={17} /></button>
            <button className="guest-icon" aria-label="Delete page" title="Delete page" onClick={() => setPrompt("delete")}><Trash2 size={17} /></button>
          </>}
          <ThemeToggle />
        </header>
        <main className="guest-main" ref={main}>
          <div className="guest-document">
            {status === "memory" && <div role="alert" className="guest-warning">
              Browser storage is unavailable. Download your work before leaving.
              <button onClick={() => { try { persist(doc); writable.current = true; setStatus("saved"); } catch { setStatus("memory"); } }}>Retry save</button>
            </div>}
            {page ? <>
              <div className="guest-doc-icon"><Icon size={27} strokeWidth={1.7} /></div>
              <h1 className="sr-only">{name(page)}</h1>
              <PageEditor key={page.id} doc={doc} page={page} rename={(title) => update({ title })} />
            </> : <button className="guest-new" onClick={() => openPage(createPage(doc).id)}>New page</button>}
          </div>
        </main>
      </div>
      <dialog className="guest-confirm" ref={confirm} aria-labelledby="guest-confirm-heading" onCancel={() => setPrompt(undefined)}>
        <h2 id="guest-confirm-heading">{prompt === "reset" ? "Reset guest workspace?" : "Delete this page?"}</h2>
        <p>{prompt === "reset" ? "This will replace all your local pages with the three sample pages." : "This will remove “" + (page ? name(page) : "") + "” from this browser."}</p>
        <div>
          <button type="button" onClick={() => { confirm.current?.close(); setPrompt(undefined); }}>Cancel</button>
          <button type="button" onClick={confirmAction}>{prompt === "reset" ? "Reset" : "Delete"}</button>
        </div>
      </dialog>
    </div>
  );
}
