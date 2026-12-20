import { NextRequest, NextResponse } from "next/server";
import { getReportAccess, listTests } from "@/lib/db";
import { extractionResult } from "@/lib/extract/queue";
import { getExtractionProgress } from "@/lib/extract/progress";
import { jsonError } from "@/lib/security";
import { getAccessContext } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { userId, guestId, isAdmin } = await getAccessContext();
  const { id } = await params;
  const report = getReportAccess(id, { userId, guestId, isAdmin });
  if (!report) return jsonError("not found", 404);

  const queued = extractionResult(id);
  const tests = listTests(id);

  const errorKey = (() => {
    if (report.status !== "failed") return null;
    const msg = queued?.error ?? "";
    if (msg.includes("scanned-pdf")) return "err.pdfScanned";
    if (msg.includes("no lab data")) return "err.noData";
    if (msg.includes("ai quota")) return "err.aiQuota";
    if (/ai http (401|403)\b/.test(msg)) return "err.aiAuth";
    return "err.aiDown";
  })();

  return NextResponse.json({
    ok: true,
    report: {
      id: report.id,
      status: report.status,
      errorKey,
      testsCount: tests.length,
      needsReviewCount: tests.filter((x) => x.needsReview).length,
    },
    // Real in-process pipeline stage (reading/ocr/ai/persist), null when
    // not running in this process (e.g. after a restart).
    stage: report.status === "processing" ? getExtractionProgress(id) : null,
  });
}
