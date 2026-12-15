import { generateJSON, getSchema, type JSONContent } from "@tiptap/core";
import { StarterKit } from "@tiptap/starter-kit";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { prosemirrorJSONToYXmlFragment, yXmlFragmentToProsemirrorJSON } from "@tiptap/y-tiptap";
import * as Y from "yjs";

// The web sample has no user ID, token, server provider or shared cloud room.
// Its Yjs snapshot lives under one key on this origin.
export const snapshotKey = "motion.guest.v1";
export const extensions = [
  StarterKit.configure({ undoRedo: false, link: false }),
  TaskList,
  TaskItem.configure({ nested: true }),
];

const schema = getSchema(extensions);
export type Page = { id: string; title: string; favorite: boolean; icon: "book" | "plan" | "code" | "note" };

const samples = [
  {
    title: "Welcome to Motion",
    icon: "book",
    content: `
      <p>This is your own guest workspace. Click anywhere to edit this page, or create a blank one in the sidebar.</p>
      <h2>Try it out</h2>
      <ul data-type="taskList">
        <li data-type="taskItem" data-checked="true"><p>Open a workspace without signing up</p></li>
        <li data-type="taskItem"><p>Check off this task</p></li>
        <li data-type="taskItem"><p>Select a few words and make them <strong>bold</strong></p></li>
        <li data-type="taskItem"><p>Add a note to the project plan</p></li>
      </ul>
      <h2>One page, two tabs</h2>
      <p>Open this workspace in a second tab in the same browser. Edit either copy and watch the changes appear in the other one. Yjs merges the edits locally.</p>
      <blockquote><p>Your notes stay in this browser. You can keep writing if you lose your connection. Download a text copy before clearing your site data.</p></blockquote>
    `,
  },
  {
    title: "Project plan",
    icon: "plan",
    content: `
      <p>A short checklist for shipping a small editor update.</p>
      <h2>Before release</h2>
      <ul data-type="taskList">
        <li data-type="taskItem" data-checked="true"><p>Sketch the new toolbar</p></li>
        <li data-type="taskItem"><p>Test editing in two windows</p></li>
        <li data-type="taskItem"><p>Try the keyboard shortcuts on a laptop</p></li>
      </ul>
      <h2>Notes</h2><p>What changed after the first round of testing?</p>
    `,
  },
  {
    title: "How local sync works",
    icon: "code",
    content: `
      <p>Motion’s desktop app saves documents in SQLite. This browser workspace uses the same Tiptap and Yjs editing tools with a smaller, browser-only storage layer.</p>
      <h2>From keypress to update</h2>
      <ol>
        <li><p>Tiptap updates the current document.</p></li>
        <li><p>Yjs merges the change into a shared document fragment.</p></li>
        <li><p>The browser saves a compact snapshot and signals other open tabs on this device.</p></li>
      </ol>
      <pre><code>const update = Y.encodeStateAsUpdate(firstTab)
Y.applyUpdate(secondTab, update)</code></pre>
      <p>Each update has an identity. Applying the same change twice leaves the document intact, so tabs can catch up without duplicating text.</p>
    `,
  },
] as const;

export function createPage(doc: Y.Doc, title = "", icon: Page["icon"] = "note", content = "<p></p>") {
  const page: Page = { id: crypto.randomUUID(), title, icon, favorite: icon === "book" };
  doc.transact(() => {
    doc.getMap<Page>("pages").set(page.id, page);
    prosemirrorJSONToYXmlFragment(schema, generateJSON(content, extensions), doc.getXmlFragment(page.id));
  });
  return page;
}

export function resetPages(doc: Y.Doc) {
  let first = "";
  doc.transact(() => {
    const pages = doc.getMap<Page>("pages");
    for (const id of pages.keys()) {
      const body = doc.getXmlFragment(id);
      body.delete(0, body.length);
    }
    pages.clear();
    for (const sample of samples) {
      const page = createPage(doc, sample.title, sample.icon, sample.content);
      if (!first) first = page.id;
    }
  });
  return first;
}

function readText(node: JSONContent): string {
  return node.text ?? node.content?.map(readText).join(node.type === "paragraph" ? "" : "\n") ?? "";
}

export function bodyText(doc: Y.Doc, id: string) {
  return readText(yXmlFragmentToProsemirrorJSON(doc.getXmlFragment(id)));
}

function decode(value: string) {
  return Uint8Array.from(atob(value), character => character.charCodeAt(0));
}

export function loadWorkspace() {
  let doc = new Y.Doc();
  let failed = false;
  try {
    const stored = localStorage.getItem(snapshotKey);
    if (stored) Y.applyUpdate(doc, decode(stored));
  } catch {
    // Don't overwrite an unreadable snapshot with the starter documents.
    doc.destroy();
    doc = new Y.Doc();
    failed = true;
  }
  if (!doc.getMap("pages").size) resetPages(doc);
  return { doc, failed };
}

export function applySnapshot(doc: Y.Doc, value: string) {
  Y.applyUpdate(doc, decode(value), snapshotKey);
}

export function persist(doc: Y.Doc) {
  const state = Y.encodeStateAsUpdate(doc);
  const bytes = [];
  for (let i = 0; i < state.length; i += 8192) {
    bytes.push(String.fromCharCode(...state.subarray(i, i + 8192)));
  }
  const value = btoa(bytes.join(""));
  if (value !== localStorage.getItem(snapshotKey)) localStorage.setItem(snapshotKey, value);
}
