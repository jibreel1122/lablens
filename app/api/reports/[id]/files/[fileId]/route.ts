import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { getReportAccess, listReportFiles } from "@/lib/db";
import { config } from "@/lib/config";
import { jsonError } from "@/lib/security";
import { getAccessContext } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
};

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string; fileId: string }> }) {
  const { userId, guestId, isAdmin } = await getAccessContext();
  const { id, fileId } = await params;
  const report = getReportAccess(id, { userId, guestId, isAdmin });
  if (!report) return jsonError("not found", 404);

  const file = listReportFiles(id).find((f) => f.id === fileId);
  if (!file) return jsonError("not found", 404);
  const abs = path.resolve(path.isAbsolute(file.storedPath) ? file.storedPath : path.join(config.root, file.storedPath));
  const uploadRoot = `${path.resolve(config.uploadsDir)}${path.sep}`;
  if (!abs.startsWith(uploadRoot) || !fs.existsSync(abs)) return jsonError("not found", 404);

  const ext = path.extname(file.storedPath).toLowerCase() || path.extname(file.filename).toLowerCase();
  const contentType = MIME[ext] ?? (file.kind === "pdf" ? "application/pdf" : "application/octet-stream");
  const buf = fs.readFileSync(abs);
  return new NextResponse(buf, {
    headers: {
      "content-type": contentType,
      "content-length": String(buf.length),
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
