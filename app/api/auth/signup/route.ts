import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword } from "@/lib/crypto";
import { createUser, findUserByEmail, addAudit } from "@/lib/db";
import { createSessionCookie, sessionCookieOptions } from "@/lib/auth";
import { clientIp, isSameOrigin, jsonError, rateLimit } from "@/lib/security";

const COOKIE = "ll_session";

const signupSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(8).max(200),
  name: z.string().min(1).max(80),
});

export async function POST(req: NextRequest) {
  if (!(await isSameOrigin(req.headers.get("origin")))) return jsonError("bad origin", 403);
  const ip = await clientIp();
  const rl = rateLimit(`signup:${ip}`, 10, 10 * 60 * 1000);
  if (!rl.ok) return jsonError("rate limited", 429);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("bad request", 400);
  }
  const parsed = signupSchema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0]?.path[0];
    if (issue === "email") return jsonError("bad email", 400);
    if (issue === "password") return jsonError("weak password", 400);
    return jsonError("bad request", 400);
  }
  const { email, password, name } = parsed.data;

  if (findUserByEmail(email)) return jsonError("email exists", 409);

  const user = createUser({ email, name: name.trim(), passwordHash: hashPassword(password) });
  addAudit(user.id, "signup", ip);

  const res = NextResponse.json({ ok: true, user: { id: user.id, email: user.email, name: user.name } });
  res.cookies.set(COOKIE, createSessionCookie(user.id), sessionCookieOptions());
  return res;
}
