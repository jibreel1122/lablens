import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  addAudit,
  deleteReport,
  deleteUser,
  listChatMessages,
  listReportsForUser,
  listTests,
  updateUser,
} from "@/lib/db";
import { jsonError, isSameOrigin } from "@/lib/security";
import { getSessionUser } from "@/lib/auth";
import type { ExplanationMode, Locale, Theme } from "@/lib/types";

export const runtime = "nodejs";

/** Settings update */
export async function PUT(req: NextRequest) {
  if (!(await isSameOrigin(req.headers.get("origin")))) return jsonError("bad origin", 403);
  const user = await getSessionUser();
  if (!user) return jsonError("session expired", 401);
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("bad request", 400);
  }
  const parsed = z
    .object({
      name: z.string().min(1).max(80).optional(),
      locale: z.enum(["en", "ar"]).optional(),
      theme: z.enum(["light", "dark"]).optional(),
      explanationMode: z.enum(["simple", "detailed", "technical"]).optional(),
    })
    .safeParse(body);
  if (!parsed.success) return jsonError("invalid payload", 400);
  const { name, locale, theme, explanationMode } = parsed.data;
  const patch: Partial<{ name: string; locale: Locale; theme: Theme; explanationMode: ExplanationMode }> = {};
  if (name) patch.name = name;
  if (locale) patch.locale = locale;
  if (theme) patch.theme = theme;
  if (explanationMode) patch.explanationMode = explanationMode;
  updateUser(user.id, patch);
  addAudit(user.id, "settings_updated", null);
  const res = NextResponse.json({ ok: true });
  if (locale) res.cookies.set("ll_locale", locale, { path: "/", maxAge: 63072000, sameSite: "lax" });
  if (theme) res.cookies.set("ll_theme", theme, { path: "/", maxAge: 63072000, sameSite: "lax" });
  if (explanationMode) res.cookies.set("ll_mode", explanationMode, { path: "/", maxAge: 63072000, sameSite: "lax" });
  return res;
}

/** Export user data as JSON */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return jsonError("session expired", 401);
  const reports = listReportsForUser(user.id, { sort: "newest" });
  const payload = {
    exportedAt: new Date().toISOString(),
    app: "LabLens",
    user: { id: user.id, email: user.email, name: user.name, locale: user.locale, createdAt: user.createdAt },
    reports: reports.map((r) => ({
      id: r.id,
      title: r.title,
      note: r.note,
      labName: r.labName,
      collectedAt: r.collectedAt,
      reportedAt: r.reportedAt,
      status: r.status,
      createdAt: r.createdAt,
      tests: listTests(r.id),
      chat: listChatMessages(r.id),
    })),
  };
  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      "content-type": "application/json",
      "content-disposition": 'attachment; filename="lablens-export.json"',
    },
  });
}

/** Delete account or all reports */
export async function DELETE(req: NextRequest) {
  if (!(await isSameOrigin(req.headers.get("origin")))) return jsonError("bad origin", 403);
  const user = await getSessionUser();
  if (!user) return jsonError("session expired", 401);
  const reports = listReportsForUser(user.id);
  for (const r of reports) deleteReport(r.id);
  deleteUser(user.id);
  const res = NextResponse.json({ ok: true });
  res.cookies.set("ll_session", "", { path: "/", maxAge: 0 });
  return res;
}

/** Misc actions: delete_all_reports */
export async function POST(req: NextRequest) {
  if (!(await isSameOrigin(req.headers.get("origin")))) return jsonError("bad origin", 403);
  const user = await getSessionUser();
  if (!user) return jsonError("session expired", 401);
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const action = (body as { action?: string }).action;
  if (action === "delete_all_reports") {
    const reports = listReportsForUser(user.id);
    for (const r of reports) deleteReport(r.id);
    addAudit(user.id, "all_reports_deleted", null);
    return NextResponse.json({ ok: true, deleted: reports.length });
  }
  return jsonError("unknown action", 400);
}
