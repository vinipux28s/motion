/**
 * HTML → Markdown converter for TipTap editor content.
 * Lightweight, zero-dependency. Handles the block types we support.
 */

export function htmlToMarkdown(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  return processNodes(doc.body.childNodes).trim();
}

function processNodes(nodes: NodeListOf<ChildNode>): string {
  let md = "";
  nodes.forEach((node) => {
    md += processNode(node);
  });
  return md;
}

function processNode(node: ChildNode): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent ?? "";
  }

  if (node.nodeType !== Node.ELEMENT_NODE) return "";

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  const children = () => processNodes(el.childNodes);

  switch (tag) {
    case "h1":
      return `# ${children()}\n\n`;
    case "h2":
      return `## ${children()}\n\n`;
    case "h3":
      return `### ${children()}\n\n`;
    case "p":
      return `${children()}\n\n`;
    case "br":
      return "\n";
    case "strong":
    case "b":
      return `**${children()}**`;
    case "em":
    case "i":
      return `*${children()}*`;
    case "u":
      return `<u>${children()}</u>`;
    case "s":
    case "del":
      return `~~${children()}~~`;
    case "code":
      if (el.parentElement?.tagName.toLowerCase() === "pre") {
        return children();
      }
      return `\`${children()}\``;
    case "pre": {
      const codeEl = el.querySelector("code");
      const lang = codeEl?.className?.replace("language-", "") || "";
      const code = codeEl?.textContent ?? el.textContent ?? "";
      return `\`\`\`${lang}\n${code}\n\`\`\`\n\n`;
    }
    case "blockquote":
      return children()
        .split("\n")
        .map((line) => `> ${line}`)
        .join("\n") + "\n\n";
    case "ul": {
      if (el.dataset.type === "taskList") {
        return processTaskList(el);
      }
      return processUL(el, 0) + "\n";
    }
    case "ol":
      return processOL(el, 0) + "\n";
    case "li":
      return children();
    case "hr":
      return "---\n\n";
    case "a": {
      const href = el.getAttribute("href") ?? "";
      return `[${children()}](${href})`;
    }
    case "img": {
      const src = el.getAttribute("src") ?? "";
      const alt = el.getAttribute("alt") ?? "";
      return `![${alt}](${src})\n\n`;
    }
    case "table":
      return processTable(el) + "\n";
    case "mark":
      return `==${children()}==`;
    case "details": {
      const summary = el.querySelector("summary");
      const summaryText = summary ? processNodes(summary.childNodes) : "Toggle";
      const content = Array.from(el.childNodes)
        .filter((n) => (n as HTMLElement).tagName?.toLowerCase() !== "summary")
        .map((n) => processNode(n))
        .join("");
      return `<details>\n<summary>${summaryText}</summary>\n\n${content}\n</details>\n\n`;
    }
    case "summary":
      return ""; // handled by details
    case "div": {
      if (el.dataset.type === "callout") {
        const emoji = el.querySelector(".callout-emoji")?.textContent ?? "💡";
        const content = el.querySelector(".callout-content");
        const text = content ? processNodes(content.childNodes) : children();
        return `> ${emoji} ${text.trim()}\n\n`;
      }
      return children();
    }
    case "span":
      return children();
    default:
      return children();
  }
}

function processUL(ul: HTMLElement, indent: number): string {
  const lines: string[] = [];
  ul.querySelectorAll(":scope > li").forEach((li) => {
    const prefix = "  ".repeat(indent) + "- ";
    const nested = li.querySelector(":scope > ul, :scope > ol");
    const inlineContent = Array.from(li.childNodes)
      .filter((n) => {
        const t = (n as HTMLElement).tagName?.toLowerCase();
        return t !== "ul" && t !== "ol";
      })
      .map((n) => processNode(n))
      .join("")
      .trim();
    lines.push(prefix + inlineContent);
    if (nested) {
      const nestedTag = nested.tagName.toLowerCase();
      if (nestedTag === "ul") {
        lines.push(processUL(nested as HTMLElement, indent + 1));
      } else {
        lines.push(processOL(nested as HTMLElement, indent + 1));
      }
    }
  });
  return lines.join("\n") + "\n";
}

function processOL(ol: HTMLElement, indent: number): string {
  const lines: string[] = [];
  let idx = 1;
  ol.querySelectorAll(":scope > li").forEach((li) => {
    const prefix = "  ".repeat(indent) + `${idx}. `;
    const nested = li.querySelector(":scope > ul, :scope > ol");
    const inlineContent = Array.from(li.childNodes)
      .filter((n) => {
        const t = (n as HTMLElement).tagName?.toLowerCase();
        return t !== "ul" && t !== "ol";
      })
      .map((n) => processNode(n))
      .join("")
      .trim();
    lines.push(prefix + inlineContent);
    idx++;
    if (nested) {
      const nestedTag = nested.tagName.toLowerCase();
      if (nestedTag === "ul") {
        lines.push(processUL(nested as HTMLElement, indent + 1));
      } else {
        lines.push(processOL(nested as HTMLElement, indent + 1));
      }
    }
  });
  return lines.join("\n") + "\n";
}

function processTaskList(ul: HTMLElement): string {
  const lines: string[] = [];
  ul.querySelectorAll(":scope > li").forEach((li) => {
    const checked = li.getAttribute("data-checked") === "true";
    const text = processNodes(li.childNodes).trim();
    lines.push(`- [${checked ? "x" : " "}] ${text}`);
  });
  return lines.join("\n") + "\n\n";
}

function processTable(table: HTMLElement): string {
  const rows: string[][] = [];
  table.querySelectorAll("tr").forEach((tr) => {
    const cells: string[] = [];
    tr.querySelectorAll("th, td").forEach((cell) => {
      cells.push(processNodes(cell.childNodes).trim().replace(/\|/g, "\\|"));
    });
    rows.push(cells);
  });

  if (rows.length === 0) return "";

  const colCount = Math.max(...rows.map((r) => r.length));
  const padded = rows.map((r) => {
    while (r.length < colCount) r.push("");
    return r;
  });

  const lines: string[] = [];
  lines.push("| " + padded[0].join(" | ") + " |");
  lines.push("| " + padded[0].map(() => "---").join(" | ") + " |");
  for (let i = 1; i < padded.length; i++) {
    lines.push("| " + padded[i].join(" | ") + " |");
  }

  return lines.join("\n") + "\n";
}
