import * as Y from "yjs";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function textOf(node: Y.XmlElement | Y.XmlText): string {
  if (node instanceof Y.XmlText) {
    return node.toDelta().map((part: { insert: unknown }) => typeof part.insert === "string" ? part.insert : "").join("");
  }
  return node.toArray().map(child => textOf(child as Y.XmlElement | Y.XmlText)).join(" ");
}

export function extractBlockTexts(state: Uint8Array): { blockId: string; textContent: string }[] {
  const doc = new Y.Doc();
  try {
    Y.applyUpdate(doc, state);
    return doc.getXmlFragment("prosemirror").toArray()
      .filter((node): node is Y.XmlElement => node instanceof Y.XmlElement)
      .map(node => ({ blockId: node.getAttribute("id") ?? "", textContent: textOf(node).trim() }))
      .filter(block => uuid.test(block.blockId));
  } finally {
    doc.destroy();
  }
}
