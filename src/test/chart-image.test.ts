import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderChartImage } from "@/lib/chart-image";
import { DEFAULT_THEME, resolveTheme } from "@/lib/theme";
import type { Cell } from "@/lib/chart-types";

type FillTextCall = { text: string; x: number; y: number };

function mockCanvasEnvironment() {
  const fillTextCalls: FillTextCall[] = [];
  const createContext = () => ({
    font: "",
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    lineCap: "butt",
    textBaseline: "top",
    textAlign: "left",
    filter: "none",
    globalCompositeOperation: "source-over",
    globalAlpha: 1,
    shadowColor: "",
    shadowBlur: 0,
    shadowOffsetY: 0,
    scale: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    roundRect: vi.fn(),
    clip: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    measureText: vi.fn((text: string) => ({ width: text.length * 10 })),
    fillText: vi.fn((text: string, x: number, y: number) => {
      fillTextCalls.push({ text, x, y });
    }),
  });

  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    (() => createContext()) as unknown as typeof HTMLCanvasElement.prototype.getContext,
  );

  // Trigger image onerror immediately so loadCover resolves cleanly in jsdom without network calls.
  class MockImage {
    crossOrigin = "";
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(_v: string) {
      queueMicrotask(() => this.onerror?.());
    }
  }
  vi.stubGlobal("Image", MockImage);
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: { load: vi.fn(() => Promise.resolve([])) },
  });

  return { fillTextCalls };
}

const sampleCells: Cell[] = [
  { album: { id: 1, name: "In Verses", artist: "Karnivool", art: "https://example.com/100x100bb.jpg" } },
  { album: { id: 2, name: "Anemoia", artist: "Northlane", art: "https://example.com/100x100bb.jpg" } },
];

describe("renderChartImage", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("places the Crate logo at the top-left above the title and omits the bottom link", async () => {
    const { fillTextCalls } = mockCanvasEnvironment();
    const theme = resolveTheme(DEFAULT_THEME);

    await renderChartImage({
      cells: sampleCells,
      title: "My 2026",
      theme,
      labelMode: "none",
      link: "https://crate-album-charts.lovable.app/c/test-id",
    });

    const crateLogo = fillTextCalls.find((c) => c.text === "Crate");
    const titleCall = fillTextCalls.find((c) => c.text === "My 2026");
    expect(crateLogo).toBeDefined();
    expect(titleCall).toBeDefined();
    expect(crateLogo!.y).toBeLessThan(titleCall!.y);
    expect(crateLogo!.x).toBeLessThan(titleCall!.x);
    expect(fillTextCalls.some((c) => c.text.includes("crate-album-charts.lovable.app"))).toBe(false);
  });

  it("omits album and artist text entirely when labelMode is 'none'", async () => {
    const { fillTextCalls } = mockCanvasEnvironment();
    const theme = resolveTheme(DEFAULT_THEME);

    await renderChartImage({
      cells: sampleCells,
      title: "My 2026",
      theme,
      labelMode: "none",
    });

    const texts = fillTextCalls.map((c) => c.text);
    expect(texts.some((t) => t.includes("Karnivool"))).toBe(false);
    expect(texts.some((t) => t.includes("In Verses"))).toBe(false);
    expect(texts.some((t) => t.includes("Northlane"))).toBe(false);
  });

  it("draws album and artist underneath each cover without the bottom list when labelMode is 'under'", async () => {
    const { fillTextCalls } = mockCanvasEnvironment();
    const theme = resolveTheme(DEFAULT_THEME);

    const underCanvas = await renderChartImage({
      cells: sampleCells,
      title: "My 2026",
      theme,
      labelMode: "under",
    });

    const album1 = fillTextCalls.find((c) => c.text === "In Verses");
    const artist1 = fillTextCalls.find((c) => c.text === "Karnivool");
    const album2 = fillTextCalls.find((c) => c.text === "Anemoia");
    const artist2 = fillTextCalls.find((c) => c.text === "Northlane");

    expect(album1).toBeDefined();
    expect(artist1).toBeDefined();
    expect(album2).toBeDefined();
    expect(artist2).toBeDefined();
    // Both covers are in the same row, so their captions align vertically and sit in different columns.
    expect(album1!.y).toBe(album2!.y);
    expect(artist1!.y).toBeGreaterThan(album1!.y);
    expect(album2!.x).toBeGreaterThan(album1!.x);
    // No numbered rank list below the grid.
    expect(fillTextCalls.some((c) => c.text === "1)")).toBe(false);

    // Taller than 'none' because of the per-cover caption space.
    const { fillTextCalls: noneCalls } = mockCanvasEnvironment();
    const noneCanvas = await renderChartImage({
      cells: sampleCells,
      title: "My 2026",
      theme,
      labelMode: "none",
    });
    expect(noneCalls.length).toBeGreaterThan(0);
    expect(underCanvas.height).toBeGreaterThan(noneCanvas.height);
  });

  it("draws the numbered album list below the grid when labelMode is 'list'", async () => {
    const { fillTextCalls } = mockCanvasEnvironment();
    const theme = resolveTheme(DEFAULT_THEME);

    await renderChartImage({
      cells: sampleCells,
      title: "My 2026",
      theme,
      labelMode: "list",
    });

    expect(fillTextCalls.some((c) => c.text === "1)")).toBe(true);
    expect(fillTextCalls.some((c) => c.text === "Karnivool")).toBe(true);
    expect(fillTextCalls.some((c) => c.text.includes("In Verses"))).toBe(true);
  });
});
