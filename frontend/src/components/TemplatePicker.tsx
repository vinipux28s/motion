import { PAGE_TEMPLATES, type PageTemplate } from "@/lib/page-templates";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface TemplatePickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (template: PageTemplate) => void;
}

export function TemplatePicker({ open, onOpenChange, onSelect }: TemplatePickerProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text)]">
        <DialogHeader>
          <DialogTitle>Choose a template</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-[var(--color-text-secondary)]">Choose a starting point. You can change every part of it.</p>
        <div className="grid grid-cols-2 gap-2 max-h-80 overflow-y-auto py-1">
          {PAGE_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              onClick={() => {
                onSelect(tpl);
                onOpenChange(false);
              }}
              className="flex items-start gap-3 rounded-md border border-[var(--color-border)]
                         p-3 text-left hover:bg-[var(--color-sidebar-hover)]
                         hover:border-[var(--color-accent)]/50 transition-colors cursor-pointer"
            >
              <span className="text-2xl shrink-0">{tpl.emoji}</span>
              <div className="min-w-0">
                <div className="text-sm font-medium text-[var(--color-text)] truncate">
                  {tpl.name}
                </div>
                <div className="text-xs text-[var(--color-text-muted)] line-clamp-2">
                  {tpl.description}
                </div>
              </div>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
