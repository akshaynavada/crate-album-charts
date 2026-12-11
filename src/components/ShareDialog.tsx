import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, Download, Image as ImageIcon, Link2, Loader2, RefreshCw, Share2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Cell } from "@/lib/chart-types";
import type { ResolvedTheme } from "@/lib/theme";
import { canvasBlob, imageFileName, renderChartImage, type ImageLabelMode } from "@/lib/chart-image";
import { useBackToClose } from "@/lib/use-back-to-close";

type Made = { canvas: HTMLCanvasElement; file: File; url: string; png?: Blob };

const LABEL_MODES: { id: ImageLabelMode; label: string; hint: string }[] = [
  { id: "under", label: "Captions", hint: "Show album and artist captions under each cover" },
  { id: "list", label: "Album list", hint: "Show the numbered album list below the grid" },
  { id: "none", label: "None", hint: "Covers only, without album or artist text" },
];

/**
 * Consolidated Share dialog: lets the creator copy/share the public listening link and
 * customize, copy, download, or share a generated image of the chart in one place.
 */
export function ShareDialog({
  open,
  onOpenChange,
  cells,
  title,
  theme,
  shareUrl,
  onPrepareLink,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  cells: Cell[];
  title: string;
  theme: ResolvedTheme;
  shareUrl?: string | undefined;
  onPrepareLink: () => Promise<string>;
}) {
  const hasAlbum = cells.some(Boolean);
  const [link, setLink] = useState(shareUrl ?? "");
  const [savingLink, setSavingLink] = useState(false);
  const [linkError, setLinkError] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

  const [labelMode, setLabelMode] = useState<ImageLabelMode>("under");
  const [made, setMade] = useState<Made | null>(null);
  const [rendering, setRendering] = useState(false);
  const [failed, setFailed] = useState(false);
  const [imageCopied, setImageCopied] = useState(false);
  const [copyUnsupported, setCopyUnsupported] = useState(false);

  const madeUrlRef = useRef("");
  const prepareRef = useRef(onPrepareLink);
  prepareRef.current = onPrepareLink;

  useBackToClose(open, () => onOpenChange(false));

  const prepareLink = useCallback(() => {
    let cancelled = false;
    setSavingLink(true);
    setLinkError(false);
    prepareRef
      .current()
      .then((url) => {
        if (cancelled) return;
        setLink(url);
        setSavingLink(false);
      })
      .catch(() => {
        if (cancelled) return;
        setLinkError(true);
        setSavingLink(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Reset transient state and sync the public link each time the dialog opens.
  useEffect(() => {
    if (!open) return;
    setLink(shareUrl ?? "");
    setLinkCopied(false);
    setImageCopied(false);
    setCopyUnsupported(false);
    setFailed(false);
    setLabelMode("under");
    return prepareLink();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Render the chart image when opened or when the label mode changes.
  useEffect(() => {
    if (!open || !hasAlbum) {
      if (!open && madeUrlRef.current) {
        URL.revokeObjectURL(madeUrlRef.current);
        madeUrlRef.current = "";
        setMade(null);
      }
      return;
    }

    let cancelled = false;
    setRendering(true);
    setFailed(false);
    setImageCopied(false);
    setCopyUnsupported(false);

    (async () => {
      try {
        const canvas = await renderChartImage({
          cells,
          title,
          theme,
          labelMode,
        });
        const blob = await canvasBlob(canvas, "image/jpeg");
        if (cancelled) return;
        const nextUrl = URL.createObjectURL(blob);
        if (madeUrlRef.current) URL.revokeObjectURL(madeUrlRef.current);
        madeUrlRef.current = nextUrl;
        const nextMade: Made = {
          canvas,
          url: nextUrl,
          file: new File([blob], imageFileName(title), { type: "image/jpeg" }),
        };
        setMade(nextMade);
        setRendering(false);
        // Pre-encode a PNG in the background so ClipboardItem gets a ready Blob synchronously on tap
        // (mobile browsers often reject Promise<Blob> or lose the tap gesture while encoding).
        canvasBlob(canvas, "image/png")
          .then((png) => {
            if (!cancelled) setMade((cur) => (cur && cur.url === nextUrl ? { ...cur, png } : cur));
          })
          .catch(() => {});
      } catch {
        if (!cancelled) {
          setFailed(true);
          setRendering(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
    // Re-render only when open, labelMode, or hasAlbum changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, hasAlbum, labelMode]);

  useEffect(() => {
    return () => {
      if (madeUrlRef.current) URL.revokeObjectURL(madeUrlRef.current);
    };
  }, []);

  const canShareLink = !!link && typeof navigator !== "undefined" && typeof navigator.share === "function";
  const canShareImage = !!made && typeof navigator !== "undefined" && !!navigator.canShare?.({ files: [made.file] });
  const canCopyImage =
    typeof window !== "undefined" &&
    "ClipboardItem" in window &&
    typeof navigator !== "undefined" &&
    typeof navigator.clipboard?.write === "function" &&
    (typeof ClipboardItem.supports !== "function" || ClipboardItem.supports("image/png"));

  const copyLink = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {}
  };

  const shareLinkNative = async () => {
    if (!link) return;
    try {
      await navigator.share({ title: title || "My album chart", url: link });
    } catch {}
  };

  const shareImage = async () => {
    if (!made) return;
    try {
      await navigator.share({
        files: [made.file],
        title: title || "My album chart",
        ...(link ? { text: link } : {}),
      });
    } catch {}
  };

  const downloadImage = () => {
    if (!made) return;
    const a = document.createElement("a");
    a.href = made.url;
    a.download = made.file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const copyImage = async () => {
    if (!made) return;
    setCopyUnsupported(false);
    try {
      // Pass the pre-encoded PNG Blob synchronously when ready (works on both desktop and mobile);
      // fall back to a Promise<Blob> only if tapped before the background PNG finishes.
      const pngData = made.png ?? canvasBlob(made.canvas, "image/png");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": pngData })]);
      setImageCopied(true);
      setTimeout(() => setImageCopied(false), 2000);
    } catch {
      setCopyUnsupported(true);
    }
  };

  const btn = "flex items-center justify-center gap-2 rounded-full px-3.5 py-2 text-sm disabled:opacity-50";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-sm:top-[calc(50%-1.75rem)] max-sm:max-h-[calc(100dvh-6rem)] max-sm:overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Share chart</DialogTitle>
          <DialogDescription>
            Share a listening link or save an image to post anywhere.
          </DialogDescription>
        </DialogHeader>

        {/* Share link section */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              <Link2 className="h-3.5 w-3.5" />
              Link
            </span>
            {savingLink && link && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <Loader2 className="h-3 w-3 animate-spin" />
                Updating…
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <input
              readOnly
              value={link || (linkError ? "Couldn't create share link" : "Creating link…")}
              onFocus={(e) => {
                if (link) e.target.select();
              }}
              aria-label="Share link"
              className="min-w-0 flex-1 truncate rounded-lg border border-input bg-muted/50 px-3 py-2 font-mono text-xs outline-none focus:ring-2 focus:ring-ring"
            />
            {linkError ? (
              <button
                type="button"
                onClick={prepareLink}
                className={`${btn} shrink-0 border border-border hover:bg-muted`}
              >
                <RefreshCw className="h-4 w-4" />
                Retry
              </button>
            ) : (
              <button
                type="button"
                onClick={copyLink}
                disabled={!link}
                className={`${btn} shrink-0 bg-primary font-medium text-primary-foreground hover:bg-primary/90`}
              >
                {linkCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {linkCopied ? "Copied" : "Copy link"}
              </button>
            )}
            {canShareLink && (
              <button
                type="button"
                onClick={shareLinkNative}
                aria-label="Share link"
                title="Share link"
                className={`${btn} shrink-0 border border-border px-2.5 hover:bg-muted`}
              >
                <Share2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Share image section */}
        <div className="space-y-3 border-t border-border pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              <ImageIcon className="h-3.5 w-3.5" />
              Chart image
            </span>
            {hasAlbum && (
              <div role="radiogroup" aria-label="Album labels on image" className="flex items-center gap-1 text-xs">
                {LABEL_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={labelMode === m.id}
                    title={m.hint}
                    onClick={() => setLabelMode(m.id)}
                    className={`rounded-full border px-2.5 py-1 transition-colors ${
                      labelMode === m.id
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {hasAlbum ? (
            <>
              <div className="relative grid max-h-[42vh] min-h-36 place-items-center overflow-hidden rounded-lg border border-border bg-muted/40">
                {made ? (
                  <>
                    <img
                      src={made.url}
                      alt="Preview of the chart image"
                      className={`max-h-[42vh] w-auto object-contain transition-opacity ${rendering ? "opacity-50" : "opacity-100"}`}
                    />
                    {rendering && (
                      <div className="absolute flex items-center gap-2 rounded-full bg-background/90 px-3 py-1.5 text-xs text-muted-foreground shadow">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Updating…
                      </div>
                    )}
                  </>
                ) : failed ? (
                  <p className="p-6 text-center text-sm text-muted-foreground">
                    Couldn't make the image. Try again in a moment.
                  </p>
                ) : (
                  <p className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Making your image…
                  </p>
                )}
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                {canCopyImage && (
                  <button
                    type="button"
                    onClick={copyImage}
                    disabled={!made || rendering}
                    className={`${btn} border border-border hover:bg-muted`}
                  >
                    {imageCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    {imageCopied ? "Copied" : "Copy image"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={downloadImage}
                  disabled={!made || rendering}
                  className={`${btn} ${
                    canShareImage
                      ? "border border-border hover:bg-muted"
                      : "bg-primary font-medium text-primary-foreground hover:bg-primary/90"
                  }`}
                >
                  <Download className="h-4 w-4" />
                  Download
                </button>
                {canShareImage && (
                  <button
                    type="button"
                    onClick={shareImage}
                    disabled={!made || rendering}
                    className={`${btn} bg-primary font-medium text-primary-foreground hover:bg-primary/90`}
                  >
                    <Share2 className="h-4 w-4" />
                    Share image
                  </button>
                )}
              </div>
              {copyUnsupported && (
                <p className="text-right text-xs text-muted-foreground">
                  This browser doesn't allow copying images directly—long-press the preview or use{" "}
                  {canShareImage ? "Share image" : "Download"}.
                </p>
              )}
            </>
          ) : (
            <p className="rounded-lg border border-dashed border-border bg-muted/30 p-5 text-center text-sm text-muted-foreground">
              Add at least one album to create a shareable image.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
