/**
 * ImportDialog — Modal to import content from Markdown, HTML, or plain text files.
 * Reads file via browser FileReader and converts to TipTap-compatible HTML.
 */
import { useState, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Upload, FileText, FileCode2, File, X, AlertCircle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface ImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called with the imported HTML content */
  onImport: (html: string, fileName: string) => void;
}

type FileFormat = "markdown" | "html" | "text" | "unknown";

function detectFormat(file: File): FileFormat {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (["md", "markdown", "mdx"].includes(ext)) return "markdown";
  if (["html", "htm"].includes(ext)) return "html";
  if (["txt", "text"].includes(ext)) return "text";
  // Try by MIME
  if (file.type.includes("markdown")) return "markdown";
  if (file.type.includes("html")) return "html";
  if (file.type.startsWith("text/")) return "text";
  return "unknown";
}

/** Very simple Markdown → HTML converter (handles common elements) */
function markdownToHtml(md: string): string {
  let html = md;

  // Code blocks (fenced)
  html = html.replace(/```(\w*)\n([\s\S]*?)```/g, (_match, lang, code) => {
    return `<pre><code class="language-${lang || "plaintext"}">${escapeHtml(code.trimEnd())}</code></pre>`;
  });

  // Inline code
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");

  // Headings
  html = html.replace(/^######\s+(.+)$/gm, "<h6>$1</h6>");
  html = html.replace(/^#####\s+(.+)$/gm, "<h5>$1</h5>");
  html = html.replace(/^####\s+(.+)$/gm, "<h4>$1</h4>");
  html = html.replace(/^###\s+(.+)$/gm, "<h3>$1</h3>");
  html = html.replace(/^##\s+(.+)$/gm, "<h2>$1</h2>");
  html = html.replace(/^#\s+(.+)$/gm, "<h1>$1</h1>");

  // Horizontal rules
  html = html.replace(/^---+$/gm, "<hr>");

  // Blockquotes
  html = html.replace(/^>\s+(.+)$/gm, "<blockquote><p>$1</p></blockquote>");

  // Unordered lists
  html = html.replace(/^[-*]\s+(.+)$/gm, "<li>$1</li>");
  html = html.replace(/((?:<li>.*<\/li>\n?)+)/g, "<ul>$1</ul>");

  // Ordered lists
  html = html.replace(/^\d+\.\s+(.+)$/gm, "<li>$1</li>");

  // Task lists
  html = html.replace(
    /^[-*]\s+\[([xX ])\]\s+(.+)$/gm,
    (_m, checked, text) => {
      const isChecked = checked.toLowerCase() === "x";
      return `<li data-type="taskItem" data-checked="${isChecked}"><label><input type="checkbox" ${isChecked ? "checked" : ""}>${text}</label></li>`;
    },
  );

  // Images
  html = html.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img alt="$1" src="$2">');

  // Links
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');

  // Bold
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/__(.+?)__/g, "<strong>$1</strong>");

  // Italic
  html = html.replace(/\*(.+?)\*/g, "<em>$1</em>");
  html = html.replace(/_(.+?)_/g, "<em>$1</em>");

  // Strikethrough
  html = html.replace(/~~(.+?)~~/g, "<s>$1</s>");

  // Paragraphs: wrap lines that aren't already HTML tags
  html = html
    .split("\n\n")
    .map((block) => {
      const trimmed = block.trim();
      if (!trimmed) return "";
      if (trimmed.startsWith("<")) return trimmed;
      return `<p>${trimmed.replace(/\n/g, "<br>")}</p>`;
    })
    .join("\n");

  return html;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function plainTextToHtml(text: string): string {
  return text
    .split("\n\n")
    .map((para) => para.trim())
    .filter(Boolean)
    .map((para) => `<p>${escapeHtml(para).replace(/\n/g, "<br>")}</p>`)
    .join("\n");
}

export function ImportDialog({ open, onOpenChange, onImport }: ImportDialogProps) {
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const processFile = useCallback(
    async (file: File) => {
      setError(null);
      setProcessing(true);

      try {
        const format = detectFormat(file);
        const text = await file.text();

        let html: string;
        switch (format) {
          case "markdown":
            html = markdownToHtml(text);
            break;
          case "html":
            html = text;
            break;
          case "text":
            html = plainTextToHtml(text);
            break;
          default:
            // Try as markdown
            html = markdownToHtml(text);
            break;
        }

        onImport(html, file.name);
        onOpenChange(false);
      } catch (err) {
        setError(`Failed to import: ${err instanceof Error ? err.message : "Unknown error"}`);
      } finally {
        setProcessing(false);
      }
    },
    [onImport, onOpenChange],
  );

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) void processFile(file);
      // Reset input
      if (inputRef.current) inputRef.current.value = "";
    },
    [processFile],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const file = e.dataTransfer.files?.[0];
      if (file) void processFile(file);
    },
    [processFile],
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Upload size={18} />
            Import Content
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          <p className="text-sm text-[var(--color-text-secondary)]">
            Import from Markdown, HTML, or plain text files. Content will be
            appended to the current page.
          </p>

          {/* Drop zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            role="button" tabIndex={0} aria-label="Choose a file to import" aria-disabled={processing}
            onKeyDown={event => { if (!processing && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); inputRef.current?.click(); } }}
            onClick={() => { if (!processing) inputRef.current?.click(); }}
            className={cn(
              "flex flex-col items-center justify-center gap-3 rounded-md border border-dashed p-8",
              "cursor-pointer transition-all",
              dragOver
                ? "border-[var(--color-accent)] bg-[var(--color-accent)]/5"
                : "border-[var(--color-border)] hover:border-[var(--color-border-hover)] hover:bg-[var(--color-surface)]",
            )}
          >
            <Upload
              size={28}
              className={cn(
                "transition-colors",
                dragOver
                  ? "text-[var(--color-accent)]"
                  : "text-[var(--color-text-muted)]",
              )}
            />
            <div className="text-center">
              <p className="text-sm font-medium text-[var(--color-text)]">
                {processing ? "Processing..." : "Drop a file here or click to browse"}
              </p>
              <p className="text-xs text-[var(--color-text-muted)] mt-1">
                .md, .html, .txt supported
              </p>
            </div>
          </div>

          <input
            ref={inputRef}
            type="file"
            accept=".md,.markdown,.mdx,.html,.htm,.txt,.text"
            onChange={handleFileSelect}
            className="hidden"
          />

          {/* Supported formats */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { icon: FileText, label: "Markdown", ext: ".md" },
              { icon: FileCode2, label: "HTML", ext: ".html" },
              { icon: File, label: "Plain text", ext: ".txt" },
            ].map((fmt) => (
              <div
                key={fmt.ext}
                className="flex items-center gap-2 rounded-md border border-[var(--color-border)]
                           p-2 text-xs text-[var(--color-text-secondary)]"
              >
                <fmt.icon size={14} className="text-[var(--color-text-muted)]" />
                <div>
                  <div className="font-medium">{fmt.label}</div>
                  <div className="text-[var(--color-text-muted)]">{fmt.ext}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Error */}
          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                role="alert"
                className="flex items-center gap-2 rounded-md bg-red-500/10 border border-red-500/20 p-3"
              >
                <AlertCircle size={14} className="text-red-400 shrink-0" />
                <p className="text-xs text-red-400">{error}</p>
                <button
                  onClick={() => setError(null)}
                  className="ml-auto text-red-400/60 hover:text-red-400 cursor-pointer"
                >
                  <X size={12} />
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </DialogContent>
    </Dialog>
  );
}
