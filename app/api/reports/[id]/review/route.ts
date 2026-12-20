import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  addAudit,
  deleteTest,
  getReportAccess,
  insertTest,
  listTests,
  updateReport,
  updateTest,
} from "@/lib/db";
import { normalizeAnalyteName } from "@/lib/extract/aliases";
import { renormalizeTest } from "@/lib/extract/lab-parser";
import { parseReferenceRange } from "@/lib/extract/range";
import { ANALYTES } from "@/lib/knowledge/analytes";
import { isSameOrigin, jsonError } from "@/lib/security";
import { getAccessContext } from "@/lib/auth";
import { nowIso } from "@/lib/config";
import { randomId } from "@/lib/crypto";

export const runtime = "nodejs";

const testSchema = z.object({
  id: z.string().optional(),
  rawName: z.string().min(1).max(120),
  resultRaw: z.string().min(1).max(60),
  unit: z.string().max(40).nullable().optional(),
  rangeRaw: z.string().max(80).nullable().optional(),
  reportFlag: z.string().max(20).nullable().optional(),
  needsReview: z.boolean().optional(),
});

const bodySchema = z.object({
  tests: z.array(testSchema).max(100),
  confirmed: z.boolean(),
  title: z.string().max(200).optional(),
  labName: z.string().max(200).nullable().optional(),
  collectedAt: z.string().max(40).nullable().optional(),
  reportedAt: z.string().max(40).nullable().optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isSameOrigin(req.headers.get("origin")))) return jsonError("bad origin", 403);
  const { userId, guestId, isAdmin } = await getAccessContext();
  const { id } = await params;
  const report = getReportAccess(id, { userId, guestId, isAdmin });
  if (!report) return jsonError("not found", 404);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("bad request", 400);
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return jsonError("invalid payload", 400);
  const data = parsed.data;

  const existing = listTests(id);
  const existingIds = new Set(existing.map((t) => t.id));
  const incomingIds = new Set<string>();
  const keptIds = new Set<string>();

  for (const t of data.tests) {
    const renorm = renormalizeTest({ rawName: t.rawName, resultRaw: t.resultRaw, rangeRaw: t.rangeRaw });
    const parsedRange = parseReferenceRange(t.rangeRaw);
    const match = normalizeAnalyteName(t.rawName);
    const normalizedName = match ? ANALYTES[match.id].nameEn : null;
    const category = match ? ANALYTES[match.id].category : "other";
    const needsReview = Boolean(t.needsReview);

    if (t.id && existingIds.has(t.id)) {
      keptIds.add(t.id);
      updateTest(t.id, {
        rawName: t.rawName,
        resultRaw: t.resultRaw,
        numericValue: renorm.numericValue,
        unit: t.unit || null,
        rangeRaw: t.rangeRaw || null,
        rangeLow: parsedRange.low,
        rangeHigh: parsedRange.high,
        comparator: parsedRange.comparator,
        reportFlag: t.reportFlag || null,
        computedStatus: renorm.status,
        needsReview,
        edited: true,
      });
    } else if (t.id && incomingIds.has(t.id)) {
      // duplicate id in payload — skip
      continue;
    } else {
      const newId = randomId();
      incomingIds.add(newId);
      insertTest(id, {
        rawName: t.rawName,
        normalizedName,
        category,
        resultRaw: t.resultRaw,
        numericValue: renorm.numericValue,
        textualValue: null,
        unit: t.unit || null,
        unitCanonical: null,
        rangeRaw: t.rangeRaw || null,
        rangeLow: parsedRange.low,
        rangeHigh: parsedRange.high,
        comparator: parsedRange.comparator,
        reportFlag: t.reportFlag || null,
        computedStatus: renorm.status,
        extractionConfidence: 1,
        needsReview,
        sourcePage: 1,
        edited: true,
      });
    }
  }

  // remove tests that were deleted in the UI
  for (const t of existing) {
    if (!keptIds.has(t.id)) deleteTest(t.id);
  }

  const patch: Record<string, unknown> = {};
  if (data.title) patch.title = data.title;
  if (data.labName !== undefined) patch.labName = data.labName;
  if (data.collectedAt !== undefined) patch.collectedAt = data.collectedAt;
  if (data.reportedAt !== undefined) patch.reportedAt = data.reportedAt;
  if (data.confirmed) patch.status = "confirmed";
  else patch.status = "needs_review";
  updateReport(id, patch as never);

  if (data.confirmed) addAudit(userId ?? guestId, "review_completed", null);

  const updatedTests = listTests(id);
  const counts = {
    total: updatedTests.length,
    needsReview: updatedTests.filter((x) => x.needsReview).length,
  };
  return NextResponse.json({ ok: true, counts, updatedAt: nowIso() });
}
