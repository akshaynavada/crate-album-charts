import { useState } from "react";
import { Bookmark, Check, Copy, Download, Mail } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/*
 * Private edit links bring a chart back on any device without an account: /#edit=<chart id>:<edit key>.
 * The key sits in the URL fragment, so it is never sent to the server in the page request or logged.
 */
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
export const editLinkFor = (origin: string, info: { id: string; token: string }) =>
  `${origin}/#edit=${info.id}:${info.token}`;
export function readEditLink(hash: string): { id: string; token: string } | null {
  const m = new RegExp(`^#edit=(${UUID}):(${UUID})$`, "i").exec(hash);
  return m ? { id: m[1]!, token: m[2]! } : null;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === '"' ? "&quot;" : "&#39;",
  );
}

function downloadShortcut(url: string, title?: string) {
  const label = (title?.trim() || "My Crate Chart").slice(0, 80);
  const slug =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "crate-chart";
  const safeUrl = escapeHtml(url);
  const safeLabel = escapeHtml(label);
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta http-equiv="refresh" content="0;url=${safeUrl}" />
<title>Edit ${safeLabel} — Crate</title>
</head>
<body style="font-family:system-ui,sans-serif;padding:2rem;background:#111;color:#eee">
<p>Opening your Crate editing page for <strong>${safeLabel}</strong>…</p>
<p><a href="${safeUrl}" style="color:#fff">Click here if it doesn't open automatically.</a></p>
<script>window.location.replace(${JSON.stringify(url)});</script>
</body>
</html>`;
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = `${slug}-edit-link.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export function EditLinkDialog({
  open,
  onOpenChange,
  url,
  title,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  url: string;
  title?: string;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const chartName = title?.trim() || "My Crate chart";
  const mail = `mailto:?subject=${encodeURIComponent(`Edit link: ${chartName}`)}&body=${encodeURIComponent(
    `Open this private link to keep editing "${chartName}" on Crate:\n\n${url}`,
  )}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-2xl font-normal">
            <Bookmark className="h-5 w-5 text-primary" />
            Save your editing page
          </DialogTitle>
          <DialogDescription>
            Changes auto-save online and stay in <strong>My Charts</strong> on this browser. Save
            this private link to reopen and edit your chart from any device, or if you clear browser
            data.
          </DialogDescription>
        </DialogHeader>
        <input
          readOnly
          value={url}
          onFocus={(e) => e.target.select()}
          aria-label="Private edit link"
          className="w-full truncate rounded-lg border border-input bg-muted/50 px-3 py-2 font-mono text-xs outline-none focus:ring-2 focus:ring-ring"
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={copy}
            className="flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? "Copied" : "Copy edit link"}
          </button>
          <a
            href={mail}
            className="flex items-center gap-2 rounded-full border border-border px-3.5 py-2 text-sm hover:bg-muted"
          >
            <Mail className="h-4 w-4" />
            Email link
          </a>
          <button
            type="button"
            onClick={() => downloadShortcut(url, title)}
            title="Download a clickable shortcut file to your device"
            className="flex items-center gap-2 rounded-full border border-border px-3.5 py-2 text-sm hover:bg-muted"
          >
            <Download className="h-4 w-4" />
            Save file
          </button>
        </div>
        <p className="text-xs text-muted-foreground">
          Keep this link private: anyone who opens it can edit your chart. Use{" "}
          <strong>Share</strong> for a read-only listening link.
        </p>
      </DialogContent>
    </Dialog>
  );
}
