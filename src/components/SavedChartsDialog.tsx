import { useState, type FormEvent } from "react";
import { Check, Copy, Disc3, FolderOpen, Link2, Loader2, Plus, Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { editLinkFor } from "@/components/EditLinkDialog";
import { parseEditLinkInput, type SavedChartEntry } from "@/lib/saved-charts";

function formatUpdated(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString();
}

export function SavedChartsDialog({
  open,
  onOpenChange,
  charts,
  activeId,
  origin,
  onOpenChart,
  onNewChart,
  onRemoveChart,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  charts: SavedChartEntry[];
  activeId: string | null;
  origin: string;
  onOpenChart: (link: { id: string; token: string }) => Promise<boolean>;
  onNewChart: () => void;
  onRemoveChart: (id: string) => void;
}) {
  const [linkInput, setLinkInput] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  async function handleSelect(entry: SavedChartEntry) {
    if (entry.id === activeId) {
      onOpenChange(false);
      return;
    }
    setLinkError(null);
    setOpeningId(entry.id);
    try {
      const ok = await onOpenChart({ id: entry.id, token: entry.token });
      if (ok) onOpenChange(false);
      else setLinkError("Couldn't open that chart. It may have been removed.");
    } finally {
      setOpeningId(null);
    }
  }

  async function handlePasteSubmit(e: FormEvent) {
    e.preventDefault();
    setLinkError(null);
    const parsed = parseEditLinkInput(linkInput);
    if (!parsed) {
      setLinkError("Paste a valid Crate private edit link (e.g. …/#edit=…).");
      return;
    }
    setOpeningId("paste");
    try {
      const ok = await onOpenChart(parsed);
      if (ok) {
        setLinkInput("");
        onOpenChange(false);
      } else {
        setLinkError("That edit link didn't work. Check that the full link was copied.");
      }
    } finally {
      setOpeningId(null);
    }
  }

  async function copyLink(entry: SavedChartEntry) {
    try {
      await navigator.clipboard.writeText(editLinkFor(origin, entry));
      setCopiedId(entry.id);
      setTimeout(() => setCopiedId((cur) => (cur === entry.id ? null : cur)), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <div className="flex items-center justify-between gap-3 pr-6">
            <DialogTitle className="flex items-center gap-2 font-display text-2xl font-normal">
              <FolderOpen className="h-5 w-5 text-primary" />
              My Charts
            </DialogTitle>
            <button
              type="button"
              onClick={() => {
                onNewChart();
                onOpenChange(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
            >
              <Plus className="h-3.5 w-3.5" />
              New chart
            </button>
          </div>
          <DialogDescription>
            Charts saved on this browser. Copy a chart&apos;s edit link to keep editing on another
            device.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
          {charts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
              No saved charts yet. Add an album to your chart and it will save here automatically.
            </div>
          ) : (
            charts.map((entry) => {
              const isCurrent = entry.id === activeId;
              const isOpening = openingId === entry.id;
              return (
                <div
                  key={entry.id}
                  className={`flex items-center gap-3 rounded-xl border p-2.5 transition-colors ${
                    isCurrent
                      ? "border-primary/50 bg-muted/60"
                      : "border-border bg-card/60 hover:bg-muted/40"
                  }`}
                >
                  <button
                    type="button"
                    disabled={openingId !== null}
                    onClick={() => void handleSelect(entry)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <div className="grid h-11 w-11 shrink-0 grid-cols-2 grid-rows-2 overflow-hidden rounded-md border border-border bg-background">
                      {entry.covers.length > 0 ? (
                        [0, 1, 2, 3].map((idx) =>
                          entry.covers[idx] ? (
                            <img
                              key={idx}
                              src={entry.covers[idx]}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div key={idx} className="bg-muted/40" />
                          ),
                        )
                      ) : (
                        <div className="col-span-2 row-span-2 flex items-center justify-center text-muted-foreground">
                          <Disc3 className="h-5 w-5" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-foreground">
                          {entry.title.trim() || "Untitled chart"}
                        </span>
                        {isCurrent && (
                          <span className="shrink-0 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-medium text-primary">
                            Editing
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {entry.albumCount} {entry.albumCount === 1 ? "album" : "albums"} ·{" "}
                        {formatUpdated(entry.updatedAt)}
                      </p>
                    </div>
                    {isOpening && <Loader2 className="h-4 w-4 shrink-0 animate-spin" />}
                  </button>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void copyLink(entry)}
                      title="Copy private edit link"
                      aria-label="Copy private edit link"
                      className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                      {copiedId === entry.id ? (
                        <Check className="h-4 w-4 text-primary" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </button>
                    {!isCurrent && (
                      <button
                        type="button"
                        onClick={() => onRemoveChart(entry.id)}
                        title="Remove from this browser's list"
                        aria-label="Remove from list"
                        className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <form onSubmit={handlePasteSubmit} className="space-y-2 border-t border-border pt-4">
          <label
            htmlFor="open-edit-link"
            className="flex items-center gap-1.5 text-xs uppercase tracking-widest text-muted-foreground"
          >
            <Link2 className="h-3.5 w-3.5" />
            Open from edit link
          </label>
          <div className="flex gap-2">
            <input
              id="open-edit-link"
              type="text"
              value={linkInput}
              onChange={(e) => {
                setLinkInput(e.target.value);
                if (linkError) setLinkError(null);
              }}
              placeholder="Paste a private edit link (…/#edit=…)"
              className="min-w-0 flex-1 rounded-lg border border-input bg-background px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-ring"
            />
            <button
              type="submit"
              disabled={openingId !== null || !linkInput.trim()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-secondary px-3.5 py-2 text-xs font-medium text-secondary-foreground hover:bg-secondary/80 disabled:opacity-50"
            >
              {openingId === "paste" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Open
            </button>
          </div>
          {linkError && (
            <p role="alert" className="text-xs text-destructive">
              {linkError}
            </p>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
