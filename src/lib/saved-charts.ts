export interface SavedChartEntry {
  id: string;
  token: string;
  title: string;
  albumCount: number;
  covers: string[];
  updatedAt: number;
}

const STORAGE_KEY = "crate-saved-charts-v1";
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const LINK_RE = new RegExp(`(?:#edit=)?(${UUID}):(${UUID})`, "i");

/** Parses a pasted private edit link, hash fragment, or id:token pair. */
export function parseEditLinkInput(raw: string): { id: string; token: string } | null {
  const m = LINK_RE.exec(raw.trim());
  return m ? { id: m[1]!, token: m[2]! } : null;
}

export function loadSavedCharts(): SavedChartEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (x): x is SavedChartEntry =>
          x && typeof x === "object" && typeof x.id === "string" && typeof x.token === "string",
      )
      .map((x) => ({
        id: x.id,
        token: x.token,
        title: typeof x.title === "string" ? x.title : "",
        albumCount: typeof x.albumCount === "number" ? x.albumCount : 0,
        covers: Array.isArray(x.covers)
          ? x.covers.filter((c): c is string => typeof c === "string").slice(0, 4)
          : [],
        updatedAt: typeof x.updatedAt === "number" ? x.updatedAt : Date.now(),
      }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

function writeSavedCharts(list: SavedChartEntry[]): SavedChartEntry[] {
  const sorted = [...list].sort((a, b) => b.updatedAt - a.updatedAt);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sorted));
  } catch {
    // ignore storage quota errors
  }
  return sorted;
}

export function upsertSavedChart(entry: SavedChartEntry): SavedChartEntry[] {
  const existing = loadSavedCharts().filter((c) => c.id !== entry.id);
  return writeSavedCharts([entry, ...existing]);
}

export function removeSavedChart(id: string): SavedChartEntry[] {
  const remaining = loadSavedCharts().filter((c) => c.id !== id);
  return writeSavedCharts(remaining);
}
