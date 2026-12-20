import { NextRequest, NextResponse } from "next/server";
import { addAudit, deleteReport, getReportAccess } from "@/lib/db";
import { isSameOrigin, jsonError } from "@/lib/security";
import { getAccessContext } from "@/lib/auth";

export const runtime = "nodejs";

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isSameOrigin(req.headers.get("origin")))) return jsonError("bad origin", 403);
  const { userId, guestId, isAdmin } = await getAccessContext();
  const { id } = await params;
  const report = getReportAccess(id, { userId, guestId, isAdmin });
  if (!report) return jsonError("not found", 404);
  deleteReport(id);
  addAudit(userId ?? guestId, "report_deleted", null);
  return NextResponse.json({ ok: true });
}
