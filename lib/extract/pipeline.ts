import fs from "node:fs";
import path from "node:path";
import { Jimp } from "jimp";
import { config } from "../config";
import { normalizeAnalyteName } from "./aliases";
import { groupLinesIntoRows, parseLabReportForReview, type PageInput, type RawTest } from "./lab-parser";
import { dedupeTests } from "../ai/extract";
import { ocrImage } from "./ocr";
import { extractPdfText, ScannedPdfError } from "./pdf";
import { preprocessImage } from "./preprocess";
import { recordExtractionProgress } from "./progress";
import { extractTestsWithAi, extractWithValidation } from "../ai/extract";
import { aiMetrics } from "../ai/metrics";
import { AiError } from "../ai/client";
import { ANALYTES } from "../knowledge/analytes";
import { parseReferenceRange } from "./range";
import {
  addAudit,
  deleteTestsForReport,
  getReportById,
  insertTest,
  listReportFiles,
  updateReport,
} from "../db";
import type { ReportStatus } from "../types";

export class NoDataDetectedError extends Error {
  constructor(message = "no lab data detected") {
    super(message);
  }
}

async function cropTableForVision(buffer: Buffer, lines: PageInput["lines"]): Promise<Buffer | null> {
  const privateHeader = /(patient|patient name|date of birth|\bdob\b|\bmrn\b|medical record|phone|mobile|email|address|اسم المريض|تاريخ الميلاد|رقم الملف|الهاتف|البريد)/i;
  const categorical = /(negative|positive|reactive|detected|trace|present|absent|سلبي|إيجابي|موجود|طبيعي)/i;
  const labLines = lines.filter((line) => {
    const text = line.text.trim();
    if (!text || privateHeader.test(text)) return false;
    if (normalizeAnalyteName(text)) return true;
    const numericTokens = text.match(/\d+(?:[.,]\d+)?/g)?.length ?? 0;
    // RTL OCR commonly emits the numeric result/range columns separately
    // from the Arabic test label. Two numeric tokens still identify a table
    // row and must contribute to the crop bounds, even without letters.
    return categorical.test(text) || numericTokens >= 2;
  });
  if (!labLines.length) return null;

  const heights = labLines.map((line) => Math.max(1, line.y1 - line.y0)).sort((a, b) => a - b);
  const medianHeight = heights[Math.floor(heights.length / 2)] ?? 20;
  const padding = Math.max(16, Math.round(medianHeight * 2));
  const image = await Jimp.read(buffer);
  const y = Math.max(0, Math.floor(Math.min(...labLines.map((line) => line.y0)) - padding));
  const bottom = Math.min(
    image.bitmap.height,
    Math.ceil(Math.max(...labLines.map((line) => line.y1)) + padding)
  );
  if (bottom <= y) return null;
  return image.crop({ x: 0, y, w: image.bitmap.width, h: bottom - y }).getBuffer("image/png");
}

async function toVisionPage(buffer: Buffer, page: PageInput): Promise<PageInput> {
  const visionBuffer = await cropTableForVision(buffer, page.lines);
  return visionBuffer
    ? { ...page, visionImage: { data: visionBuffer.toString("base64"), mediaType: "image/png" } }
    : page;
}

export async function extractFromImageFile(filePath: string): Promise<PageInput> {
  const buf = fs.readFileSync(filePath);
  // Preserve the original glyph spacing first. Upscaling/contrast can erase
  // decimal points and hyphens in compact lab ranges; enhance only when the
  // direct pass is too weak to provide a usable table.
  const direct = await ocrImage(buf);
  const directNumericLines = direct.lines.filter((line) => /\d/.test(line.text)).length;
  if (direct.confidence >= 70 && direct.lines.length >= 5 && directNumericLines >= 3) {
    return toVisionPage(buf, { page: 0, lines: direct.lines });
  }
  const prepared = await preprocessImage(buf);
  const res = await ocrImage(prepared.buffer);
  return toVisionPage(prepared.buffer, { page: 0, lines: res.lines });
}

export async function extractFromPdfFile(filePath: string): Promise<PageInput[]> {
  const buf = fs.readFileSync(filePath);
  const pages = await extractPdfText(buf);
  return pages
    .filter((p) => p.hasText)
    .map((p) => ({ page: p.page, lines: p.lines }));
}

function enrichWithKnowledge(t: RawTest): void {
  const match = normalizeAnalyteName(t.rawName);
  if (match) {
    const k = ANALYTES[match.id];
    t.normalizedName = k.nameEn;
    t.category = k.category;
  } else {
    t.normalizedName = null;
    t.category = "other";
    if (t.extractionConfidence < 0.65) t.needsReview = true;
  }
}

