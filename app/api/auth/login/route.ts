import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyPassword } from "@/lib/crypto";
import { addAudit, findUserByEmail } from "@/lib/db";
import { createSessionCookie, sessionCookieOptions } from "@/lib/auth";
import { clientIp, isSameOrigin, jsonError, rateLimit } from "@/lib/security";

const COOKIE = "ll_session";

export async function POST(req: NextRequest) {
  if (!(await isSameOrigin(req.headers.get("origin")))) return jsonError("bad origin", 403);
  const ip = await clientIp();
  const rl = rateLimit(`login:${ip}`, 20, 10 * 60 * 1000);
  if (!rl.ok) return jsonError("rate limited", 429);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("bad request", 400);
  }
  const parsed = z
    .object({ email: z.string().email(), password: z.string().min(1).max(200) })
    .safeParse(body);
  if (!parsed.success) return jsonError("invalid credentials", 401);

  const { email, password } = parsed.data;
  const user = findUserByEmail(email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return jsonError("invalid credentials", 401);
  }
  addAudit(user.id, "login", ip);
  const res = NextResponse.json({ ok: true, user: { id: user.id, email: user.email, name: user.name } });
  res.cookies.set(COOKIE, createSessionCookie(user.id), sessionCookieOptions());
  return res;
}
