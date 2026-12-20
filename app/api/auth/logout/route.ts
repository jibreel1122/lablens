import { NextRequest, NextResponse } from "next/server";
import { addAudit } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { isSameOrigin, jsonError } from "@/lib/security";

export async function POST(req: NextRequest) {
  if (!(await isSameOrigin(req.headers.get("origin")))) return jsonError("bad origin", 403);
  const user = await getSessionUser();
  if (user) addAudit(user.id, "logout", null);
  const res = NextResponse.json({ ok: true });
  res.cookies.set("ll_session", "", { path: "/", maxAge: 0 });
  return res;
}
