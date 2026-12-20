import { processReportExtraction } from "./pipeline";
import { clearExtractionProgress } from "./progress";
import { getReportById, updateReport } from "../db";

type Job = { reportId: string; userId: string };
const queue: Job[] = [];
let running = false;
const queuedReportIds = new Set<string>();

const results = new Map<string, { status: string; error?: string; at: number }>();

/** Queue an extraction job; jobs run serially to protect the small VPS. */
export function queueExtraction(reportId: string, userId: string): void {
  if (queuedReportIds.has(reportId)) return;
  queuedReportIds.add(reportId);
  queue.push({ reportId, userId });
  void drain();
}

async function drain(): Promise<void> {
  if (running) return;
  running = true;
  try {
    while (queue.length) {
      const job = queue.shift()!;
      try {
        await processReportExtraction(job.reportId, job.userId);
        results.set(job.reportId, { status: "needs_review", at: Date.now() });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        results.set(job.reportId, { status: "failed", error: msg, at: Date.now() });
        try {
          const report = getReportById(job.reportId);
          if (report) updateReport(job.reportId, { status: "failed" });
        } catch {
          /* ignore */
        }
      } finally {
        queuedReportIds.delete(job.reportId);
        clearExtractionProgress(job.reportId);
      }
    }
  } finally {
    running = false;
    // trim old results
    const cutoff = Date.now() - 1000 * 60 * 60;
    for (const [k, v] of results) {
      if (v.at < cutoff) results.delete(k);
    }
  }
}

export function extractionResult(reportId: string): { status: string; error?: string } | null {
  return results.get(reportId) ?? null;
}
