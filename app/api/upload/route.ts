import { NextRequest, NextResponse } from "next/server";
import path from "node:path";
import fs from "node:fs";
import { config, ensureDirs } from "@/lib/config";
import { sha256Hex } from "@/lib/crypto";
import { addAudit, addReportFile, createReport, getReportAccess } from "@/lib/db";
import { queueExtraction } from "@/lib/extract/queue";
import { clientIp, isSameOrigin, jsonError, rateLimit } from "@/lib/security";
import {
  encodeGuestSession,
  getAccessContext,
  guestCookieOptions,
  newGuestId,
} from "@/lib/auth";

export const runtime = "nodejs";
export const maxDuration = 60;

const GUEST_COOKIE = "ll_guest";

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const PDF_TYPE = "application/pdf";

const ALLOWED_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".pdf"]);
const MIME_EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "application/pdf": ".pdf",
};

export async function POST(req: NextRequest) {
  if (!(await isSameOrigin(req.headers.get("origin")))) return jsonError("bad origin", 403);
  const { user, userId, guestId } = await getAccessContext();

  // Optional sign-in: signed-in users keep an account, everyone else gets a
  // guest session (ll_guest cookie) so they can follow their own demo uploads.
  const owner = {
    userId,
    guestId: guestId ?? (user ? null : newGuestId()),
  };

  const ip = await clientIp();
  const rl = rateLimit(`upload:${owner.userId ?? owner.guestId ?? ip}`, 20, 60 * 60 * 1000);
  if (!rl.ok) return jsonError("rate limited", 429);

  ensureDirs();
  const form = await req.formData().catch(() => null);
  if (!form) return jsonError("bad request", 400);

  const reportId = String(form.get("reportId") || "");
  let report = reportId
    ? getReportAccess(reportId, { userId: owner.userId, guestId: owner.guestId, isAdmin: false })
    : null;

  const files = form.getAll("files") as File[];
  if (!files.length) return jsonError("no files", 400);
  if (files.length > config.maxPagesPerReport) return jsonError("too many pages", 400);

  for (const f of files) {
    const name = String(f.name || "upload");
    const ext = path.extname(name).toLowerCase();
    const type = f.type.toLowerCase();
    const validImage = IMAGE_TYPES.has(type) || ALLOWED_EXT.has(ext);
    if (type === PDF_TYPE || ext === ".pdf") {
      // pdf ok
    } else if (!validImage) {
      return jsonError("bad type", 400);
    }
    if (f.size <= 0) return jsonError("empty file", 400);
    if (f.size > config.maxUploadBytes) return jsonError("too big", 400);
  }

  if (!report) {
    report = createReport(owner);
  }

  const bytes = await Promise.all(files.map((f) => f.arrayBuffer().then((b) => Buffer.from(b))));

  const now = Date.now();
  let page = report.pages + 1;
  let savedAny = false;

  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const buf = bytes[i];
    const ext = path.extname(String(f.name || "upload")).toLowerCase();
    const type = f.type.toLowerCase();
    const isPdf = type === PDF_TYPE || ext === ".pdf";
    const kind: "image" | "pdf" = isPdf ? "pdf" : "image";
    const storedExt = ext || MIME_EXT[type] || ".bin";
    const hash = sha256Hex(buf);
    const stored = path.join(
      config.uploadsDir,
      `${owner.userId ?? owner.guestId}-${now}-${i}-${hash.slice(0, 12)}${storedExt}`
    );
    fs.writeFileSync(stored, buf);
    let w = 0;
    let h = 0;
    if (kind === "image") {
      try {
        const { Jimp } = await import("jimp");
        const meta = await Jimp.read(buf);
        w = meta.bitmap.width;
        h = meta.bitmap.height;
      } catch {
        fs.unlinkSync(stored);
        return jsonError("corrupt image", 400);
      }
    }
    addReportFile({
      reportId: report.id,
      filename: path.basename(String(f.name || "upload")).slice(0, 120),
      storedPath: stored,
      kind,
      page,
      width: w,
      height: h,
      sha256: hash,
    });
    page += 1;
    savedAny = true;
  }

  if (!savedAny) return jsonError("no files saved", 400);

  // Start extraction (in-process serial queue).
  queueExtraction(report.id, owner.userId ?? owner.guestId ?? "guest");
  addAudit(owner.userId ?? owner.guestId, "upload_completed", ip);

  const res = NextResponse.json({ ok: true, reportId: report.id });
  if (!owner.userId && !guestId) {
    // First guest upload: establish the guest session cookie.
    res.cookies.set(GUEST_COOKIE, encodeGuestSession(owner.guestId!), guestCookieOptions());
  }
  return res;
}
