import { NextResponse } from "next/server";
import { aiMetrics } from "@/lib/ai/metrics";
import { jsonError } from "@/lib/security";
import { getAccessContext } from "@/lib/auth";

export const runtime = "nodejs";

/** Admin-only AI observability: counts + latency percentiles, no content. */
export async function GET() {
  const { user } = await getAccessContext();
  if (!user || user.role !== "admin") return jsonError("forbidden", 403);
  return NextResponse.json({ ok: true, metrics: aiMetrics.snapshot() });
}