/** Run the full extraction pipeline over a report's stored files. */
export async function processReportExtraction(reportId: string, userId: string): Promise<{
  tests: RawTest[];
  status: ReportStatus;
}> {
  const report = getReportById(reportId);
  if (!report) throw new Error("report not found");
  const files = listReportFiles(reportId);
  if (!files.length) throw new Error("no files");

  updateReport(reportId, { status: "processing" });
  const pipelineStarted = Date.now();
  try {
    const pages: PageInput[] = [];
    let anyImage = false;
    recordExtractionProgress(reportId, "reading");
    const ocrStarted = Date.now();
    for (const f of files) {
      const abs = path.isAbsolute(f.storedPath) ? f.storedPath : path.join(config.root, f.storedPath);
      if (!fs.existsSync(abs)) continue;
      if (f.kind === "image") {
        anyImage = true;
        recordExtractionProgress(reportId, "ocr");
        const p = await extractFromImageFile(abs);
        if (p.lines.length) pages.push(p);
      } else {
        try {
          const pdfPages = await extractFromPdfFile(abs);
          pages.push(...pdfPages);
        } catch (e) {
          if (e instanceof ScannedPdfError) {
            throw new NoDataDetectedError("scanned-pdf");
          }
          throw e;
        }
      }
    }
    recordExtractionProgress(reportId, "ai");
    aiMetrics.recordExtractionStage("ocr", Date.now() - ocrStarted);

    let raw: RawTest[] = [];
    if (pages.length) {
      const aiStarted = Date.now();
      let aiFailure: unknown = config.aiEnabled
        ? null
        : new AiError("not-configured", null, "AI report analysis is not configured");
      try {
        if (config.aiEnabled) {
          const allAiTests: RawTest[] = [];
          let hasConflicts = false;

          for (let i = 0; i < pages.length; i++) {
            // Tesseract can return Arabic table columns as separate lines. Join
            // lines sharing a y-position so AI receives one row's name, value,
            // unit, and range together instead of unrelated columns.
            const pageOcrText = groupLinesIntoRows([pages[i]])
              .map((row) => row.text)
              .join("\n");
            if (!pageOcrText.trim()) continue;

            let pageTests: RawTest[] = [];
            if (config.aiModelValidation) {
              const validationResult = await extractWithValidation(pageOcrText, i + 1, pages[i].visionImage);
              pageTests = validationResult.consensus;
              if (validationResult.conflicts.length > 0) hasConflicts = true;
            } else {
              pageTests = (await extractTestsWithAi(pageOcrText, i + 1, undefined, pages[i].visionImage)) ?? [];
            }

            if (pageTests.length) allAiTests.push(...pageTests);
          }

          if (!allAiTests.length) throw new AiError("empty", null, "AI returned no valid report rows");
          raw = dedupeTests(allAiTests);
          addAudit(userId, "extraction_ai", null);
          if (hasConflicts) addAudit(userId, "extraction_validation_conflicts", null);
        }
      } catch (error) {
        aiFailure = error;
      } finally {
        aiMetrics.recordExtractionStage("ai", Date.now() - aiStarted);
      }

      if (!raw.length) {
        raw = parseLabReportForReview(pages).slice(0, config.maxTestsPerReport);
        if (!raw.length) {
          if (aiFailure) throw aiFailure;
          throw new NoDataDetectedError();
        }
        aiMetrics.recordExtractionFallback();
        addAudit(userId, `extraction_local_fallback:${aiFailure instanceof Error ? aiFailure.message : "no-ai-rows"}`, null);
      }
    } else if (anyImage) {
      throw new NoDataDetectedError();
    }

    raw.forEach(enrichWithKnowledge);

    recordExtractionProgress(reportId, "persist");
    const persistStarted = Date.now();
    deleteTestsForReport(reportId);
    for (const t of raw) {
      const parsedRange = parseReferenceRange(t.rangeRaw);
      insertTest(reportId, {
        rawName: t.rawName,
        normalizedName: t.normalizedName,
        category: t.category,
        resultRaw: t.resultRaw,
        numericValue: t.numericValue,
        textualValue: t.textualValue,
        unit: t.unit,
        unitCanonical: t.unitCanonical,
        rangeRaw: t.rangeRaw,
        rangeLow: parsedRange.low,
        rangeHigh: parsedRange.high,
        comparator: parsedRange.comparator,
        reportFlag: t.reportFlag,
        computedStatus: t.computedStatus,
        extractionConfidence: t.extractionConfidence,
        needsReview: t.needsReview,
        sourcePage: t.sourcePage,
        edited: false,
      });
    }
    aiMetrics.recordExtractionStage("persist", Date.now() - persistStarted);

    if (!raw.length) {
      throw new NoDataDetectedError();
    }

    const status: ReportStatus = "needs_review";
    updateReport(reportId, {
      status,
      pages: pages.length || files.length,
      reportedAt: report.reportedAt ?? new Date().toISOString(),
    });
    addAudit(userId, "extraction_completed", null);
    aiMetrics.recordExtractionStage("total", Date.now() - pipelineStarted);
    return { tests: raw, status };
  } catch (e) {
    aiMetrics.recordExtractionStage("total", Date.now() - pipelineStarted);
    if (!(e instanceof NoDataDetectedError)) {
      addAudit(userId, `extraction_failed:${e instanceof Error ? e.message : "unknown"}`, null);
      updateReport(reportId, { status: "failed" });
    }
    throw e;
  }
}
