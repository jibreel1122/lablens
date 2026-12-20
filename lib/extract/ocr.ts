import fs from "node:fs";
import path from "node:path";
import { createWorker, PSM, type Worker } from "tesseract.js";
import { config } from "../config";
import type { OcrLine } from "./lab-parser";

let worker: Worker | null = null;
let workerLang: string | null = null;
let workerError: string | null = null;

const ENGLISH_LANG = "eng";
const BILINGUAL_LANG = "eng+ara";

async function tessdataReady(): Promise<boolean> {
  const eng = path.join(config.tessdataDir, "eng.traineddata.gz");
  const ara = path.join(config.tessdataDir, "ara.traineddata.gz");
  return fs.existsSync(eng) && fs.existsSync(ara);
}

async function getWorker(lang: string): Promise<Worker> {
  if (worker && workerLang === lang) return worker;
  if (worker) {
    try {
      await worker.terminate();
    } catch {
      /* ignore */
    }
    worker = null;
  }
  const local = await tessdataReady();
  worker = await createWorker(lang, 1, {
    langPath: local ? config.tessdataDir : undefined,
    gzip: true,
    cachePath: config.tessdataDir,
  });
  workerLang = lang;
  workerError = null;
  return worker;
}

export function ocrError(): string | null {
  return workerError;
}

export interface OcrPageResult {
  text: string;
  confidence: number;
  lines: OcrLine[];
}

async function recognizeWithRotation(buffer: Buffer, mode: PSM, lang: string): Promise<OcrPageResult> {
  const w = await getWorker(lang);
  await w.setParameters({ tessedit_pageseg_mode: mode });
  let best: OcrPageResult | null = null;
  const rotations = [0, 180, 90, 270];
  for (const deg of rotations) {
    let candidateBuffer = buffer;
    if (deg !== 0) {
      const { Jimp } = await import("jimp");
      const img = await Jimp.read(buffer);
      const rotated = img.rotate({ deg });
      candidateBuffer = await rotated.getBuffer("image/png");
    }
    const { data } = await w.recognize(candidateBuffer, {}, { blocks: true });
    const lines: OcrLine[] = (data.blocks ?? [])
      .flatMap((b) => (b.paragraphs ?? []).flatMap((p) => p.lines ?? []))
      .map((l) => ({
        text: l.text,
        confidence: l.confidence,
        x0: l.bbox.x0,
        y0: l.bbox.y0,
        x1: l.bbox.x1,
        y1: l.bbox.y1,
      }))
      .filter((l) => l.text.trim().length > 0);
    const score = lines.length > 0 ? data.confidence : -1;
    const result: OcrPageResult = { text: data.text, confidence: data.confidence, lines };
    if (!best || score > best.confidence && lines.length > (best.lines.length * 0.7)) {
      best = result;
    }
    // Good enough on the first pass: skip further rotations.
    if (deg === 0 && data.confidence > 55 && lines.length > 3) break;
  }
  return best ?? { text: "", confidence: 0, lines: [] };
}

function numericLineCount(result: OcrPageResult): number {
  return result.lines.filter((line) => /\d/.test(line.text)).length;
}

function hasArabicSignal(text: string): boolean {
  const arabic = (text.match(/[\u0600-\u06FF]/g) ?? []).length;
  const nonSpace = text.replace(/\s/g, "").length;
  return arabic >= 12 && arabic / Math.max(nonSpace, 1) >= 0.02;
}

/** OCR one preprocessed image. Rotates and re-tries when the first pass is poor. */
export async function ocrImage(buffer: Buffer): Promise<OcrPageResult> {
  try {
    // English-only OCR preserves decimal points and Latin lab units better.
    // Run the bilingual pass as well, then use it only when it contains a
    // meaningful Arabic signal; eng+ara can otherwise turn U/L into Arabic
    // glyphs on an English report.
    const english = await recognizeWithRotation(buffer, PSM.AUTO, ENGLISH_LANG);
    const bilingual = await recognizeWithRotation(buffer, PSM.AUTO, BILINGUAL_LANG);
    const useBilingual = hasArabicSignal(bilingual.text);
    const automatic = useBilingual ? bilingual : english;
    const selectedLang = useBilingual ? BILINGUAL_LANG : ENGLISH_LANG;
    // Tables and small photos can be segmented poorly by AUTO. A sparse-text
    // pass is only paid for when the first pass looks weak, then wins when it
    // recovers materially more numeric rows.
    if (automatic.confidence >= 70 && automatic.lines.length >= 5) return automatic;
    const sparse = await recognizeWithRotation(buffer, PSM.SPARSE_TEXT, selectedLang);
    return numericLineCount(sparse) > numericLineCount(automatic) + 1 ? sparse : automatic;
  } catch (e) {
    workerError = e instanceof Error ? e.message : String(e);
    // Reset the worker so the next request starts fresh.
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        /* ignore */
      }
      worker = null;
    }
    throw e;
  }
}
