import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  addAssistantMessage,
  addAudit,
  getReportAccess,
  listAssistantMessages,
  listReportsForOwner,
  listTests,
} from "@/lib/db";
import { answerQuestionWithAi, type ChatContext } from "@/lib/chat/engine";
import { AiError } from "@/lib/ai/client";
import { getAccessContext, getPreferredLocale } from "@/lib/auth";
import { isSameOrigin, jsonError, rateLimit } from "@/lib/security";
import type { ExplanationMode, Locale } from "@/lib/types";

export const runtime = "nodejs";

const schema = z.object({
  message: z.string().min(1).max(2000),
  reportId: z.string().min(1).max(120).optional(),
  locale: z.enum(["en", "ar"]).optional(),
});

export async function POST(req: NextRequest) {
  if (!(await isSameOrigin(req.headers.get("origin")))) return jsonError("bad origin", 403);
  const { user, userId, guestId, isAdmin } = await getAccessContext();
  const rl = rateLimit(`assistant:${userId ?? guestId ?? "anon"}`, 40, 10 * 60 * 1000);
  if (!rl.ok) return jsonError("rate limited", 429);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("bad request", 400);
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return jsonError("invalid payload", 400);
  const message = parsed.data.message.trim();
  if (!message) return jsonError("invalid payload", 400);

  const selected = parsed.data.reportId
    ? getReportAccess(parsed.data.reportId, { userId, guestId, isAdmin })
    : undefined;
  if (parsed.data.reportId && !selected) return jsonError("not found", 404);

  const owner = { userId, guestId };
  const available = listReportsForOwner(owner, { sort: "newest" }).filter(
    (r) => r.status === "confirmed" || r.status === "needs_review"
  );
  const reports = [selected, ...available]
    .filter((r): r is NonNullable<typeof r> => Boolean(r))
    .filter((r, index, all) => all.findIndex((candidate) => candidate.id === r.id) === index)
    .slice(0, 12)
    .map((report) => ({ report, tests: listTests(report.id) }));

  const current = reports[0] ?? null;
  const locale: Locale = parsed.data.locale ?? (await getPreferredLocale(user));
  const mode: ExplanationMode = user?.explanationMode ?? "simple";
  const history = listAssistantMessages(owner, 12).map((m) => ({ role: m.role, content: m.content }));
  const ctx: ChatContext = {
    report: current?.report ?? null,
    tests: current?.tests ?? [],
    previousReports: reports.slice(1),
    locale,
    mode,
    history,
  };

  let reply: string;
  try {
    ({ content: reply } = await answerQuestionWithAi(message, ctx));
  } catch (e) {
    if (e instanceof AiError) {
      const errorKey = e.message === "ai quota"
        ? "err.aiQuota"
        : e.status === 401 || e.status === 403
          ? "err.aiAuth"
          : "err.aiDown";
      return NextResponse.json({ ok: false, errorKey }, { status: 503 });
    }
    throw e;
  }

  addAssistantMessage(owner, "user", message);
  addAssistantMessage(owner, "assistant", reply);
  addAudit(userId ?? guestId, "assistant_chat_ai", null);

  return NextResponse.json({
    ok: true,
    reply,
    usedAi: true,
    reportsUsed: reports.map(({ report }) => report.title),
  });
}
