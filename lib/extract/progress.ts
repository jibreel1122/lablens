/**
 * In-process extraction progress registry.
 *
 * The pipeline reports which real stage it is in (reading / ocr / ai /
 * persist); the status route exposes it so the client can show honest
 * progress instead of a time-faked spinner. In-memory only — matches the
 * existing pattern in queue.ts and never persists report content.
 */
export type ExtractionStageLabel =
  | "reading"
  | "ocr"
  | "ai"
  | "persist"
  | "finalizing";

const progress = new Map<string, { stage: ExtractionStageLabel; at: number }>();

export function recordExtractionProgress(reportId: string, stage: ExtractionStageLabel): void {
  progress.set(reportId, { stage, at: Date.now() });
}

export function getExtractionProgress(reportId: string): ExtractionStageLabel | null {
  const entry = progress.get(reportId);
  if (!entry) return null;
  // Stale entries (older than 10 minutes) are treated as gone.
  if (Date.now() - entry.at > 10 * 60 * 1000) {
    progress.delete(reportId);
    return null;
  }
  return entry.stage;
}

export function clearExtractionProgress(reportId: string): void {
  progress.delete(reportId);
}
