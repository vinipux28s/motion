import assert from "node:assert/strict";
import test from "node:test";
import * as Y from "yjs";
import { extractBlockTexts } from "./embedding-text.js";

test("extracts a persisted ProseMirror block without XML markup", () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const doc = new Y.Doc();
  const block = new Y.XmlElement("paragraph");
  block.setAttribute("id", id);
  const text = new Y.XmlText();
  text.insert(0, "Hello vectors");
  block.insert(0, [text]);
  doc.getXmlFragment("prosemirror").insert(0, [block]);

  assert.deepEqual(extractBlockTexts(Y.encodeStateAsUpdate(doc)), [
    { blockId: id, textContent: "Hello vectors" },
  ]);
  doc.destroy();
});

test("includes nested text and ignores nodes without block IDs", () => {
  const id = "22222222-2222-4222-8222-222222222222";
  const doc = new Y.Doc();
  const block = new Y.XmlElement("toggle");
  block.setAttribute("id", id);
  const nested = new Y.XmlElement("paragraph");
  const text = new Y.XmlText();
  text.insert(0, "Nested text");
  nested.insert(0, [text]);
  block.insert(0, [nested]);
  doc.getXmlFragment("prosemirror").insert(0, [block, new Y.XmlElement("paragraph")]);

  assert.deepEqual(extractBlockTexts(Y.encodeStateAsUpdate(doc)), [
    { blockId: id, textContent: "Nested text" },
  ]);
  doc.destroy();
});
