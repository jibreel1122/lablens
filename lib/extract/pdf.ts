import type { OcrLine } from "./lab-parser";

export interface PdfPageText {
  page: number;
  text: string;
  hasText: boolean;
  lines: OcrLine[];
}

export class ScannedPdfError extends Error {}

/**
 * Extract text content from a PDF using pdfjs-dist (pure JS, no native deps).
 * Pages without an embedded text layer are reported so the caller can ask the
 * user for photos instead.
 */
export async function extractPdfText(buffer: Buffer): Promise<PdfPageText[]> {
  if (typeof Promise.withResolvers !== "function") {
    // polyfill for older Node versions
    (Promise as unknown as { withResolvers: () => { promise: Promise<unknown>; resolve: (v: unknown) => void; reject: (e: unknown) => void } }).withResolvers = function () {
      let resolve: (v: unknown) => void = () => {};
      let reject: (e: unknown) => void = () => {};
      const promise = new Promise((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    };
  }
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false }).promise;
  const pages: PdfPageText[] = [];
  const pageCount = Math.min(doc.numPages, 12);
  try {
    for (let i = 1; i <= pageCount; i++) {
      const page = await doc.getPage(i);
      const tc = await page.getTextContent();
      type PdfItem = { str?: string; transform?: number[] };
      const items = (tc.items as PdfItem[])
        .filter((it): it is { str: string; transform: number[] } => typeof it.str === "string")
        .map((it) => ({
          text: it.str,
          x: it.transform[4],
          y: it.transform[5],
        }));
      const grouped = new Map<string, { x: number; y: number; text: string }>();
      const sorted = items.sort((a, b) => a.y - b.y);
      const lineTol = 4;
      for (const it of sorted) {
        let placed = false;
        for (const [, g] of grouped) {
          if (Math.abs(g.y - it.y) <= lineTol && Math.abs(g.x - it.x) < 120) {
            g.text = g.x <= it.x ? g.text + it.text : it.text + g.text;
            g.x = Math.min(g.x, it.x);
            placed = true;
            break;
          }
        }
        if (!placed) grouped.set(`${it.y}-${it.x}-${grouped.size}`, { x: it.x, y: it.y, text: it.text });
      }
      const lines = [...grouped.values()]
        .sort((a, b) => a.y - b.y || a.x - b.x)
        .map((g) => ({
          text: g.text.trim(),
          confidence: 100,
          x0: g.x,
          y0: g.y,
          x1: g.x + Math.max(g.text.length * 6, 20),
          y1: g.y + 12,
        }))
        .filter((l) => l.text.length > 0);
      const text = lines.map((l) => l.text).join("\n");
      pages.push({
        page: i,
        text,
        hasText: text.trim().length > 0,
        lines: lines.map((l, i) => ({ ...l, y0: l.y0 + i * 0.01 })),
      });
      page.cleanup();
    }
  } finally {
    await doc.destroy();
  }
  if (pages.every((p) => !p.hasText)) {
    throw new ScannedPdfError("PDF contains no embedded text");
  }
  return pages;
}
