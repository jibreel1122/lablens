import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { addAudit, addChatMessage, getReportAccess, listChatMessages, listReportsForOwner, listTests } from "@/lib/db";
import { answerQuestionWithAi, type ChatContext } from "@/lib/chat/engine";
import { AiError } from "@/lib/ai/client";
import { jsonError, rateLimit, isSameOrigin } from "@/lib/security";
import { getAccessContext, getPreferredLocale } from "@/lib/auth";
import type { ExplanationMode, Locale } from "@/lib/types";

export const runtime = "nodejs";

const schema = z.object({
  message: z.string().min(1).max(2000),
  locale: z.enum(["en", "ar"]).optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isSameOrigin(req.headers.get("origin")))) return jsonError("bad origin", 403);
  const { user, userId, guestId, isAdmin } = await getAccessContext();
  const rl = rateLimit(`chat:${userId ?? guestId ?? "anon"}`, 40, 10 * 60 * 1000);
  if (!rl.ok) return jsonError("rate limited", 429);

  const { id } = await params;
  const report = getReportAccess(id, { userId, guestId, isAdmin });
  if (!report) return jsonError("not found", 404);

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

  const tests = listTests(id);
  const locale: Locale = parsed.data.locale ?? (await getPreferredLocale(user));
  const mode: ExplanationMode = user?.explanationMode ?? "simple";

  const previous = listReportsForOwner({ userId, guestId }, { sort: "newest" })
    .filter((r) => r.id !== id && r.status === "confirmed")
    .slice(0, 6)
    .map((r) => ({ report: r, tests: listTests(r.id) }));

  const history = listChatMessages(id).slice(-12).map((m) => ({ role: m.role, content: m.content }));
  const ctx: ChatContext = {
    report,
    tests,
    previousReports: previous,
    locale,
    mode,
    userName: user?.name ?? "Guest",
    history,
  };
  let content: string;
  try {
    ({ content } = await answerQuestionWithAi(message, ctx));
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

  addChatMessage(id, "user", message);
  addChatMessage(id, "assistant", content);
  addAudit(userId ?? guestId, "chat_ai", null);

  return NextResponse.json({ ok: true, reply: content, usedAi: true });
}
