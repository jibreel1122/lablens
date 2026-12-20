import { NextRequest, NextResponse } from "next/server";
import { addAudit, deleteTestsForReport, getReportAccess, updateReport } from "@/lib/db";
import { queueExtraction } from "@/lib/extract/queue";
import { isSameOrigin, jsonError } from "@/lib/security";
import { getAccessContext } from "@/lib/auth";

export const runtime = "nodejs";

/** Re-run extraction from the stored source files. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isSameOrigin(req.headers.get("origin")))) return jsonError("bad origin", 403);
  const { userId, guestId, isAdmin } = await getAccessContext();
  const { id } = await params;
  const report = getReportAccess(id, { userId, guestId, isAdmin });
  if (!report) return jsonError("not found", 404);
  deleteTestsForReport(id);
  updateReport(id, { status: "processing" });
  queueExtraction(id, userId ?? guestId ?? "guest");
  addAudit(userId ?? guestId, "re_extract", null);
  return NextResponse.json({ ok: true });
}
